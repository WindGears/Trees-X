import type { Kit } from './kit'
import { Solid, ellipse, type Pair } from './solid'
import { bassCount, course, type Course } from './scale'
import { capo, hitch, plateTop, deckTop } from './stringing'

const panel: Pair[] = [
  [-0.831, -0.857],
  [1.124, -0.857],
  [1.218, -0.818],
  [1.28, -0.779],
  [1.32, -0.73],
  [1.355, -0.641],
  [1.376, -0.53],
  [1.376, -0.38],
  [1.365, -0.26],
  [1.339, -0.15],
  [1.296, -0.057],
  [1.249, 0.006],
  [1.168, 0.064],
  [1.091, 0.099],
  [0.978, 0.124],
  [0.62, 0.17],
  [0.225, 0.222],
  [0.025, 0.24],
  [-0.182, 0.258],
  [-0.284, 0.275],
  [-0.44, 0.312],
  [-0.576, 0.369],
  [-0.699, 0.442],
  [-0.831, 0.557],
]

const panelY = 1.273
const courses = Array.from({ length: 88 }, (_, i) => course(i))
const low = courses.slice(0, bassCount),
  high = courses.slice(bassCount)
function ribbon(bank: Course[], width: number, over: number) {
  const xz: Pair[] = bank.map((c) => [c.x, c.at(c.x)])
  const a = xz[0]!,
    b = xz.at(-1)!
  return [
    [a[0] - width, a[1] - over],
    [a[0] + width, a[1] - over],
    ...xz.map(([x, z]): Pair => [x + width, z]),
    [b[0] + width, b[1] + over],
    [b[0] - width, b[1] + over],
    ...xz.map(([x, z]): Pair => [x - width, z]).reverse(),
  ] as Pair[]
}
function bridges(kit: Kit, bank: Course[], id: number) {
  const top = bank[0]!.y
  const core = new Solid()
  core.profile('xz', panelY + 0.00036, panelY + 0.008, ribbon(bank, 0.016, 0.007), 'end')
  core.profile('xz', panelY + 0.0079, top - 0.006, ribbon(bank, 0.011, 0.006), 'beech')
  // Matching crowns have different heights for wound and plain wires.
  for (const [i, c] of bank.entries()) {
    const z = c.at(c.x),
      prev = bank[i - 1],
      next = bank[i + 1]
    const a = prev ? (prev.x + c.x) / 2 : c.x,
      b = next ? (next.x + c.x) / 2 : c.x
    const A = prev ? (prev.at(prev.x) + z) / 2 : z - 0.006,
      B = next ? (next.at(next.x) + z) / 2 : z + 0.006
    core.profile(
      'xz',
      top - 0.0062,
      top - c.r - 0.00023,
      [
        [a - 0.0095, A],
        [a + 0.0095, A],
        [c.x + 0.0095, z],
        [b + 0.0095, B],
        [b - 0.0095, B],
        [c.x - 0.0095, z],
      ],
      'walnut',
    )
  }
  kit.solid(id, id === 103 ? 'long-bridge' : 'bass-bridge', core)
}

export function resonator(kit: Kit) {
  const spruce = new Solid()
  spruce.profile('xz', 1.257, panelY, panel, 'spruce')
  kit.solid(102, 'soundboard', spruce, 1753)
  const ribs = new Solid()
  const ends = [0.449, 0.34, 0.268, 0.202, 0.172, 0.14, 0.117, 0.089, 0.058, 0.013, -0.079, -0.259]
  for (const [i, z] of ends.entries()) {
    const x = -0.762 + i * 0.177
    const lo = i === 11 ? -0.768 : -0.827
    ribs.profile(
      'yz',
      x - 0.013,
      x + 0.013,
      [
        [1.2566, lo],
        [1.2566, z],
        [1.245, z - 0.028],
        [1.222, z - 0.176],
        [1.222, lo + 0.145],
        [1.246, lo + 0.031],
      ],
      'maple',
    )
  }
  kit.solid(105, 'ribs', ribs, 1755)
  const liner = new Solid()
  // Perimeter lining with a rebate for the board, under the ribs.
  const inner: Pair[] = panel.map(([x, z]) => [0.2 + (x - 0.2) * 0.988, -0.2 + (z + 0.2) * 0.984])
  liner.profile('xz', 1.185, 1.25661, panel, 'walnut', [inner])
  kit.solid(240, 'liner', liner)
  bridges(kit, high, 103)
  bridges(kit, low, 157)
}

const contour = (bank: Course[]): Pair[] => bank.map((c) => [hitch(c) - 0.013, c.at(hitch(c))])
const edge: Pair[] = [
  [-1.169, -0.857],
  ...panel.slice(1),
  [-0.927, 0.636],
  [-1.027, 0.779],
  [-1.096, 0.826],
  [-1.169, 0.853],
]
function strut(s: Solid, path: Pair[], r: number) {
  const A = path.map(([x, z]): Pair => [x, z - r]),
    B = path.map(([x, z]): Pair => [x, z + r])
  s.profile('xz', 1.397, 1.416, [...A, ...B.reverse()], 'gilt')
  s.profile(
    'xz',
    1.4159,
    1.419,
    [
      ...path.map(([x, z]): Pair => [x, z - r * 0.46]),
      ...path.map(([x, z]): Pair => [x, z + r * 0.46]).reverse(),
    ],
    'brass',
  )
  for (const [x, z] of [path[0]!, path.at(-1)!]) {
    s.rod(
      [x, x < -1.18 ? (z < -0.43 ? 1.351 : 1.33) : plateTop - 0.004, z],
      [x, 1.404, z],
      x < -1.18 ? 0.0054 : r * 0.95,
      'gilt',
      10,
      x < -1.18 ? 0.0054 : r * 0.72,
    )
    s.rod([x, 1.415, z], [x, 1.422, z], r * 0.59, 'burnish', 8)
  }
}
export function plate(kit: Kit) {
  const s = new Solid()
  const well: Pair[] = [
    [-1.169, -0.805],
    [1.025, -0.805],
    [1.114, -0.77],
    [1.184, -0.682],
    [1.214, -0.56],
    ...contour(low),
    [0.902, 0.035],
    [0.804, -0.111],
    [0.765, -0.521],
    [0.712, -0.61],
    ...contour(high),
    [-0.746, 0.461],
    [-0.765, 0.49],
    [-0.898, 0.588],
    [-1.035, 0.748],
    [-1.169, 0.803],
  ]
  const ports = [
    ellipse(1.251, -0.226, 0.067),
    ellipse(1.095, -0.037, 0.048),
    ellipse(0.654, -0.192, 0.133),
    ellipse(0.256, 0.023, 0.116),
    ellipse(-0.041, 0.11, 0.084),
    ellipse(-0.274, 0.206, 0.064),
    ellipse(-0.49, 0.267, 0.038),
  ]
  s.profile('xz', 1.29, plateTop, [...edge, ...well.reverse()], 'gilt', ports)
  // The bass shelf sits above the tenor shelf. At rest the tallest felt
  // crowns pass under both rebates with the action still attached to the tray.
  for (const bass of [true, false]) {
    const top = deckTop(bass ? 0 : 20)
    s.box(-1.278, top - 0.0135, bass ? -0.857 : -0.412, -1.168, top, bass ? -0.412 : 0.853, 'gilt')
  }
  s.box(-1.231, 1.3205, -0.42, -1.175, 1.352, -0.406, 'gilt')
  s.box(-1.17, 1.316, -0.848, -1.15, 1.35, -0.814, 'gilt')
  for (const ring of ports) {
    const x = (ring[0]![0] + ring[8]![0]) / 2,
      z = ring[0]![1],
      r = ring[0]![0] - x
    s.profile('xz', plateTop - 0.0001, plateTop + 0.0048, ellipse(x, z, r + 0.006), 'brass', [ring])
  }
  // Rising bars cross over both string planes, with posts outside their paths.
  strut(
    s,
    [
      [-1.237, -0.82],
      [-0.55, -0.826],
      [0.45, -0.828],
      [1.05, -0.829],
    ],
    0.015,
  )
  strut(
    s,
    [
      [-1.239, -0.411],
      [-0.925, -0.373],
      [0.08, -0.245],
      [1.286, -0.415],
    ],
    0.013,
  )
  strut(
    s,
    [
      [-1.255, -0.123],
      [-0.74, -0.008],
      [0.018, -0.046],
      [0.516, -0.086],
    ],
    0.011,
  )
  strut(
    s,
    [
      [-1.255, 0.197],
      [-0.86, 0.27],
      [-0.583, 0.163],
      [-0.2, 0.07],
    ],
    0.012,
  )
  strut(
    s,
    [
      [-1.216, 0.847],
      [-1.09, 0.787],
      [-0.881, 0.534],
      [-0.621, 0.344],
    ],
    0.01,
  )
  for (const x of [-1.11, -0.83, -0.575, -0.29, 0.024, 0.341, 0.65, 0.96]) {
    s.rod([x, plateTop - 0.0002, -0.813], [x, plateTop + 0.0067, -0.813], 0.0064, 'steel', 8)
  }
  for (const x of [-0.69, 0.01, 0.61, 1.01])
    s.rod([x, 1.27348, -0.834], [x, 1.2905, -0.834], 0.012, 'gilt', 12)
  kit.solid(18, 'casting', s)
  const pinBlock = new Solid()
  pinBlock.profile(
    'yz',
    -1.291,
    -1.1706,
    [
      [1.3265, -0.852],
      [1.34305, -0.852],
      [1.34305, -0.421],
      [1.32005, -0.421],
      [1.32005, 0.851],
      [1.3035, 0.851],
      [1.3035, -0.416],
      [1.3265, -0.431],
    ],
    'end',
  )
  pinBlock.box(-1.2911, 1.311, -0.4, -1.29, 1.313, 0.844, 'maple')
  kit.solid(436, 'pinblock', pinBlock)
  const guide = new Solid()
  guide.box(capo - 0.004, 1.35734, -0.79, capo + 0.004, 1.361, -0.432, 'burnish')
  guide.box(capo - 0.004, 1.33434, -0.398, capo + 0.004, 1.338, 0.85, 'burnish')
  for (const c of courses) {
    const z = c.at(capo)
    guide.rod(
      [capo, deckTop(c.i) + 0.002, z],
      [capo, c.y - c.r - 0.00029, z],
      0.00675,
      'brass',
      10,
      0.00565,
    )
  }
  kit.solid(17, 'bearing', guide)
}
