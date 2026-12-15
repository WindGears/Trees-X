import { Mesh, type BufferGeometry, type Group, type Object3D } from 'three'
import { carIndexView, disposeIndexView, type Span } from '../reventon/indexView'
import type { ReventonPartId } from './reventonDisassembly'
import { fixedBatches } from './reventonGeometryMap'

type Division = readonly [number, number, string]

// Source-object boundaries differ across the two mirrored doors. The mirror
// bracket, shell and reflective insert must travel as one unit.
const mirrorRanges: Record<string, readonly Division[]> = {
  door_1__15023: [
    [2806, 2979, 'mirror'],
    [2999, 3068, 'mirror'],
    [9382, 9598, 'mirror'],
  ],
  'door_-1__15023': [
    [2362, 2535, 'mirror'],
    [8621, 8690, 'mirror'],
    [9382, 9598, 'mirror'],
  ],
  door_1__15731: [[2583, 4332, 'mirror']],
  'door_-1__15731': [[2583, 4332, 'mirror']],
}
const frontHardware: readonly Division[] = [
  [0, 279, 'rim'],
  [409, 1934, 'rim'],
  [1934, 6282, 'finbolts'],
  [6282, 9124, 'rim'],
]
const rearHardware: readonly Division[] = [
  [0, 330, 'rim'],
  [330, 4678, 'finbolts'],
  [4678, 6267, 'rim'],
  [6397, 9124, 'rim'],
]

export function partitionCar(
  nodes: Map<string, Object3D>,
  part: (id: ReventonPartId) => Group,
  restores: (() => void)[],
) {
  const slices: BufferGeometry[] = []
  // Restoring the loader mesh must precede disposal of all borrowed views.
  restores.push(() => {
    for (const geometry of slices) disposeIndexView(geometry)
    slices.length = 0
  })
  function divide(name: string, triangles: number, ranges: readonly Division[], fixed: boolean) {
    const mesh = nodes.get(name)
    if (!(mesh instanceof Mesh) || !mesh.parent || mesh.geometry.index?.count !== triangles * 3)
      return
    const source: BufferGeometry = mesh.geometry
    const parent = mesh.parent
    const spans = new Map<string, Span[]>()
    const add = (label: string, start: number, end: number) => {
      const list = spans.get(label)
      if (list) list.push([start, end])
      else spans.set(label, [[start, end]])
    }
    let cursor = 0
    for (const [start, end, label] of ranges) {
      if (start < cursor || end <= start || end > triangles)
        throw new Error('Invalid Reventón index range: ' + name)
      if (start > cursor) add('', cursor, start)
      add(label, start, end)
      cursor = end
    }
    if (cursor < triangles) add('', cursor, triangles)
    const original = spans.has('') ? '' : ranges[0]![2]
    for (const [label, intervals] of spans) {
      const door =
        label === 'door_mount_left'
          ? nodes.get('Motion__Door_-1')
          : label === 'door_mount_right'
            ? nodes.get('Motion__Door_1')
            : undefined
      const target =
        label && fixed && !label.startsWith('door_mount_')
          ? part(`ReventonPart__${label}` as ReventonPartId)
          : parent
      let geometry = source
      if (spans.size > 1) {
        geometry = carIndexView(source, intervals)
        slices.push(geometry)
      }
      if (label === original) {
        mesh.geometry = geometry
        if (parent !== target) target.add(mesh)
        restores.push(() => {
          mesh.geometry = source
          if (parent !== target) parent.add(mesh)
        })
      } else {
        const sibling = new Mesh(geometry, mesh.material)
        sibling.name = `${name}__${label}`
        sibling.position.copy(mesh.position)
        sibling.quaternion.copy(mesh.quaternion)
        sibling.scale.copy(mesh.scale)
        sibling.castShadow = mesh.castShadow
        sibling.receiveShadow = mesh.receiveShadow
        sibling.userData = { ...mesh.userData, source_object_count: 0 }
        target.add(sibling)
        // The mount and its two fasteners are authored in body space. Transfer
        // the whole set to the real door pivot without changing the rest pose.
        if (door) door.attach(sibling)
        nodes.set(sibling.name, sibling)
        restores.push(() => sibling.removeFromParent())
      }
    }
  }
  for (const [name, batch] of Object.entries(fixedBatches))
    divide(name, batch.triangles, batch.spans, true)
  for (const [name, ranges] of Object.entries(mirrorRanges))
    divide(name, name.endsWith('__15731') ? 4332 : 9598, ranges, false)
  for (const side of ['1', '-1']) {
    divide(`wheel_${side}_1__15023`, 12584, frontHardware, false)
    divide(`wheel_${side}_-1__15023`, side === '1' ? 18598 : 18766, rearHardware, false)
  }
}
