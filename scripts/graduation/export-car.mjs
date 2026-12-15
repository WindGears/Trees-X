import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve, sep } from 'node:path'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { prune } from '@gltf-transform/functions'
import { BufferAttribute, BufferGeometry, Group, Mesh, MeshStandardMaterial } from 'three'
import { runnerImport } from 'vite'

// This file builds a local *study copy*. It never updates the GLB consumed by
// the registry, its sidecars, or a public URL. It uses the same code as Three.
const src = 'public/models/reventon/reventon.glb'
const out = 'artifacts/graduation/models/reventon'
async function hash(path) {
  const result = createHash('sha256')
  for await (const chunk of createReadStream(path)) result.update(chunk)
  return result.digest('hex')
}
const sourceSHA = await hash(src)
assert.equal(sourceSHA, '656630b71c3579bfe5a07dc9b2f6a31ecf945746273a1a9a509bfbd93df229b6')
const sourceDir = resolve('public/models/reventon')
const provenance = JSON.parse(await readFile(resolve(sourceDir, 'provenance.json'), 'utf8'))
for (const { file, sha256 } of provenance.resources) {
  assert.equal(resolve(sourceDir, file).startsWith(sourceDir + sep), true)
  assert.equal(await hash(resolve(sourceDir, file)), sha256, file)
}
const {
  module: { applyNeutralEdition },
} = await runnerImport(resolve('src/lib/reventon/neutralEdition.ts'), {
  configFile: false,
  envDir: false,
})
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
const doc = await io.read(src)
const root = doc.getRoot()
const scene = new Group()
const originals = []
const semantic = {
  POSITION: 'position',
  NORMAL: 'normal',
  TANGENT: 'tangent',
  TEXCOORD_0: 'uv',
  TEXCOORD_1: 'uv1',
  TEXCOORD_2: 'uv2',
}
function buffer(accessor) {
  return new BufferAttribute(
    accessor.getArray(),
    accessor.getElementSize(),
    accessor.getNormalized(),
  )
}
for (const node of root.listNodes()) {
  if (!node.getMesh()) continue
  const [prim] = node.getMesh().listPrimitives()
  const geom = new BufferGeometry().setIndex(buffer(prim.getIndices()))
  for (const key of prim.listSemantics()) {
    assert.ok(semantic[key], key)
    geom.setAttribute(semantic[key], buffer(prim.getAttribute(key)))
  }
  const material = new MeshStandardMaterial()
  const mesh = new Mesh(geom, material)
  mesh.name = node.getName()
  mesh.userData = node.getExtras()
  mesh.position.fromArray(node.getTranslation())
  mesh.scale.fromArray(node.getScale())
  mesh.quaternion.fromArray(node.getRotation())
  // The four tyre caps are transformed relative to sibling meshes.
  scene.add(mesh)
  originals.push({ node, prim, mesh, geom, material })
}
assert.equal(originals.length, 135)
const edition = applyNeutralEdition(scene)
const changes = []
const accessor = (attr, type) =>
  doc.createAccessor().setType(type).setArray(attr.array).setBuffer(root.listBuffers()[0])
for (const { node, prim, mesh, geom, material } of originals) {
  const record = {
    node: mesh.name,
    before: geom.index.count / 3,
    after: mesh.parent ? mesh.geometry.index.count / 3 : 0,
  }
  if (!mesh.parent) {
    changes.push({ ...record, edit: 'omit' })
    node.dispose()
    continue
  }
  if (mesh.geometry !== geom) {
    prim.setIndices(accessor(mesh.geometry.index, 'SCALAR'))
    for (const key of Object.keys(semantic)) {
      const attr = mesh.geometry.getAttribute(semantic[key])
      if (!attr) prim.setAttribute(key, null)
      else if (geom.getAttribute(semantic[key]) !== attr)
        prim.setAttribute(key, accessor(attr, 'VEC' + attr.itemSize))
    }
    changes.push({ ...record, edit: 'geometry' })
  }
  if (mesh.material !== material) {
    if (mesh.geometry === geom) {
      prim.setMaterial(prim.getMaterial().clone().setNormalTexture(null))
      changes.push({ ...record, edit: 'tyre-sidewall' })
    } else {
      const m = mesh.material
      prim.setMaterial(
        doc
          .createMaterial(m.name)
          .setBaseColorFactor([...m.color.toArray(), 1])
          .setMetallicFactor(m.metalness)
          .setRoughnessFactor(m.roughness),
      )
    }
  }
}
const { version, triangles } = edition
root.setExtras({
  ...root.getExtras(),
  edition: version,
  sourceSHA,
  usage: 'Local geometry study. No redistribution permission inferred.',
})
await doc.transform(prune({ keepAttributes: true, keepSolidTextures: true, keepExtras: false }))
await mkdir(out, { recursive: true })
const output = resolve(out, version + '.glb')
await io.write(output, doc)
const reread = (await io.read(output)).getRoot()
const geometry = reread.listMeshes()
const actual = geometry.reduce(
  (n, mesh) => n + mesh.listPrimitives()[0].getIndices().getCount() / 3,
  0,
)
assert.equal(geometry.length, 131)
assert.equal(actual, triangles)
assert.equal(actual, 1480792)
assert.equal(await hash(src), sourceSHA)
const report = {
  version,
  sourceSHA,
  derivativeSHA: await hash(output),
  triangles: actual,
  meshes: geometry.length,
  images: reread.listTextures().length,
  changes,
}
await writeFile(resolve(out, version + '.json'), JSON.stringify(report, null, 2) + '\n')
// Only the second file omits image data. This keeps inspection of the mesh
// feasible on machines unable to decode all source-resolution maps at once.
for (const texture of root.listTextures()) texture.dispose()
root.setExtras({ ...root.getExtras(), inspectionOnly: true })
await io.write(resolve(out, version + '-geometry.glb'), doc)
edition.dispose()
for (const { geom, material } of originals) {
  geom.dispose()
  material.dispose()
}
console.log(version, actual, report.derivativeSHA)
