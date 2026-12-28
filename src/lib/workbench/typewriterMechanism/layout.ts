import {
  MathUtils,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
  type Object3D,
  type BufferGeometry,
} from 'three'
import type { Chain } from './action'
import { type buildBed } from './bed'
import { rotation, X, Z, type Kit } from './kit'

const identity = new Quaternion()
const flat = rotation(X, Math.PI / 2)
const down = rotation(X, -Math.PI / 2)
type Bed = ReturnType<typeof buildBed>

// Store absolute waypoints once. No per-frame path search, floating point
// accumulation or resampling of the camera when a user drags the timeline.
function route(n: Object3D) {
  const p = n.position.clone(),
    q = n.quaternion.clone()
  const goal = p.clone()
  const destination = q.clone()
  const legs: {
    start: number
    end: number
    delta: Vector3
    from?: Quaternion
    turn?: Quaternion
  }[] = []
  return {
    node: n,
    p,
    q,
    to(start: number, end: number, x = goal.x, y = goal.y, z = goal.z, turn?: Quaternion) {
      const next = new Vector3(x, y, z)
      legs.push({
        start,
        end,
        delta: next.clone().sub(goal),
        from: turn ? destination.clone() : undefined,
        turn,
      })
      goal.copy(next)
      if (turn) destination.copy(turn)
      return this
    },
    raise(start: number, end: number, distance: number) {
      return this.to(start, end, undefined, goal.y + distance)
    },
    land(start: number, end: number, plane = 0.058) {
      // A rotated bounding box leaves tapered parts hovering over the table.
      // Compute the support point once, using the final rigid orientation.
      const basis = new Matrix4().compose(new Vector3(), destination, n.scale)
      const surface = new Matrix4()
      let min = Infinity
      for (const mesh of n.children) {
        if (!(mesh instanceof Mesh)) continue
        if (mesh.matrixAutoUpdate) mesh.updateMatrix()
        const e = surface.multiplyMatrices(basis, mesh.matrix).elements
        const g: BufferGeometry = mesh.geometry
        const a = g.getAttribute('position')
        for (let i = 0; i < a.count; i++)
          min = Math.min(min, e[1] * a.getX(i) + e[5] * a.getY(i) + e[9] * a.getZ(i) + e[13])
      }
      if (!Number.isFinite(min)) throw Error('缺少落点 ' + n.name)
      return this.to(start, end, undefined, plane - min)
    },
    reset() {
      n.position.copy(p)
      n.quaternion.copy(q)
    },
    travel(t: number) {
      for (const leg of legs) {
        if (t <= leg.start) continue
        const f = MathUtils.smoothstep(t, leg.start, leg.end)
        n.position.addScaledVector(leg.delta, f)
        if (leg.turn && leg.from) n.quaternion.slerpQuaternions(leg.from, leg.turn, f)
      }
    },
  }
}
type Route = ReturnType<typeof route>

function exterior(r: Route[]) {
  // The rear shield and narrow cover clear the carriage first. Lift the
  // hood out of the working area before sending it past the ribbon spools.
  r[95]!.to(0.01, 0.135, 0, 5.44, -6.47).to(0.606, 0.713, -12.6, 5, -7.57).land(0.72, 0.81)
  r[96]!.to(0.01, 0.135, 0, 3.97, -6.88).to(0.606, 0.713, -12.6, 4, -9.23).land(0.72, 0.81)
  r[97]!
    .raise(0.155, 0.3, 3.86)
    .to(0.3, 0.47, -9.28)
    .to(0.47, 0.595, undefined, 2.45, -0.83)
    .to(0.72, 0.805, -12.6, 2.45, -4.25)
    .land(0.808, 0.89)
  r[98]!
    .raise(0.155, 0.295, 2.54)
    .to(0.3, 0.47, 9.28)
    .to(0.47, 0.595, undefined, 1.85)
    .to(0.61, 0.74, 12.6, 1.85, -7.04)
    .land(0.74, 0.83)

  for (const i of [
    103,
    104,
    105,
    106,
    107,
    108,
    109,
    ...Array.from({ length: 15 }, (_, i) => 495 + i),
  ]) {
    const p = r[i]!.p
    r[i]!.raise(0.064, 0.209, 4.52).to(0.21, 0.29, p.x, undefined, p.z - 2.46)
  }
  feedGear(r)
  r[103]!.to(0.669, 0.763, 0, undefined, -9.57).land(0.77, 0.89)
  r[104]!.raise(0.636, 0.657, 0.16).to(0.669, 0.763, 0, undefined, -8.24).land(0.77, 0.89)
  for (const [i, sign] of [
    [105, -1],
    [106, 1],
  ] as const)
    r[i]!.to(0.61, 0.636, sign * 5.66)
      .to(0.669, 0.763, undefined, undefined, -8.24)
      .land(0.77, 0.89)
  r[107]!.raise(0.61, 0.639, 0.58).to(0.669, 0.763, 0, undefined, -7.17).land(0.77, 0.89)
  r[108]!.to(0.669, 0.763, 0, undefined, -6.62).land(0.77, 0.89)
  r[109]!.raise(0.61, 0.638, 0.47).to(0.669, 0.763, -6.65, undefined, -9.08).land(0.77, 0.89)
}

function feedGear(r: Route[]) {
  // Open the bearing stack from the top. The drawband must clear the
  // drum flanges before the drum slides off its stud. The pinion and the
  // escape wheel leave along their common spindle, in that order in reverse.
  for (let i = 103; i <= 109; i++) r[i]!.raise(0.602, 0.635, 0.6)
  r[501]!.raise(0.632, 0.666, 0.12).to(0.666, 0.736, 0, undefined, -6.29).land(0.777, 0.902)
  r[500]!.raise(0.632, 0.666, 0.22).to(0.666, 0.736, 0, undefined, -6.04).land(0.777, 0.902)
  r[498]!.raise(0.64, 0.675, 0.12).to(0.675, 0.739, 0, undefined, -4.79).land(0.824, 0.934)
  r[499]!.raise(0.64, 0.675, 0.22).to(0.675, 0.739, 0, undefined, -4.58).land(0.824, 0.934)
  r[502]!.raise(0.632, 0.666, 0.356).to(0.7, 0.75, 1.12, undefined, -5.36).land(0.779, 0.895)
  r[509]!
    .raise(0.632, 0.666, 0.404)
    .to(0.666, 0.74, 2.35, undefined, -5.53, flat)
    .land(0.779, 0.895)
  r[508]!.raise(0.632, 0.666, 0.19).to(0.687, 0.75, -1.14, undefined, -5.55).land(0.85, 0.956)
  r[507]!
    .to(0.667, 0.712, undefined, undefined, -5.764)
    .to(0.776, 0.829, -1.918, undefined, -5.49, flat)
    .land(0.837, 0.924)
  r[505]!
    .to(0.666, 0.722, undefined, undefined, -4.17)
    .to(0.736, 0.791, 1.23, undefined, -2.93, flat)
    .land(0.805, 0.92)
  r[503]!
    .to(0.716, 0.761, undefined, undefined, -4.23)
    .to(0.763, 0.811, 0.36, undefined, -2.94, flat)
    .land(0.819, 0.935)
  r[506]!
    .to(0.65, 0.689, undefined, undefined, -4.62)
    .to(0.695, 0.757, 1.85, undefined, -3.19, flat)
    .land(0.789, 0.888)
  r[504]!
    .raise(0.755, 0.79, 0.24)
    .to(0.79, 0.855, -1.34, undefined, -3.041, flat)
    .land(0.863, 0.935)
  r[497]!.to(0.785, 0.85, 0, undefined, -3.93, flat).land(0.859, 0.933)
  for (const sign of [-1, 1]) {
    r[sign < 0 ? 495 : 496]!.to(0.711, 0.778, sign * 2.65)
      .to(0.785, 0.86, sign * 2.75, undefined, -3.514, rotation(Z, (-sign * Math.PI) / 2))
      .land(0.882, 0.979)
  }
}

function chassis(r: Route[], bed: Bed) {
  r[223]!.to(0.73, 0.811, 0, undefined, 1.11).land(0.814, 0.924)
  for (const n of [...bed.lower, r[193]!.node])
    r[n.userData.partId]!.to(0.497, 0.595, 4.2 + n.position.x, undefined, n.position.z + 0.18)
      .to(0.64, 0.814, 12.6 + n.position.x, undefined, n.position.z - 0.86)
      .land(0.814, 0.88, n.userData.partId === 193 ? 0.058 : 0.079)
  for (const n of [...bed.upper, r[209]!.node])
    r[n.userData.partId]!.to(0.497, 0.595, -4.2 + n.position.x, undefined, n.position.z - 0.18)
      .to(0.64, 0.814, -12.6 + n.position.x, undefined, n.position.z + 1.43)
      .land(0.814, 0.88, n.userData.partId === 209 ? 0.058 : 0.079)
  for (const i of [515, 516, 517, 518]) {
    const p = r[i]!.p
    r[i]!.to(0.46, 0.592, Math.sign(p.x) * 4.48, 0.169, Math.sign(p.z) * 4.2)
      .to(0.765, 0.89, Math.sign(p.x) * 6.19, undefined, p.z > 0 ? 7.37 : 1.37)
      .land(0.9, 1)
  }
  r[510]!
    .to(0.619, 0.67, 0, undefined, -0.245)
    .to(0.725, 0.786, 0, 4.11, 3.37)
    .to(0.822, 0.906, 4.076, 4.681, 8.264, down)
    .land(0.91, 0.98)
  for (const sign of [-1, 1]) {
    r[sign < 0 ? 511 : 512]!.raise(0.68, 0.705, 0.21)
      .to(0.705, 0.763, sign * 4.97)
      .to(0.772, 0.852, sign * 4.97, undefined, 5.68)
      .land(0.863, 0.945)
  }
}

function core(r: Route[], chains: Chain[]) {
  for (const line of chains) {
    const slot = line.slot
    const lever = r[line.lever.userData.partId]!
    lever.to(0.749, 0.829, undefined, undefined, -2.09).land(0.83, 0.94, 0.496)
    const wire = r[line.link.userData.partId]!
    wire
      .to(0.675, 0.715, undefined, undefined, -2.67)
      .raise(0.715, 0.765, 4.27)
      .to(0.765, 0.824, (slot - 21.5) * 0.187, undefined, -1.2, identity)
      .to(0.824, 0.921, 12.6 + (slot - 21.5) * 0.187, undefined, 3.23, flat)
      .land(0.923, 0.998)
    const bar = r[line.bar.userData.partId]!
    bar
      .to(0.712, 0.742, undefined, undefined, -1.59)
      .to(0.742, 0.809, (slot - 21.5) * 0.175, 4.93, 0.27, identity)
      .to(0.809, 0.91, 12.6 + (slot - 21.5) * 0.175, undefined, 7.47)
      .land(0.916, 0.999)
  }
  for (let i = 44; i <= 114; i++) {
    const path = r[i]!,
      p = path.p
    if (i < 94 || i === 114) {
      path
        .raise(0.618, 0.675, 1.28)
        .to(0.68, 0.773, undefined, undefined, p.z + 4.63)
        .land(0.785, 0.87)
    }
  }
  r[513]!
    .to(0.617, 0.672, -7.8)
    .to(0.672, 0.723, undefined, 8.72)
    .to(0.778, 0.909, -4.2, 8.72, -10.43)
    .land(0.91, 0.992)
  const pull = rotation(Z, 2.32)
  const pinDown = rotation(X, -Math.PI / 2).multiply(pull)
  r[514]!
    .to(0.616, 0.688, undefined, undefined, undefined, pull)
    .to(0.692, 0.75, 0, 5.36, -0.2)
    .to(0.752, 0.788, 0, 6.58, 0.7)
    .to(0.79, 0.892, -4.1, 6.58, 9.86, pinDown)
    .land(0.93, 1)
  r[94]!.raise(0.803, 0.816, 0.55).to(0.818, 0.92, 0, 5.083, 8.25, down).land(0.922, 0.997)
  for (let i = 99; i <= 102; i++) {
    r[i]!.raise(0.825, 0.864, 1.1)
      .to(0.865, 0.961, -12.6 + r[i]!.p.x, undefined, 8.79)
      .land(0.962, 1)
  }
  for (const [i, sign] of [
    [110, -1],
    [111, 1],
  ] as const) {
    r[i]!.to(0.617, 0.663, sign * 4.56)
      .raise(0.663, 0.719, 3.94)
      .to(0.72, 0.818, -12.6 + sign * 3.45, undefined, 6.36)
      .land(0.822, 0.917)
  }
  r[112]!.raise(0.664, 0.72, 3.94).to(0.72, 0.818, -12.6, undefined, 5.67).land(0.822, 0.917)
  r[113]!.raise(0.664, 0.72, 3.94).to(0.72, 0.818, -12.6, undefined, 7.42).land(0.822, 0.917)
}

export function layOut(kit: Kit, chains: Chain[], bed: Bed) {
  const r = kit.objects.map(route)
  const module = new Set<number>([...kit.replacement, 99, 100, 101, 102, 110, 111, 114])
  for (let i = 44; i < 94; i++) module.add(i)
  for (let i = 495; i <= 509; i++) module.delete(i)
  module.delete(193)
  module.delete(209)
  for (const part of [...bed.lower, ...bed.upper]) module.delete(part.userData.partId)
  for (const i of module) r[i]!.raise(0.441, 0.57, 1.37)
  exterior(r)
  chassis(r, bed)
  core(r, chains)
  return r
}
