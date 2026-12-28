import { Euler, type Quaternion, type Vector3 } from 'three'
import { clampProgress } from './motionPose'

// Measured against both door apertures with the dash and parking brake
// installed. Translation from the seat pivot, then pitch, yaw and roll (rad).
const poses = [
  [0, 0, 0, 0, 0, 0],
  [0.0246, 0.12, -0.118, 0.3921, -0.0337, -0.03],
  [0.129, 0.1643, -0.1212, 0.3113, 0.0843, -0.2101],
  [0.1589, 0.24, 0.0189, 0.304, 0.2441, -0.1942],
  [0.1916, 0.2675, 0.0305, 0.4001, 0.3318, -0.0752],
  [0.306, 0.2535, -0.0069, 0.359, 0.3694, 0.1821],
  [0.91, 0.34, -0.04, 0, 0, 0],
] as const

// Use a single parameter for all six components. Bounded Hermite tangents
// keep the headrest inside the opening while the seat base clears the sill.
export function seatPath() {
  const angles = new Euler(0, 0, 0, 'YXZ')
  const values = new Float64Array(6)
  return (progress: number, side: number, offset: Vector3, rotation: Quaternion) => {
    const p = clampProgress(progress) * (poses.length - 1)
    const i = Math.min(poses.length - 2, Math.floor(p))
    const a = poses[Math.max(0, i - 1)]!,
      b = poses[i]!,
      c = poses[i + 1]!,
      d = poses[Math.min(poses.length - 1, i + 2)]!
    const t = p - i
    const span = t * t * (3 - 2 * t)
    const slope = 0.425 * t * (1 - t)
    for (let j = 0; j < 6; j++)
      values[j] =
        b[j]! + (c[j]! - b[j]!) * span + slope * ((1 - t) * (c[j]! - a[j]!) + t * (b[j]! - d[j]!))
    offset.set(side * values[0]!, values[1]!, values[2]!)
    rotation.setFromEuler(angles.set(values[3]!, side * values[4]!, side * values[5]!, 'YXZ'))
  }
}
