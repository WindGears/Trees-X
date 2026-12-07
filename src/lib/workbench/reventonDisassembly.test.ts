import { readFileSync } from 'node:fs'
import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  PropertyBinding,
  Quaternion,
  Raycaster,
  Vector3,
} from 'three'
import { describe, expect, it, vi } from 'vitest'
import { parseProduct } from './api'
import { bindReventon } from './reventonAdapter'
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

function loadRealReventonModel(path = 'public/models/reventon-runtime-v2/reventon.glb') {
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

describe('Reventon multi-layer disassembly on real GLB geometry', () => {
  it('conserves exact 1,500,363 triangles and 2,998 sourceObjects with zero-copy shared attributes', () => {
    const f = loadRealReventonModel()
    const origFixed20159 = f.model.getObjectByName('fixed__20159') as Mesh
    const origPosAttr = origFixed20159.geometry.getAttribute('position')
    const adapter = bindReventon(f.product, f.source, f.model, f.release)
    try {
      expect(adapter.root.userData.triangles).toBe(1_500_363)
      expect(adapter.root.userData.sourceObjects).toBe(2998)
      expect(adapter.root.userData.finishBinding).toEqual({
        corrected: true,
        materials: [
          'Reventon / fixed / 20159',
          'Reventon / door_1 / 20159',
          'Reventon / door_-1 / 20159',
          'Reventon / rear_cover_assembly / 20159',
        ],
      })

      // Every hotspot node resolves cleanly in adapter.nodes
      for (const hotspot of f.product.presentation.hotspots) {
        expect(adapter.nodes.has(hotspot.node), hotspot.id).toBe(true)
      }

      // Hood includes VPB 25066 (1329) + hood liner (3912) + front crest (1611 + 86) = 6938 tris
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
      expect(hoodTris).toBe(1329 + 3912 + 1611 + 86)
      expect(paintMeshInHood).toBeDefined()
      expect(paintMeshInHood!.geometry.getAttribute('position')).toBe(origPosAttr)

      // Recoloring body finish updates split paint panels uniformly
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

  it('maintains >= 0.25m V12-to-rear-cover clearance, 5-layer outward wheels, and ground clearance', () => {
    const f = loadRealReventonModel()
    const adapter = bindReventon(f.product, f.source, f.model, f.release)
    try {
      const wheelRestX = new Map<string, number>()
      for (const wName of [
        'Motion__Wheel_1_1',
        'Motion__Wheel_-1_1',
        'Motion__Wheel_1_-1',
        'Motion__Wheel_-1_-1',
      ]) {
        const wheel = adapter.nodes.get(wName) as Group
        const caliper = wheel.children.find((c) => c.name.endsWith('__18029')) as Mesh
        wheelRestX.set(wName, worldBoundsOf(caliper).getCenter(new Vector3()).x)
      }

      adapter.pose['explore-parts'] = 1
      adapter.apply()

      // Rear cover strictly clears above V12 intake (>= 0.25m gap), glass louvers above frame
      const rearCover = adapter.nodes.get('Motion__Rear_cover_assembly') as Group
      const rearGlass = adapter.nodes.get('rear_cover_assembly__19300') as Mesh
      const rearFrame = adapter.nodes.get('rear_cover_assembly__20159') as Mesh
      const v12Intake = adapter.nodes.get('ReventonPart__v12_intake') as Group
      const v12Block = adapter.nodes.get('ReventonPart__v12_block') as Group
      const v12Plumbing = adapter.nodes.get('ReventonPart__v12_plumbing') as Group

      const coverBox = worldBoundsOf(rearCover)
      const intakeBox = worldBoundsOf(v12Intake)
      const blockBox = worldBoundsOf(v12Block)
      const plumbingBox = worldBoundsOf(v12Plumbing)
      expect(coverBox.min.y - intakeBox.max.y).toBeGreaterThanOrEqual(0.25)
      expect(worldBoundsOf(rearGlass).min.y).toBeGreaterThan(worldBoundsOf(rearFrame).min.y)
      expect(intakeBox.getCenter(new Vector3()).y).toBeGreaterThan(
        blockBox.getCenter(new Vector3()).y,
      )
      expect(blockBox.getCenter(new Vector3()).y).toBeGreaterThan(
        plumbingBox.getCenter(new Vector3()).y,
      )

      // All 4 wheels explode outward along local axle into 5 ordered layers above ground
      for (const wName of [
        'Motion__Wheel_1_1',
        'Motion__Wheel_-1_1',
        'Motion__Wheel_1_-1',
        'Motion__Wheel_-1_-1',
      ]) {
        const wheel = adapter.nodes.get(wName) as Group
        const sign = wName.includes('Wheel_1_') ? 1 : -1
        const tire = wheel.children.find((c) => /__(15411|15491)$/.test(c.name)) as Mesh
        const badge = wheel.children.find((c) => c.name.endsWith('__16183')) as Mesh
        const rim = wheel.children.find((c) => c.name.endsWith('__15731')) as Mesh
        const rotor = wheel.children.find((c) => /__(15889|16102)$/.test(c.name)) as Mesh
        const caliper = wheel.children.find((c) => c.name.endsWith('__18029')) as Mesh

        const tireBox = worldBoundsOf(tire)
        const badgeBox = worldBoundsOf(badge)
        const rimBox = worldBoundsOf(rim)
        const rotorBox = worldBoundsOf(rotor)
        const caliperBox = worldBoundsOf(caliper)

        const tireX = tireBox.getCenter(new Vector3()).x * sign
        const badgeX = badgeBox.getCenter(new Vector3()).x * sign
        const rimX = rimBox.getCenter(new Vector3()).x * sign
        const rotorX = rotorBox.getCenter(new Vector3()).x * sign
        const caliperX = caliperBox.getCenter(new Vector3()).x * sign

        expect(tireX, wName).toBeGreaterThan(badgeX)
        expect(badgeX, wName).toBeGreaterThan(rimX)
        expect(rimX, wName).toBeGreaterThan(rotorX)
        expect(rotorX, wName).toBeGreaterThan(caliperX)
        expect(caliperX - wheelRestX.get(wName)! * sign, wName).toBeGreaterThan(0.15)
        expect(tireBox.min.y, wName).toBeGreaterThanOrEqual(-0.02)
      }

      // Rear diffuser stays above ground
      const diffuserBox = worldBoundsOf(adapter.nodes.get('ReventonPart__rear_diffuser') as Group)
      expect(diffuserBox.min.y).toBeGreaterThanOrEqual(0)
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

  it('passes v3 presentation validation and Chinese copy checks with 9 landmark markers', () => {
    const raw: unknown = JSON.parse(
      readFileSync('server/src/main/resources/presentations/reventon-workbench-v1.json', 'utf8'),
    )
    const product = parseProduct(raw)
    expect(product.presentation.hotspots).toHaveLength(25)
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
