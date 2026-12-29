import { Matrix4 } from 'three'
import { pivot } from './kit'
import { wireX } from './scale'

export const keyX = -1.377,
  keyY = 1.078,
  capX = -1.182,
  capY = 1.139
export const leverX = -1.095,
  leverY = 1.161
export const hammerX = -1.259,
  hammerY = 1.244,
  impact = 0.277
export const damperX = -0.884,
  damperY = 1.14
export const dip = 0.038,
  release = 0.033
export const jackX = -1.225,
  jackY = 1.17
export const repX = -1.162,
  repY = 1.191
export const sustainAngle = -0.069
export function phase(x: number, a: number, b: number) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const xAt = (x: number, y: number, a: number) => x * Math.cos(a) - y * Math.sin(a)
const yAt = (x: number, y: number, a: number) => y * Math.cos(a) + x * Math.sin(a)
const axis = (x: number, y: number, d: number) => Math.atan2(y, x) - Math.asin(d / Math.hypot(x, y))
// Maintain the normal distance from the capstan centre to the heel plane.
export function heel(key: number) {
  const x = keyX + xAt(capX - keyX, capY - keyY, key),
    y = keyY + yAt(capX - keyX, capY - keyY, key)
  return axis(leverX - x, leverY - y, leverY - capY)
}
export function launch(lever: number) {
  // Tangency of the roller and jack crown, prior to let-off.
  const x = leverX - hammerX + xAt(jackX - leverX, 1.2161 - leverY, lever)
  const y = leverY - hammerY + yAt(jackX - leverX, 1.2161 - leverY, lever)
  const d = Math.hypot(x, y),
    r = Math.hypot(0.034, 0.016)
  return (
    Math.atan2(y, x) +
    Math.acos((d * d + r * r - 0.0119 ** 2) / (2 * d * r)) +
    Math.atan2(0.016, 0.034)
  )
}
const atRelease = launch(heel(release))
export function drive() {
  const key = new Matrix4(),
    lever = new Matrix4(),
    jack = new Matrix4(),
    repeat = new Matrix4()
  const hammer = new Matrix4(),
    under = new Matrix4(),
    damper = new Matrix4()
  const result = {
    key,
    lever,
    jack,
    repeat,
    hammer,
    under,
    damper,
    travel: 0,
    angle: 0,
    lift: 0,
    kick: 0,
  }
  function pose(t: number, sustain = 0) {
    const back = t > 0.65
    const a = back
      ? dip * (1 - phase(t, 0.65, 1))
      : release * phase(t, 0, 0.35) + (dip - release) * phase(t, 0.35, 0.46)
    const b = heel(a),
      push = launch(b)
    const escape = 0.277 * phase(t, 0.35, 0.45) * (1 - phase(t, 0.806, 0.862))
    let h = push
    if (t > 0.35 && t <= 0.65)
      h =
        atRelease +
        (impact - atRelease) * phase(t, 0.35, 0.422) -
        (impact - 0.19) * phase(t, 0.422, 0.558)
    if (back) h = 0.19 + (0.211 - 0.19) * phase(t, 0.65, 0.787) - 0.211 * phase(t, 0.787, 1)
    if (t > 0.85) h = Math.max(h, push)
    if (t >= 1 || t <= 0) h = 0
    pivot(key, keyX, keyY, a)
    pivot(hammer, hammerX, hammerY, h)
    pivot(lever, leverX, leverY, b)
    pivot(jack, jackX, jackY, escape).premultiply(lever)
    const px = leverX + xAt(repX - leverX, repY - leverY, b)
    const py = leverY + yAt(repX - leverX, repY - leverY, b)
    const rx = hammerX + xAt(0.034, -0.016, h),
      ry = hammerY + yAt(0.034, -0.016, h)
    const slope = axis(px - rx, py - ry, repY - 1.228)
    // The supporting fork straddles the jack. Let it drop slightly during the
    // free part of the flight, then seat the roller on the return.
    const drop = 0.036 * phase(t, 0.35, 0.42) * (1 - phase(t, 0.42, 0.555))
    pivot(repeat, repX, repY, slope - b + drop).premultiply(lever)
    const dx = damperX - keyX - xAt(-1.011 - keyX, 1.1138 - keyY, a)
    const dy = damperY - keyY - yAt(-1.011 - keyX, 1.1138 - keyY, a)
    const u = Math.min(sustain * sustainAngle, axis(dx, dy, damperY - 1.1185))
    pivot(under, damperX, damperY, u)
    const lift = (wireX - damperX) * Math.sin(u) + 0.014 * (Math.cos(u) - 1)
    damper.makeTranslation(0, lift, 0)
    result.travel = a
    result.angle = h
    result.lift = lift
    result.kick = escape
    return result
  }
  return pose
}
export type Stroke = ReturnType<ReturnType<typeof drive>>
