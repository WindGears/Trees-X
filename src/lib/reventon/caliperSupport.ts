import { Vector3 } from 'three'
import { ring, TurnedSurface } from './wheelSurface'

// The export left an open span between each inboard caliper face and the
// upright. Model a stationary support around the bearing, separate from
// the rotating flange. Mounting points are fitted to the recovered housings.
export function caliperSupport(center: Vector3, front: boolean) {
  const part = new TurnedSurface()
  const near = front ? 0.781 : 0.791,
    far = front ? 0.7966 : 0.8098
  const span = front ? 0.146 : 0.151
  const offset = front ? -0.014 : 0.023
  const local = (x: number, y: number, z: number) =>
    new Vector3(x, center.y + y + (offset * z) / span, center.z + (front ? z : -z))
  const contour = [
    [-0.056, -0.014],
    [-0.048, -0.036],
    [-0.031, -0.052],
    ...(front
      ? [
          [-0.016, -0.057],
          [0.016, -0.057],
        ]
      : [
          [-0.019, -0.067],
          [-0.014, -0.167],
          [-0.008, -0.177],
          [0.008, -0.177],
          [0.014, -0.167],
          [0.019, -0.067],
        ]),
    [0.031, -0.052],
    [0.048, -0.036],
    [0.056, -0.014],
    [0.055, 0.032],
    [0.091, span - 0.01],
    [0.088, span + 0.008],
    [0.079, span + 0.014],
    [0.064, span + 0.012],
    [0.058, span + 0.004],
    [0.03, 0.064],
    [0.017, 0.056],
    [-0.017, 0.056],
    [-0.03, 0.064],
    [-0.058, span + 0.004],
    [-0.064, span + 0.012],
    [-0.079, span + 0.014],
    [-0.088, span + 0.008],
    [-0.091, span - 0.01],
    [-0.055, 0.032],
  ]
  if (!front) contour.reverse()
  const body = (x: number) => contour.map(([y, z]) => local(x, y!, z!))
  const holes = [center, local(0, -0.074, span), local(0, 0.074, span)]
  if (!front) holes.push(local(0, 0, -0.163))
  const inside = (x: number) =>
    holes.map((c, i) => ring(c, x, i === 0 ? 0.0416 : 0.0058, i === 0 ? 36 : 12))
  const a = body(near),
    b = body(far),
    ia = inside(near),
    ib = inside(far)
  part.end(a, ia, false)
  part.end(b, ib, true)
  part.strip([...a, a[0]!], [...b, b[0]!], false)
  for (let i = 0; i < ia.length; i++) part.join(ia[i]!, ib[i]!, true)
  return part
}
