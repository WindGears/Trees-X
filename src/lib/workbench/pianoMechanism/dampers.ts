import { Solid, ellipse, type Pair } from './solid'
import type { Kit } from './kit'
import type { Note } from './register'
import { lanes, wireX as x } from './scale'
import { damperX as px, damperY as py, type Stroke } from './drive'

export function dampers(kit: Kit, n: Note) {
  const { slot } = n
  if (slot.under === undefined || slot.damper === undefined) return
  const { c, z, wireZ: w } = lanes(n)
  const u = new Solid()
  const heel = -1.019
  // The back action is staggered to meet the slanting string field.
  u.profile(
    'xz',
    1.126,
    1.144,
    [
      [heel - 0.007, z - 0.005],
      [heel + 0.009, z - 0.005],
      [x, w - 0.0046],
      [px - 0.015, w - 0.0046],
      [px - 0.015, w + 0.0046],
      [x, w + 0.0046],
      [heel + 0.009, z + 0.005],
      [heel - 0.007, z + 0.005],
    ],
    'beech',
  )
  u.box(heel - 0.006, 1.119, z - 0.0055, heel + 0.007, 1.1261, z + 0.0055, 'teal')
  u.profile(
    'xy',
    w - 0.0043,
    w + 0.0043,
    [
      [px - 0.02, 1.126],
      [px - 0.012, 1.126],
      [px + 0.006, py - 0.003],
      [px + 0.006, py + 0.003],
      [px + 0.003, py + 0.006],
      [px - 0.018, py + 0.004],
    ],
    'end',
    [ellipse(px, py, 0.002, 0.002, 10)],
  )
  u.rod([x, 1.142, w], [x, 1.154, w], 0.0042, 'brass', 12)
  u.rod([x, 1.149, w - 0.0046], [x, 1.149, w + 0.0046], 0.00155, 'iron', 8)
  const under = kit.solid(slot.under, 'underlever', u)
  const d = new Solid()
  const y = c.y + c.r + 0.00028
  const block = (a: number, b: number, h: number): Pair[] => [
    [a, c.at(a) - h],
    [b, c.at(b) - h],
    [b, c.at(b) + h],
    [a, c.at(a) + h],
  ]
  const width = c.count === 1 ? 0.004 : c.count === 2 ? 0.0052 : 0.0055
  for (const o of [x - 0.022, x + 0.003]) {
    const b = o + 0.018
    if (c.count === 1) {
      for (const k of [-1, 1])
        d.profile(
          'xz',
          y,
          y + 0.009,
          block(o, b, 0.00192).map(([u, v]) => [u, v + k * 0.00201]),
          'felt',
        )
    } else d.profile('xz', y, y + 0.009, block(o, b, width - 0.0006), 'felt')
  }
  d.profile('xz', y + 0.00895, y + 0.0106, block(x - 0.024, x + 0.023, width), 'vermilion')
  d.profile('xz', y + 0.0105, y + 0.019, block(x - 0.025, x + 0.024, width + 0.00022), 'ebony')
  d.profile('xz', y + 0.01898, y + 0.0206, block(x - 0.024, x + 0.023, width - 0.00046), 'black')
  d.rod([x, 1.15442, w], [x, y + 0.015, w], 0.00095, 'nickel', 10)
  d.rod([x, y + 0.014, w], [x, y + 0.014, c.at(x)], 0.00133, 'nickel', 8)
  d.rod([x, 1.15438, w], [x, 1.166, w], 0.00335, 'end', 10)
  d.rod([x, 1.16, w - 0.0038], [x, 1.16, w + 0.0038], 0.00138, 'brass', 10)
  const head = kit.solid(slot.damper, 'damper', d)
  return (s: Stroke) => {
    under.matrix.copy(s.under)
    head.matrix.copy(s.damper)
  }
}
