import { Box3, Matrix4, Mesh, Vector3, type Object3D } from 'three'
import { redrawPlates } from './profiles'
import { fitHardware } from './fasteners'
import { type Kit } from './kit'

export const isFoot = (i: number) => i >= 515 && i <= 518
const at = (x: number, y: number, z: number) => new Vector3(x, y, z)

function bounds(node: Object3D) {
  const box = new Box3()
  const transform = new Matrix4()
  const point = new Vector3()
  node.updateMatrix()
  for (const child of node.children) {
    if (!(child instanceof Mesh)) throw Error('参考件表面缺失')
    child.updateMatrix()
    transform.multiplyMatrices(node.matrix, child.matrix)
    const xyz = child.geometry.getAttribute('position')
    for (let i = 0; i < xyz.count; i++)
      box.expandByPoint(point.fromBufferAttribute(xyz, i).applyMatrix4(transform))
  }
  return box
}

// Unassigned parts reconstructed from a parts photograph have no verified
// mounting location. Keep them as two ordered reference inserts below the
// working mechanism instead of pretending that 200 fittings share a joint.
// The uniform scale belongs to each insert, never to a moving linkage.
function insert(nodes: Object3D[], y: number) {
  const entries = nodes.map((n) => {
    const box = bounds(n)
    const offset = box.getCenter(new Vector3()).setY(box.min.y).sub(n.position)
    return { n, size: box.getSize(new Vector3()), offset, x: 0, z: 0 }
  })
  entries.sort((a, b) => b.size.z - a.size.z)
  const gutter = 0.037
  for (let k = 100; k > 0; k--) {
    const scale = k / 100
    let x = 0,
      z = 0,
      depth = 0
    for (const entry of entries) {
      const w = entry.size.x * scale,
        d = entry.size.z * scale
      if (x + w > 7.85) {
        x = 0
        z += depth + gutter
        depth = 0
      }
      entry.x = x + w / 2
      entry.z = z + d / 2
      depth = Math.max(depth, d)
      x += w + gutter
    }
    const length = z + depth
    if (length > 6.65) continue
    for (const { n, x, z, offset } of entries) {
      n.scale.setScalar(scale)
      n.position.set(x - 3.925, y, z - length / 2).addScaledVector(offset, -scale)
    }
    return scale
  }
  throw Error('参考件无法装入底层托盘')
}

function keyBed(kit: Kit) {
  // A return flange and four corner standoffs support the working keys.
  // The opening below them houses the separate reference inserts.
  const pan = kit.replace(223, at(0, 0.702, 0))
  kit.block(pan, 'iron', at(0, 0, 0), 7.96, 0.032, 6.98, undefined, 0.014)
  // Two removable reference trays. No unassigned contour is passed off
  // as a mounted part of the drive train.
  for (const [id, y, d] of [
    [193, 0.295, 4.78],
    [209, 0.501, 6.65],
  ] as const) {
    const tray = kit.replace(id, at(0, y, 0))
    kit.block(tray, 'iron', at(0, 0, 0), 7.864, 0.018, d, undefined, 0.007)
    kit.block(tray, 'brass', at(0, 0, d / 2), 0.75, 0.018, 0.011)
  }
  for (const sign of [-1, 1]) {
    kit.block(pan, 'iron', at(sign * 2.045, 0.092, 2.7), 0.05, 0.184, 0.11)
    kit.block(pan, 'brass', at(sign * 2.045, 0.192, 2.7), 0.05, 0.031, 0.105)
  }
  for (const x of [-1, 1]) {
    kit.block(pan, 'iron', at(3.691 * x, 0.106, -3.442), 0.143, 0.194, 0.105)
    kit.block(pan, 'brass', at(3.691 * x, 0.216, -3.448), 0.12, 0.038, 0.111)
    kit.block(pan, 'steel', at(3.961 * x, 0.067, 0), 0.038, 0.14, 6.96, undefined, 0.008)
    kit.block(pan, 'iron', at(3.92 * x, 0.024, 0), 0.074, 0.045, 6.95)
    for (const z of [-2.6, 2.6]) {
      kit.pin(pan, 'iron', at(3.982 * x, -0.215, z), 0.04, 0.407)
      kit.pin(pan, 'brass', at(3.982 * x, -0.382, z), 0.042, 0.035)
    }
  }
  for (const i of [56, 68, 69, 81, 82, 93]) {
    const key = kit.objects[i]!
    const length = key.position.y - 1.391
    kit.block(key, 'steel', at(0, -0.392 - length / 2, 0), 0.067, length, 0.1)
    kit.block(key, 'iron', at(0, -0.387 - length, 0), 0.097, 0.043, 0.265)
  }
}

export function buildBed(kit: Kit) {
  keyBed(kit)
  // Preserve the upper face against the four standoffs. The rubber rests
  // on the same plane (0.058) as each loose part at the end of the route.
  for (const pad of kit.objects.slice(515, 519)) {
    pad.position.y = 0.169
    pad.scale.y *= 1.11
  }
  const upper: Object3D[] = [],
    lower: Object3D[] = []
  const o = kit.objects
  for (const p of kit.ordered) {
    const i = p.id,
      n = o[i]!
    if (i < 115 || kit.replacement.has(i) || isFoot(i)) continue
    if (p.group === 'hardware') lower.push(n)
    else upper.push(n)
  }
  redrawPlates(kit)
  fitHardware(kit)
  const lowerScale = insert(lower, 0.307),
    upperScale = insert(upper, 0.513)
  return { lower, upper, lowerScale, upperScale }
}
