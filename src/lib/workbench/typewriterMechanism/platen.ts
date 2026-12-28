import { ExtrudeGeometry, Mesh, Path, Shape, Vector3, Quaternion } from 'three'
import { pitch } from './escapement'
import { X, Y, Z, rotation, type Kit } from './kit'

const at = (x: number, y: number, z: number) => new Vector3(x, y, z)
const axle = rotation(Z, Math.PI / 2)
const rollerRadius = 0.17
const platenRadius = 0.44

// Bearing cheeks sit between the original core and the two knobs. A short
// journal on each removable knob passes right through the bore. The shoulders
// can now carry the platen, without pulling a full axle through a solid slab.
function journals(kit: Kit) {
  const o = kit.objects
  const bearing = kit.geometry('carriage-cheek', () => {
    const s = new Shape(),
      hole = new Path()
    s.moveTo(-0.55, -0.526)
    s.lineTo(0.665, -0.526)
    s.lineTo(0.665, 0.193)
    s.quadraticCurveTo(0.665, 0.361, 0.49, 0.361)
    s.lineTo(-0.343, 0.361)
    s.quadraticCurveTo(-0.55, 0.361, -0.55, 0.183)
    s.closePath()
    hole.absarc(0, 0, 0.083, 0, Math.PI * 2)
    s.holes.push(hole)
    return new ExtrudeGeometry(s, {
      depth: 0.17,
      curveSegments: 20,
      bevelSegments: 2,
      bevelThickness: 0.003,
      bevelSize: 0.003,
    })
      .translate(0, 0, -0.085)
      .rotateY(Math.PI / 2)
  })
  const rim = kit.geometry('bearing-rim', () => {
    const s = new Shape(),
      hole = new Path()
    s.absarc(0, 0, 0.137, 0, Math.PI * 2)
    hole.absarc(0, 0, 0.08, 0, Math.PI * 2)
    s.holes.push(hole)
    return new ExtrudeGeometry(s, { depth: 0.016, curveSegments: 16, bevelEnabled: false })
      .translate(0, 0, -0.008)
      .rotateY(Math.PI / 2)
  })
  const deck = o[103]!
  for (const side of [-1, 1]) {
    const knob = o[side < 0 ? 105 : 106]!
    const cheek = deck.children[side < 0 ? 1 : 6]!
    if (!(cheek instanceof Mesh)) throw Error('缺少压纸滚筒支座')
    kit.editSurface(cheek)
    cheek.geometry = bearing
    cheek.position.set(side * 5.016, 0.52, 0.06)
    cheek.scale.setScalar(1)
    kit.add(deck, rim, 'steel', at(side * 5.108, 0.52, 0.06))
    kit.pin(knob, 'steel', at(-side * 0.365, 0, 0), 0.075, 0.244, axle)
    // Stops and index rail are tied to the lip of the carriage.
    kit.block(deck, 'iron', at(side * 4.05, 0.014, 0.396), 0.091, 0.037, 0.177)
    kit.block(deck, 'goldChrome', at(side * 4.05, 0.056, 0.465), 0.09, 0.068, 0.039)
  }
  // The original ticks were spaced 0.095 units apart, so a typed character
  // did not line up with the next graduation. Seat them into the brass lip.
  for (const mark of o[108]!.children.slice(1, 90)) {
    if (!(mark instanceof Mesh)) throw Error('缺少滑架刻度')
    kit.editSurface(mark)
    mark.position.x *= pitch / 0.095
    mark.position.y -= 0.0016
  }
  const lever = o[109]!
  kit.pin(lever, 'iron', at(0, -0.056, 0), 0.039, 0.108)
  kit.pin(lever, 'goldChrome', at(0, -0.089, 0), 0.062, 0.04)
  const back = o[95]!
  const q = back.quaternion.clone().invert()
  for (const side of [-1, 1]) {
    const a = at(side * 3.95, 3.756, -3.754)
      .sub(back.position)
      .applyQuaternion(q)
    const b = at(side * 3.95, 3.337, -3.153)
      .sub(back.position)
      .applyQuaternion(q)
    kit.beam(back, 'iron', a, b, 0.084, 0.056)
    kit.pin(back, 'steel', b, 0.03, 0.094, q.clone().multiply(axle))
  }
}

export function fitPlaten(kit: Kit) {
  journals(kit)
  const bail = kit.objects[107]!
  // Keep the rollers tangent to the rubber sleeve with a small paper gap.
  // A larger decorative end washer would hold the rubber off the paper.
  const dy = 0.31
  const dz = Math.sqrt((platenRadius + rollerRadius + 0.003) ** 2 - dy ** 2)
  bail.position.set(0, 3.83 + dy, -2.64 + dz)
  const rolls: { mesh: Mesh; rest: Quaternion }[] = []
  for (const [i, m] of bail.children.entries()) {
    if (!(m instanceof Mesh) || i === 0) continue
    kit.editSurface(m)
    if (i >= 7) {
      const sign = Math.sign(m.position.x)
      const a = at(sign * 4.62, 0, 0),
        b = at(sign * 4.908, -0.108, -0.039)
      const v = b.clone().sub(a)
      m.position.copy(a).lerp(b, 0.5)
      m.scale.set(0.036, v.length(), 0.036)
      m.quaternion.setFromUnitVectors(Y, v.normalize())
    } else if (i === 1 || i === 4) {
      kit.moving(m)
      rolls.push({ mesh: m, rest: m.quaternion.clone() })
    } else m.scale.set(0.149, m.scale.y, 0.149)
  }
  const spin = new Quaternion()
  return (angle: number) => {
    spin.setFromAxisAngle(X, (-angle * platenRadius) / rollerRadius)
    for (const { mesh, rest } of rolls) {
      mesh.quaternion.multiplyQuaternions(spin, rest)
      mesh.updateMatrix()
    }
  }
}
