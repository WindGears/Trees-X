import {
  CatmullRomCurve3,
  ExtrudeGeometry,
  MathUtils,
  TubeGeometry,
  Path,
  Quaternion,
  Shape,
  Vector3,
  type Object3D,
} from 'three'
import strokes from '../typewriterStrokes.json'
import { rotation, X, Y, Z, type Kit } from './kit'

// Dimensions in local assembly units. +Z faces the operator. The original
// rubber sleeve is centred at (0,3.83,-2.64), radius 0.44. The last 0.018
// before the rubber is reserved for the ink strip and a safety clearance.
export const printPoint = new Vector3(0, 3.83, -2.182)
export const radius = 1.41
const face = 0.154
const fan = Math.PI * 0.69
export const slotPitch = fan / 43
export const segmentCenter = printPoint.clone().addScaledVector(Z, face)
export const keyAxisY = 0.96,
  keyAxisZ = -3.45
const linkZ = -2.21
const reach = linkZ - keyAxisZ
const pinRotation = rotation(Z, -Math.PI / 2)
const at = (x: number, y: number, z: number) => new Vector3(x, y, z)
const smooth = MathUtils.smoothstep

function segment(kit: Kit) {
  const node = kit.replace(94, segmentCenter)
  const shape = new Shape()
  const edge = fan / 2 + slotPitch * 0.85
  const lo = -Math.PI / 2 - edge,
    hi = -Math.PI / 2 + edge
  shape.absarc(0, 0, radius + 0.155, lo, hi, false)
  shape.absarc(0, 0, radius + 0.109, hi, lo, true)
  shape.closePath()
  const g = kit.geometry(
    'segment',
    () => new ExtrudeGeometry(shape, { depth: 0.184, bevelEnabled: false, curveSegments: 72 }),
  )
  kit.add(node, g, 'iron', at(0, 0, -0.016))
  // A separate curved fulcrum wire threads through holes in the segment
  // cheeks and type bars. It slides out along the arc before bars lift out.
  const wire = kit.replace(514, segmentCenter)
  const points = Array.from({ length: 89 }, (_, i) =>
    at(0, -radius, 0).applyAxisAngle(Z, ((i - 44) * slotPitch) / 2),
  )
  kit.add(
    wire,
    kit.geometry(
      'pivot-wire',
      () => new TubeGeometry(new CatmullRomCurve3(points), 176, 0.0055, 10),
    ),
    'brass',
    at(0, 0, 0),
  )
  const cheek = kit.geometry('cheek', () => {
    const profile = new Shape()
    profile.moveTo(0.016, -0.124)
    profile.lineTo(0.135, -0.124)
    profile.lineTo(0.135, 0.065)
    profile.lineTo(0.005, 0.065)
    profile.lineTo(-0.0095, 0.03)
    profile.lineTo(-0.0095, -0.017)
    profile.closePath()
    const hole = new Path()
    hole.absarc(0, 0, 0.008, 0, Math.PI * 2)
    profile.holes.push(hole)
    return new ExtrudeGeometry(profile, { depth: 0.013, bevelEnabled: false, curveSegments: 12 })
      .translate(0, 0, -0.0065)
      .rotateY(-Math.PI / 2)
  })
  for (let i = 0; i <= 44; i++) {
    const a = (i - 22) * slotPitch,
      q = rotation(Z, a)
    kit.add(node, cheek, 'steel', at(0, -radius, 0).applyQuaternion(q), q)
    kit.block(
      node,
      'iron',
      at(0, -radius - 0.094, 0.104).applyQuaternion(q),
      0.017,
      0.052,
      0.128,
      q,
    )
  }
}

function blade(kit: Kit, n: Object3D, h: number) {
  const g = kit.geometry('blade', () => {
    const s = new Shape()
    s.moveTo(-0.025, 0.01)
    s.quadraticCurveTo(-0.022, 0.029, 0.017, 0.022)
    s.lineTo(0.145, 0.022)
    s.lineTo(0.35, 0.012)
    s.lineTo(radius - 0.11, 0.012)
    s.lineTo(radius - 0.045, 0.036)
    s.lineTo(radius + 0.039, 0.036)
    s.lineTo(radius + 0.039, -0.015)
    s.lineTo(0.28, -0.012)
    s.lineTo(0.16, -0.032)
    s.lineTo(0.032, -0.032)
    s.quadraticCurveTo(-0.025, -0.032, -0.025, 0.01)
    const pivot = new Path()
    pivot.absarc(0, 0, 0.012, 0, 2 * Math.PI)
    s.holes.push(pivot)
    return new ExtrudeGeometry(s, { depth: 0.018, bevelEnabled: false, curveSegments: 12 })
      .translate(0, 0, -0.009)
      .rotateY(-Math.PI / 2)
  })
  kit.add(n, g, 'steel', at(0, 0, 0))
  // The pull pin and type face lie on opposite sides of the curved bearing.
  const eye = at(0, h, -h)
  kit.beam(n, 'iron', at(0, 0.011, -0.014), eye, 0.015, 0.014)
  kit.pin(n, 'goldChrome', eye, 0.0046, 0.054, pinRotation)
  kit.block(n, 'iron', at(0, 0.086, radius - 0.012), 0.051, 0.119, 0.121, undefined, 0.006)
  kit.block(n, 'steel', at(0, 0.149, radius), 0.045, 0.01, 0.052)
  kit.block(n, 'steel', at(0, 0.149, radius - 0.055), 0.044, 0.01, 0.037)
}

// Split eyes face the operator. They capture a pin on either side of its
// axis, then slide off towards the back before the links are lifted out.
// The offset shank leaves the pin centre unobstructed even at full stroke.
function eyes(kit: Kit, n: Object3D, length: number, bearing: Quaternion) {
  const toLocal = n.quaternion.clone().invert()
  const shank = at(0, 0, -0.0098).applyQuaternion(toLocal)
  shank.y += length / 2
  kit.pin(n, 'steel', shank, 0.0037, length)
  for (const upper of [false, true]) {
    const g = kit.geometry('split-eye', () => {
      const s = new Shape(),
        a = Math.PI / 2
      s.moveTo(0.004, 0.011)
      s.absarc(0, 0, 0.011, a, 3 * a, false)
      s.lineTo(0.004, -0.011)
      s.lineTo(0.004, -0.006)
      s.absarc(0, 0, 0.006, 3 * a, a, true)
      s.lineTo(0.004, 0.006)
      s.closePath()
      return new ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: false, curveSegments: 10 })
        .translate(0, 0, -0.004)
        .rotateY(-Math.PI / 2)
    })
    kit.add(
      n,
      g,
      'brass',
      at(0, upper ? length : 0, 0),
      upper ? toLocal.clone().multiply(bearing) : toLocal,
    )
  }
}

function keyLever(kit: Kit, n: Object3D, button: Vector3, skew: number, side: number) {
  const length = button.z - keyAxisZ
  const top = at(-skew, button.y - keyAxisY - (length > 5.6 ? 0.425 : 0.415), length)
  const cheek = kit.geometry('key-bearing', () => {
    const rim = new Shape(),
      hole = new Path()
    rim.absarc(0, 0, 0.065, 0, Math.PI * 2)
    hole.absarc(0, 0, 0.025, 0, Math.PI * 2)
    rim.holes.push(hole)
    return new ExtrudeGeometry(rim, { depth: 0.062, bevelEnabled: false, curveSegments: 14 })
      .translate(0, 0, -0.031)
      .rotateY(Math.PI / 2)
  })
  kit.add(n, cheek, 'brass', at(0, 0, 0))
  kit.block(n, 'steel', at(0, 0, (length + 0.038) / 2), 0.032, 0.084, length - 0.038)
  kit.beam(n, 'steel', at(0, 0.013, length - 0.075), top, 0.031, 0.05)
  kit.pin(n, 'iron', at(0, 0, reach), 0.027, 0.036, pinRotation)
  kit.pin(n, 'goldChrome', at(side * 0.79, 0, reach), 0.0046, 0.03, pinRotation)
}

// B = basket pivot, K = key fulcrum, L = eye on the key lever. For a
// quarter turn, the two heel vectors are h(Y-Z) and h(-Y-Z). Solve h by
// equating the two squared link lengths for the chosen key dip.
function makeChain(
  kit: Kit,
  row: (typeof strokes)[number],
  slot: number,
  linkId: number,
  skew: number,
) {
  const cap = kit.objects[row.key]!,
    button = cap.position.clone()
  const mount = at(button.x + skew, keyAxisY, keyAxisZ)
  const bearing = rotation(Z, (slot - 21.5) * slotPitch)
  const inward = Y.clone().applyQuaternion(bearing)
  const pivot = segmentCenter.clone().addScaledVector(inward, -radius)
  const lowerSide = slot < 22 ? 0.035 : -0.035
  const bottom = mount.clone().addScaledVector(X, lowerSide).addScaledVector(Z, reach)
  const leverArm = button.clone().sub(mount)
  const along = leverArm.z,
    rise = leverArm.y
  const dip = Math.asin((0.18 - rise) / Math.hypot(along, rise)) + Math.atan2(rise, along)
  const step = at(0, -Math.sin(dip) * reach, (Math.cos(dip) - 1) * reach)
  const side = slot < 22 ? 0.021 : -0.021
  const v = pivot.clone().addScaledVector(X.clone().applyQuaternion(bearing), side).sub(bottom)
  const h =
    (step.lengthSq() - 2 * v.dot(step)) / (2 * (2 * v.dot(inward) - step.dot(inward) - step.z))
  const heel = at(side, h, -h)
  const shaft = heel.clone().applyQuaternion(bearing).add(pivot).sub(bottom)
  const length = shaft.length()
  if (h < 0.01 || h > 0.09 || length < 1) throw Error('击字传动尺寸越界 ' + row.index)
  const bar = kit.replace(row.bar.id, pivot, bearing)
  const lever = kit.replace(row.lever.id, mount)
  const link = kit.replace(
    linkId,
    bottom,
    new Quaternion().setFromUnitVectors(Y, shaft.clone().normalize()),
  )
  blade(kit, bar, h)
  keyLever(kit, lever, button, skew, lowerSide)
  eyes(kit, link, length, bearing)
  return {
    index: row.index,
    slot,
    cap,
    bar,
    lever,
    link,
    pivot,
    heel,
    button,
    bearing,
    mount,
    leverArm,
    length,
    lowerSide,
    channel: '__strike_idx_' + row.index,
    nodeChannel: '__strike_node_' + cap.name,
    hit: 0,
  }
}

export type Chain = ReturnType<typeof makeChain>

export function buildAction(kit: Kit) {
  segment(kit)
  const fulcrum = kit.replace(513, at(0, keyAxisY, keyAxisZ))
  kit.pin(fulcrum, 'steel', at(0, 0, 0), 0.021, 7.71, pinRotation)
  kit.pin(fulcrum, 'brass', at(-3.86, 0, 0), 0.047, 0.039, pinRotation)
  const ids = new Set(strokes.map((s) => s.lever.id))
  const links = kit.ordered.filter(
    (p) => p.group === 'levers' && !ids.has(p.id) && p.id !== 193 && p.id !== 209,
  )
  // Stagger repeated x positions by row. Reading the keyboard in printed
  // character order here would braid four rows of links through one another.
  const ordered = [...strokes].sort((a, b) => {
    const p = kit.objects[a.key]!.position,
      q = kit.objects[b.key]!.position
    return p.x - q.x || p.z - q.z
  })
  const chains = ordered.map((row, i) => {
    const x = kit.objects[row.key]!.position.x
    const offset = (j: number) =>
      ordered[j] && Math.abs(kit.objects[ordered[j]!.key]!.position.x - x) < 0.0001
    return makeChain(
      kit,
      row,
      i,
      links[i]!.id,
      offset(i + 1) ? -0.07875 : offset(i - 1) ? 0.07875 : 0,
    )
  })
  return chains
}

export function driveAction(chains: Chain[]) {
  const top = new Vector3(),
    bottom = new Vector3(),
    difference = new Vector3()
  const rotationX = new Quaternion()
  function strike(c: Chain, t: number) {
    // The bar drives the parameterization. Solve the other end of exactly
    // one rigid tie rod on the lever's circle. Neither rod length nor mesh
    // size is animated. This is an illustrative linkage, not a factory rig.
    c.bar.quaternion.copy(c.bearing).multiply(rotationX.setFromAxisAngle(X, (-Math.PI / 2) * t))
    top.copy(c.heel).applyQuaternion(c.bar.quaternion).add(c.pivot)
    difference.copy(top).sub(c.mount)
    difference.x -= c.lowerSide
    const { y, z } = difference
    const sin =
      (c.length * c.length - difference.lengthSq() - reach * reach) / (2 * reach * Math.hypot(y, z))
    const beta = Math.atan2(z, y) + Math.asin(MathUtils.clamp(sin, -1, 1))
    c.lever.quaternion.setFromAxisAngle(X, beta)
    c.cap.position.copy(c.leverArm).applyQuaternion(c.lever.quaternion).add(c.mount)
    c.cap.quaternion.premultiply(c.lever.quaternion)
    bottom.set(c.lowerSide, 0, reach).applyQuaternion(c.lever.quaternion).add(c.mount)
    c.link.position.copy(bottom)
    c.link.quaternion.setFromUnitVectors(Y, difference.subVectors(top, bottom).normalize())
  }
  return (pose: Record<string, number>, scale: number) => {
    let first = 0,
      second = 0,
      furthest = 0
    for (const c of chains) {
      const h = (c.hit = MathUtils.clamp(
        Math.max(pose[c.channel] ?? 0, pose[c.nodeChannel] ?? 0, c.hit),
        0,
        1,
      ))
      if (h > first) {
        second = first
        first = h
      } else if (h > second) second = h
    }
    // Limit the stroke of two simultaneous keys before their heads reach
    // the common type guide. The gate is symmetric and stateless.
    for (const c of chains) {
      const other = c.hit === first ? second : first
      const t = Math.min(c.hit, 0.055 + 0.945 * (1 - smooth(other, 0.008, 0.055))) * scale
      c.hit = 0
      if (t > 0) {
        strike(c, t)
        furthest = Math.max(furthest, t)
      }
    }
    return furthest
  }
}
