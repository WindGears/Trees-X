import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { BufferAttribute, BufferGeometry } from 'three'
import { runnerImport } from 'vite'
const {
  module: { formShellGeometry, shapedSurfaces, shellEdition },
} = await runnerImport(resolve('src/lib/workbench/typewriterShell.ts'), {
  configFile: false,
  envDir: false,
})
const output = resolve('artifacts/graduation/models/typewriter')
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex')
const versions = {
  v1: 'b61293acf1eb49f2d7cbcba0ae59214346130b8df0c32685cf954502f37ff0f4',
  v2: '59006664cde2f0beae5ac9508391e3bfbfe9c4cf389eaec6ae67783fc40cded4',
  'paint-study': 'fe3785c38247622baad6ed7288323ac076f91a331f1b2ea5e0748ed7d7167943',
}
function decode(bytes) {
  assert.equal(bytes.readUInt32LE(0), 0x46546c67)
  assert.equal(bytes.readUInt32LE(4), 2)
  assert.equal(bytes.readUInt32LE(8), bytes.length)
  const size = bytes.readUInt32LE(12)
  const doc = JSON.parse(bytes.subarray(20, 20 + size))
  const bin = bytes.subarray(28 + size)
  function attribute(id) {
    const a = doc.accessors[id],
      v = doc.bufferViews[a.bufferView]
    const components = { VEC3: 3, VEC4: 4, SCALAR: 1 }[a.type]
    const Type = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[a.componentType]
    assert.ok(components && Type)
    if (v.byteStride) assert.equal(v.byteStride, components * Type.BYTES_PER_ELEMENT)
    const start = bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0)
    return new BufferAttribute(new Type(bin.buffer, start, a.count * components), components)
  }
  function encode() {
    const json = Buffer.from(JSON.stringify(doc))
    const n = Math.ceil(json.length / 4) * 4
    const header = Buffer.alloc(20 + n, 0x20)
    bytes.copy(header, 0, 0, 20)
    header.writeUInt32LE(28 + n + bin.length, 8)
    header.writeUInt32LE(n, 12)
    json.copy(header, 20)
    return Buffer.concat([header, bytes.subarray(20 + size)])
  }
  return { doc, bin, attribute, encode }
}
async function derive(version, expected) {
  const src = resolve('public/models/bundles/kimi-typewriter', version)
  const dir = resolve(output, version)
  const bytes = await readFile(resolve(src, 'model.glb'))
  assert.equal(sha(bytes), expected)
  const rig = await readFile(resolve(src, 'rig.json'))
  assert.equal(JSON.parse(rig).parts.length, 572)
  const { doc, bin, attribute, encode } = decode(bytes)
  const original = Buffer.from(bin)
  const modified = []
  const surfaces = []
  const meshNodes = doc.nodes.filter((n) => n.mesh !== undefined)
  assert.equal(meshNodes.length, 2257)
  for (const [name, faces] of Object.entries(shapedSurfaces)) {
    const node = meshNodes.find((n) => n.name === name)
    assert.equal(meshNodes.filter((n) => n.mesh === node.mesh).length, 1)
    const prim = doc.meshes[node.mesh].primitives[0]
    const input = new BufferGeometry().setIndex(attribute(prim.indices))
    for (const key of ['POSITION', 'NORMAL', 'TANGENT']) {
      if (prim.attributes[key] !== undefined)
        input.setAttribute(key.toLowerCase(), attribute(prim.attributes[key]))
    }
    const { geometry, changed, maxOffset, minimumVolume } = formShellGeometry(name, input)
    assert.equal(geometry.index.count, faces * 3)
    for (const [key, attr] of Object.entries(input.attributes)) {
      const result = geometry.getAttribute(key)
      const access = doc.accessors[prim.attributes[key.toUpperCase()]]
      if (key === 'position') {
        access.min = geometry.boundingBox.min.toArray()
        access.max = geometry.boundingBox.max.toArray()
      } else if (access.min || access.max) {
        delete access.min
        delete access.max
      }
      const start = attr.array.byteOffset - bin.byteOffset
      modified.push([start, start + attr.array.byteLength])
      attr.array.set(result.array)
    }
    surfaces.push({
      name,
      material: doc.materials[prim.material].name,
      vertices: input.attributes.position.count,
      faces,
      changed,
      maxOffset,
      minimumVolume,
      bounds: [geometry.boundingBox.min.toArray(), geometry.boundingBox.max.toArray()],
    })
    geometry.dispose()
    input.dispose()
  }
  assert.equal(
    meshNodes.reduce((n, node) => {
      const prim = doc.meshes[node.mesh].primitives[0]
      return n + doc.accessors[prim.indices ?? prim.attributes.POSITION].count / 3
    }, 0),
    1257132,
  )
  const assembled = encode()
  const { doc: out, bin: payload } = decode(assembled)
  // Protect every other byte, including embedded images, UVs, indices and keyframes.
  let cursor = 0
  for (const [start, end] of modified.sort((a, b) => a[0] - b[0])) {
    assert.ok(start >= cursor && end <= payload.length)
    assert.ok(original.subarray(cursor, start).equals(payload.subarray(cursor, start)))
    cursor = end
  }
  assert.ok(original.subarray(cursor).equals(payload.subarray(cursor)))
  assert.deepEqual(out.materials, doc.materials)
  assert.deepEqual(out.nodes, doc.nodes)
  await mkdir(dir, { recursive: true })
  const images = []
  for (const { uri } of doc.images) {
    if (!uri) continue
    assert.match(uri, /^textures\/[a-zA-Z0-9_.-]+\.png$/)
    await mkdir(resolve(dir, 'textures'), { recursive: true })
    await copyFile(resolve(src, uri), resolve(dir, uri))
    images.push({ uri, sha256: sha(await readFile(resolve(dir, uri))) })
  }
  await writeFile(resolve(dir, 'model.glb'), assembled)
  await writeFile(resolve(dir, 'rig.json'), rig)
  const record = {
    version,
    edition: shellEdition,
    source: expected,
    derivative: sha(assembled),
    rig: sha(rig),
    images,
    surfaces,
  }
  await writeFile(resolve(dir, 'formation.json'), JSON.stringify(record, null, 2) + '\n')
  console.log(
    version,
    shellEdition,
    record.derivative,
    surfaces.reduce((s, row) => s + row.changed, 0),
    'modified vertices',
  )
}
for (const [key, hash] of Object.entries(versions)) await derive(key, hash)
