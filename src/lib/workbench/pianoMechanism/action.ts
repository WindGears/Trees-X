import { Solid, ellipse, type Pair } from './solid'
import {
  hammerX as hx,
  hammerY as hy,
  leverX as wx,
  leverY as wy,
  jackX,
  jackY,
  repX,
  repY,
  impact,
  type Stroke,
} from './drive'
import type { Kit } from './kit'
import type { Note } from './register'
import { lanes, strikeX, type Course } from './scale'

export function hammerHead(c: Course) {
  const radius = 0.012
  const dx = strikeX - hx,
    dy = c.y - c.r - 0.00018 - radius - hy
  return {
    x: hx + dx * Math.cos(impact) + dy * Math.sin(impact),
    y: hy + dy * Math.cos(impact) - dx * Math.sin(impact),
    radius,
  }
}

function hammers(c: Course) {
  const z = c.z,
    s = new Solid()
  const { x, y, radius: r } = hammerHead(c)
  // Bore for the shank centre and a leather roller just behind the pivot.
  s.profile(
    'xy',
    z - 0.0043,
    z + 0.0043,
    [
      [hx - 0.007, hy - 0.002],
      [hx - 0.004, hy - 0.007],
      [hx + 0.014, hy - 0.007],
      [hx + 0.023, hy - 0.004],
      [hx + 0.023, hy + 0.004],
      [hx + 0.011, hy + 0.007],
      [hx - 0.004, hy + 0.007],
      [hx - 0.007, hy + 0.004],
    ],
    'end',
    [ellipse(hx, hy, 0.00215, 0.00215, 10)],
  )
  s.rod([hx + 0.016, hy, z], [x + 0.003, hy, z], 0.0051, 'maple', 10, 0.004)
  s.box(hx + 0.029, hy - 0.014, z - 0.004, hx + 0.039, hy - 0.002, z + 0.004, 'beech')
  s.rod(
    [hx + 0.034, hy - 0.016, z - 0.0061],
    [hx + 0.034, hy - 0.016, z + 0.0061],
    0.009,
    'leather',
    18,
  )
  s.rod(
    [hx + 0.034, hy - 0.016, z - 0.0063],
    [hx + 0.034, hy - 0.016, z + 0.0063],
    0.005,
    'maple',
    14,
  )
  // The lower wooden tail, inner felt and outer crown are separate surfaces.
  const core: Pair[] = [
    [x - 0.009, hy - 0.005],
    [hx + 0.167, hy - 0.042],
    [hx + 0.171, hy - 0.046],
    [hx + 0.176, hy - 0.046],
    [hx + 0.18, hy - 0.041],
    [x + 0.007, hy + 0.005],
    [x + 0.007, y],
    [x - 0.007, y],
  ]
  s.profile('xy', z - 0.0047, z + 0.0047, core, 'end')
  const wrap = (r: number) =>
    Array.from({ length: 13 }, (_, i): Pair => {
      const a = impact + (i * Math.PI) / 12
      return [x + Math.cos(a) * r, y + Math.sin(a) * r]
    })
  const felt = (r: number, low: number): Pair[] => [
    [x + r * 0.65, low],
    ...wrap(r),
    [x - r * 0.65, low],
  ]
  s.profile('xy', z - 0.0056, z + 0.0056, felt(0.0084, hy + 0.014), 'vermilion')
  s.profile(
    'xy',
    z - 0.0054,
    z + 0.0054,
    [
      ...felt(r, hy + 0.013),
      [x - 0.0054, hy + 0.013],
      ...wrap(0.00835).reverse(),
      [x + 0.0054, hy + 0.013],
    ],
    'felt',
  )
  return s
}

export function action(kit: Kit, n: Note) {
  const { slot } = n,
    { c, z } = lanes(n)
  const lever = new Solid()
  // The heel rides on the capstan. The two ends carry the jack pin and flange.
  lever.profile(
    'xy',
    z - 0.0051,
    z + 0.0051,
    [
      [-1.233, 1.162],
      [-1.229, 1.159],
      [-1.204, 1.157],
      [-1.191, 1.149],
      [-1.173, 1.149],
      [-1.165, 1.155],
      [wx + 0.004, wy - 0.006],
      [wx + 0.008, wy - 0.001],
      [wx + 0.005, wy + 0.006],
      [-1.128, 1.17],
      [-1.159, 1.169],
      [-1.178, 1.164],
      [-1.207, 1.166],
      [-1.225, 1.164],
      [-1.23, 1.164],
    ],
    'maple',
    [ellipse(wx, wy, 0.002, 0.002, 10)],
  )
  lever.box(-1.193, 1.14436, z - 0.0054, -1.171, 1.1491, z + 0.0054, 'teal')
  for (const side of [-1, 1]) {
    const mid = z + side * 0.00396
    lever.profile(
      'xy',
      mid - 0.00124,
      mid + 0.00124,
      [
        [-1.231, 1.162],
        [-1.212, 1.162],
        [-1.214, 1.168],
        [-1.224, 1.176],
        [-1.229, 1.174],
      ],
      'beech',
    )
  }
  lever.profile(
    'xy',
    z - 0.00251,
    z + 0.00251,
    [
      [-1.173, 1.164],
      [-1.156, 1.164],
      [repX + 0.004, repY + 0.002],
      [repX - 0.004, repY + 0.003],
    ],
    'end',
  )
  lever.rod([repX, repY, z - 0.006], [repX, repY, z + 0.006], 0.00138, 'brass')
  lever.rod([jackX, jackY, z - 0.0056], [jackX, jackY, z + 0.0056], 0.00134, 'nickel')
  const wippen = kit.solid(slot.wippen, 'wippen', lever)
  const pawl = new Solid()
  pawl.profile(
    'xy',
    z - 0.0023,
    z + 0.0023,
    [
      [jackX - 0.0031, 1.1673],
      [jackX + 0.0027, 1.1673],
      [jackX + 0.0024, 1.216],
      [jackX - 0.0025, 1.216],
      [jackX - 0.0026, 1.181],
      [-1.253, 1.18],
      [-1.255, 1.178],
      [-1.254, 1.174],
      [jackX - 0.004, 1.173],
    ],
    'beech',
    [ellipse(jackX, jackY, 0.00167, 0.00167, 12)],
  )
  pawl.rod([jackX, 1.2161, z - 0.0023], [jackX, 1.2161, z + 0.0023], 0.0025, 'leather', 12)
  const jack = kit.solid(slot.wippen, 'jack', pawl)
  const fork = new Solid()
  for (const side of [-1, 1]) {
    const mid = z + side * 0.0045
    fork.profile(
      'xy',
      mid - 0.00154,
      mid + 0.00154,
      [
        [-1.245, 1.214],
        [-1.212, 1.212],
        [repX, repY - 0.005],
        [-1.138, 1.191],
        [-1.138, 1.196],
        [repX, repY + 0.005],
        [-1.213, 1.2186],
        [-1.244, 1.2186],
      ],
      'beech',
      [ellipse(repX, repY, 0.00174, 0.00174, 12)],
    )
  }
  fork.rod([-1.144, 1.193, z - 0.005], [-1.144, 1.193, z + 0.005], 0.00158, 'nickel')
  fork.rod([-1.158, 1.191, z - 0.0043], [-1.144, 1.194, z - 0.0043], 0.0006, 'brass', 6)
  const repeat = kit.solid(slot.wippen, 'repetition', fork)
  const hammer = kit.solid(slot.hammer, 'hammer', hammers(c))
  return (s: Stroke) => {
    wippen.matrix.copy(s.lever)
    jack.matrix.copy(s.jack)
    repeat.matrix.copy(s.repeat)
    hammer.matrix.copy(s.hammer)
  }
}
