import {
  Box3,
  BoxGeometry,
  CylinderGeometry,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
  type Object3D,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { TypewriterPart } from '../typewriterRig'

export const X = new Vector3(1, 0, 0)
export const Y = new Vector3(0, 1, 0)
export const Z = new Vector3(0, 0, 1)
export const rotation = (axis: Vector3, angle: number) =>
  new Quaternion().setFromAxisAngle(axis, angle)
export const dimensions = (node: Object3D) => {
  const box = new Box3()
  for (const surface of node.children) {
    if (!(surface instanceof Mesh)) throw Error('字机派生面必须直接挂在部件上')
    const geo: BufferGeometry = surface.geometry
    if (!geo.boundingBox) geo.computeBoundingBox()
    if (surface.matrixAutoUpdate) surface.updateMatrix()
    box.union(geo.boundingBox!.clone().applyMatrix4(surface.matrix))
  }
  if (box.isEmpty()) throw Error('打字机缺少曲面 ' + node.name)
  return box
}

// The source meshes stay with the loader. Derived surfaces borrow the audited
// finish materials, including all prior texture/finish changes.
export function createKit(parts: TypewriterPart[], nodes: Map<string, Object3D>) {
  const ordered = [...parts].sort((a, b) => a.id - b.id)
  if (ordered.length !== 572) throw Error('击字机构的部件数量与资源包不符')
  const materials = new Map<string, MeshStandardMaterial>()
  const objects = ordered.map((p, id) => {
    const n = nodes.get(p.node)
    if (!n || p.id !== id || n.userData.partId !== id) throw Error('击字机构节点与登记不符')
    for (const c of n.children)
      if (c instanceof Mesh && c.material instanceof MeshStandardMaterial)
        materials.set(c.material.name, c.material)
    return n
  })
  const snapshots = objects.map((node) => ({
    children: [...node.children],
    position: node.position.clone(),
    rotation: node.quaternion.clone(),
    scale: node.scale.clone(),
  }))
  const childUndo: (() => void)[] = []
  const buffers = new Map<string, BufferGeometry>()
  const replacement = new Set<number>()
  function editSurface(mesh: Mesh) {
    const geo: BufferGeometry = mesh.geometry,
      p = mesh.position.clone(),
      q = mesh.quaternion.clone(),
      s = mesh.scale.clone()
    childUndo.push(() => {
      mesh.geometry = geo
      mesh.position.copy(p)
      mesh.quaternion.copy(q)
      mesh.scale.copy(s)
    })
  }
  // Dynamic local surfaces share the batch buffers and remain pickable.
  function moving(mesh: Mesh) {
    const original = mesh.userData.movingSurface
    childUndo.push(() => {
      if (original === undefined) delete mesh.userData.movingSurface
      else mesh.userData.movingSurface = original
    })
    mesh.userData.movingSurface = true
  }
  function geometry(label: string, make: () => BufferGeometry) {
    let g = buffers.get(label)
    if (!g) {
      g = make()
      // The study finishes use a second UV set for their surface maps.
      // Keep the source's own second set on cloned shells.
      const uv = g.getAttribute('uv')
      if (uv && !g.hasAttribute('uv1')) g.setAttribute('uv1', uv)
      buffers.set(label, g)
    }
    return g
  }
  function replace(id: number, position: Vector3, quaternion = new Quaternion()) {
    const n = objects[id]!
    if (replacement.has(id)) throw Error('重复定义打字机机构 ' + id)
    replacement.add(id)
    n.clear()
    n.position.copy(position)
    n.quaternion.copy(quaternion)
    n.scale.setScalar(1)
    return n
  }
  function add(n: Object3D, g: BufferGeometry, mat: string, p: Vector3, q?: Quaternion) {
    const material = materials.get(mat)
    if (!material) throw Error('找不到击字机构材质 ' + mat)
    const mesh = new Mesh(g, material)
    mesh.name = n.name + '-action-' + n.children.length
    mesh.position.copy(p)
    if (q) mesh.quaternion.copy(q)
    n.add(mesh)
    return mesh
  }
  function block(
    n: Object3D,
    mat: string,
    p: Vector3,
    w: number,
    h: number,
    d: number,
    q?: Quaternion,
    round = 0,
  ) {
    const g = round
      ? geometry(
          ['round', w, h, d, round].join('/'),
          () => new RoundedBoxGeometry(w, h, d, 2, round),
        )
      : geometry('block', () => new BoxGeometry(1, 1, 1))
    const mesh = add(n, g, mat, p, q)
    if (!round) mesh.scale.set(w, h, d)
    return mesh
  }
  function pin(n: Object3D, mat: string, p: Vector3, r: number, length: number, q?: Quaternion) {
    const g = geometry('pin', () => new CylinderGeometry(1, 1, 1, 16))
    const mesh = add(n, g, mat, p, q)
    mesh.scale.set(r, length, r)
    return mesh
  }
  function ball(n: Object3D, mat: string, p: Vector3, r: number) {
    const mesh = add(
      n,
      geometry('ball', () => new SphereGeometry(1, 12, 8)),
      mat,
      p,
    )
    mesh.scale.setScalar(r)
    return mesh
  }
  function beam(n: Object3D, mat: string, a: Vector3, b: Vector3, w: number, d: number) {
    const v = b.clone().sub(a)
    return block(
      n,
      mat,
      a.clone().lerp(b, 0.5),
      w,
      v.length(),
      d,
      new Quaternion().setFromUnitVectors(Y, v.normalize()),
    )
  }
  let released = false
  function dispose() {
    if (released) return
    released = true
    for (const undo of childUndo) undo()
    objects.forEach((n, i) => {
      const s = snapshots[i]!
      n.clear()
      for (const c of s.children) n.add(c)
      n.position.copy(s.position)
      n.quaternion.copy(s.rotation)
      n.scale.copy(s.scale)
    })
    for (const g of buffers.values()) g.dispose()
    buffers.clear()
  }
  return {
    ordered,
    moving,
    objects,
    geometry,
    add,
    block,
    pin,
    ball,
    beam,
    editSurface,
    replace,
    dispose,
    replacement,
  }
}
export type Kit = ReturnType<typeof createKit>
