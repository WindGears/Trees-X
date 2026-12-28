import { MeshStandardMaterial, Vector3, type Mesh } from 'three'
import { shapeMesh } from './shapeMesh'
import { openPatches, TurnedSurface } from './wheelSurface'

function addLining(
  part: TurnedSurface,
  center: Vector3,
  x: number,
  direction: number,
  front: boolean,
) {
  const middle = front ? 1.677 : -1.403
  const arc = (r: number) =>
    Array.from({ length: 17 }, (_, i) => {
      const a = middle + (i - 8) * 0.052
      return new Vector3(x, center.y + r * Math.cos(a), center.z + r * Math.sin(a))
    })
  const edge = [...arc(front ? 0.173 : 0.183), ...arc(front ? 0.141 : 0.15).reverse()]
  const outer = edge.map((p) => new Vector3(p.x + direction * 0.0048, p.y, p.z))
  part.end(edge, [], direction < 0)
  part.end(outer, [], direction > 0)
  part.strip([...edge, edge[0]!], [...outer, outer[0]!], direction < 0)
}

// A coarse sixteen-triangle web connects the jaws through the friction ring
// on the recovered mesh. Keep its ten boundary vertices, open the throat, and
// bridge above the swept disc radius. Pads are static demonstration surfaces.
export function buildCaliper(
  housing: Mesh,
  auxiliary: Mesh | undefined,
  center: Vector3,
  side: number,
  front: boolean,
  restore: (() => void)[],
) {
  const near = front ? 0.82247 : 0.83385,
    far = front ? 0.8449 : 0.85765
  const a = front ? 0.823 : 0.8373,
    b = front ? 0.8435 : 0.8594
  const lo = near - 0.004,
    hi = far + 0.004
  function adjust(x: number) {
    if (x < a) return x + (lo - a) * Math.max(0, 1 - (a - x) / 0.025)
    if (x > b) return x + (hi - b) * Math.max(0, 1 - (x - b) / 0.024)
    return lo + ((x - a) * (hi - lo)) / (b - a)
  }
  const mid = center.clone()
  mid.y += front ? -0.014 : 0.025
  mid.z += front ? 0.136 : -0.145
  const [border] = openPatches(
    housing,
    side,
    [
      {
        center: mid,
        radius: 0.006,
        fan: true,
        minX: front ? 0.821 : 0.835,
        maxX: front ? 0.845 : 0.86,
      },
    ],
    restore,
  )
  if (border?.length !== 10) throw new Error('主卡钳内槽边界不符')
  shapeMesh(housing, restore, (p) => {
    p.x = side * adjust(side * p.x)
  })
  // The source paint is near black, obscuring the channel edge and pads.
  // Keep authored maps and avoid recolouring any other users of this batch.
  const original = housing.material
  if (original instanceof MeshStandardMaterial) {
    const graphite = original.clone()
    graphite.name = 'Cast graphite caliper'
    graphite.color.set(0x575f68)
    graphite.metalness = 0.46
    graphite.roughness = 0.39
    housing.material = graphite
    restore.push(() => {
      housing.material = original
      graphite.dispose()
    })
  }
  if (auxiliary)
    shapeMesh(auxiliary, restore, (p) => {
      const x = p.x * side
      if (x > 0.851) p.x = side * (x + 0.0027 * Math.max(0, 1 - Math.abs(x - 0.856) / 0.011))
    })
  for (const p of border) p.x = adjust(p.x)
  const byX = (v: Vector3, w: Vector3) => v.x - w.x
  const lower = border.filter((v) => v.y < center.y - 0.09).sort(byX)
  const upper = border.filter((v) => v.y > center.y + 0.09).sort(byX)
  const ends = border.filter((v) => Math.abs(v.y - center.y) < 0.09).sort(byX)
  const section = new TurnedSurface()
  const arcs = lower.map((v, column) => {
    const end = upper[column]!
    return Array.from({ length: 21 }, (_, i) => {
      const t = i / 20
      const p = v.clone().lerp(end, t)
      if (i === 0 || i === 20) return p
      // Sample the curved underside instead of stretching a chord through
      // the rotor. Leave a visible running clearance over the full arc.
      const dy = p.y - center.y,
        dz = p.z - center.z
      const inner = column === 0 || column === 3
      const radius = (front ? 0.181 : 0.191) + (inner ? 0.002 : 0)
      const k = Math.max(1, radius / Math.hypot(dy, dz))
      p.y = center.y + dy * k
      p.z = center.z + dz * k
      return p
    })
  })
  section.fan(ends[0]!, arcs[0]!, !front)
  for (let i = 1; i < arcs.length; i++) section.strip(arcs[i - 1]!, arcs[i]!, !front)
  section.fan(ends[1]!, arcs[3]!, front)
  addLining(section, center, near - 0.0007, -1, front)
  addLining(section, center, far + 0.0007, 1, front)
  return section
}
