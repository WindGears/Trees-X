import type { Note } from './register'
import { breaks } from './register'

// All dimensions below are exhibition coordinates, not a manufacturer scale.
// The wider break between the two string planes leaves the damper stems a lane
// before the bass courses cross above the tenor courses.
export const span = 0.0166,
  bassCount = 20
const stepGap = [0, 0.042, 0.008, 0.008, 0.008]
export const tail = (i: number) =>
  -0.7634 +
  (i + 0.5) * span +
  (i >= 20 ? 0.042 : 0) +
  (i >= 35 ? 0.008 : 0) +
  (i >= 53 ? 0.008 : 0) +
  (i >= 71 ? 0.008 : 0)
export const supports = breaks.map((n, i) =>
  i === 0 ? -0.772 : i === 5 ? 0.772 : tail(n) - ((stepGap[i] ?? 0) + span) / 2,
)
export const strikeX = -1.1,
  wireX = -0.969
export const courseSize = (i: number) => (i < 8 ? 1 : i < 26 ? 2 : 3)
export const stringY = (i: number) => (i < bassCount ? 1.372 : 1.348)
export const stringR = (i: number) =>
  i < 8 ? 0.00145 : i < 20 ? 0.00104 : i < 26 ? 0.00073 : 0.00046
export const stringSpacing = (i: number) => (i < 26 ? 0.0044 : 0.00195)
export function course(i: number) {
  const bass = i < bassCount
  const u = bass ? i / (bassCount - 1) : (i - bassCount) / (88 - bassCount - 1)
  const slope = bass ? 0.147 + 0.047 * u : -0.118 - 0.785 * u ** 2.02
  const z = tail(i)
  const x = bass
    ? 1.145 - 0.225 * u + 0.028 * Math.sin(u * Math.PI)
    : -0.794 + 1.42 * (1 - u) ** 1.64
  const at = (p: number) => z + (p - strikeX) * slope
  return {
    i,
    bass,
    slope,
    z,
    x,
    at,
    y: stringY(i),
    r: stringR(i),
    count: courseSize(i),
    space: stringSpacing(i),
  }
}
export function lanes(note: Note) {
  const i = note.i,
    c = course(i),
    next = course(i + 1)
  const z = c.z,
    wireZ = (c.at(wireX) + next.at(wireX)) / 2
  return { c, z, wireZ }
}
export type Course = ReturnType<typeof course>
