// Local, untextured and deliberately separate from the runtime GLB. This
// uses the same fitted geometries and transforms as the intersection audit.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { Document, NodeIO } from '@gltf-transform/core'
import { Vector3, Matrix3, Quaternion, Color } from 'three'
import { fittedCar, colliders, partKey } from './car-geometry.mjs'
import { output, sha256 } from './evidence-files.mjs'

const car = await fittedCar('v2')
const { items, pose, dispose } = colliders(car)
const { pres, assemblyLayers } = car
const base = output + '/reventon/fitted-study'
const file = base + '.glb'
const doc = new Document()
const scene = doc.createScene('Trees X')
const buffer = doc.createBuffer()
function attribute(type, array) {
  return doc.createAccessor().setType(type).setArray(array).setBuffer(buffer)
}

// Local origins are the individual part centres. Packing avoids writing
// unrelated shared vertices back into a cut panel or a bolt.
function copy(mesh, center, material, id) {
  const geometry = mesh.geometry
  const positions = geometry.getAttribute('position'),
    normals = geometry.getAttribute('normal')
  const normalMatrix = new Matrix3().getNormalMatrix(mesh.matrixWorld)
  const ids = new Map(),
    indices = [],
    p = [],
    n = []
  const v = new Vector3()
  for (const index of geometry.index.array) {
    if (!ids.has(index)) {
      ids.set(index, ids.size)
      v.fromBufferAttribute(positions, index).applyMatrix4(mesh.matrixWorld).sub(center)
      p.push(v.x, v.y, v.z)
      if (normals) {
        v.fromBufferAttribute(normals, index).applyNormalMatrix(normalMatrix)
        n.push(v.x, v.y, v.z)
      }
    }
    indices.push(ids.get(index))
  }
  if (mesh.matrixWorld.determinant() < 0) {
    for (let i = 0; i < indices.length; i += 3)
      [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]]
  }
  const prim = doc
    .createPrimitive()
    .setAttribute('POSITION', attribute('VEC3', new Float32Array(p)))
    .setIndices(attribute('SCALAR', new Uint32Array(indices)))
    .setMaterial(material)
  if (normals) prim.setAttribute('NORMAL', attribute('VEC3', new Float32Array(n)))
  const m = doc.createMesh(mesh.name).addPrimitive(prim)
  return doc
    .createNode(id + ' ' + mesh.name)
    .setMesh(m)
    .setExtras({ source_mesh: mesh.name, source_material: mesh.material.name })
}

const poses = []
for (let i = 0; i <= 100; i++) poses.push([0, i / 100])
for (let i = 99; i >= 0; i--) poses.push([0, i / 100])
for (let i = 1; i <= 100; i++) poses.push([i / 100, 0])
for (let i = 99; i >= 0; i--) poses.push([i / 100, 0])
const layers = [],
  owners = [],
  tracks = []
let meshes = 0
for (const [i, h] of pres.hotspots.entries()) {
  const key = partKey(h.node),
    prefix = String(i + 1).padStart(2, '0')
  const title = prefix + ' ' + h.name
  const assembly = doc.createNode(title).setExtras({ entry: h.id, description: h.description })
  scene.addChild(assembly)
  owners.push(title)
  const children = assemblyLayers(h.node)
  for (const [j, l] of (children.length ? children : [null]).entries()) {
    const label = l ? key + '/' + l.id : key
    const item = items.find((it) => it.label === label)
    const name = prefix + '.' + (j + 1) + ' ' + (l?.name ?? h.name)
    assert.ok(item && Buffer.byteLength(name, 'utf8') < 64, name)
    const center = item.box.getCenter(new Vector3())
    const node = doc
      .createNode(name)
      .setTranslation(center.toArray())
      .setExtras({
        entry: h.id,
        layer: l?.id ?? 'whole',
        description: l?.description ?? h.description,
      })
    assembly.addChild(node)
    const color = new Color().setHSL((i * 0.619 + j * 0.113) % 1, 0.315, 0.51)
    const mat = doc
      .createMaterial(label)
      .setBaseColorFactor([...color.toArray(), 1])
      .setRoughnessFactor(0.47)
    for (const mesh of item.meshes) node.addChild(copy(mesh, center, mat, ++meshes))
    const samples = []
    layers.push({ label, name, samples })
    tracks.push({ item, center, samples })
  }
}
const v = new Vector3(),
  q = new Quaternion()
for (const [layout, lift] of poses) {
  pose(layout, lift)
  for (const { item, center, samples } of tracks) {
    v.copy(center).applyMatrix4(item.matrix)
    q.setFromRotationMatrix(item.matrix).normalize()
    samples.push([...v.toArray(), ...q.toArray()].map((value) => +value.toFixed(8)))
  }
}
dispose()
car.dispose()
assert.equal(layers.length, 101)
assert.equal(meshes, 365)
assert.equal(poses.length, 401)
await mkdir(output + '/reventon', { recursive: true })
await new NodeIO().write(file, doc)
const result = { ...car.info, geometrySHA: await sha256(file), meshes, poses, owners, layers }
await writeFile(base + '.json', JSON.stringify(result) + '\n')
console.log({
  file,
  meshes,
  layers: layers.length,
  frames: poses.length,
  sha256: result.geometrySHA,
})
