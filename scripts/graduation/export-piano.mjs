// Texture-free, local Blender inspection copy. The GLB provides the geometric
// rest shapes, while the adjacent JSON is a losslessly timed sample ledger.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { Document, NodeIO } from '@gltf-transform/core'
import { Color, Quaternion, Vector3 } from 'three'
import { loadTS } from './stroke-geometry.mjs'
import { loadPiano, archive, productFile } from './piano-geometry.mjs'
import { json, output, sha256 } from './evidence-files.mjs'

const { adapter, show, main, table, meshes, flat, p, parts, manifest } = await loadPiano()
const { finishes } = await loadTS('pianoMechanism/solid')
const { chainStart, chainEnd } = await loadTS('pianoCandidate')
const audit = await json(archive + '/audit.json')
const dst = output + '/piano/grand-action'
const doc = new Document(),
  buf = doc.createBuffer(),
  scene = doc.createScene('Trees X')
const attribute = (type, data) => doc.createAccessor().setType(type).setArray(data).setBuffer(buf)
const slots = new Map()
const names = Object.keys(finishes)
function finish(mesh, k) {
  const o = mesh.material
  const key = k === undefined ? 'source-' + o.name : names[k]
  if (!slots.has(key)) {
    const [colour, rough, metal] =
      k === undefined ? [o.color, o.roughness, o.metalness] : finishes[key]
    const mat = doc
      .createMaterial(key)
      .setBaseColorFactor([...new Color(colour).toArray(), 1])
      .setRoughnessFactor(rough)
      .setMetallicFactor(metal)
    slots.set(key, mat)
  }
  return slots.get(key)
}
let triangles = 0
function shape(m) {
  const out = doc.createMesh(m.name),
    g = m.geometry
  const {
    index,
    attributes: { position, normal, uv },
  } = g
  const v = attribute('VEC3', position.array),
    n = attribute('VEC3', normal.array)
  const groups = new Map()
  for (let i = 0; i < (index?.count ?? position.count); i += 3) {
    const j = index?.getX(i) ?? i
    const finishSlot = m.material.vertexColors ? Math.floor(uv.getX(j) * names.length) : undefined
    if (!groups.has(finishSlot)) groups.set(finishSlot, [])
    groups.get(finishSlot).push(j, index?.getX(i + 1) ?? i + 1, index?.getX(i + 2) ?? i + 2)
    triangles++
  }
  for (const [k, indices] of groups) {
    const primitive = doc
      .createPrimitive()
      .setMaterial(finish(m, k))
      .setAttribute('POSITION', v)
      .setAttribute('NORMAL', n)
      .setIndices(attribute('SCALAR', new Uint32Array(indices)))
    out.addPrimitive(primitive)
  }
  return out
}
const tracks = []
function add(parent, object, extras = {}, mesh) {
  const node = doc.createNode(object.name).setExtras(extras)
  if (mesh) node.setMesh(mesh)
  parent.addChild(node)
  if (object === main || object === table || object.parent !== table)
    tracks.push({ name: object.name, object, keys: [] })
  else node.setMatrix(object.matrix.toArray())
  return node
}
const study = add(scene, main),
  board = add(scene, table)
for (const [i, part] of parts.entries()) {
  const h = p.hotspots[i],
    node = main.children[i]
  assert.equal(node.name, h.node)
  const body = add(study, node, {
    label: h.name,
    description: h.description,
    source_record: part.id,
    assembly: h.group,
  })
  for (const [j, m] of meshes[i].entries()) {
    const model = shape(m)
    const label = { address: h.node, label: h.name }
    add(body, m, label, model)
    add(board, flat[i][j], label, model)
  }
}
assert.equal(triangles, audit.triangles)
const hz = 24,
  step = hz * 3,
  frames = 14 * step + 1
const v = new Vector3(),
  q = new Quaternion(),
  scale = new Vector3()
const fix = (n) => +n.toFixed(9)
for (let i = 0; i < frames; i++) {
  const t = Math.min(i, frames - 1 - i) / step
  show(t)
  for (const { object, keys } of tracks) {
    const matrix = object.matrix
    if (object === main || object === table) {
      v.setFromMatrixPosition(matrix)
      q.identity()
      scale.setScalar(matrix.elements[0])
    } else matrix.decompose(v, q, scale)
    const value = [...v.toArray(), ...q.toArray(), ...scale.toArray()].map(fix)
    const last = keys.at(-1)
    if (last && last.value.every((n, k) => n === value[k])) last.until = i + 1
    else keys.push({ frame: i + 1, until: i + 1, value })
  }
}
adapter.dispose()
await mkdir(output + '/piano', { recursive: true })
await new NodeIO().write(dst + '.glb', doc)
const markers = p.guide.slice(0, 8).map(({ title }, i) => [1 + i * step, title])
for (const [u, label] of [
  [0, '键面开始下沉'],
  [0.35, '顶杆脱进'],
  [0.6, '托木承接'],
  [0.787, '复奏回托'],
  [1, '按键回位'],
])
  markers.push([1 + Math.round((chainStart + u * (chainEnd - chainStart)) * step), label])
markers.push([frames, '整机复原'])
const result = {
  source: manifest.files[0].sha256,
  configuration: await sha256(productFile),
  geometrySHA: await sha256(dst + '.glb'),
  triangles,
  meshCount: audit.meshCount,
  entries: parts.length,
  frames,
  hz,
  markers,
  tracks: tracks.map(({ name, keys }) => ({ name, keys })),
}
await writeFile(dst + '.json', JSON.stringify(result) + '\n')
console.log({
  frames,
  triangles,
  entries: parts.length,
  tracks: tracks.length,
  hash: result.geometrySHA,
})
