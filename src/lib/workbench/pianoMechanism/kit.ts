import {
  Box3,
  DataTexture,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Vector3,
  type BufferGeometry,
  type Object3D,
} from 'three'
import { grain } from './grain'
import { Solid, swatches } from './solid'
import type { PianoPart } from '../pianoRig'
import { register } from './register'

export type Rigid = Mesh<BufferGeometry, MeshStandardMaterial>
export function pivot(m: Matrix4, x: number, y: number, a: number) {
  const c = Math.cos(a),
    s = Math.sin(a)
  m.set(c, -s, 0, x * (1 - c) + y * s, s, c, 0, y * (1 - c) - x * s, 0, 0, 1, 0, 0, 0, 0, 1)
  return m
}
function finishData() {
  const data = new Uint8Array(swatches.length * 4)
  for (const [i, [, rough, metal]] of swatches.entries()) {
    data.set([255, Math.round(rough * 255), Math.round(metal * 255), 255], 4 * i)
  }
  const map = new DataTexture(data, swatches.length, 1)
  map.needsUpdate = true
  return map
}
export function buildKit(parts: readonly PianoPart[], source: ReadonlyMap<string, Object3D>) {
  const registration = register(parts)
  const group = new Group()
  group.name = 'piano-fitted-study'
  const bodies = parts.map((p, i) => {
    const root = new Group()
    root.name = p.node
    root.userData.pianoPart = p.node
    root.userData.sourcePart = p.id
    root.matrixAutoUpdate = false
    group.add(root)
    return { i, root, meshes: [] as Rigid[], box: new Box3(), center: new Vector3(), name: p.node }
  })
  const materialMap = finishData(),
    timber = grain()
  const surface = new MeshStandardMaterial({
    vertexColors: true,
    map: timber,
    metalness: 1,
    roughness: 1,
    roughnessMap: materialMap,
    metalnessMap: materialMap,
  })
  surface.name = 'piano-study'
  const buffers = new Set<BufferGeometry>()
  const borrowed = new Map<MeshStandardMaterial, [boolean, boolean, number, number]>()
  let triangles = 0
  function add(id: number, geometry: BufferGeometry, mat: MeshStandardMaterial, role: string) {
    const b = bodies[id]!
    const m = new Mesh(geometry, mat)
    m.name = b.name + '__' + b.meshes.length + '_' + role
    m.matrixAutoUpdate = false
    m.userData.pianoPart = b.name
    m.castShadow = true
    m.receiveShadow = true
    b.root.add(m)
    b.meshes.push(m)
    geometry.computeBoundingBox()
    b.box.union(geometry.boundingBox!)
    b.box.getCenter(b.center)
    triangles += (geometry.index?.count ?? geometry.getAttribute('position').count) / 3
    return m
  }
  function solid(id: number, role: string, s: Solid, material?: number) {
    const geometry = s.bake()
    buffers.add(geometry)
    if (material !== undefined && source.size) {
      const mat = original(material).material
      if (mat.map) {
        const uv = geometry.getAttribute('uv'),
          p = geometry.getAttribute('position')
        for (let i = 0; i < p.count; i++)
          uv.setXY(
            i,
            p.getX(i) * 0.37 + p.getZ(i) * 0.1 + 0.38,
            p.getZ(i) * 0.44 - p.getX(i) * 0.12 + 0.51,
          )
      }
      return add(id, geometry, mat, role)
    }
    return add(id, geometry, surface, role)
  }
  function original(k: number) {
    const m = source.get('piano-surface-' + k)
    if (!(m instanceof Mesh) || !(m.material instanceof MeshStandardMaterial))
      throw Error('钢琴原始表面缺失 ' + k)
    if (!borrowed.has(m.material)) {
      borrowed.set(m.material, [
        m.material.transparent,
        m.material.depthWrite,
        m.material.opacity,
        m.material.envMapIntensity,
      ])
      m.material.transparent = false
      m.material.depthWrite = true
      m.material.opacity = 1
      if (typeof m.material.userData.sourceEnvMapIntensity === 'number')
        m.material.envMapIntensity = m.material.userData.sourceEnvMapIntensity
    }
    return m as Rigid
  }
  function retain(id: number, ids: readonly number[], fit?: (p: Vector3, k: number) => void) {
    const meshes: Rigid[] = []
    for (const k of ids) {
      const raw = original(k)
      if (raw.userData.pianoPart !== bodies[id]!.name) throw Error('钢琴来源表面与部件不对应 ' + k)
      const m = raw.geometry.clone()
      buffers.add(m)
      // Recovered case is right-handed in XYZ but its long spine
      // was on the treble side. Reverse lateral coordinates and winding together.
      m.morphAttributes = {}
      m.scale(1, 1, -1)
      const pos = m.getAttribute('position')
      const p = new Vector3()
      if (fit)
        for (let i = 0; i < pos.count; i++) {
          p.fromBufferAttribute(pos, i)
          fit(p, k)
          pos.setXYZ(i, p.x, p.y, p.z)
        }
      const a = new Vector3(),
        b = new Vector3(),
        c = new Vector3(),
        index: number[] = []
      const count = m.index?.count ?? pos.count
      for (let j = 0; j < count; j += 3) {
        const x = m.index?.getX(j) ?? j,
          y = m.index?.getX(j + 1) ?? j + 1,
          z = m.index?.getX(j + 2) ?? j + 2
        a.fromBufferAttribute(pos, x)
        b.fromBufferAttribute(pos, y)
        c.fromBufferAttribute(pos, z)
        if (b.sub(a).cross(c.sub(a)).lengthSq() > 1e-22) index.push(x, z, y)
      }
      if (!index.length) throw Error('钢琴表面为空 ' + k)
      m.setIndex(index)
      m.computeBoundingSphere()
      meshes.push(add(id, m, raw.material, 'original-' + k))
    }
    return meshes
  }
  function dispose() {
    group.removeFromParent()
    for (const b of bodies) {
      b.root.clear()
      b.meshes.length = 0
    }
    group.clear()
    buffers.forEach((g) => g.dispose())
    buffers.clear()
    surface.dispose()
    timber.dispose()
    materialMap.dispose()
    for (const [m, [transparent, depthWrite, opacity, env]] of borrowed) {
      m.transparent = transparent
      m.depthWrite = depthWrite
      m.opacity = opacity
      m.envMapIntensity = env
    }
    borrowed.clear()
  }
  return {
    registration,
    surface,
    group,
    bodies,
    solid,
    retain,
    original,
    get triangles() {
      return triangles
    },
    dispose,
  }
}
export type Kit = ReturnType<typeof buildKit>
export type Body = Kit['bodies'][number]
