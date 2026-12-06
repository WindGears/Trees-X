/* global URL, Headers, fetch, URLSearchParams */
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
const base = process.env.TREES_APPLY_API || 'http://127.0.0.1:8089'
if (!['127.0.0.1', 'localhost'].includes(new URL(base).hostname))
  throw new Error('Local backend only')
const env = Object.fromEntries(
  (await readFile('server/.env.local', 'utf8'))
    .split(/\r?\n/)
    .filter((line) => /^TREES_ADMIN_/.test(line))
    .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]),
)
const jar = new Map()
async function request(path, options = {}, optional = false) {
  const headers = new Headers(options.headers)
  if (jar.size) headers.set('Cookie', [...jar].map(([key, value]) => key + '=' + value).join('; '))
  const response = await fetch(base + path, { ...options, headers, redirect: 'manual' })
  for (const entry of response.headers.getSetCookie()) {
    const cookie = entry.split(';')[0],
      index = cookie.indexOf('=')
    jar.set(cookie.slice(0, index), cookie.slice(index + 1))
  }
  if (optional && response.status === 404) return null
  if (!response.ok)
    throw new Error(
      'Backend rejected ' + path + ' (' + response.status + '): ' + (await response.text()),
    )
  return response.status === 204 ? null : response.json()
}
async function write(path, body, method = 'PUT') {
  const token = await request('/api/v1/admin/session/csrf')
  return request(path, {
    method,
    headers: { 'Content-Type': 'application/json', [token.headerName]: token.token },
    body: JSON.stringify(body),
  })
}
const token = await request('/api/v1/admin/session/csrf')
await request('/api/v1/admin/session/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded', [token.headerName]: token.token },
  body: new URLSearchParams({
    username: env.TREES_ADMIN_USERNAME || 'admin',
    password: env.TREES_ADMIN_PASSWORD || '123456',
  }),
})
try {
  const model = JSON.parse(
    await readFile('server/src/main/resources/presentations/piano-kimi-v1.json', 'utf8'),
  )
  const old = await request('/api/v1/admin/products/piano-cfx', {}, true)
  const typewriter = await request('/api/v1/admin/products/typewriter-study')
  const categories = await request('/api/v1/admin/categories')
  let category = categories.find((c) => c.name === '乐器')
  const body = {
    slug: model.slug,
    name: model.name,
    categoryId: category?.id || typewriter.item.categoryId,
    description: model.description,
    cover: process.env.TREES_PIANO_COVER || old?.item.cover || model.cover,
    displayStatus: model.displayStatus,
    sortOrder: 1,
    revision: old?.item.revision || 0,
    presentation: model.presentation,
  }
  await write('/api/v1/admin/products/preview', body, 'POST')
  if (process.env.TREES_APPLY !== '1')
    console.log(
      'Piano presentation accepted; no database writes. Set TREES_APPLY=1 to add it to the catalog.',
    )
  else {
    const directory = resolve(
      'artifacts/piano-migration/backups',
      new Date().toISOString().replaceAll(/[:.]/g, '-'),
    )
    await mkdir(directory, { recursive: true })
    await writeFile(
      resolve(directory, 'before.json'),
      JSON.stringify({ piano: old, typewriter, categories }, null, 2),
    )
    if (!category)
      category = await write(
        '/api/v1/admin/categories',
        { name: '乐器', sortOrder: 10, revision: 0 },
        'POST',
      )
    body.categoryId = category.id
    const saved = await write(
      '/api/v1/admin/products' + (old ? '/piano-cfx' : ''),
      body,
      old ? 'PUT' : 'POST',
    )
    if (!saved.item.listed)
      await write('/api/v1/admin/products/piano-cfx/visibility', {
        revision: saved.item.revision,
        listed: true,
      })
    const current = await request('/api/v1/products/piano-cfx')
    const home = await request('/api/v1/admin/products/typewriter-study')
    if (
      current.presentation.source.adapter !== 'piano-v1' ||
      current.presentation.hotspots.length !== 823 ||
      home.item.revision !== typewriter.item.revision
    )
      throw new Error('Published piano or unchanged homepage does not match expected state')
    await writeFile(resolve(directory, 'after.json'), JSON.stringify(current, null, 2))
    console.log(
      JSON.stringify({
        applied: true,
        slug: current.slug,
        parts: current.presentation.hotspots.length,
        homepage: 'typewriter-study (unchanged)',
        backup: directory,
      }),
    )
  }
} finally {
  await write('/api/v1/admin/session/logout', {}, 'POST')
}
