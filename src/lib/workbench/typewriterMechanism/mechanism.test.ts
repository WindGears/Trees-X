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
  it('drives the feed in both directions and releases the star wheel only on forward steps', async () => {
    const { adapter, node } = await fixture()
    try {
      const { pose } = adapter
      const initialX = Array.from({ length: 572 }, (_, i) => node(i).position.x)
      const advance = (command: string) => {
        const move = adapter.escapement?.(pose, command)
        if (!move) throw Error('missing feed command ' + command)
        pose[move.channel] = move.to
        pose.__strike_teeth = move.teeth!
        pose.__strike_ribbon = move.ribbonSteps!
        if (move.line !== undefined) pose.__strike_lines = move.line
        adapter.apply()
        return move
      }
      expect(advance('press-key')).toMatchObject({ to: 1, teeth: 1, ribbonSteps: 1 })
      expect(advance(space)).toMatchObject({ to: 2, teeth: 2, ribbonSteps: 1 })
      expect(advance('__strike_node_part-068')).toMatchObject({ to: 4, teeth: 4, ribbonSteps: 1 })
      for (const i of [95, 103, 104, 105, 106, 107, 108, 109, 502, 509])
        expect(node(i).position.x - initialX[i]!).toBeCloseTo(-0.34, 9)
      for (const i of [499, 500]) expect(node(i).position.x - initialX[i]!).toBeCloseTo(-0.17, 9)
      expect(node(503).rotation.z).toBeCloseTo(Math.PI / 2, 9)
      expect(node(507).rotation.z).toBeCloseTo(0.34 / 0.332, 9)
      expect(node(508).scale.x).toBeCloseTo(1.359 - 0.34, 9)
      const hold = node(505).quaternion.clone()
      expect(advance('__strike_node_part-056')).toMatchObject({ to: 3, teeth: 4, ribbonSteps: 1 })
      expect(advance(returnChannel)).toMatchObject({ to: 0, teeth: 4, ribbonSteps: 1, line: 1 })
      expect(node(505).quaternion.equals(hold)).toBe(true)
      expect(node(503).rotation.z).toBeCloseTo(0, 9)
      expect(node(104).rotation.x).toBeCloseTo(-Math.PI / 9, 9)
      expect(node(110).rotation.y).toBeCloseTo(0.054 / 0.65, 9)
      expect(node(111).rotation.y).toBeCloseTo(0.054 / 0.65, 9)
      for (let k = 0; k < 10; k++) advance(space)
      expect(advance('__strike_idx_0')).toMatchObject({ to: 10, teeth: 14, ribbonSteps: 2 })
      pose['explore-layout'] = 1
      adapter.apply()
      expect(node(110).rotation.y).toBeCloseTo(0, 9)
      expect(node(508).scale.x).toBeCloseTo(1.359, 9)
      pose['explore-layout'] = 0
      adapter.apply()
      expect(node(508).scale.x).toBeCloseTo(1.359 - 0.85, 9)
    } finally {
      adapter.dispose()
    }
  }, 20000)
  it('picks every shipped label from above the flat rig, including the centre holes and the two inserts', async () => {
    const { adapter, node, product, model } = await fixture()
    try {
      adapter.pose['explore-layout'] = 1
      adapter.apply()
      adapter.root.updateMatrixWorld(true)
      const hotspots = product.presentation.hotspots
      expect(hotspots.length).toBe(572)
      const down = new Vector3(0, -1, 0).transformDirection(model.matrixWorld)
      const ray = new Raycaster()
      const hits = new Set<string>()
      for (const h of hotspots) {
        const pos = node(Number(h.node.slice(5))).localToWorld(new Vector3().fromArray(h.anchor!))
        ray.set(pos.addScaledVector(down, -30), down)
        const hit = adapter.pickHotspot?.(ray, hotspots)
        expect(hit?.node, h.node).toBe(h.node)
        hits.add(hit!.node)
      }
      expect(hits.size).toBe(572)
      expect(adapter.root.userData.mechanism.references).toEqual([
        { count: 273, scale: 1 },
        { count: 69, scale: 0.45 },
      ])
    } finally {
      adapter.dispose()
    }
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
