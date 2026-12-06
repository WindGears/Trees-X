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
  it('preserves source runtime poses outside the verified cover and spatial packing corrections', () => {
    const reference = JSON.parse(
      readFileSync('src/lib/workbench/__fixtures__/typewriter-source-poses.json', 'utf8'),
    ) as {
      samples: {
        progress: number
        parts: {
          id: number
          position: [number, number, number]
          quaternion: [number, number, number, number]
        }[]
      }[]
    }
    const { nodes, apply } = fixture()
    for (const sample of reference.samples) {
      apply({ 'explore-layout': sample.progress })
      for (const expected of sample.parts) {
        const node = nodes.get(parts.find((p) => p.id === expected.id)!.node)!
        // Broad parts use spatial packing routes after the layered endpoint.
        // Other semantic groups and every initial/flat source endpoint stay exact.
        const correctedCover =
            [95, 97].includes(expected.id) && sample.progress > 0 && sample.progress < 1,
          packing =
            [95, 96, 97, 103, 104, 105, 106, 107, 108, 109].includes(expected.id) &&
            sample.progress > 0.6 &&
            sample.progress < 1
        if (!correctedCover && !packing)
          expect(node.position.distanceTo(new Vector3(...expected.position))).toBeLessThan(1e-11)
        else if (!packing) {
          expect(node.position.x).toBeCloseTo(expected.position[0], 11)
          expect(node.position.y).toBeCloseTo(expected.position[1], 11)
        }
        if (!packing)
          expect(
            1 - Math.abs(node.quaternion.dot(new Quaternion(...expected.quaternion))),
          ).toBeLessThan(1e-11)
      }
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

  it('drives all 44 indexed strike chains and 7 control keys via __strike_* channels', () => {
    const { nodes, apply } = fixture()
    const baselineY = new Map(parts.map((part) => [part.node, nodes.get(part.node)!.position.y]))

    // Index 0 has key + typebar without lever; index 23 (KeyA) has key + lever + typebar.
    for (const index of [0, 5, 23, 40, 43]) {
      const key = parts.find((p) => p.group === 'keys' && p.index === index)!
      const typebar = parts.find((p) => p.group === 'typebars' && p.index === index)!
      const keyRestY = baselineY.get(key.node)!
      const barRestQuat = new Quaternion(...typebar.quaternion)

      apply({ [`__strike_idx_${index}`]: 1 })
      expect(nodes.get(key.node)!.position.y).toBeCloseTo(keyRestY - 0.18, 11)
      expect(nodes.get(typebar.node)!.quaternion.angleTo(barRestQuat)).toBeCloseTo(0.35, 6)

      // Typebar swing scales down to 0 when flattened (explore-layout = 1).
      apply({ 'explore-layout': 1, [`__strike_idx_${index}`]: 1 })
      const barFlatQuat = new Quaternion(...typebar.flatQuaternion)
      expect(nodes.get(typebar.node)!.quaternion.angleTo(barFlatQuat)).toBeLessThan(1e-6)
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
