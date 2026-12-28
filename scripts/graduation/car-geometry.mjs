import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { loadTS } from './stroke-geometry.mjs'
import { readProduct, sha256 } from './evidence-files.mjs'

const packages = {
  v1: ['reventon', '656630b71c3579bfe5a07dc9b2f6a31ecf945746273a1a9a509bfbd93df229b6'],
  v2: ['reventon-runtime-v2', '89f4595315f3c4c7cf46a09b162559e9ac21cdfa1410c3978826f3517dcaa919'],
}
const { Box3, Vector3, Matrix4 } = T

// Two exact, verified exports, both with packed indexed primitives.
// Read geometry directly from the BIN chunk without decoding the paint maps.
async function loadSource(variant) {
  assert.ok(Object.hasOwn(packages, variant), 'expected v1 or v2')
  const [bundle, hash] = packages[variant]
  const path = 'public/models/' + bundle + '/reventon.glb'
  assert.equal(await sha256(path), hash)
  const file = await readFile(path)
  const len = file.readUInt32LE(12)
  const json = JSON.parse(file.toString('utf8', 20, 20 + len))
  const bin = 20 + len + 8
  const materials = json.materials.map(
    (m) => new T.MeshPhysicalMaterial({ name: m.name, userData: { ...m.extras } }),
  )
  const attr = (i) => {
    const a = json.accessors[i],
      v = json.bufferViews[a.bufferView],
      offset = bin + (v.byteOffset || 0) + (a.byteOffset || 0)
    const n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type]
    const Type = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }[
      a.componentType
    ]
    assert.ok(!v.byteStride || v.byteStride === n * Type.BYTES_PER_ELEMENT)
    return new T.BufferAttribute(
      new Type(file.buffer, file.byteOffset + offset, a.count * n),
      n,
      a.normalized,
    )
  }
  const objects = json.nodes.map((n) => {
    let node
    if (n.mesh !== undefined) {
      const mesh = json.meshes[n.mesh]
      assert.equal(mesh.primitives.length, 1)
      const p = mesh.primitives[0],
        g = new T.BufferGeometry()
      for (const [k, v] of Object.entries(p.attributes))
        g.setAttribute({ TEXCOORD_0: 'uv', TEXCOORD_1: 'uv1' }[k] || k.toLowerCase(), attr(v))
      g.setIndex(attr(p.indices))
      g.computeBoundingBox()
      node = new T.Mesh(g, materials[p.material])
    } else node = new T.Group()
    node.name = T.PropertyBinding.sanitizeNodeName(n.name)
    node.userData = { ...n.extras }
    if (n.matrix) node.applyMatrix4(new Matrix4().fromArray(n.matrix))
    else {
      node.position.fromArray(n.translation || [0, 0, 0])
      node.scale.fromArray(n.scale || [1, 1, 1])
      node.quaternion.fromArray(n.rotation || [0, 0, 0, 1]).normalize()
    }
    return node
  })
  for (const [i, n] of json.nodes.entries())
    for (const c of n.children || []) objects[i].add(objects[c])
  const model = new T.Group()
  const sceneJson = json.scenes[json.scene || 0]
  model.name = T.PropertyBinding.sanitizeNodeName(sceneJson.name ?? 'Scene')
  for (const id of sceneJson.nodes) model.add(objects[id])
  model.updateMatrixWorld(true)

  assert.equal(json.meshes.length, 135)
  const sourceObjects = objects.reduce((n, o) => n + (o.userData.source_object_count ?? 0), 0)
  const sourceTriangles = objects.reduce((n, o) => n + (o.geometry?.index?.count ?? 0) / 3, 0)
  assert.equal(sourceObjects, 2998)
  assert.equal(sourceTriangles, 1500363)
  return { model, info: { variant, hash, sourceObjects, sourceTriangles } }
}

export const partKey = (n) =>
  n
    .replace('ReventonPart__', '')
    .replace('Motion__', '')
    .replace('Reventon__Studio_Validation', 'body')

export async function fittedCar(variant) {
  const { model, info } = await loadSource(variant)
  const pres = await readProduct('reventon-workbench-v1')
  const {
    fitCarMechanisms,
    assemblyLayers,
    assemblyWindow,
    prepareReventonDisassembly,
    bindMotionPose,
    applyNeutralEdition,
  } = await loadTS('../../../scripts/graduation/car-runtime')
  const control = prepareReventonDisassembly(model, pres)
  const nodes = new Map()
  model.traverse((n) => nodes.set(n.name, n))
  const base = bindMotionPose(pres, nodes)
  const edition = applyNeutralEdition(model)
  const rebuilt = fitCarMechanisms(model)
  function apply(p = 0, d = 0) {
    const pose = { 'explore-parts': p, 'open-doors': d }
    control.apply(pose, () => base(pose))
    model.updateMatrixWorld(true)
  }
  apply()
  const byKey = new Map()

  assert.equal(edition.version, 'unbadged-v2')
  assert.equal(edition.triangles, 1478252)
  assert.equal(rebuilt.triangles, 1500353)
  assert.ok(rebuilt.triangles <= info.sourceTriangles)
  model.traverse((m) => {
    if (!m.isMesh) return
    assert.ok(m.geometry.index?.count > 0, m.name)
    const layers = assemblyLayers(m.parent.name)
    const matched = layers.filter((l) => l.matches.test(m.name))
    assert.equal(matched.length, layers.length ? 1 : 0, m.name)
    const key = partKey(m.parent.name) + (matched.length ? '/' + matched[0].id : '')
    if (!byKey.has(key)) byKey.set(key, [])
    byKey.get(key).push(m)
  })
  function dispose() {
    apply()
    rebuilt.dispose()
    edition.dispose()
    control.dispose()
    const released = new Set()
    model.traverse((m) => {
      for (const resource of [m.geometry, m.material])
        if (resource && !released.has(resource)) {
          released.add(resource)
          resource.dispose()
        }
    })
  }
  return {
    model,
    apply,
    dispose,
    byKey,
    pres,
    assemblyLayers,
    assemblyWindow,
    info: {
      ...info,
      edition: edition.version,
      neutralTriangles: edition.triangles,
      fittedTriangles: rebuilt.triangles,
    },
  }
}

// Build independent triangle soups in assembled model space. Three only
// changes each item's rigid transform during the scan. Guard this assumption
// even for the individual meshes grouped into a single selectable layer.
export function colliders({ byKey, apply }) {
  const point = new Vector3()
  function colliderGroups() {
    const groups = byKey
    const check = new Matrix4()
    const items = Array.from(groups, ([label, meshes], i) => {
      const L = meshes.reduce((n, m) => n + m.geometry.index.count, 0)
      const xyz = new Float32Array(L * 3)
      let p = 0
      const start = new Map()
      for (const mesh of meshes) {
        const g = mesh.geometry,
          idx = g.index.array,
          pos = g.getAttribute('position')

        start.set(mesh, mesh.matrixWorld.clone().invert())
        for (let j = 0; j < idx.length; j++) {
          point.fromBufferAttribute(pos, idx[j]).applyMatrix4(mesh.matrixWorld)
          xyz[p++] = point.x
          xyz[p++] = point.y
          xyz[p++] = point.z
        }
      }
      const geometry = new T.BufferGeometry().setAttribute(
        'position',
        new T.BufferAttribute(xyz, 3),
      )
      geometry.computeBoundingBox()
      const tree = (geometry.boundsTree = new MeshBVH(geometry, { indirect: true }))
      const matrix = new Matrix4(),
        inverse = new Matrix4(),
        box = new Box3()
      function update() {
        let first = true
        for (const mesh of meshes) {
          check.multiplyMatrices(mesh.matrixWorld, start.get(mesh))
          if (first) {
            first = false
            matrix.copy(check)
          } else if (!matrix.elements.every((v, j) => Math.abs(v - check.elements[j]) < 1e-7))
            throw Error('Nonrigid grouping ' + label + ' ' + mesh.name)
        }
        inverse.copy(matrix).invert()
        box.copy(geometry.boundingBox).applyMatrix4(matrix)
      }
      update()
      return { label, meshes, matrix, inverse, box, geometry, tree, update, i }
    })
    return items
  }
  const items = colliderGroups()
  function pose(p, d = 0) {
    apply(p, d)
    for (const it of items) it.update()
  }

  return {
    items,
    pose,
    dispose() {
      for (const item of items) item.geometry.dispose()
    },
  }
}
