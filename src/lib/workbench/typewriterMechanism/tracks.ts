import { ExtrudeGeometry, Path, Shape, Vector3 } from 'three'
import { rotation, X, Y, Z, type Kit } from './kit'
import { pitch } from './escapement'
const at = (x: number, y: number, z: number) => new Vector3(x, y, z)
const sideAxle = rotation(Y, Math.PI / 2)
const fore = rotation(X, Math.PI / 2)

function pier(kit: Kit) {
  const s = new Shape()
  s.moveTo(-0.412, 2.513)
  s.lineTo(-0.128, 2.513)
  s.lineTo(-0.128, 2.429)
  s.lineTo(0.038, 2.429)
  s.lineTo(0.038, 2.513)
  s.lineTo(0.412, 2.513)
  s.lineTo(0.412, 2.401)
  s.lineTo(0.25, 2.26)
  s.lineTo(0.157, 1.62)
  s.lineTo(0.157, 0.325)
  s.lineTo(0.25, 0.086)
  s.lineTo(0.25, 0)
  s.lineTo(-0.25, 0)
  s.lineTo(-0.25, 0.086)
  s.lineTo(-0.157, 0.325)
  s.lineTo(-0.157, 1.62)
  s.lineTo(-0.25, 2.26)
  s.lineTo(-0.412, 2.401)
  s.closePath()
  for (const [y, r] of [
    [0.563, 0.084],
    [1.07, 0.084],
    [1.641, 0.066],
    [2.22, 0.121],
  ] as const) {
    const hole = new Path()
    hole.absarc(0, y, r, 0, Math.PI * 2)
    s.holes.push(hole)
  }
  return kit.geometry('carriage-upright', () =>
    new ExtrudeGeometry(s, { depth: 0.052, bevelEnabled: false, curveSegments: 12 }).translate(
      0,
      0,
      -0.026,
    ),
  )
}

export function buildRailBed(kit: Kit) {
  const bracket = pier(kit)
  // The two uprights stand in spaces between rear key levers. They withdraw
  // through the centre opening as a unit with the tracks and carriage.
  for (const side of [-1, 1]) {
    const n = kit.replace(side < 0 ? 495 : 496, at(0.945 * side, 0.721, -2.727))
    kit.add(n, bracket, 'iron', at(0, 0, 0), sideAxle)
    kit.block(n, 'steel', at(0, 0.025, 0), 0.098, 0.05, 0.58)
    for (const z of [-0.223, 0.223]) kit.pin(n, 'goldChrome', at(0, 0.053, z), 0.037, 0.027)
    for (const z of [-0.09, 0.09])
      kit.pin(n, 'brass', at(side * 0.028, 1.394, z), 0.023, 0.022, rotation(Z, Math.PI / 2))
  }
  const tie = kit.replace(497, at(0, 2.1, -2.727))
  kit.block(tie, 'iron', at(0, 0, 0), 1.832, 0.083, 0.203)
  kit.block(tie, 'steel', at(0, 0.042, 0), 1.817, 0.019, 0.237)
  kit.block(tie, 'iron', at(-0.564, 0.252, -0.039), 0.12, 0.5, 0.055)
  kit.pin(tie, 'steel', at(-0.564, 0.482, -0.129), 0.031, 0.203, fore)
  kit.block(tie, 'iron', at(0, 0.232, -0.047), 0.14, 0.4, 0.042)
  kit.block(tie, 'brass', at(0, 0.423, -0.039), 0.21, 0.022, 0.064)
  const trucks: typeof kit.objects = []
  for (const front of [true, false]) {
    const z = front ? -2.454 : -2.993
    const track = kit.replace(front ? 498 : 501, at(0, 3.244, z))
    kit.block(track, 'steel', at(0, 0, 0), 10.59, 0.017, 0.125)
    for (const side of [-1, 1]) {
      kit.block(track, 'iron', at(0, 0.014, side * 0.055), 10.59, 0.031, 0.014)
      kit.block(track, 'brass', at(side * 5.275, 0.024, 0), 0.038, 0.034, 0.113)
    }
    const truck = kit.replace(front ? 499 : 500, at(0, 3.2784, z))
    for (const sign of [-1, 1])
      kit.block(truck, 'brass', at(0, 0, sign * 0.028), 7.63, 0.017, 0.011)
    // Centred between the moving and stationary races. Their common cage
    // advances half a letter space per step. Sphere spin is not visualised.
    for (let i = -8; i <= 8; i++) kit.ball(truck, 'chrome', at(i * 0.462, 0, 0), 0.024)
    trucks.push(truck)
  }
  return (columns: number) => {
    for (const truck of trucks) truck.position.x -= (pitch * columns) / 2
  }
}
