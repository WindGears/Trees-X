// A local, texture-free study of the active adapter, not another runtime GLB.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { Document, NodeIO } from '@gltf-transform/core'
import { Matrix3, Matrix4, Vector3 } from 'three'
import { loadTS } from './stroke-geometry.mjs'
import { loadAssembly } from './action-geometry.mjs'
import { readProduct, output, sha256 } from './evidence-files.mjs'

const base = output + '/typewriter/front-strike-2'
const file = base + '.glb'
const doc = new Document(),
  buffer = doc.createBuffer(),
  scene = doc.createScene('Trees X')
const paint = new Map()
const source = await loadAssembly()
const { assembleTypewriter } = await loadTS('typewriterMechanism/index')
const p = await readProduct('typewriter-kimi-v1')
const rig = assembleTypewriter(source.parts, source.nodes, p)
const colors = {
  steel: [0.46, 0.53, 0.58],
  goldChrome: [0.8, 0.57, 0.235],
  chrome: [0.57, 0.67, 0.72],
  enamel: [0.061, 0.189, 0.171],
  brass: [0.735, 0.421, 0.117],
  rubber: [0.06, 0.076, 0.089],
  ribbon: [0.014, 0.022, 0.045],
  red: [0.49, 0.055, 0.034],
  keys: [0.114, 0.146, 0.165],
}
function material(name) {
  if (!paint.has(name)) {
    const rgb =
      colors[name] ?? (name.startsWith('decal') ? [0.84, 0.75, 0.56] : [0.175, 0.204, 0.237])
    const mat = doc
      .createMaterial(name)
      .setBaseColorFactor([...rgb, 1])
      .setRoughnessFactor(0.49)
      .setDoubleSided(true)
    paint.set(name, mat)
  }
  return paint.get(name)
}
const attribute = (kind, data) =>
  doc.createAccessor().setType(kind).setArray(data).setBuffer(buffer)
let triangles = 0
const point = new Vector3(),
  identity = new Matrix4()
function primitive(surface, transform) {
  const {
    index,
    attributes: { position, normal },
  } = surface.geometry
  const coords = new Float32Array(position.count * 3),
    normals = new Float32Array(coords.length)
  const n = new Matrix3().getNormalMatrix(transform)
  for (let i = 0; i < position.count; i++) {
    point
      .fromBufferAttribute(position, i)
      .applyMatrix4(transform)
      .toArray(coords, i * 3)
    if (normal)
      point
        .fromBufferAttribute(normal, i)
        .applyNormalMatrix(n)
        .toArray(normals, i * 3)
  }
  const prim = doc
    .createPrimitive()
    .setMaterial(material(surface.material.name))
    .setAttribute('POSITION', attribute('VEC3', coords))
  if (normal) prim.setAttribute('NORMAL', attribute('VEC3', normals))
  if (index) prim.setIndices(attribute('SCALAR', Uint32Array.from(index.array)))
  triangles += (index?.count ?? position.count) / 3
  return prim
}
const tracks = []
function append(name, object, mesh, parent, extras = {}) {
  const out = doc.createNode(name).setMesh(mesh).setExtras(extras)
  out
    .setTranslation(object.position.toArray())
    .setRotation(object.quaternion.toArray())
    .setScale(object.scale.toArray())
  parent.addChild(out)
  tracks.push({ name, object, keys: [] })
  return out
}
rig.apply({})
source.root.updateMatrixWorld(true)
for (const part of source.parts) {
  const original = source.nodes.get(part.node)
  const h = p.hotspots[part.id]
  assert.equal(h.node, original.name)
  const m = doc.createMesh(part.node)
  const owner = append(part.node, original, m, scene, {
    label: h.name,
    description: h.description,
    source_record: part.code,
  })
  for (const [j, s] of original.children.entries()) {
    if (s.userData.movingSurface) {
      const child = doc.createMesh(s.name).addPrimitive(primitive(s, identity))
      append(part.node + '-local-' + j, s, child, owner)
    } else m.addPrimitive(primitive(s, s.matrix))
  }
  assert.ok(m.listPrimitives().length)
}

// Frames 1–101 show a type stroke and a feed, 102–141 a space,
// 142–201 a line return. The remaining 200 frames separate and reassemble.
function sample(i) {
  const f = (from, to) => Math.min(1, Math.max(0, (i - from) / (to - from)))
  const letter = f(80, 100),
    space = f(126, 140),
    line = f(163, 200)
  const rest = 1 - f(185, 200)
  return {
    'press-key': f(0, 40) - f(40, 80),
    __strike_ribbon: letter,
    '__strike_node_part-114': f(100, 113) - f(113, 126),
    __strike_teeth: letter + space,
    __strike_return: f(140, 163) * rest,
    __strike_lines: line,
    __strike_columns: (letter + space) * (1 - line),
    'explore-layout': f(200, 300) - f(300, 400),
  }
}
const lift = []
const round = (n) => +n.toFixed(8)
const still = (a, b) => a.every((v, i) => v === b[i])
for (let i = 0; i <= 400; i++) {
  const pose = sample(i)
  rig.apply(pose)
  const h = source.nodes.get('part-112').children.find((m) => m.userData.flexibleLead)
  lift.push(round(Math.abs(h.matrix.elements[1]) / 0.19))
  for (const { object, keys } of tracks) {
    const state = [
      ...object.position.toArray(),
      ...object.quaternion.toArray(),
      ...object.scale.toArray(),
    ].map(round)
    const last = keys.at(-1)
    if (last && still(last.value, state)) last.until = i + 1
    else keys.push({ frame: i + 1, until: i + 1, value: state })
  }
}
rig.dispose()
source.dispose()
await mkdir(output + '/typewriter', { recursive: true })
await new NodeIO().write(file, doc)
const report = {
  edition: rig.edition,
  hash: await sha256('public/models/bundles/kimi-typewriter/v1/model.glb'),
  geometrySHA: await sha256(file),
  triangles,
  frames: lift.length,
  lift,
  tracks: tracks.map(({ name, keys }) => ({ name, keys })),
}
await writeFile(base + '.json', JSON.stringify(report) + '\n')
console.log({
  file,
  meshes: tracks.length,
  triangles,
  frames: lift.length,
  hash: report.geometrySHA,
})
