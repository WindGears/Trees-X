import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { dirname, relative, resolve, sep } from 'node:path'

export const output = 'artifacts/graduation/models'
export const json = async (path) => JSON.parse(await readFile(path, 'utf8'))
export const readProduct = async (name) =>
  (await json('server/src/main/resources/presentations/' + name + '.json')).presentation

export async function sha256(path) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  return hash.digest('hex')
}

export async function csv(path, rows) {
  const width = rows[0].length
  const lines = rows.map((row) => {
    assert.equal(row.length, width)
    return row
      .map((value) => {
        const s = String(value ?? '')
        // Keep descriptions and identifiers as data when opened in spreadsheet software.
        const safe = typeof value === 'string' && /^\s*[=+@-]/.test(s) ? "'" + s : s
        return '"' + safe.replaceAll('"', '""') + '"'
      })
      .join(',')
  })
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, '\ufeff' + lines.join('\r\n') + '\r\n')
}

export async function record(path, role, scope, expected) {
  const info = await stat(path)
  assert.ok(info.isFile() && info.size > 0, path)
  if (expected?.bytes !== undefined) assert.equal(info.size, expected.bytes, path)
  const hash = await sha256(path)
  if (expected?.sha256) assert.equal(hash, expected.sha256, path)
  return {
    path: relative('.', path).split(sep).join('/'),
    role,
    scope,
    bytes: info.size,
    sha256: hash,
  }
}
export function inside(parent, file) {
  const candidate = resolve(parent, file)
  assert.ok(candidate.startsWith(resolve(parent) + sep), file)
  return candidate
}
