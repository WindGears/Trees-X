import assert from 'node:assert/strict'
import test from 'node:test'

test('a fresh catalog can preview the car before installing the piano', async (t) => {
  const original = process.env
  process.env = {
    ...original,
    TREES_APPLY: '',
    TREES_APPLY_API: 'http://127.0.0.1:8089',
    TREES_ADMIN_USERNAME: 'fixture',
    TREES_ADMIN_PASSWORD: 'fixture',
  }
  t.after(() => {
    process.env = original
  })
  let previews = 0
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const path = url.pathname
    const method = options.method ?? 'GET'
    if (path === '/api/v1/admin/session/csrf')
      return globalThis.Response.json({ headerName: 'X-CSRF', token: 'test' })
    if (method === 'POST' && /^\/api\/v1\/admin\/session\/(login|logout)$/.test(path))
      return new globalThis.Response(null, { status: 204 })
    if (method === 'GET' && path === '/api/v1/admin/products/reventon')
      return globalThis.Response.json({
        item: { slug: 'reventon', categoryId: 1, revision: 1, sortOrder: 2 },
      })
    assert.equal(method, 'POST')
    assert.equal(path, '/api/v1/admin/products/preview')
    const body = JSON.parse(options.body)
    assert.equal(body.slug, 'reventon')
    assert.equal(body.presentation.source.adapter, 'reventon-v1')
    assert.equal(body.presentation.hotspots.length, 30)
    previews++
    return globalThis.Response.json({})
  })
  await import('../apply-reventon.mjs')
  assert.equal(previews, 1)
})
