import { Box3, Group, Matrix4, Mesh, Vector3 } from 'three'
import { phase } from './drive'
import type { Kit } from './kit'
import { course } from './scale'

const x = (angle: number) => new Matrix4().makeRotationX((angle * Math.PI) / 180)
const y = (angle: number) => new Matrix4().makeRotationY((angle * Math.PI) / 180)
const z = (angle: number) => new Matrix4().makeRotationZ((angle * Math.PI) / 180)
const side = x(-90)
const normal = new Matrix4()
const deck = -0.0034
export function atlas(kit: Kit) {
  const table = new Group(),
    main = kit.group
  main.matrixAutoUpdate = table.matrixAutoUpdate = false
  table.name = 'piano-parts-table'
  const catalog = kit.bodies.map(() => [] as Mesh[])
  const v = new Vector3(),
    m = new Matrix4(),
    box = new Box3(),
    delta = new Vector3()
  let height = 0
  // Measure the actual rotated vertices once. Long tapered parts may have a
  // very different resting plane from a rotated axis-aligned bounding box.
  function place(i: number, X: number, Z: number, r = normal) {
    const part = kit.bodies[i]!
    if (catalog[i]!.length) throw Error('钢琴平铺编号重复 ' + i)
    box.makeEmpty()
    for (const o of part.meshes) {
      m.multiplyMatrices(r, o.matrix)
      const p = o.geometry.getAttribute('position')
      for (let k = 0; k < p.count; k++)
        box.expandByPoint(v.fromBufferAttribute(p, k).applyMatrix4(m))
    }
    box.getCenter(delta)
    delta.set(X - 5.67 - delta.x, deck - box.min.y, Z - 3.22 - delta.z)
    height = Math.max(height, box.max.y - box.min.y)
    for (const o of part.meshes) {
      const copy = new Mesh(o.geometry, o.material)
      copy.name = o.name + '__table'
      copy.userData.pianoPart = part.name
      copy.castShadow = true
      copy.receiveShadow = true
      copy.matrixAutoUpdate = false
      copy.matrix.makeTranslation(delta.x, delta.y, delta.z).multiply(r).multiply(o.matrix)
      catalog[i]!.push(copy)
      table.add(copy)
    }
  }
  // A 1:1 plan at common scale. Large contours, then keyboard/action in
  // order of pitch, then strings and the supporting hardware.
  place(684, 1.63, 0.973)
  place(435, 4.556, 0.972, x(34))
  place(434, 6.062, 0.972, x(34))
  place(18, 7.65, 0.905)
  place(102, 10.187, 0.75)
  place(534, 7.48, 1.84)
  place(103, 10.19, 1.646, y(-36))
  place(157, 10.18, 1.865, y(-59))
  place(240, 1.128, 2.779)
  const ribs = kit.bodies[105]!.center,
    lining = kit.bodies[240]!.center
  place(105, 1.128 + ribs.x - lining.x, 2.779 + ribs.z - lining.z)
  for (const [k, i] of [0, 37, 87, 106, 132, 142].entries()) place(i, 0.235 + k * 0.357, 3.76, side)
  place(422, 2.643, 2.98)
  place(651, 3.133, 2.98)
  let along = 3.248
  for (const i of [421, 423, 3, 7, 67, 90, 17, 436, 34, 118, 717]) {
    const d = kit.bodies[i]!.box.getSize(v).x
    place(i, along + d / 2, 2.98)
    along += d + 0.023
  }
  for (const { i, slot } of kit.registration.notes) {
    place(slot.key, 4.505 + 0.721 * Math.floor(i / 22), 2.11 + (i % 22) * 0.085, side)
    place(slot.front, 7.241 + 0.344 * Math.floor(i / 44), 2.081 + (i % 44) * 0.0432)
    place(slot.hammer, 7.928 + 0.234 * Math.floor(i / 13), 2.12 + (i % 13) * 0.148, side)
    place(slot.wippen, 9.576 + 0.197 * Math.floor(i / 18), 2.115 + (i % 18) * 0.103, side)
    place(slot.check, 10.568, 2.088 + i * 0.0213, z(-90))
    place(slot.tuning, 10.841 + 0.214 * Math.floor(i / 44), 2.108 + (i % 44) * 0.042)
    if (slot.under !== undefined)
      place(slot.under, 5.019 + 0.195 * Math.floor(i / 36), 4.179 + (i % 36) * 0.062, side)
    if (slot.damper !== undefined)
      place(slot.damper, 4.365 + 0.315 * Math.floor(i / 36), 4.179 + (i % 36) * 0.062, z(90))
    const angle = Math.atan(course(i).slope)
    const r = side.clone().multiply(new Matrix4().makeRotationY(angle))
    if (i < 20) place(slot.strings, 1.275, 4.196 + i * 0.065, r)
    else if (i < 39) place(slot.strings, 1.275, 5.508 + (i - 20) * 0.046, r)
    else place(slot.strings, 3.354, 4.187 + (i - 39) * 0.045, r)
  }
  place(431, 5.547, 5.205, z(-70))
  place(432, 5.759, 5.204)
  place(433, 5.842, 5.203)
  place(425, 5.974, 5.204)
  place(428, 6.094, 5.204)
  place(465, 6.184, 4.695, x(-70.5))
  place(466, 6.183, 5.886, y(90))
  place(678, 6.509, 4.892, z(-76))
  place(679, 6.804, 4.89)
  place(709, 6.945, 4.892)
  place(710, 7.11, 4.892)
  for (let i = 0; i < 2; i++) {
    place(i ? 680 : 675, 6.56 + i * 0.407, 5.75)
    place(i ? 683 : 673, 6.56 + i * 0.407, 5.98)
    place(i ? 760 : 759, 7.951, 5.021 + i * 0.19, z(-61.7))
  }
  place(718, 7.949, 4.56, z(-90))
  for (let i = 0; i < 3; i++) {
    place([462, 533, 584][i]!, 8.703 + 0.079 * i, 1.84, x(34))
    place([719, 721, 724][i]!, 9.189, 4.587 + i * 0.646, z(-90))
    place([726, 723, 725][i]!, 9.832, 4.587 + i * 0.646)
    place([817, 818, 820][i]!, 10.107, 4.587 + i * 0.646, z(-90))
    place([809, 811, 814][i]!, 7.953, 5.43 + i * 0.124)
    place(756 + i, 7.951, 5.903 + i * 0.089, z(-90))
  }
  if (catalog.some((a) => !a.length) || height > 0.55)
    throw Error('钢琴平铺结构不完整或高度超出规定')
  // The atlas is a second representation, not a trajectory for extracting
  // press fits from their bores. Rise and spread on separate height planes.
  // Both share geometry and materials. Only the transition needs both draws.
  function apply(t: number) {
    const q = phase(t, 6.18, 7),
      s = 1 - q
    main.visible = s > 0
    table.visible = q > 0
    main.matrix.makeScale(s, s, s).setPosition(0, 0.97 * q, 0)
    table.matrix.makeScale(q, q, q).setPosition(0, deck * (1 - q), 0)
  }
  apply(0)
  return {
    table,
    catalog,
    apply,
    height,
    dispose() {
      table.removeFromParent()
      table.clear()
    },
  }
}
