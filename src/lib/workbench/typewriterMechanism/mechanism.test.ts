import { readFileSync } from 'node:fs'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Mesh, Vector3, Raycaster, InstancedMesh, type BufferGeometry } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { parseProduct } from '../api'
import { bindTypewriter } from '../typewriterAdapter'
import { advanceColumn } from './index'
import { space, returnChannel } from './channels'
import { printPoint, radius } from './action'

const dir = 'public/models/bundles/kimi-typewriter/v1/'
const read = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8'))
async function fixture() {
  // Preserve the real GLB hierarchy, transforms, indexed geometry and
  // materials. A headless unit test does not need to decode image files.
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  const doc = await io.read(dir + 'model.glb')
  for (const texture of doc.getRoot().listTextures()) texture.dispose()
  const model = (await new GLTFLoader().parseAsync((await io.writeBinary(doc)).slice().buffer, ''))
    .scene
  const product = parseProduct(
    read('server/src/main/resources/presentations/typewriter-kimi-v1.json'),
  )
  const { source } = product.presentation
  if (source.kind !== 'glb') throw Error('missing assembly')
  const node = (id: number) => model.getObjectByName('part-' + String(id).padStart(3, '0'))!
  const original = node(0).children.slice()
  const release = vi.fn()
  const adapter = bindTypewriter(product, source, model, read(dir + 'rig.json'), release)
  return { model, node, original, adapter, release, product }
}

describe('front-strike edition', () => {
  it('binds the real assembly, picks the curved pivot instead of empty space, and restores its owner', async () => {
    const { model, node, adapter, original, release, product } = await fixture()
    const derived = new Set<BufferGeometry>()
    const deleted = vi.fn()
    try {
      expect(adapter.root.userData.sourceTriangles).toBe(1257132)
      expect(adapter.root.userData.triangles).toBeLessThanOrEqual(1257132)
      expect(adapter.root.userData.mechanism.strokes).toBe(44)
      adapter.root.updateMatrixWorld(true)
      const cap = node(70),
        bar = node(23),
        roller = node(104),
        ribbon = node(112),
        fork = node(113)
      const start = [cap, bar, roller, ribbon, fork].map((n) => n.position.clone())
      adapter.pose['press-key'] = 1
      adapter.apply()
      expect(cap.position.y).toBeCloseTo(start[0]!.y - 0.18, 7)
      expect(
        new Vector3(0, 0.154, radius)
          .applyQuaternion(bar.quaternion)
          .add(bar.position)
          .distanceTo(printPoint),
      ).toBeLessThan(1e-7)
      expect(ribbon.position.y).toBeCloseTo(start[3]!.y + 0.19, 8)
      expect(fork.position.y).toBeCloseTo(start[4]!.y + 0.19, 8)
      expect(roller.position.x).toBe(0)
      adapter.pose['press-key'] = 0
      adapter.apply()
      for (const [i, n] of [cap, bar, roller, ribbon, fork].entries())
        expect(n.position.equals(start[i]!)).toBe(true)
      const curve = product.presentation.hotspots.filter((h) => h.node === 'part-514')
      const pin = node(514)
      function hit(y: number) {
        const start = pin.localToWorld(new Vector3(0, y, 1))
        const ray = new Raycaster(start, new Vector3(0, 0, -1))
        return adapter.pickHotspot?.(ray, curve)
      }
      expect(hit(-radius)).toEqual(curve[0])
      expect(hit(-1)).toBeUndefined()
      const anchor: [number, number, number] = [0.02, 0.16, 0.91]
      expect(adapter.point(bar.name, new Vector3(), anchor)).toEqual(
        bar.localToWorld(new Vector3(...anchor)),
      )
      const plane = node(104).position.x
      adapter.pose.__strike_columns = 5
      adapter.apply()
      expect(node(104).position.x).toBeCloseTo(plane - 0.425)
      adapter.pose['explore-layout'] = 0.6
      adapter.apply()
      expect(node(104).position.x).toBe(plane)
      expect(adapter.escapement?.(adapter.pose, space)).toBeUndefined()
      adapter.pose['explore-layout'] = 1
      adapter.apply()
      const flat = bar.quaternion.clone()
      adapter.pose['press-key'] = 1
      adapter.apply()
      expect(bar.quaternion.equals(flat)).toBe(true)
      model.traverse((n) => {
        if (n instanceof Mesh && n.name.includes('-action-')) derived.add(n.geometry)
        if (n instanceof InstancedMesh && n.geometry.type === 'ExtrudeGeometry')
          derived.add(n.geometry)
      })
      expect(derived.size).toBeGreaterThan(0)
      for (const g of derived) {
        expect(g.hasAttribute('uv1')).toBe(true)
        g.addEventListener('dispose', deleted)
      }
    } finally {
      adapter.dispose()
      adapter.dispose()
    }
    expect(deleted).toHaveBeenCalledTimes(derived.size)
    expect(release).toHaveBeenCalledOnce()
    expect(node(0).children).toEqual(original)
    expect(model.getObjectByProperty('isInstancedMesh', true)).toBeUndefined()
  }, 20000)
  it('stops at both margins and differentiates tab, return, space, shift and backspace', () => {
    const tab = '__strike_node_part-068',
      back = '__strike_node_part-056'
    expect(advanceColumn(0, back, false)).toBe(0)
    expect(advanceColumn(5, back, false)).toBe(4)
    expect(advanceColumn(1, tab, false)).toBe(4)
    expect(advanceColumn(8, tab, false)).toBe(10)
    expect(advanceColumn(9, space, false)).toBe(10)
    expect(advanceColumn(10, '__strike_idx_8', true)).toBe(10)
    expect(advanceColumn(5, '__strike_node_part-082', false)).toBe(5)
    expect(advanceColumn(10, returnChannel, false)).toBe(0)
  })
})
