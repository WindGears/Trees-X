import { existsSync, readFileSync } from 'node:fs'
import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PropertyBinding,
  Quaternion,
  Raycaster,
  RectAreaLight,
  Scene,
  Vector3,
} from 'three'
import type { WebGPURenderer } from 'three/webgpu'
import { describe, expect, it, vi } from 'vitest'
import { MeshBVH } from 'three-mesh-bvh'
import { bevelStudyGeometry } from './rendering/carShowroom/paintBevelStudy'
import { applyNeutralEdition } from '../reventon/neutralEdition'
import { assemblyLayers } from './reventonLayers'
import { reventonBindingInventory } from './reventonGeometryMap'
import { parseProduct } from './api'
import { followCarPart } from './carPartFocus'
import { bindReventon } from './reventonAdapter'
import { collectCarShadowGeometry } from './rendering/realtime/carShadow/geometry'
import { createDdgiProxyScene } from './rendering/realtime/ddgi/proxyScene'
import { reventonMotionEnvelope } from './rendering/realtime/productProfile'
import type { GlbSource } from './types'

interface GltfJson {
  scene?: number
  scenes: { name?: string; nodes: number[] }[]
  nodes: {
    name: string
    matrix?: number[]
    translation?: number[]
    rotation?: number[]
    scale?: number[]
    children?: number[]
    mesh?: number
    extras?: Record<string, unknown>
  }[]
  meshes: {
    primitives: {
      attributes: Record<string, number>
      indices?: number
      material?: number
    }[]
  }[]
  materials: {
    name?: string
    extras?: Record<string, unknown>
  }[]
  accessors: {
    bufferView: number
    byteOffset?: number
    componentType: number
    count: number
    type: string
  }[]
  bufferViews: {
    byteOffset?: number
    byteStride?: number
  }[]
}

function parseGlb(path: string) {
  const buf = readFileSync(path)
  let offset = 12
  let json: GltfJson | undefined
  let bin: Buffer | undefined
  while (offset < buf.length) {
    const chunkLen = buf.readUInt32LE(offset)
    const chunkType = buf.readUInt32LE(offset + 4)
    const data = buf.subarray(offset + 8, offset + 8 + chunkLen)
    if (chunkType === 0x4e4f534a) json = JSON.parse(data.toString('utf8')) as GltfJson
    else if (chunkType === 0x004e4942) bin = data
    offset += 8 + chunkLen
  }
  if (!json || !bin) throw new Error('Invalid GLB: ' + path)
  return { json, bin }
}

function readAccessor(json: GltfJson, bin: Buffer, index: number) {
  const acc = json.accessors[index]!
  const bv = json.bufferViews[acc.bufferView]!
  const byteOffset = (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0)
  const stride = bv.byteStride ?? 0
  const comps = ({ SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[acc.type] ?? 1) as number
  if (acc.componentType === 5126) {
    const out = new Float32Array(acc.count * comps)
    const step = stride || comps * 4
    for (let i = 0; i < acc.count; i++) {
      for (let c = 0; c < comps; c++) {
        out[i * comps + c] = bin.readFloatLE(byteOffset + i * step + c * 4)
      }
    }
    return new BufferAttribute(out, comps)
  }
  if (acc.componentType === 5125) {
    const out = new Uint32Array(acc.count * comps)
    const step = stride || comps * 4
    for (let i = 0; i < acc.count; i++) out[i] = bin.readUInt32LE(byteOffset + i * step)
    return new BufferAttribute(out, comps)
  }
  if (acc.componentType === 5123) {
    const out = new Uint16Array(acc.count * comps)
    const step = stride || comps * 2
    for (let i = 0; i < acc.count; i++) out[i] = bin.readUInt16LE(byteOffset + i * step)
    return new BufferAttribute(out, comps)
  }
  throw new Error('Unsupported accessor componentType: ' + acc.componentType)
}

// The local 4K package is optional on a clean checkout. The LFS master has
// identical geometry and is also used by the WebGL compatibility route.
const runtimeGlb = 'public/models/reventon-runtime-v2/reventon.glb'
function loadRealReventonModel(
  path = existsSync(runtimeGlb) ? runtimeGlb : 'public/models/reventon/reventon.glb',
) {
  const { json, bin } = parseGlb(path)
  const raw: unknown = JSON.parse(
    readFileSync('server/src/main/resources/presentations/reventon-workbench-v1.json', 'utf8'),
  )
  const product = parseProduct(raw)
  const source = product.presentation.source as GlbSource

  const materials = json.materials.map((m) => {
    const mat = new MeshPhysicalMaterial()
    mat.name = m.name ?? ''
    if (m.extras) mat.userData = { ...m.extras }
    return mat
  })

  const geometries: BufferGeometry[] = []
  const nodeObjects = json.nodes.map((n) => {
    if (n.mesh !== undefined) {
      const prim = json.meshes[n.mesh]!.primitives[0]!
      const geo = new BufferGeometry()
      if (prim.attributes.POSITION !== undefined) {
        geo.setAttribute('position', readAccessor(json, bin, prim.attributes.POSITION))
      }
      if (prim.attributes.NORMAL !== undefined) {
        geo.setAttribute('normal', readAccessor(json, bin, prim.attributes.NORMAL))
      }
      if (prim.attributes.TEXCOORD_0 !== undefined) {
        geo.setAttribute('uv', readAccessor(json, bin, prim.attributes.TEXCOORD_0))
      }
      if (prim.indices !== undefined) {
        geo.setIndex(readAccessor(json, bin, prim.indices))
      }
      geo.computeBoundingBox()
      geometries.push(geo)
      const mesh = new Mesh(geo, prim.material !== undefined ? materials[prim.material] : undefined)
      mesh.name = PropertyBinding.sanitizeNodeName(n.name)
      if (n.extras) mesh.userData = { ...n.extras }
      if (n.matrix) mesh.applyMatrix4(new Matrix4().fromArray(n.matrix))
      else {
        mesh.position.fromArray(n.translation ?? [0, 0, 0])
        mesh.quaternion.fromArray(n.rotation ?? [0, 0, 0, 1]).normalize()
        mesh.scale.fromArray(n.scale ?? [1, 1, 1])
      }
      return mesh
    }
    const group = new Group()
    group.name = PropertyBinding.sanitizeNodeName(n.name)
    if (n.extras) group.userData = { ...n.extras }
    if (n.matrix) group.applyMatrix4(new Matrix4().fromArray(n.matrix))
    else {
      group.position.fromArray(n.translation ?? [0, 0, 0])
      group.quaternion.fromArray(n.rotation ?? [0, 0, 0, 1]).normalize()
      group.scale.fromArray(n.scale ?? [1, 1, 1])
    }
    return group
  })

  json.nodes.forEach((n, idx) => {
    for (const childIdx of n.children ?? []) {
      nodeObjects[idx]!.add(nodeObjects[childIdx]!)
    }
  })

  const model = new Group()
  model.name = PropertyBinding.sanitizeNodeName(json.scenes[json.scene ?? 0]!.name ?? 'Scene')
  for (const rootIdx of json.scenes[json.scene ?? 0]!.nodes) {
    model.add(nodeObjects[rootIdx]!)
  }

  const geoDisposed = vi.fn()
  const matDisposed = vi.fn()
  for (const g of geometries) g.addEventListener('dispose', geoDisposed)
  for (const m of materials) m.addEventListener('dispose', matDisposed)

  const release = vi.fn(() => {
    for (const g of geometries) g.dispose()
    for (const m of materials) m.dispose()
  })

  return { product, source, model, geometries, materials, geoDisposed, matDisposed, release }
}

function worldBoundsOf(node: Group | Mesh): Box3 {
  const box = new Box3()
  const tmp = new Box3()
  node.updateMatrixWorld(true)
  node.traverse((obj) => {
    if (!(obj instanceof Mesh)) return
    if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox()
    if (!obj.geometry.boundingBox) return
    tmp.copy(obj.geometry.boundingBox).applyMatrix4(obj.matrixWorld)
    box.union(tmp)
  })
  return box
}

function axialSpan(meshes: Mesh[], sign: number): { min: number; max: number } {
  const box = new Box3()
  const tmp = new Box3()
  for (const mesh of meshes) {
    mesh.updateMatrixWorld(true)
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
    if (!mesh.geometry.boundingBox) continue
    tmp.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld)
    box.union(tmp)
  }
  const a = box.min.x * sign
  const b = box.max.x * sign
  return { min: Math.min(a, b), max: Math.max(a, b) }
}

// Source exports: three hood objects, four scripts, two headrest decals,
// console label, steering emblem, two sill decals and four shield assemblies.
const omittedFaces =
  2540 + 1611 + 86 + 9108 + 2911 + 48 + 816 + 10 + 11 + 4 + 56 + 48 + 4 * (2163 + 130)
const capFaces = 64 * (7 * 2 + 4)
const displayedFaces = 1_500_363 - omittedFaces + 4 * capFaces - 320 + 22

const fittedFaces = 1_500_353
const mounted = new Set(
  ['cockpit_console', 'engine_shroud_left', 'engine_shroud_right', 'v12_block', 'v12_plumbing'].map(
    (id) => 'ReventonPart__' + id,
  ),
)

describe('Reventon multi-layer disassembly on real GLB geometry', () => {
  it('isolates the neutral derivative, keeps instrumentation and restores every source object', () => {
    const f = loadRealReventonModel()
    const original: {
      mesh: Mesh
      parent: Mesh['parent']
      geometry: BufferGeometry
      material: Mesh['material']
    }[] = []
    f.model.traverse((node) => {
      if (node instanceof Mesh)
        original.push({
          mesh: node,
          parent: node.parent,
          geometry: node.geometry,
          material: node.material,
        })
    })
    const edition = applyNeutralEdition(f.model)!
    const disposed = vi.fn()
    try {
      expect(edition.triangles).toBe(displayedFaces)
      expect(f.model.getObjectByName('fixed__22247')).toBeUndefined()
      expect(f.model.getObjectByName('fixed__22170')).toBeUndefined()
      const mesh = (name: string) => f.model.getObjectByName(name) as Mesh
      expect(mesh('fixed__15023').geometry.index!.count / 3).toBe(231407 - 2540)
      expect(mesh('fixed__16262').geometry.index!.count / 3).toBe(26085 - 9108 - 2911 - 48 - 816)
      expect(mesh('fixed__19061').geometry.index!.count / 3).toBe(48 + 8)
      expect(mesh('fixed__18981').geometry.index!.count / 3).toBe(808 - 10 - 11 - 4)
      for (const side of ['-1', '1'])
        for (const axle of ['-1', '1']) {
          const prefix = 'wheel_' + side + '_' + axle + '__'
          expect(f.model.getObjectByName('door_' + side + '__19061')).toBeUndefined()
          const cap = mesh(prefix + '16183'),
            ring = mesh(prefix + '22170')
          expect(cap.geometry.index!.count / 3 + ring.geometry.index!.count / 3).toBe(capFaces)
          const capIndices = cap.geometry.getIndex()!
          const capPositions = cap.geometry.getAttribute('position')
          const capNormals = cap.geometry.getAttribute('normal')
          let smallestAlignment = 1
          for (let i = 0; i < capIndices.count; i += 3) {
            const a = new Vector3().fromBufferAttribute(capPositions, capIndices.getX(i))
            const b = new Vector3().fromBufferAttribute(capPositions, capIndices.getX(i + 1))
            const c = new Vector3().fromBufferAttribute(capPositions, capIndices.getX(i + 2))
            const face = b.sub(a).cross(c.sub(a)).normalize()
            const expected = new Vector3().fromBufferAttribute(capNormals, capIndices.getX(i))
            smallestAlignment = Math.min(smallestAlignment, face.dot(expected))
          }
          expect(smallestAlignment, prefix).toBeGreaterThan(0.99)
          for (const part of [cap, ring]) {
            part.geometry.addEventListener('dispose', disposed)
            expect(part.material).toBeInstanceOf(MeshStandardMaterial)
            expect((part.material as MeshStandardMaterial).map).toBeNull()
          }
          const tyre = mesh(prefix + (side === '1' ? '15491' : '15411'))
          expect(tyre.geometry.index!.count / 3).toBe(49392)
          expect((tyre.material as MeshStandardMaterial).normalMap).toBeNull()
        }
    } finally {
      edition.dispose()
      edition.dispose()
    }
    expect(disposed).toHaveBeenCalledTimes(8)
    for (const { mesh, parent, geometry, material } of original) {
      expect(mesh.parent).toBe(parent)
      expect(mesh.geometry).toBe(geometry)
      expect(mesh.material).toBe(material)
    }
    expect(f.geoDisposed).not.toHaveBeenCalled()
    expect(f.matDisposed).not.toHaveBeenCalled()
    f.release()
  })

  it('checks the same source meshes and triangle counts as the packaged admin inventory', () => {
    const packaged: unknown = JSON.parse(
      readFileSync('server/src/main/resources/asset-health/reventon-sources.json', 'utf8'),
    )
    const inventory = reventonBindingInventory()
    expect(packaged, 'Regenerate with npm run asset:reventon-presentation').toEqual(inventory)
    const f = loadRealReventonModel()
    try {
      for (const [name, triangles] of Object.entries(inventory.triangles)) {
        const mesh = f.model.getObjectByName(name) as Mesh
        expect(mesh.geometry.index?.count, name).toBe(triangles * 3)
      }
    } finally {
      f.release()
    }
  })

  it('covers all rendered layers across 101 × 101 independent poses in the studio and GI volume', () => {
    const f = loadRealReventonModel()
    const adapter = bindReventon(f.product, f.source, f.model, f.release)
    const total = new Box3()
    const sample = new Box3()
    const meshes: Mesh[] = []
    const { min, max, samplesPerAction } = reventonMotionEnvelope
    try {
      f.model.traverse((node) => {
        if (node instanceof Mesh) meshes.push(node)
      })
      for (let doors = 0; doors < samplesPerAction; doors++) {
        for (let parts = 0; parts < samplesPerAction; parts++) {
          adapter.pose['open-doors'] = doors / (samplesPerAction - 1)
          adapter.pose['explore-parts'] = parts / (samplesPerAction - 1)
          adapter.apply()
          for (const mesh of meshes) {
            sample.copy(mesh.geometry.boundingBox!).applyMatrix4(mesh.matrixWorld)
            total.union(sample)
          }
        }
      }
      expect(total.min.toArray().map((v) => Math.floor(v * 1000) / 1000)).toEqual(min)
      expect(total.max.toArray().map((v) => Math.ceil(v * 1000) / 1000)).toEqual(max)
    } finally {
      adapter.dispose()
    }
  }, 20_000)

  it('keeps paired lamp anchors, meshes and highlights for the earlier 25-hotspot car', () => {
    const f = loadRealReventonModel()
    const p = f.product.presentation
    const added = new Set([
      'front_bay',
      'fuel_cap',
      'suspension_front_right',
      'suspension_front_left',
      'suspension_rear_right',
      'suspension_rear_left',
      'radiator_left',
      'radiator_right',
      'quarter_window_left',
      'quarter_window_right',
      'headlight_right',
      'taillight_right',
      'engine_shroud_left',
      'engine_shroud_right',
      'steering_cluster',
    ])
    p.hotspots = p.hotspots.filter((h) => !added.has(h.id))
    expect(p.hotspots).toHaveLength(25)
    for (const h of p.hotspots) {
      if (h.id === 'headlight_left' || h.id === 'taillight_left') {
        h.id = h.id.replace('_left', 's')
        h.node = 'ReventonPart__' + h.id
      }
    }
    const adapter = bindReventon(f.product, f.source, f.model, f.release)
    try {
      for (const amount of [0, 0.5, 1, 1, 0]) {
        adapter.pose['explore-parts'] = amount
        adapter.apply()
        for (const lamp of ['ReventonPart__headlight', 'ReventonPart__taillight']) {
          const pair = adapter.nodes.get(lamp + 's')!
          const midpoint = new Vector3()
          for (const side of ['_left', '_right']) {
            const node = adapter.nodes.get(lamp + side)!
            expect(node.parent).toBe(pair)
            expect(node.children.length).toBeGreaterThan(0)
            midpoint.add(node.getWorldPosition(new Vector3()))
          }
          expect(pair.getWorldPosition(new Vector3())).toEqual(midpoint.multiplyScalar(0.5))
          if (amount === 1) expect(pair.position.y).toBeGreaterThan(0)
          adapter.select?.(pair.name)
          const overlay = adapter.root.getObjectByName('workbench-highlight-overlay')!
          expect(overlay.children.filter((c) => c.visible)).toHaveLength(
            pair.children.reduce((n, side) => n + side.children.length, 0),
          )
        }
      }
    } finally {
      adapter.dispose()
    }
    expect(f.model.getObjectByName('ReventonPart__headlights')).toBeUndefined()
    expect(f.model.getObjectByName('ReventonPart__taillights')).toBeUndefined()
  })

  it('restores borrowed meshes when rejecting a stale unknown hotspot, allowing a clean retry', () => {
    const f = loadRealReventonModel()
    const mesh = f.model.getObjectByName('fixed__20159') as Mesh
    const original = mesh.geometry
    const hotspot = f.product.presentation.hotspots[0]!
    const name = hotspot.node
    hotspot.node = 'ReventonPart__unknown'
    expect(() => bindReventon(f.product, f.source, f.model, f.release)).toThrow(hotspot.node)
    expect(f.model.getObjectByName('ReventonPart__front_hood')).toBeUndefined()
    expect(mesh.geometry).toBe(original)
    expect(f.release).not.toHaveBeenCalled()
    hotspot.node = name
    const adapter = bindReventon(f.product, f.source, f.model, f.release)
    adapter.dispose()
    expect(f.release).toHaveBeenCalledTimes(1)
  })

  it('never accumulates door or cover translations when saved tracks are absent', () => {
    const f = loadRealReventonModel()
    const names = ['Motion__Door_1', 'Motion__Rear_cover_assembly']
    const motion = f.product.presentation.actions.find((a) => a.id === 'explore-parts')!.motion!
    if (!motion.tracks) throw new Error('Expected car tracks')
    motion.tracks = motion.tracks.filter((t) => !names.includes(t.node))
    const adapter = bindReventon(f.product, f.source, f.model, f.release)
    try {
      const positions = () => names.map((n) => adapter.nodes.get(n)!.position.clone())
      const initial = positions()
      adapter.pose['explore-parts'] = 1
      adapter.apply()
      const end = positions()
      expect(end).not.toEqual(initial)
      for (let i = 0; i < 50; i++) adapter.apply()
      expect(positions()).toEqual(end)
      adapter.pose['explore-parts'] = 0
      adapter.apply()
      expect(positions()).toEqual(initial)
    } finally {
      adapter.dispose()
    }
  })

  it('packs opaque car casters below the WebGPU storage binding limit with every layer present', () => {
    const f = loadRealReventonModel()
    const adapter = bindReventon(f.product, f.source, f.model, f.release)
    const shadow = collectCarShadowGeometry(adapter.root)
    try {
      // This fixture treats even glass as opaque. A vec3 occupies a full 16-byte
      // storage slot. The visible meshes still share their original attributes.
      const vertices = shadow.geometries.reduce(
        (sum, g) => sum + g.getAttribute('position').count,
        0,
      )
      expect(shadow.triangles).toBe(fittedFaces)
      expect(vertices * 16).toBeLessThan(64 * 1024 ** 2)
    } finally {
      shadow.dispose()
      adapter.dispose()
    }
  })

  it('keeps the full car within a 128 MiB Speedball vertex binding and reuses its tracing views', () => {
    const f = loadRealReventonModel()
    const adapter = bindReventon(f.product, f.source, f.model, f.release)
    const scene = new Scene()
    scene.add(adapter.root)
    const trace = createDdgiProxyScene(scene)
    try {
      trace.sync()
      let triangles = 0
      let vertices = 0
      const views = new Map<string, BufferGeometry>()
      for (const mesh of trace.scene.children) {
        if (!(mesh instanceof Mesh)) continue
        const geometry: BufferGeometry = mesh.geometry
        vertices += geometry.getAttribute('position').count
        triangles += geometry.index!.count / 3
        views.set(mesh.userData.ddgiSource, geometry)
      }
      expect(triangles).toBe(fittedFaces)
      // 8 floats per packed vertex. Leave headroom for room geometry and growth.
      expect(vertices * 8 * Float32Array.BYTES_PER_ELEMENT).toBeLessThan(64 * 1024 ** 2)
      adapter.pose['explore-parts'] = 1
      adapter.pose['open-doors'] = 1
      adapter.apply()
      expect(trace.sync().topology).toBe(false)
      for (const scope of ['assembly', 'rim', 'disc', undefined]) {
        adapter.select?.('Motion__Wheel_1_1', scope)
        expect(trace.sync().topology).toBe(false)
      }
      for (const mesh of trace.scene.children) {
        if (mesh instanceof Mesh) expect(mesh.geometry).toBe(views.get(mesh.userData.ddgiSource))
      }
    } finally {
      trace.dispose()
      expect(f.geoDisposed).not.toHaveBeenCalled()
      adapter.dispose()
    }
  })

  it('keeps the source paint intact and stitches the unbadged hood to all 18 boundary edges', () => {
    const f = loadRealReventonModel()
    const origFixed20159 = f.model.getObjectByName('fixed__20159') as Mesh
    const origPosAttr = origFixed20159.geometry.getAttribute('position')
    const adapter = bindReventon(f.product, f.source, f.model, f.release)
    try {
      expect(adapter.root.userData.triangles).toBe(1_500_363)
      expect(adapter.root.userData.sourceObjects).toBe(2998)
      expect(adapter.root.userData.displayTriangles).toBe(fittedFaces)
      expect(adapter.root.userData.finishBinding).toEqual({
        corrected: true,
        materials: [
          'Reventon / fixed / 20159',
          'Reventon / door_1 / 20159',
          'Reventon / door_-1 / 20159',
          'Reventon / rear_cover_assembly / 20159',
        ],
      })

      for (const hotspot of f.product.presentation.hotspots) {
        expect(adapter.nodes.has(hotspot.node), hotspot.id).toBe(true)
      }

      const hoodGroup = adapter.nodes.get('ReventonPart__front_hood') as Group
      let hoodTris = 0
      let paintMeshInHood: Mesh | undefined
      hoodGroup.traverse((obj) => {
        if (!(obj instanceof Mesh)) return
        hoodTris += (obj.geometry.getIndex()?.count ?? 0) / 3
        if ((obj.material as MeshPhysicalMaterial).name === 'Reventon / fixed / 20159') {
          paintMeshInHood = obj
        }
      })
      expect(hoodTris).toBe(1329 - 320 + 22 + 3912 + 6)
      expect(adapter.root.userData.displayEdition).toBe('unbadged-v2')
      expect(paintMeshInHood).toBeDefined()
      expect(origFixed20159.geometry.getAttribute('position')).toBe(origPosAttr)
      const panel = paintMeshInHood!.geometry
      const position = panel.getAttribute('position')
      const normals = panel.getAttribute('normal')
      expect(position).not.toBe(origPosAttr)
      expect(position.count).toBeLessThan(1329 * 3)
      const index = panel.getIndex()!
      const patch = new Map<string, number>()
      const surround = new Set<string>()
      for (let i = 0; i < index.count; i += 3) {
        const vertices = [index.getX(i), index.getX(i + 1), index.getX(i + 2)]
        const added = i >= index.count - 22 * 3
        for (let j = 0; j < 3; j++) {
          const a = vertices[j]!,
            b = vertices[(j + 1) % 3]!
          const key = Math.min(a, b) + '/' + Math.max(a, b)
          if (added) patch.set(key, (patch.get(key) ?? 0) + 1)
          else surround.add(key)
        }
        if (!added) continue
        const a = new Vector3().fromBufferAttribute(position, vertices[0]!)
        const ab = new Vector3().fromBufferAttribute(position, vertices[1]!).sub(a)
        const ac = new Vector3().fromBufferAttribute(position, vertices[2]!).sub(a)
        const n = ab.cross(ac).normalize()
        expect(n.y).toBeGreaterThan(0.89)
        for (const v of vertices)
          expect(n.dot(new Vector3().fromBufferAttribute(normals, v))).toBeGreaterThan(0.998)
      }
      const studio = bevelStudyGeometry(panel)
      try {
        const mask = studio.geometry.getAttribute('treesPaintBevel')
        const output = studio.geometry.getIndex()!
        const aroundPatch = new Set(Array.from(index.array.slice(-22 * 3)))
        let adjacent = 0
        for (let i = 0; i < index.count; i += 3) {
          if (![0, 1, 2].some((j) => aroundPatch.has(index.getX(i + j)))) continue
          adjacent++
          const crease = [0, 1, 2].every(
            (j) => Math.abs(position.getX(index.getX(i + j))) <= 0.0021,
          )
          expect(mask.getX(output.getX(i))).toBe(crease ? 1 : 0)
        }
        expect(adjacent).toBeGreaterThan(22)
        expect(studio.stats.selected).toBeGreaterThan(0)
      } finally {
        studio.geometry.dispose()
      }
      expect([...patch.values()].filter((n) => n === 1)).toHaveLength(18)
      for (const [key, count] of patch) expect(count).toBe(surround.has(key) ? 1 : 2)

      adapter.setFinish('#ff6600')
      expect((paintMeshInHood!.material as MeshPhysicalMaterial).color.getHexString()).toBe(
        'ff6600',
      )
      expect((origFixed20159.material as MeshPhysicalMaterial).color.getHexString()).toBe('ff6600')
    } finally {
      adapter.dispose()
      expect(f.release).toHaveBeenCalledTimes(1)
      expect(f.geoDisposed).toHaveBeenCalledTimes(f.geometries.length)
      expect(f.matDisposed).toHaveBeenCalledTimes(f.materials.length)
    }
  })

  it('carries the seat through the door opening without crossing the fixed shell after lifting free', () => {
    const f = loadRealReventonModel()
    const adapter = bindReventon(f.product, f.source, f.model, f.release)
    const benches = ['seat_left', 'seat_right'].map(
      (name) => adapter.nodes.get('ReventonPart__' + name) as Group,
    )
    const cabin = ['steering_cluster', 'cockpit_console'].map(
      (name) => adapter.nodes.get('ReventonPart__' + name) as Group,
    )
    const seats = benches.flatMap((node) =>
      node.children.filter((n): n is Mesh => n instanceof Mesh),
    )
    const surroundings = [f.model, ...cabin]
    const obstacles = surroundings.flatMap((node) =>
      node.children.filter((n): n is Mesh => n instanceof Mesh),
    )
    const items = [...seats, ...obstacles].map((mesh) => {
      const tree = new MeshBVH(mesh.geometry, { indirect: true })
      mesh.geometry.boundsTree = tree
      return { mesh, tree, box: new Box3(), inverse: new Matrix4() }
    })
    const moving = items.slice(0, seats.length)
    const fixed = items.slice(seats.length)
    const relative = new Matrix4()
    try {
      for (const seat of benches) {
        expect(seat.children.some((m) => m.name.startsWith('fixed__18981'))).toBe(true)
        expect(seat.children.some((m) => m.name.startsWith('fixed__15023'))).toBe(true)
      }
      // Include both mounted rails and both pillars from rest to full removal.
      for (let step = 0; step <= 1000; step += 2) {
        adapter.pose['explore-parts'] = step / 1000
        adapter.apply()
        for (const { mesh, inverse, box } of items) {
          inverse.copy(mesh.matrixWorld).invert()
          box.copy(mesh.geometry.boundingBox!).applyMatrix4(mesh.matrixWorld)
        }
        for (const seat of moving) {
          for (const other of fixed) {
            if (!seat.box.intersectsBox(other.box)) continue
            relative.multiplyMatrices(other.inverse, seat.mesh.matrixWorld)
            if (other.tree.intersectsGeometry(seat.mesh.geometry, relative))
              throw new Error(`${step}/1000: ${seat.mesh.name} crosses ${other.mesh.name}`)
          }
        }
        if (step === 740) {
          for (const seat of benches) {
            expect(seat.rotation.x).toBeCloseTo(0.3722, 3)
            expect(Math.abs(seat.rotation.y)).toBeCloseTo(0.2776, 3)
            expect(Math.abs(seat.rotation.z)).toBeCloseTo(0.2507, 3)
          }
          expect(benches[0]!.rotation.z).toBeCloseTo(-benches[1]!.rotation.z, 8)
        }
      }
      for (const seat of benches) expect(seat.rotation.x).toBeCloseTo(0, 10)
    } finally {
      for (const { mesh } of items) delete mesh.geometry.boundsTree
      adapter.dispose()
    }
  }, 20_000)

  it('owns one camera-relative fill for the active car, including changes of scope', () => {
    const f = loadRealReventonModel()
    const scene = new Scene()
    const camera = new PerspectiveCamera()
    camera.position.set(4, 2, -5)
    const gpu = {
      createStage: () => ({
        render: vi.fn(),
        markDirty: vi.fn(),
        dispose: vi.fn(),
        prepare: async () => {},
      }),
      prepareMaterials: () => ({ sync: vi.fn(), dispose: vi.fn() }),
    }
    const renderer = {
      isWebGPURenderer: true,
      getMaxAnisotropy: () => 4,
    } as unknown as WebGPURenderer
    const adapter = bindReventon(f.product, f.source, f.model, f.release, gpu, '')
    const lights = () =>
      scene.children.filter((node): node is RectAreaLight => node instanceof RectAreaLight)
    try {
      adapter.attach?.(scene, renderer, camera)
      adapter.attach?.(scene, renderer, camera)
      expect(lights()).toHaveLength(1)
      const fill = lights()[0]!
      const dispose = vi.spyOn(fill, 'dispose')
      adapter.beforeRender?.()
      expect(fill.intensity).toBe(0)
      adapter.select?.('Motion__Wheel_1_1', 'disc')
      adapter.beforeRender?.()
      expect(fill.intensity).toBeGreaterThan(0)
      const before = fill.position.clone()
      camera.position.x = -4
      adapter.beforeRender?.()
      expect(fill.position.distanceTo(before)).toBeGreaterThan(1)
      adapter.select?.()
      adapter.beforeRender?.()
      expect(fill.intensity).toBe(0)
      adapter.dispose()
      adapter.dispose()
      expect(lights()).toHaveLength(0)
      expect(dispose).toHaveBeenCalledOnce()
      expect(f.release).toHaveBeenCalledOnce()
    } finally {
      adapter.dispose()
    }
  })

  it('keeps the wheel mounted and clears separated brakes, cabin and engine components', () => {
    const f = loadRealReventonModel()
    const adapter = bindReventon(f.product, f.source, f.model, f.release)
    try {
      const seatLeft = adapter.nodes.get('ReventonPart__seat_left') as Group
      const seatRight = adapter.nodes.get('ReventonPart__seat_right') as Group
      const steering = adapter.nodes.get('ReventonPart__steering_cluster') as Group
      const consolePart = adapter.nodes.get('ReventonPart__cockpit_console') as Group

      adapter.pose['explore-parts'] = 1
      adapter.apply()

      // The full-width fascia remains on the chassis. The steering column
      // leaves through the driver door before the seats clear their runners.
      const skirtLeftBox = worldBoundsOf(
        adapter.nodes.get('ReventonPart__side_skirt_left') as Group,
      )
      const windshieldBox = worldBoundsOf(adapter.nodes.get('ReventonPart__windshield') as Group)
      expect(worldBoundsOf(seatLeft).min.y).toBeGreaterThan(skirtLeftBox.max.y)
      expect(worldBoundsOf(consolePart).max.y).toBeLessThan(windshieldBox.min.y)
      expect(worldBoundsOf(consolePart).max.y).toBeLessThan(0.85)
      const steeringBox = worldBoundsOf(steering)
      expect(steeringBox.max.x).toBeLessThan(worldBoundsOf(consolePart).min.x - 0.4)
      expect(steeringBox.max.y).toBeLessThan(windshieldBox.min.y)

      // The engine, exhaust and attached ducts stay below the lifted plenums.
      const rearCover = adapter.nodes.get('Motion__Rear_cover_assembly') as Group
      const rearGlass = adapter.nodes.get('rear_cover_assembly__19300') as Mesh
      const rearFrame = adapter.nodes.get('rear_cover_assembly__20159') as Mesh
      const rearTruss = adapter.nodes.get('rear_cover_assembly__15023') as Mesh
      const v12Intake = adapter.nodes.get('ReventonPart__v12_intake') as Group
      const v12Block = adapter.nodes.get('ReventonPart__v12_block') as Group
      const v12Plumbing = adapter.nodes.get('ReventonPart__v12_plumbing') as Group
      const shroudLeft = adapter.nodes.get('ReventonPart__engine_shroud_left') as Group
      const shroudRight = adapter.nodes.get('ReventonPart__engine_shroud_right') as Group
      const intakeLeft = adapter.nodes.get('ReventonPart__intake_left') as Group
      const intakeRight = adapter.nodes.get('ReventonPart__intake_right') as Group

      const trussBox = worldBoundsOf(rearTruss)
      const frameBox = worldBoundsOf(rearFrame)
      const glassBox = worldBoundsOf(rearGlass)
      const intakeBox = worldBoundsOf(v12Intake)
      const blockBox = worldBoundsOf(v12Block)
      const plumbingBox = worldBoundsOf(v12Plumbing)
      expect(worldBoundsOf(rearCover).min.y - intakeBox.max.y).toBeGreaterThanOrEqual(0.3)
      expect(glassBox.min.y).toBeGreaterThan(frameBox.min.y)
      expect(frameBox.min.y).toBeGreaterThan(trussBox.min.y)
      expect(intakeBox.min.y).toBeGreaterThan(blockBox.max.y)
      expect(plumbingBox.max.y).toBeLessThan(blockBox.max.y)
      const outlet = v12Plumbing.getObjectByName('fixed__15023__v12_plumbing__outlet')
      const collector = v12Plumbing.getObjectByName('fixed__17948__v12_plumbing')
      if (!(outlet instanceof Mesh && collector instanceof Mesh)) throw Error('Missing exhaust')
      const silencer = v12Plumbing.getObjectByName('fitted__rear__silencer')
      if (!(silencer instanceof Mesh)) throw Error('Missing silencer')
      const silencerBox = worldBoundsOf(silencer)
      expect(silencerBox.intersectsBox(worldBoundsOf(collector))).toBe(true)
      expect(silencerBox.intersectsBox(worldBoundsOf(outlet))).toBe(true)
      expect(worldBoundsOf(collector).min.y).toBeGreaterThan(blockBox.min.y)
      expect(worldBoundsOf(outlet).min.y).toBeCloseTo(plumbingBox.min.y, 5)
      expect(worldBoundsOf(outlet).max.z).toBeGreaterThan(1.75)
      expect(plumbingBox.min.y).toBeLessThan(blockBox.min.y)
      expect(worldBoundsOf(shroudLeft).max.x).toBeLessThan(intakeBox.min.x)
      expect(worldBoundsOf(shroudRight).min.x).toBeGreaterThan(intakeBox.max.x)
      expect(worldBoundsOf(intakeLeft).min.y).toBeGreaterThan(
        worldBoundsOf(shroudLeft).max.y - 0.35,
      )
      expect(worldBoundsOf(intakeRight).min.y).toBeGreaterThan(
        worldBoundsOf(shroudRight).max.y - 0.35,
      )

      // The road wheel stays mounted. Only the retaining hardware, brake
      // and corner unit develop axial gaps. Each range includes its inserts.
      for (const side of [-1, 1])
        for (const axle of [-1, 1]) {
          const wheel = adapter.nodes.get('Motion__Wheel_' + side + '_' + axle)!
          const layer = (id: string) => {
            const rule = assemblyLayers(wheel.name).find((e) => e.id === id)!
            const members = wheel.children.filter(
              (c): c is Mesh => c instanceof Mesh && rule.matches.test(c.name),
            )
            expect(members.length, id).toBeGreaterThan(0)
            return axialSpan(members, side)
          }
          const rim = layer('rim'),
            tyre = layer('tyre'),
            fins = layer('fins')
          expect(tyre.min).toBeLessThan(rim.max)
          expect(rim.min).toBeLessThan(tyre.max)
          expect(fins.min).toBeLessThan(tyre.max)
          const installed = {
            min: Math.min(rim.min, tyre.min),
            max: Math.max(fins.max, rim.max, tyre.max),
          }
          const brake = layer('brake')
          const intervals = [
            layer('carrier'),
            brake,
            layer('disc'),
            installed,
            layer('bolts'),
            layer('hub'),
          ]
          for (let i = 1; i < intervals.length; i++)
            expect(intervals[i]!.min - intervals[i - 1]!.max, wheel.name + ' ' + i).toBeGreaterThan(
              0.035,
            )
          expect(layer('support').max).toBeLessThan(brake.min)
          if (axle === -1) expect(layer('auxiliary').max).toBeLessThan(layer('disc').min)
          expect(layer('hub').max).toBeLessThan(3.3)
          const tireWorld = worldBoundsOf(
            wheel.children.find((c) => /__(15411|15491)$/.test(c.name)) as Mesh,
          )
          expect(tireWorld.min.y).toBeGreaterThanOrEqual(-0.001)
        }

      // The mirrors separate from the door skin while the glass slides up.
      for (const [doorName, sign, seatBox] of [
        ['Motion__Door_1', 1, worldBoundsOf(seatRight)],
        ['Motion__Door_-1', -1, worldBoundsOf(seatLeft)],
      ] as const) {
        const door = adapter.nodes.get(doorName) as Group
        const brace = door.children.find((c) => c.name.includes('__door_mount_'))
        expect(brace, doorName).toBeInstanceOf(Mesh)
        expect(assemblyLayers(doorName).find((l) => l.matches.test(brace!.name))?.id).toBe('frame')
        const inner = axialSpan(
          door.children.filter((c): c is Mesh => c instanceof Mesh && c.name.endsWith('__18581')),
          sign,
        )
        const frame = axialSpan(
          door.children.filter((c): c is Mesh => c instanceof Mesh && c.name.endsWith('__15023')),
          sign,
        )
        const glassMesh = door.children.find((c) => c.name.endsWith('__21865')) as Mesh
        const mirrorMesh = door.children.find((c) => c.name.endsWith('__15731__mirror')) as Mesh
        const windowGroup = axialSpan([glassMesh], sign)
        const skin = axialSpan(
          door.children.filter((c): c is Mesh => c instanceof Mesh && c.name.endsWith('__20159')),
          sign,
        )
        const seatMaxX = sign === 1 ? seatBox.max.x : -seatBox.min.x
        expect(inner.min, `${doorName} clears seat`).toBeGreaterThan(seatMaxX + 0.2)
        expect(inner.max, `${doorName} inner<frame`).toBeLessThan(frame.max)
        expect(frame.min, `${doorName} window clear of inner panel`).toBeGreaterThan(
          windowGroup.max,
        )
        expect(skin.max, `${doorName} win<skin`).toBeGreaterThan(windowGroup.max)
        expect(axialSpan([mirrorMesh], sign).max).toBeGreaterThan(skin.max)
        expect(worldBoundsOf(glassMesh).getCenter(new Vector3()).y).toBeGreaterThan(
          worldBoundsOf(mirrorMesh).getCenter(new Vector3()).y,
        )
      }

      // Exterior longitudinal clearance + proud upward front hood pitch
      const hoodPart = adapter.nodes.get('ReventonPart__front_hood') as Group
      const hoodPaint = hoodPart.children.find((c) => c.name.includes('20159')) as Mesh
      const hoodPos = hoodPaint.geometry.getAttribute('position')
      const hoodIdx = hoodPaint.geometry.getIndex()!
      hoodPaint.updateMatrixWorld(true)
      let tipRestY = Infinity
      let tipRestZ = Infinity
      let tipWorldY = -Infinity
      let hingeWorldY = Infinity
      let hingeZ = -Infinity
      const v = new Vector3()
      for (let i = 0; i < hoodIdx.count; i++) {
        v.fromBufferAttribute(hoodPos, hoodIdx.getX(i))
        if (v.z < tipRestZ) {
          tipRestZ = v.z
          tipRestY = v.y
        }
        if (v.z > hingeZ) {
          hingeZ = v.z
        }
      }
      for (let i = 0; i < hoodIdx.count; i++) {
        v.fromBufferAttribute(hoodPos, hoodIdx.getX(i)).applyMatrix4(hoodPaint.matrixWorld)
        if (v.z < -2.7) tipWorldY = Math.max(tipWorldY, v.y)
        if (v.z > -2.35) hingeWorldY = Math.min(hingeWorldY, v.y)
      }
      expect(tipWorldY - hingeWorldY).toBeGreaterThan(tipRestY + 0.05)

      const frontBumper = worldBoundsOf(adapter.nodes.get('ReventonPart__front_bumper') as Group)
      const headLeft = worldBoundsOf(adapter.nodes.get('ReventonPart__headlight_left') as Group)
      const rearBumper = worldBoundsOf(adapter.nodes.get('ReventonPart__rear_bumper') as Group)
      const tailLeft = worldBoundsOf(adapter.nodes.get('ReventonPart__taillight_left') as Group)
      const diffuser = worldBoundsOf(adapter.nodes.get('ReventonPart__rear_diffuser') as Group)
      expect(frontBumper.max.z).toBeLessThan(headLeft.max.z)
      expect(frontBumper.max.y).toBeLessThan(headLeft.min.y)
      expect(diffuser.min.z).toBeGreaterThan(
        worldBoundsOf(adapter.nodes.get('fixed__20159__rear_bumper') as Mesh).max.z,
      )
      expect(rearBumper.min.z).toBeGreaterThan(tailLeft.min.z)
      expect(rearBumper.max.y).toBeLessThan(tailLeft.min.y)
      expect(diffuser.min.y).toBeGreaterThanOrEqual(0)
    } finally {
      adapter.dispose()
    }
  })

  it('keeps the fully separated rigid bodies clear at all 101 door angles', () => {
    const f = loadRealReventonModel()
    const adapter = bindReventon(f.product, f.source, f.model, f.release)
    const items: { mesh: Mesh; group: string; box: Box3; tree: MeshBVH }[] = []
    try {
      f.model.traverse((mesh) => {
        if (!(mesh instanceof Mesh)) return
        const parent = mesh.parent!.name
        const layers = assemblyLayers(parent)
        const matches = layers.filter((layer) => layer.matches.test(mesh.name))
        if (layers.length) expect(matches, mesh.name).toHaveLength(1)
        // The two trim inserts stay with their panels. The five mounted
        // assemblies are checked for zero relative travel over the whole sweep.
        const layer = matches[0]?.id
        const rigid = layer === 'trim' && parent.includes('_bumper') ? 'panel' : layer
        const group = mounted.has(parent) ? f.model.name : rigid ? parent + '/' + rigid : parent
        const tree = new MeshBVH(mesh.geometry, { indirect: true })
        mesh.geometry.boundsTree = tree
        items.push({ mesh, group, tree, box: new Box3() })
      })
      expect(new Set(items.map((item) => item.group)).size).toBe(94)
      const fixed = [...mounted].map((name) => adapter.nodes.get(name)!)
      const initial = fixed.map((n) => n.matrixWorld.clone())
      for (let i = 0; i <= 100; i++) {
        adapter.pose['explore-parts'] = i / 100
        adapter.pose['open-doors'] = 1 - i / 100
        adapter.apply()
        for (const [j, n] of fixed.entries()) expect(n.matrixWorld.equals(initial[j]!)).toBe(true)
      }
      adapter.pose['explore-parts'] = 1
      const matrix = new Matrix4()
      for (let doors = 0; doors <= 100; doors++) {
        adapter.pose['open-doors'] = doors / 100
        adapter.apply()
        for (const { box, mesh } of items)
          box.copy(mesh.geometry.boundingBox!).applyMatrix4(mesh.matrixWorld)
        for (let i = 0; i < items.length; i++) {
          const a = items[i]!
          for (let j = i + 1; j < items.length; j++) {
            const b = items[j]!
            if (a.group === b.group || !a.box.intersectsBox(b.box)) continue
            if (doors && !a.group.startsWith('Motion__Door') && !b.group.startsWith('Motion__Door'))
              continue
            matrix.copy(a.mesh.matrixWorld).invert().multiply(b.mesh.matrixWorld)
            if (a.tree.intersectsGeometry(b.mesh.geometry, matrix))
              throw new Error(`${doors}% doors: ${a.mesh.name} intersects ${b.mesh.name}`)
          }
        }
      }
    } finally {
      for (const { mesh } of items) delete mesh.geometry.boundsTree
      adapter.dispose()
    }
  }, 20_000)

  it('follows the door guides, lifts the trailing edges and separates brakes along the centred wheel axes', () => {
    const f = loadRealReventonModel()
    const adapter = bindReventon(f.product, f.source, f.model, f.release)
    try {
      const seek = (door: number, layout: number) => {
        adapter.pose['open-doors'] = door
        adapter.pose['explore-parts'] = layout
        adapter.apply()
        adapter.root.updateMatrixWorld(true)
      }
      seek(0, 0)
      const doors = ([-1, 1] as const).map((side) => {
        const node = adapter.nodes.get('Motion__Door_' + side)!
        expect(node.position.x * side).toBeCloseTo(0.85, 6)
        expect(node.position.y).toBeCloseTo(0.67572749, 6)
        expect(node.position.z).toBeCloseTo(-1.51027954, 6)
        const skin = node.children.find((c) => c.name.endsWith('__20159'))
        if (!(skin instanceof Mesh)) throw Error('Missing outer door skin')
        const v = new Vector3(),
          end = new Vector3(0, 0, -Infinity),
          xyz = skin.geometry.getAttribute('position')
        for (let i = 0; i < xyz.count; i++) {
          v.fromBufferAttribute(xyz, i).applyMatrix4(skin.matrix)
          if (v.z > end.z) end.copy(v)
        }
        expect(end.z).toBeGreaterThan(0.8)
        return { node, end, rest: node.quaternion.clone() }
      })
      for (const layout of [0, 0.47, 1]) {
        seek(0, layout)
        const positions = doors.map((d) => d.node.getWorldPosition(new Vector3()))
        const initial = doors.map((d) => d.end.clone().applyQuaternion(d.node.quaternion).y)
        const last = initial.slice()
        for (let i = 0; i <= 100; i++) {
          seek(i / 100, layout)
          for (const [j, d] of doors.entries()) {
            const travel = d.node.getWorldPosition(new Vector3()).sub(positions[j]!)
            expect(Math.hypot(travel.x, travel.y)).toBeLessThan(1e-9)
            const t = Math.min(1, Math.sin((i / 100) * 0.6778531114517786 * 0.5) / 0.049)
            const guide = t * (2 - t)
            expect(travel.z).toBeCloseTo(0.036 * guide * (0.18 + 0.82 * guide ** 3), 8)
            const y = d.end.clone().applyQuaternion(d.node.quaternion).y
            expect(y).toBeGreaterThanOrEqual(last[j]! - 1e-9)
            last[j] = y
          }
        }
        for (const [j, d] of doors.entries()) {
          const pitch = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -0.6778531114517786)
          const yaw = new Quaternion().setFromAxisAngle(
            new Vector3(0, 1, 0),
            Math.sign(d.node.position.x) * 0.107,
          )
          expect(d.node.quaternion.angleTo(yaw.multiply(d.rest).multiply(pitch))).toBeLessThan(1e-6)
          expect(last[j]! - initial[j]!).toBeGreaterThan(0.4)
        }
      }
      for (const side of [-1, 1])
        for (const end of [-1, 1]) {
          seek(0, 0)
          const wheel = adapter.nodes.get('Motion__Wheel_' + side + '_' + end)!
          const sus = adapter.nodes.get(
            'ReventonPart__suspension_' +
              (end === 1 ? 'front' : 'rear') +
              '_' +
              (side === 1 ? 'right' : 'left'),
          )!
          const initial = sus.position.clone()
          const tire = wheel.children.find((c) => /__(15411|15491)$/.test(c.name))!
          const axis = new Vector3(side, 0, 0).transformDirection(tire.matrix)
          const layers = assemblyLayers(wheel.name)
          expect(layers).toHaveLength(end === 1 ? 9 : 10)
          const members = layers.flatMap((l) =>
            wheel.children
              .filter((c) => l.matches.test(c.name))
              .map((mesh) => ({
                id: l.id,
                mesh,
                rest: mesh.position.clone(),
                last: 0,
              })),
          )
          const delta = new Vector3(),
            mount = new Vector3()
          const travel = new Map<string, number>()
          for (let i = 0; i <= 100; i++) {
            seek(0, i / 100)
            const direction = axis.clone().applyQuaternion(wheel.quaternion)
            if (i >= 14) expect(Math.abs(direction.z)).toBeLessThan(1e-7)
            const corner = sus.position.clone().sub(initial)
            if (i <= 61) expect(corner.length()).toBeLessThan(1e-9)
            for (const member of members) {
              delta.subVectors(member.mesh.position, member.rest)
              const id = member.id
              if (id === 'support' || id === 'carrier') {
                expect(
                  mount.copy(delta).applyQuaternion(wheel.quaternion).distanceTo(corner),
                ).toBeLessThan(1e-9)
              } else if (id === 'brake' || id === 'auxiliary') {
                if (i <= 41) expect(delta.length()).toBeLessThan(1e-9)
                if (i === 50) {
                  expect(delta.dot(axis)).toBeCloseTo(0, 7)
                  expect(delta.length()).toBeGreaterThan(0.085)
                }
              } else expect(mount.copy(delta).cross(axis).length()).toBeLessThan(1e-8)
              const distance = delta.dot(axis)
              expect(distance, member.mesh.name + ' at ' + i).toBeGreaterThanOrEqual(
                member.last - 1e-8,
              )
              travel.set(id, distance)
              member.last = distance
            }
            expect(travel.get('rim')).toBeCloseTo(travel.get('tyre')!, 8)
            expect(travel.get('fins')).toBeCloseTo(travel.get('rim')!, 8)
            if (i === 26) {
              expect(travel.get('bolts')).toBeGreaterThan(0.2)
              expect(travel.get('tyre')).toBeCloseTo(0, 8)
            }
            if (i === 40) {
              expect(travel.get('rim')).toBeGreaterThan(1)
              expect(travel.get('disc')).toBeCloseTo(0, 8)
            }
            if (i <= 52) expect(travel.get('disc')).toBeCloseTo(0, 8)
          }
          expect((sus.position.x - initial.x) * side).toBeCloseTo(end === 1 ? 0.28 : 0.3, 6)
          expect(members.every((l) => l.last > 0.2)).toBe(true)
        }
    } finally {
      adapter.dispose()
    }
  })

  it('restores exact rest poses across 101-point bidirectional sweep and 50 cycles', () => {
    const f = loadRealReventonModel()
    const adapter = bindReventon(f.product, f.source, f.model, f.release)
    try {
      const tracked: { node: Group | Mesh; pos: Vector3; quat: Quaternion }[] = []
      for (const [, node] of adapter.nodes) {
        if (
          node.name.startsWith('ReventonPart__') ||
          node.name.startsWith('Motion__') ||
          node.name.startsWith('wheel_') ||
          node.name.startsWith('door_') ||
          node.name.startsWith('rear_cover_assembly__')
        ) {
          tracked.push({
            node: node as Group | Mesh,
            pos: node.position.clone(),
            quat: node.quaternion.clone(),
          })
        }
      }

      const capture = () =>
        tracked.map((t) => ({
          p: t.node.position.toArray(),
          q: t.node.quaternion.toArray(),
        }))

      const forward = Array.from({ length: 101 }, (_, i) => {
        adapter.pose['explore-parts'] = i / 100
        adapter.apply()
        return capture()
      })
      for (let i = 100; i >= 0; i--) {
        adapter.pose['explore-parts'] = i / 100
        adapter.apply()
        expect(capture()).toEqual(forward[i])
      }

      for (let cycle = 0; cycle < 50; cycle++) {
        adapter.pose['open-doors'] = 1
        adapter.pose['explore-parts'] = 1
        adapter.apply()
        adapter.pose['open-doors'] = 0
        adapter.pose['explore-parts'] = 0
        adapter.apply()
      }
      for (const item of tracked) {
        expect(item.node.position.distanceTo(item.pos)).toBeLessThan(1e-12)
        expect(1 - Math.abs(item.node.quaternion.dot(item.quat))).toBeLessThan(1e-12)
      }
    } finally {
      adapter.dispose()
    }
  })

  it('picks an isolated wheel layer by its visible triangles and tracks the steered assembly with a manual orbit', () => {
    const f = loadRealReventonModel()
    const adapter = bindReventon(f.product, f.source, f.model, f.release)
    const camera = new PerspectiveCamera(38, 1.44, 0.05, 250)
    const part = f.product.presentation.hotspots.find((h) => h.id === 'wheel_1_1')!
    try {
      adapter.select?.(part.node, 'assembly')
      const focus = followCarPart(adapter, camera, part, 'assembly')!
      const target = focus.center.clone()
      camera.position.copy(focus.eye)
      const outward = new Vector3()
      expect(adapter.selectionAxis?.(outward)).toBe(true)
      expect(outward.z).toBeLessThan(-0.25)
      const angle = camera.position.clone().sub(target).applyAxisAngle(camera.up, 0.62).normalize()
      const zoom = 0.78
      camera.position
        .copy(angle)
        .multiplyScalar(zoom * focus.eye.distanceTo(target))
        .add(target)
      for (const value of [0.35, 0.48, 0.54, 0.61, 0.84, 1]) {
        adapter.pose['explore-parts'] = value
        adapter.apply()
        focus.advance(camera.position, target)
        const measured = followCarPart(adapter, camera, part, 'assembly')!
        expect(target.distanceTo(measured.center)).toBeLessThan(1e-8)
        expect(camera.position.distanceTo(target)).toBeCloseTo(
          measured.eye.distanceTo(target) * zoom,
          8,
        )
        expect(camera.position.clone().sub(target).normalize().distanceTo(angle)).toBeLessThan(1e-8)
      }
      const wheel = adapter.nodes.get(part.node)!
      const disc = wheel.children.find((m) => /__(15889|16102)$/.test(m.name)) as Mesh
      const center = worldBoundsOf(disc).getCenter(new Vector3())
      // Aim through the swept ring, clear of the recess for the hub.
      center.y += 0.15
      const ray = new Raycaster(
        center.clone().addScaledVector(outward, 0.09),
        outward.clone().negate(),
      )
      expect(adapter.pickHotspot?.(ray, f.product.presentation.hotspots)).toMatchObject({
        id: part.id,
        layerId: 'disc',
        name: '制动盘与盘帽',
      })
      adapter.select?.(part.node, 'tyre')
      expect(adapter.pickHotspot?.(ray, f.product.presentation.hotspots)).toBeUndefined()
    } finally {
      adapter.dispose()
    }
  })

  it('isolates every real assembly and sublayer, preserving mesh identity and original render masks', () => {
    const f = loadRealReventonModel()
    const adapter = bindReventon(f.product, f.source, f.model, f.release)
    const meshes: Mesh[] = []
    f.model.traverse((object) => {
      if (object instanceof Mesh) meshes.push(object)
    })
    meshes[0]!.layers.enable(4)
    const masks = meshes.map((m) => m.layers.mask)
    const geometry = meshes.map((m) => m.geometry)
    const box = new Box3()
    const ray = new Raycaster()
    try {
      adapter.pose['explore-parts'] = 1
      adapter.apply()
      const overlay = adapter.root.getObjectByName('workbench-highlight-overlay') as Group
      const paneCount = () => overlay.children.filter((c) => c.visible).length
      for (const { node } of f.product.presentation.hotspots) {
        adapter.select?.(node, 'assembly')
        expect(paneCount(), node).toBe(/__(windshield|quarter_window_)/.test(node) ? 1 : 0)
        const whole = meshes.filter((m) => m.layers.mask)
        expect(whole.length, node).toBeGreaterThan(0)
        expect(whole.length, node).toBeLessThan(meshes.length)
        expect(adapter.selectionBounds?.(box), node).toBe(true)
        expect(box.isEmpty()).toBe(false)
        expect(adapter.pickHotspot?.(ray, f.product.presentation.hotspots)).toBeUndefined()
        const layers = assemblyLayers(node)
        if (layers.length) {
          const visible = new Set<Mesh>()
          for (const layer of layers) {
            adapter.select?.(node, layer.id)
            const members = meshes.filter((m) => m.layers.mask)
            const glass = ['window', 'lens', 'glass'].includes(layer.id)
            expect(paneCount(), node + '/' + layer.id).toBe(glass ? 1 : 0)
            if (glass) {
              const pane = overlay.children.find((c) => c.visible) as Mesh
              expect(members.some((m) => m.geometry === pane.geometry)).toBe(true)
              if (!(pane.material instanceof MeshBasicMaterial)) throw Error('Missing glass tint')
              expect(pane.material.color.getHexString()).toBe('8bb6cc')
            }
            expect(members.length, node + '/' + layer.id).toBeGreaterThan(0)
            expect(adapter.selectionBounds?.(box)).toBe(true)
            expect(box.isEmpty()).toBe(false)
            for (const m of members) {
              expect(
                whole.includes(m) && layer.matches.test(m.name) && !visible.has(m),
                m.name,
              ).toBe(true)
              visible.add(m)
            }
          }
          expect(visible.size, node).toBe(whole.length)
        }
      }
      adapter.select?.()
      expect(meshes.map((m) => m.layers.mask)).toEqual(masks)
      expect(adapter.selectionBounds?.(box)).toBe(false)
      expect(meshes.every((m, i) => geometry[i] === m.geometry)).toBe(true)
      adapter.select?.('Motion__Door_1', 'window')
      adapter.select?.('ReventonPart__windshield')
      const highlight = overlay.children.find((c) => c.visible) as Mesh
      if (!(highlight.material instanceof MeshBasicMaterial)) throw Error('Missing part highlight')
      expect(highlight.material.color.getHexString()).toBe('e8c474')
      expect(highlight.material.opacity).toBe(0.115)
      adapter.select?.('Motion__Wheel_1_1', 'disc')
    } finally {
      adapter.dispose()
      expect(meshes.map((m) => m.layers.mask)).toEqual(masks)
    }
  })

  it('highlights ReventonPart__* via overlay without mutating shared materials and picks exploded parts', () => {
    const f = loadRealReventonModel()
    const adapter = bindReventon(f.product, f.source, f.model, f.release)
    try {
      const paintMat = (f.model.getObjectByName('fixed__20159') as Mesh)
        .material as MeshPhysicalMaterial
      const origEmissive = paintMat.emissive.clone()

      adapter.select?.('ReventonPart__front_hood')
      expect(paintMat.emissive.equals(origEmissive)).toBe(true)
      const overlay = adapter.root.getObjectByName('workbench-highlight-overlay') as Group
      expect(overlay).toBeDefined()
      expect(overlay.children.some((c) => c.visible)).toBe(true)

      adapter.pose['explore-parts'] = 1
      adapter.apply()
      const hoodCenter = worldBoundsOf(
        adapter.nodes.get('ReventonPart__front_hood') as Group,
      ).getCenter(new Vector3())
      const raycaster = new Raycaster(
        hoodCenter.clone().add(new Vector3(0, 2, 0)),
        new Vector3(0, -1, 0),
      )
      expect(adapter.pickHotspot?.(raycaster, f.product.presentation.hotspots)?.id).toBe(
        'front_hood',
      )

      adapter.select?.()
      expect(overlay.children.every((c) => !c.visible)).toBe(true)
    } finally {
      adapter.dispose()
    }
  })

  it('passes v3 presentation validation and Chinese copy checks with 40 hotspots and 9 landmark markers', () => {
    const raw: unknown = JSON.parse(
      readFileSync('server/src/main/resources/presentations/reventon-workbench-v1.json', 'utf8'),
    )
    const product = parseProduct(raw)
    expect(product.presentation.hotspots).toHaveLength(40)
    expect(product.presentation.hotspots.filter((h) => h.marker)).toHaveLength(9)
    expect(product.presentation.actions).toHaveLength(2)
    for (const h of product.presentation.hotspots) {
      expect(h.name.replaceAll('Reventón', '')).not.toMatch(/[A-Za-z]{4,}/)
      expect(h.description.replaceAll('Reventón', '')).not.toMatch(/[A-Za-z]{4,}/)
    }
    for (const g of product.presentation.guide) {
      expect(g.title.replaceAll('Reventón', '')).not.toMatch(/[A-Za-z]{4,}/)
      expect(g.description.replaceAll('Reventón', '')).not.toMatch(/[A-Za-z]{4,}/)
    }
  })
})
