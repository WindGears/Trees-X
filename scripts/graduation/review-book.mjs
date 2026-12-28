import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, relative, resolve, sep } from 'node:path'
import { URL } from 'node:url'
import { csv, sha256 } from './evidence-files.mjs'

// Build a file:// report without a server, external scripts or a duplicate of
// the licensed imagery. Only the selected view is loaded by the browser.
export async function reviewBook(destination, book) {
  const out = dirname(destination)
  const archive = resolve('artifacts/graduation') + sep
  const inputs = []
  const hashes = new Map()
  function local(path) {
    assert.ok(resolve(path).startsWith(archive), path)
    return relative(out, path).split(sep).join('/')
  }
  const md = await readFile('docs/graduation/references.md', 'utf8')
  const refs = {}
  for (const line of md.split('\n')) {
    const code = /^\|\s*([TPC]\d+)\s*\|/.exec(line)?.[1]
    if (code)
      refs[code] = Array.from(
        line.matchAll(/\[([^\]]+)\]\((https:\/\/[^)]+)\)/g),
        ([, label, url]) => [label, url],
      )
  }
  assert.ok(book.items.length && book.channels.length)
  const ids = new Set()
  for (const row of book.items) {
    assert.match(row.id, /^[\w-]+$/)
    assert.ok(!ids.has(row.id), row.id)
    ids.add(row.id)
    assert.ok(row.group && row.name && row.text && row.note && row.bindings && row.facts, row.id)
    for (const code of row.refs) assert.ok(refs[code]?.length, code)
    assert.equal(row.images.length, book.channels.length)
    for (const [i, path] of row.images.entries()) {
      const file = local(path)
      if (!hashes.has(path)) hashes.set(path, await sha256(path))
      inputs.push([row.id, row.name, book.channels[i], file, hashes.get(path)])
    }
  }
  const output = {
    ...book,
    references: refs,
    items: book.items.map((row) => ({ ...row, images: row.images.map(local) })),
    links: book.links.map(([label, path]) => [label, local(path)]),
  }
  const template = await readFile(new URL('./review-book.html', import.meta.url), 'utf8')
  assert.equal(template.split('__BOOK_DATA__').length, 2)
  const json = JSON.stringify(output).replaceAll('<', '\\u003c')
  await mkdir(out, { recursive: true })
  await csv(out + '/images.csv', [['编号', '组件', '图像来源', '路径', 'SHA-256'], ...inputs])
  await writeFile(
    destination,
    template.replace('__BOOK_DATA__', () => json),
  )
  console.log({ destination, entries: ids.size, images: hashes.size })
}
