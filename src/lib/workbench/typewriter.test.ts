import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  BoxGeometry,
  Group,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  Raycaster,
  Vector3,
} from 'three'
import { parseProduct } from './api'
import { bindTypewriterRig, parseTypewriterRig } from './typewriterRig'
import strokes from './typewriterStrokes.json'
import { instanceTypewriter } from './typewriterInstances'

const file = JSON.parse(
  readFileSync('public/models/bundles/kimi-typewriter/v1/rig.json', 'utf8'),
) as unknown
const parts = parseTypewriterRig(file)
const product = parseProduct(
  JSON.parse(
    readFileSync('server/src/main/resources/presentations/typewriter-kimi-v1.json', 'utf8'),
  ) as unknown,
)
function fixture() {
  const root = new Group(),
    nodes = new Map<string, Group>()
  for (const part of parts) {
    const node = new Group()
    node.name = part.node
    node.userData.partId = part.id
    node.position.fromArray(part.position)
    node.quaternion.fromArray(part.quaternion)
    root.add(node)
    nodes.set(part.node, node)
  }
  return { root, nodes, apply: bindTypewriterRig(parts, nodes, product.presentation) }
}
describe('owner-created typewriter migration', () => {
  it('preserves rest poses (< 1e-11), lifts keys upward cleanly, keeps carriage rods unified, and fits slab in flat layout', () => {
    const { nodes, apply } = fixture()
    apply({ 'explore-layout': 0 })
    for (const part of parts) {
      const node = nodes.get(part.node)!
      expect(node.position.distanceTo(new Vector3(...part.position))).toBeLessThan(1e-11)
      expect(1 - Math.abs(node.quaternion.dot(new Quaternion(...part.quaternion)))).toBeLessThan(
        1e-11,
      )
    }

    apply({ 'explore-layout': 0.6 })
    for (const part of parts) {
      const node = nodes.get(part.node)!
      if (part.group === 'keys') {
        expect(node.position.y).toBeGreaterThan(part.position[1])
      }
      if (part.id >= 495 && part.id <= 514) {
        expect(1 - Math.abs(node.quaternion.dot(new Quaternion(...part.quaternion)))).toBeLessThan(
          1e-11,
        )
      }
      if (part.group !== 'shell' && part.group !== 'carriage') {
        expect(Math.abs(node.position.x)).toBeLessThanOrEqual(7.5)
        expect(node.position.z).toBeGreaterThanOrEqual(-6.5)
        expect(node.position.z).toBeLessThanOrEqual(7.5)
      }
    }

    apply({ 'explore-layout': 1 })
    for (const part of parts) {
      const node = nodes.get(part.node)!
      expect(Math.abs(node.position.x)).toBeLessThanOrEqual(18.5)
      expect(Math.abs(node.position.z)).toBeLessThanOrEqual(10.5)
      expect(node.position.y).toBeGreaterThanOrEqual(-0.02)
    }
  })
  it('has deterministic reverse samples and no drift after 50 round trips', () => {
    const { nodes, apply } = fixture()
    const snapshot = () =>
      [...nodes.values()].map((node) => [node.position.toArray(), node.quaternion.toArray()])
    const forward = Array.from({ length: 101 }, (_, i) => {
      apply({ 'explore-layout': i / 100 })
      return snapshot()
    })
    for (let i = 100; i >= 0; i--) {
      apply({ 'explore-layout': i / 100 })
      expect(snapshot()).toEqual(forward[i])
    }
    for (let i = 0; i < 50; i++) {
      apply({ 'explore-layout': 1 })
      apply({ 'explore-layout': 0 })
    }
    expect(snapshot()).toEqual(forward[0])
    apply({ 'explore-layout': 0.35, 'press-key': 1 })
    const active = snapshot()
    apply({ 'explore-layout': 1, 'press-key': 0 })
    apply({ 'explore-layout': 0.35, 'press-key': 1 })
    expect(snapshot()).toEqual(active)
  })
  it('rejects unregistered programs, unsafe paths, wrong adapters and invalid strike bindings', () => {
    for (const mutate of [
      (p: typeof product) => {
        p.presentation.source = { kind: 'procedural', key: 'typewriter' }
      },
      (p: typeof product) => {
        p.presentation.actions[1]!.motion!.program = {
          type: 'typewriter-layout-v1',
          file: '../rig.json',
        }
      },
      (p: typeof product) => {
        p.presentation.actions[0]!.behavior = { type: 'typewriter-strike', index: 44 }
      },
    ]) {
      const bad = structuredClone(product)
      mutate(bad)
      expect(() => parseProduct(bad)).toThrow()
    }
    const p = structuredClone(product)
    p.presentation.actions[0]!.node = 'part-000'
    expect(() => bindTypewriterRig(parts, fixture().nodes, p.presentation)).toThrow('击发')
    expect(() =>
      parseTypewriterRig({ version: 1, type: 'typewriter-layout-v1', parts: [parts[0], parts[0]] }),
    ).toThrow('重复')
  })
  it('preserves per-part hit identity and leaves shared geometry to the loader', () => {
    const model = new Group(),
      geometry = new BoxGeometry(),
      material = new MeshStandardMaterial()
    const nodes = new Map<string, Group>()
    for (const p of parts.slice(0, 2)) {
      const node = new Group()
      node.name = p.node
      node.position.set(p.id, 0, 0)
      const surface = new Mesh(geometry, material)
      surface.position.set(0.5, 0, 0)
      node.add(surface)
      model.add(node)
      nodes.set(node.name, node)
    }
    let disposed = 0
    geometry.addEventListener('dispose', () => disposed++)
    const instances = instanceTypewriter(model, parts.slice(0, 2), nodes)
    instances.update()
    const mesh = model.children.find((node) => node instanceof InstancedMesh) as InstancedMesh
    expect(mesh.count).toBe(2)
    expect(mesh.geometry).toBe(geometry)
    expect(instances.nodeForHit(mesh, 1)).toBe(nodes.get(parts[1]!.node))
    instances.select(parts[1]!.node)
    expect(mesh.instanceColor).not.toBeNull()
    expect(instances.highlightEntries()).toHaveLength(1)

    const raycaster = new Raycaster(new Vector3(parts[1]!.id + 0.5, 0, 5), new Vector3(0, 0, -1))
    expect(instances.pickHotspot(raycaster, product.presentation.hotspots)?.node).toBe(
      parts[1]!.node,
    )
    instances.dispose()
    instances.dispose()
    expect(disposed).toBe(0)
    geometry.dispose()
    material.dispose()
    expect(disposed).toBe(1)
  })

  it('keeps single-surface parts as regular Meshes instead of wrapping them in InstancedMesh', () => {
    const model = new Group(),
      geometry = new BoxGeometry(),
      material = new MeshStandardMaterial(),
      part = parts[0]!,
      node = new Group()
    node.name = part.node
    node.position.set(1, 0, 0)
    const surface = new Mesh(geometry, material)
    surface.position.set(0.5, 0, 0)
    node.add(surface)
    model.add(node)
    const nodes = new Map<string, Group>([[part.node, node]])
    let disposed = 0
    geometry.addEventListener('dispose', () => disposed++)

    const instances = instanceTypewriter(model, [part], nodes)
    instances.update()
    expect(model.children.some((child) => child instanceof InstancedMesh)).toBe(false)
    expect(surface.parent).toBe(node)
    expect(instances.nodeForHit(surface)).toBe(node)
    instances.select(part.node)
    expect(instances.highlightEntries()).toHaveLength(1)

    const raycaster = new Raycaster(new Vector3(1.5, 0, 5), new Vector3(0, 0, -1))
    expect(instances.pickHotspot(raycaster, product.presentation.hotspots)?.node).toBe(part.node)
    instances.dispose()
    instances.dispose()
    expect(disposed).toBe(0)
    geometry.dispose()
    material.dispose()
    expect(disposed).toBe(1)
  })

  it('never assigns a screw to a strike, and leaves custom bundles untouched', () => {
    const { nodes, apply } = fixture()
    const custom = structuredClone(product.presentation)
    if (custom.source.kind !== 'glb') throw Error('Missing GLB')
    custom.source.bundle.sha256 = '0'.repeat(64)
    const applyCustom = bindTypewriterRig(parts, nodes, custom)
    for (const [index, screw, rod] of [
      [0, 115, 159],
      [5, 120, 164],
      [40, 155, 199],
    ] as const) {
      apply({})
      const fixed = nodes.get(parts[screw]!.node)!,
        link = nodes.get(parts[rod]!.node)!
      const a = fixed.quaternion.clone(),
        b = link.quaternion.clone()
      const pose = { [`__strike_idx_${index}`]: 1 }
      apply(pose)
      expect(fixed.quaternion.equals(a)).toBe(true)
      expect(link.quaternion.angleTo(b)).toBeGreaterThan(0.0001)
      applyCustom(pose)
      expect(link.quaternion.equals(b)).toBe(true)
    }
  })
  it('drives all 44 indexed strike chains and 7 control keys via __strike_* channels', () => {
    const { nodes, apply } = fixture()
    const baselineY = new Map(parts.map((part) => [part.node, nodes.get(part.node)!.position.y]))

    expect(strokes).toHaveLength(44)
    expect(new Set(strokes.map((r) => r.lever.id)).size).toBe(44)
    expect(strokes.map((r) => r.index)).toEqual(Array.from({ length: 44 }, (_, i) => i))
    for (const row of strokes) {
      const { index, key, bar, lever } = row
      const cap = nodes.get(parts[key]!.node)!
      expect(parts[key]!.index).toBe(index)
      const joints = [bar, lever].map((j) => {
        const info = parts[j.id]!
        return { node: nodes.get(info.node)!, info, j }
      })
      expect(joints.map((j) => j.info.group)).toEqual(['typebars', 'levers'])
      for (const layout of [0, 0.6, 1]) {
        apply({ 'explore-layout': layout })
        const rest = joints.map(({ j, node }) => ({
          angle: node.quaternion.clone(),
          pivot: new Vector3()
            .fromArray(j.pivot)
            .applyQuaternion(node.quaternion)
            .add(node.position),
        }))
        const y = cap.position.y
        apply({ 'explore-layout': layout, [`__strike_idx_${index}`]: 1 })
        expect(cap.position.y).toBeCloseTo(y - (layout === 1 ? 0 : 0.18), 10)
        joints.forEach(({ node, j }, idx) => {
          const pivot = new Vector3()
            .fromArray(j.pivot)
            .applyQuaternion(node.quaternion)
            .add(node.position)
          expect(pivot.distanceTo(rest[idx]!.pivot)).toBeLessThan(1e-9)
          const expected = layout === 1 ? 0 : Math.abs(layout === 0 ? j.radians : j.layered)
          expect(node.quaternion.angleTo(rest[idx]!.angle)).toBeCloseTo(expected, 6)
          if (layout !== 1) expect(expected).toBeGreaterThan(0)
        })
        apply({ 'explore-layout': layout })
        expect(cap.position.y).toBeCloseTo(y, 11)
        joints.forEach(({ node }, idx) =>
          expect(node.quaternion.equals(rest[idx]!.angle)).toBe(true),
        )
      }
    }

    const controlNodes = [
      'part-114',
      'part-056',
      'part-068',
      'part-069',
      'part-081',
      'part-082',
      'part-093',
    ]
    for (const nodeName of controlNodes) {
      apply({ [`__strike_node_${nodeName}`]: 1 })
      expect(nodes.get(nodeName)!.position.y).toBeCloseTo(baselineY.get(nodeName)! - 0.18, 11)
    }

    // Returning pose to empty restores rest pose deterministically.
    apply({})
    for (const part of parts) {
      expect(nodes.get(part.node)!.position.y).toBeCloseTo(baselineY.get(part.node)!, 11)
    }
  })
})
