import { Solid, corners, ellipse, type Pair } from './solid'
import {
  keyX,
  hammerX as hx,
  hammerY as hy,
  leverX as wx,
  leverY as wy,
  damperX as ux,
  damperY as uy,
} from './drive'
import { lanes, supports, wireX } from './scale'
import type { Kit } from './kit'
import type { Note } from './register'
import { capo, deckTop } from './stringing'

export function frame(kit: Kit, necks: number[]) {
  const base = new Solid(),
    front = new Solid(),
    rail = new Solid(),
    back = new Solid()
  // Five openings and two transverse members under the bearing strips.
  const windows = supports
    .slice(0, 5)
    .map((p, i) => corners(-1.346, p + 0.011, -1.141, supports[i + 1]! - 0.011, 0.012))
  const frontHoles = supports
    .slice(0, 5)
    .map((p, i) => corners(-1.496, p + 0.011, -1.417, supports[i + 1]! - 0.011, 0.008))
  base.profile('xz', 1.037, 1.057, corners(-1.694, -0.878, -1.004, 0.878, 0.009), 'maple', [
    ...windows,
    ...frontHoles,
  ])
  for (const z of [-0.863, 0.863]) {
    // Stiles end at the crossing rails. The first and last guide pins are
    // outside the action span and need the full width of the keyboard.
    for (const [x, u] of [
      [-1.691, -1.6625],
      [-1.5115, -1.3915],
      [-1.3635, -1.008],
    ] as const)
      base.box(x, 1.0568, z - 0.006, u, 1.061, z + 0.006, 'end')
  }
  bearingRails(front, rail, back, [-0.874, 0.874], [-0.874, 0.874], [-0.852, 0.852])
  for (const n of kit.registration.notes) guidePins(front, rail, n, necks[n.i]!)
  kit.solid(422, 'frame', base)
  kit.solid(421, 'balance', rail)
  kit.solid(423, 'rest', back)
  kit.solid(651, 'front', front)
}

export function rack(kit: Kit) {
  const hammer = new Solid(),
    lever = new Solid(),
    trip = new Solid(),
    rest = new Solid()
  actionRails(hammer, lever, trip, rest, -0.768, 0.768, kit.registration.notes)
  kit.solid(3, 'shank-rail', hammer)
  kit.solid(7, 'wippen-rail', lever)
  kit.solid(67, 'regulator', trip)
  kit.solid(90, 'rest-rail', rest)
  brackets(kit)
}
function brackets(kit: Kit) {
  const ids = [0, 37, 87, 106, 132, 142]
  for (const [i, z] of supports.entries()) {
    const s = new Solid()
    const plate: Pair[] = [
      [-1.209, 1.05755],
      [-1.182, 1.05755],
      [-1.193, 1.082],
      [-1.208, 1.14],
      [-1.121, 1.151],
      [-1.092, 1.07],
      [-1.089, 1.05755],
      [-1.059, 1.05755],
      [-1.067, 1.089],
      [-1.082, 1.147],
      [-1.07945, 1.168],
      [-1.104, 1.172],
      [-1.105, 1.231],
      [-1.109, 1.24],
      [-1.1125, 1.24],
      [-1.1125, 1.2235],
      [-1.129, 1.2235],
      [-1.129, 1.236],
      [-1.2734, 1.252],
      [-1.2734, 1.2345],
      [-1.284, 1.2345],
      [-1.272, 1.2175],
      [-1.2465, 1.2175],
      [-1.2465, 1.2065],
      [-1.216, 1.152],
      [-1.2, 1.071],
    ]
    const holes: Pair[][] = [
      [
        [-1.212, 1.156],
        [-1.169, 1.219],
        [-1.12, 1.211],
        [-1.116, 1.177],
        [-1.148, 1.161],
      ],
      [
        [-1.218, 1.177],
        [-1.242, 1.223],
        [-1.234, 1.232],
        [-1.187, 1.224],
      ],
    ]
    s.profile('xy', z - 0.00362, z + 0.00362, plate, 'brass', holes)
    for (const x of [-1.078, -1.197]) s.rod([x, 1.0576, z], [x, 1.066, z], 0.0041, 'steel', 8)
    kit.solid(ids[i]!, 'bracket', s)
  }
}

export function backAction(kit: Kit) {
  const rail = new Solid(),
    guide = new Solid()
  rail.box(-0.875, 1.129, -0.795, -0.855, 1.147, 0.433, 'walnut')
  // Bearing cheeks carry the damper lift-rail pivots.
  for (const z of [-0.748, 0.429]) {
    rail.rod([ux, uy, z - 0.007], [ux, uy, z + 0.007], 0.00164, 'nickel', 10)
    for (const side of [-1, 1]) {
      const m = z + side * 0.00565
      rail.box(ux - 0.005, 1.134, m - 0.001, -0.874, 1.145, m + 0.001, 'end')
    }
  }
  for (const z of [-0.78, -0.42, 0.21, 0.381])
    rail.box(-0.872, 1.12028, z - 0.007, -0.857, 1.13, z + 0.007, 'walnut', 0.002)
  const holes = backPins(rail, kit.registration.notes)
  guide.profile('xz', 1.223, 1.237, corners(-0.98, -0.786, -0.958, 0.489, 0.004), 'maple', holes)
  // Suspend the guide from the plate, clear of all wire slots.
  for (const z of [-0.773, 0.4772]) {
    guide.box(-0.977, 1.236, z - 0.003, -0.963, 1.278, z + 0.003, 'iron')
    guide.box(-1.165, 1.271, z - 0.003, -0.963, 1.278, z + 0.003, 'iron')
    guide.box(-1.1685, 1.272, z - 0.0035, -1.159, z < 0 ? 1.335 : 1.311, z + 0.0035, 'iron')
    guide.box(
      -1.17,
      z < 0 ? 1.331 : 1.307,
      z - 0.0035,
      -1.159,
      z < 0 ? 1.339 : 1.315,
      z + 0.0035,
      'iron',
    )
  }
  kit.solid(118, 'back-rail', rail)
  kit.solid(34, 'damper-guide', guide)
}

function bearingRails(front: Solid, rail: Solid, back: Solid, f: Pair, r: Pair, b: Pair) {
  front.box(-1.662, 1.0574, f[0], -1.512, 1.0623, f[1], 'end')
  rail.box(-1.391, 1.0574, r[0], -1.364, 1.071, r[1], 'beech')
  back.box(-1.137, 1.0574, b[0], -1.112, 1.074, b[1], 'beech')
  back.box(-1.136, 1.0738, b[0], -1.113, 1.07745, b[1], 'teal')
}
function guidePins(front: Solid, rail: Solid, n: Note, z: number) {
  const x = n.accidental ? -1.528 : -1.644,
    y = n.accidental ? 1.07115 : 1.0668
  front.rod([x, 1.062, n.z], [x, y, n.z], 0.00555, 'teal', 10)
  front.rod([x, 1.0618, n.z], [x, 1.095, n.z], 0.00113, 'nickel', 8)
  rail.rod([keyX, 1.0707, z], [keyX, 1.0773, z], 0.0058, 'vermilion', 12)
  rail.rod([keyX, 1.07, z], [keyX, 1.118, z], 0.00106, 'steel', 10)
}
function actionRails(
  hammer: Solid,
  lever: Solid,
  trip: Solid,
  rest: Solid,
  left: number,
  right: number,
  notes: readonly Note[],
) {
  hammer.box(-1.291, 1.235, left, -1.274, 1.254, right, 'walnut', 0.002)
  lever.box(-1.079, 1.149, left, -1.072, 1.16752, right, 'walnut', 0.002)
  trip.box(-1.267, 1.207, left, -1.247, 1.217, right, 'walnut', 0.002)
  rest.box(-1.128, 1.224, left, -1.113, 1.233, right, 'beech')
  rest.box(-1.128, 1.23295, left, -1.113, 1.23905, right, 'teal')
  for (const n of notes) {
    const { z } = lanes(n)
    hammer.rod([hx, hy, z - 0.0073], [hx, hy, z + 0.0073], 0.00168, 'nickel', 10)
    lever.rod([wx, wy, z - 0.0073], [wx, wy, z + 0.0073], 0.00155, 'nickel', 10)
    for (const side of [-1, 1]) {
      const a = z + side * 0.0061,
        b = z + side * 0.00657
      hammer.profile(
        'xy',
        a - 0.00102,
        a + 0.00102,
        [
          [-1.276, hy - 0.005],
          [hx, hy - 0.005],
          [hx + 0.004, hy - 0.002],
          [hx + 0.004, hy + 0.002],
          [hx, hy + 0.005],
          [-1.276, hy + 0.005],
        ],
        'beech',
      )
      lever.profile(
        'xy',
        b - 0.00092,
        b + 0.00092,
        [
          [wx - 0.005, wy - 0.002],
          [wx, wy - 0.004],
          [-1.078, wy - 0.006],
          [-1.078, wy + 0.004],
          [wx, wy + 0.004],
          [wx - 0.005, wy + 0.002],
        ],
        'beech',
      )
    }
    trip.rod([-1.252, 1.195, z], [-1.252, 1.219, z], 0.0011, 'brass', 8)
    trip.rod([-1.252, 1.193, z], [-1.252, 1.198, z], 0.00358, 'beech', 10)
    trip.rod([-1.252, 1.19197, z], [-1.252, 1.1931, z], 0.0036, 'vermilion', 10)
  }
}
function backPins(rail: Solid, notes: readonly Note[]) {
  const holes: Pair[][] = []
  for (const n of notes)
    if (n.slot.under !== undefined) {
      const { wireZ: z } = lanes(n)
      rail.rod([ux, uy, z - 0.0063], [ux, uy, z + 0.0063], 0.00156, 'steel', 10)
      for (const k of [-1, 1]) {
        const h = z + 0.00552 * k
        rail.box(-0.888, 1.135, h - 0.00082, -0.873, 1.144, h + 0.00082, 'beech')
      }
      holes.push(ellipse(wireX, z, 0.00166, 0.00166, 10))
    }

  return holes
}

// One stationary section through the actual bearing stations of the selected
// note. The keyboard fans in from 52 white-key widths to the narrower action.
// Each strip must therefore be cut around its own station, not a shared Z.
export function bearingSection(n: Note, neck: number) {
  const s = new Solid()
  const { z, wireZ, c } = lanes(n)
  const cut = (center: number, r = 0.008): Pair => [center - r, center + r]
  const f = cut(n.z, 0.009),
    mid = cut(neck),
    rear = cut(z)
  bearingRails(s, s, s, f, mid, rear)
  guidePins(s, s, n, neck)
  for (const [a, b, p] of [
    [-1.69, -1.496, f],
    [-1.417, -1.346, mid],
    [-1.141, -1.006, rear],
  ] as const)
    s.box(a, 1.037, p[0], b, 1.057, p[1], 'maple', 0.00075)
  actionRails(s, s, s, s, rear[0], rear[1], [n])
  if (n.slot.under !== undefined) {
    const [u, v] = cut(wireZ, 0.007)
    s.box(-0.875, 1.129, u, -0.855, 1.147, v, 'walnut')
    s.profile('xz', 1.223, 1.237, corners(-0.98, u, -0.958, v, 0.001), 'maple', backPins(s, [n]))
  }
  const q = c.at(capo),
    top = deckTop(n.i)
  s.box(-1.278, top - 0.0135, q - 0.008, -1.168, top, q + 0.008, 'gilt')
  s.box(-1.291, top - 0.0305, q - 0.008, -1.1706, top - 0.014, q + 0.008, 'end')
  s.box(capo - 0.004, top + 0.00034, q - 0.0075, capo + 0.004, top + 0.004, q + 0.0075, 'burnish')
  s.rod([capo, top + 0.002, q], [capo, c.y - c.r - 0.00029, q], 0.00675, 'brass', 10, 0.00565)
  return s.bake()
}
