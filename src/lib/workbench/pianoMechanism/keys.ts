import type { Kit } from './kit'
import { Solid, ellipse, type Pair } from './solid'
import { keyX, keyY, capX, capY, type Stroke } from './drive'
import { whitePitch, isBlack, type Note } from './register'
import { lanes } from './scale'

function cut(note: Note) {
  const { i, z, accidental } = note
  const left = i > 0 && isBlack(i - 1),
    right = i < 87 && isBlack(i + 1)
  const lo = z - whitePitch / 2 + 0.00085,
    hi = z + whitePitch / 2 - 0.00085
  const a = accidental ? z - 0.0084 : lo + (left ? 0.0096 : 0)
  const b = accidental ? z + 0.0084 : hi - (right ? 0.0096 : 0)
  function outline(inset: number): Pair[] {
    const x = accidental ? -1.586 : -1.696
    const L = lo + inset,
      R = hi - inset,
      A = a + inset,
      B = b - inset
    const steps: Pair[] = [
      [A, -1.392],
      [A, x + 0.001],
    ]
    if (left && !accidental) steps.splice(1, 1, [A, -1.59], [L, -1.59], [L, x + 0.001])
    steps.push([accidental ? A + 0.001 : L + 0.001, x], [accidental ? B - 0.001 : R - 0.001, x])
    if (right && !accidental) steps.push([R, x + 0.001], [R, -1.59], [B, -1.59])
    else steps.push([B, x + 0.001])
    steps.push([B, -1.392])
    return steps.map(([u, v]) => [v, u])
  }
  const neck = (a + b) * 0.5
  return { outline, neck, lo, hi }
}
export function keyset(kit: Kit, n: Note) {
  const { slot, accidental } = n
  const { z } = lanes(n)
  const { outline, neck, lo, hi } = cut(n)
  const rear: Pair[] = [
    [-1.357, neck + 0.00555],
    [-1.215, z + 0.0061],
    [-1.012, z + 0.0061],
    [-1.01, z + 0.0041],
    [-1.01, z - 0.0041],
    [-1.012, z - 0.0061],
    [-1.215, z - 0.0061],
    [-1.357, neck - 0.00555],
  ]
  const wood = new Solid()
  const frontPin = accidental ? -1.528 : -1.644
  wood.profile('xz', keyY, 1.113, [...outline(0.0004), ...rear], 'beech', [
    ellipse(keyX, neck, 0.00275, 0.00214, 12),
    ellipse(frontPin, n.z, 0.0031, 0.00212, 12),
  ])
  wood.rod([capX, 1.1129, z], [capX, 1.135, z], 0.00235, 'brass')
  wood.rod([capX, 1.131, z], [capX, 1.136, z], 0.0047, 'brass', 8)
  wood.profile('xy', z - 0.00385, z + 0.00385, ellipse(capX, capY, 0.005, 0.005, 14), 'brass')
  wood.box(-1.027, 1.1129, z - 0.0058, -1.011, 1.1138, z + 0.0058, 'teal')
  const key = kit.solid(slot.key, 'lever', wood)
  const cap = new Solid()
  if (accidental) {
    const A = n.z - 0.0084,
      B = n.z + 0.0084
    cap.profile(
      'xy',
      A,
      B,
      [
        [-1.586, 1.11335],
        [-1.392, 1.11335],
        [-1.392, 1.155],
        [-1.395, 1.157],
        [-1.576, 1.157],
        [-1.579, 1.155],
        [-1.586, 1.12],
      ],
      'ebony',
    )
    cap.box(-1.575, 1.1569, A + 0.0009, -1.395, 1.158, B - 0.0009, 'black', 0.001)
  } else {
    cap.profile('xz', 1.11335, 1.124, outline(0), 'ivory')
    cap.box(-1.701, 1.088, lo, -1.6964, 1.1236, hi, 'ivory', 0.00085)
    cap.box(-1.697, 1.114, lo, -1.695, 1.124, hi, 'ivory')
  }
  const front = kit.solid(slot.front, 'keytop', cap)
  const check = new Solid()
  check.rod([-1.047, 1.1142, z], [-1.056, 1.199, z], 0.00148, 'steel')
  check.profile(
    'xy',
    z - 0.0059,
    z + 0.0059,
    [
      [-1.059, 1.19],
      [-1.052, 1.191],
      [-1.055, 1.218],
      [-1.058, 1.224],
      [-1.064, 1.223],
    ],
    'end',
  )
  check.profile(
    'xy',
    z - 0.0062,
    z + 0.0062,
    [
      [-1.064, 1.201],
      [-1.06, 1.201],
      [-1.064, 1.223],
      [-1.0686, 1.2245],
    ],
    'leather',
  )
  const catcher = kit.solid(slot.check, 'backcheck', check)
  return {
    neck,
    pose(s: Stroke) {
      key.matrix.copy(s.key)
      front.matrix.copy(s.key)
      catcher.matrix.copy(s.key)
    },
  }
}
