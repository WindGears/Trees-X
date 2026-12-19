import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { BufferGeometry, Float32BufferAttribute, Vector3, Matrix4, Quaternion, Box3 } from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { runnerImport } from 'vite'
import { json, sha256 } from './evidence-files.mjs'

export const path = 'public/models/bundles/kimi-typewriter/v1/'
export const loadTS = async (name) =>
  (
    await runnerImport(resolve('src/lib/workbench/' + name + '.ts'), {
      configFile: false,
      envDir: false,
    })
  ).module
export async function geometryIndex() {
  const { formShellPoint, isShellSurface } = await loadTS('typewriterShell')
  assert.equal(
    await sha256(path + 'model.glb'),
    'b61293acf1eb49f2d7cbcba0ae59214346130b8df0c32685cf954502f37ff0f4',
  )
  assert.equal(
    await sha256(path + 'rig.json'),
    '047cddb65994640a25f4fad191131423b1ceafce6b4ab474aa906ac1d4576154',
  )
  const rig = await json(path + 'rig.json')
  const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(path + 'model.glb')
  const glb = new Map(
    doc
      .getRoot()
      .listNodes()
      .map((n) => [n.getName(), n]),
  )
  const unit = new Vector3(1, 1, 1),
    v = new Vector3()
  const items = rig.parts.map((part) => {
    const coords = [],
      node = glb.get(part.node)
    function add(child, parent) {
      const transform = parent.clone().multiply(new Matrix4().fromArray(child.getMatrix()))
      const name = child.getName()
      for (const prim of child.getMesh()?.listPrimitives() ?? []) {
        assert.equal(prim.getMode(), 4)
        const xyz = prim.getAttribute('POSITION').getArray(),
          idx = prim.getIndices()?.getArray()
        for (let i = 0; i < (idx?.length ?? xyz.length / 3); i++) {
          v.fromArray(xyz, (idx?.[i] ?? i) * 3)
          if (isShellSurface(name)) {
            formShellPoint(name, v.x, v.y, v.z, v)
            v.set(Math.fround(v.x), Math.fround(v.y), Math.fround(v.z))
          }
          v.applyMatrix4(transform)
          coords.push(v.x, v.y, v.z)
        }
      }
      for (const nested of child.listChildren()) add(nested, transform)
    }
    for (const child of node.listChildren()) add(child, new Matrix4())
    const geometry = new BufferGeometry().setAttribute(
      'position',
      new Float32BufferAttribute(coords, 3),
    )
    geometry.computeBoundingBox()
    geometry.boundsTree = new MeshBVH(geometry)
    const restP = new Vector3(...part.position),
      restQ = new Quaternion(...part.quaternion).normalize()
    const matrix = new Matrix4(),
      inverse = new Matrix4(),
      box = new Box3()
    const set = (pos = restP, q = restQ) => {
      matrix.compose(pos, q, unit)
      inverse.copy(matrix).invert()
      box.copy(geometry.boundingBox).applyMatrix4(matrix)
    }
    set()
    return { part, node, geometry, matrix, inverse, box, restP, restQ, set }
  })
  return { items, rig, dispose: () => items.forEach((x) => x.geometry.dispose()) }
}

const rel = new Matrix4()
export function hits(a, b) {
  return (
    a !== b &&
    a.box.intersectsBox(b.box) &&
    a.geometry.boundsTree.intersectsGeometry(b.geometry, rel.multiplyMatrices(a.inverse, b.matrix))
  )
}
