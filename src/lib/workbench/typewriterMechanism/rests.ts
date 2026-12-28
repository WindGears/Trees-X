import { CatmullRomCurve3, ExtrudeGeometry, Shape, TubeGeometry, Vector3, type Mesh } from 'three'
import { segmentCenter, slotPitch, radius } from './action'
import { type Kit, Y, Z, rotation } from './kit'

const at = (x: number, y: number, z: number) => new Vector3(x, y, z)

// A common arc of resilient facing catches the blades in their lowered
// positions. The rail feet sit on the two side braces, below the stroke.
export function rest(kit: Kit) {
  const support = kit.replace(510, segmentCenter.clone().add(at(0, 0, 0.976)))
  const arc = 22.14 * slotPitch
  const lo = -Math.PI / 2 - arc,
    hi = -Math.PI / 2 + arc
  for (const [material, inside, outside, depth] of [
    ['rubber', 0.018, 0.046, 0.104],
    ['steel', 0.046, 0.096, 0.113],
  ] as const) {
    const g = kit.geometry('rest-' + material, () => {
      const s = new Shape()
      s.absarc(0, 0, radius + outside, lo, hi, false)
      s.absarc(0, 0, radius + inside, hi, lo, true)
      s.closePath()
      return new ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 64 }).translate(
        0,
        0,
        -depth / 2,
      )
    })
    kit.add(support, g, material, at(0, 0, 0))
  }
  for (const side of [-1, 1]) {
    const brace = kit.objects[side < 0 ? 100 : 101]!
    const foot = at(0, -radius - 0.134, 0).applyAxisAngle(Z, 0.626 * side)
    const request = foot.add(support.position).sub(brace.position)
    kit.beam(brace, 'iron', at(-side * 0.145, 0.075, 0.242), request, 0.067, 0.08)
    kit.block(brace, 'brass', request, 0.071, 0.031, 0.086)
  }
}

// These six demonstrator controls used to end in mid-air. A short slide
// rides in each open guide. Only the coils change length with key travel.
export function controlSeats(kit: Kit) {
  const coils = new Map<string, Mesh>()
  const spring = kit.geometry('control-spring', () => {
    const turns = 4,
      count = 64
    const points = Array.from({ length: count + 1 }, (_, i) => {
      const a = (i * turns * 2 * Math.PI) / count
      return at(0.035 * Math.cos(a), (i * 0.228) / count, 0.035 * Math.sin(a))
    })
    return new TubeGeometry(new CatmullRomCurve3(points), count, 0.0048, 7, false)
  })
  for (const side of [-1, 1]) {
    const mount = kit.replace(side < 0 ? 511 : 512, at(side * 3.78, 0.721, 1.14))
    kit.block(mount, 'iron', at(0, 0.017, 0.321), 0.192, 0.034, 1.042)
    kit.block(
      mount,
      'steel',
      at(-side * 0.1575, 0.017, 0.993),
      0.084,
      0.034,
      0.66,
      rotation(Y, Math.atan2(-side * 0.315, 0.574)),
    )
    for (const i of side < 0 ? [56, 69, 82] : [68, 81, 93]) {
      const key = kit.objects[i]!
      const x = key.position.x - mount.position.x,
        z = key.position.z - mount.position.z
      kit.block(mount, 'iron', at(x, 0.017, z), 0.175, 0.034, 0.361)
      for (const sign of [-1, 1]) {
        kit.block(mount, 'steel', at(x + sign * 0.064, 0.133, z), 0.019, 0.204, 0.281)
        kit.block(mount, 'brass', at(x, 0.139, z + sign * 0.147), 0.127, 0.238, 0.016)
      }
      const m = kit.add(mount, spring, 'brass', at(x, 0.026, z))
      kit.moving(m)
      coils.set(key.name, m)
    }
  }
  return (name: string, amount: number) => {
    const m = coils.get(name)
    if (!m) return
    m.scale.y = 1 - (0.18 * amount) / 0.228
    m.updateMatrix()
  }
}
