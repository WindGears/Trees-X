import { Solid } from './solid'
import type { Kit } from './kit'
const block = (a: number, n: number) => Array.from({ length: n }, (_, i) => i + a)

function stands(kit: Kit) {
  for (const [i, id] of [719, 721, 724].entries()) {
    const end = i === 2,
      start = end ? 1.12 : 1.005,
      top = end ? 1.0491 : 0.968
    const x = end ? 1.05 : -1.2,
      z = end ? -0.38 : i === 0 ? 0.78 : -0.78
    kit.retain(id, block([124, 145, 149][i]!, 3), (p) => {
      p.y = 0.21458 + ((p.y - 0.2) * (top - 0.21458)) / (start - 0.2)
    })
    kit.retain([817, 818, 820][i]!, block([130, 157, 172][i]!, 15))
    const plate = new Solid()
    plate.box(
      x - 0.103,
      top + 0.00046,
      z - 0.147,
      x + 0.103,
      top + 0.01045,
      z + 0.147,
      'iron',
      0.016,
    )
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        const u = x + a * 0.085,
          v = z + b * 0.117
        plate.rod([u, top + 0.001, v], [u, top + 0.01, v], 0.006, 'brass', 10)
      }
    kit.solid([726, 723, 725][i]!, 'socket', plate)
  }
}
function shell(kit: Kit) {
  // Retain the bent rim, cheeks, key bed, hinge plates, prop seats and the
  // underside beams from the source. Only the treble wall opens for inspection.
  const near = kit.retain(684, [84, 85, 86, 95, 96, 97])
  kit.retain(684, [87, 88, 101, 102, 103, 104, 105, ...block(113, 11)])
  kit.retain(684, [112], (p) => {
    p.x = -0.831 + (p.x + 1.21) * (1.801 / 2.18)
  })
  const bed = new Solid()
  bed.box(-1.041, 1.0358, -0.843, -0.998, 1.0362, 0.841, 'edge')
  bed.box(-0.515, 1.08, -0.425, -0.43, 1.1845, 0.286, 'ebony', 0.009)
  bed.box(0.55, 1.119, -0.828, 0.629, 1.1845, 0.167, 'ebony', 0.007)
  bed.box(-0.872, 1.071, -0.847, -0.841, 1.1198, 0.534, 'ebony', 0.009)
  for (const z of [-0.821, -0.295, 0.278, 0.452]) {
    bed.box(-1.031, 1.008, z - 0.014, -0.859, 1.035, z + 0.014, 'ebony', 0.003)
    bed.box(-0.88, 1.029, z - 0.012, -0.844, 1.093, z + 0.012, 'ebony', 0.003)
  }
  kit.solid(684, 'bearers', bed, 112)
  const slip = new Solid()
  slip.profile(
    'xy',
    -0.878,
    0.878,
    [
      [-1.754, 1.0366],
      [-1.705, 1.0366],
      [-1.705, 1.083],
      [-1.717, 1.093],
      [-1.749, 1.093],
      [-1.754, 1.09],
    ],
    'black',
  )
  kit.solid(425, 'keyslip', slip, 84)
  const line = new Solid()
  line.box(-1.752, 1.09342, -0.871, -1.71, 1.098, 0.871, 'ebony', 0.002)
  line.box(-1.751, 1.0979, -0.865, -1.748, 1.099, 0.865, 'brass')
  kit.solid(428, 'edging', line)
  return near
}
function desk(kit: Kit) {
  kit.retain(431, [0, 1, 36, 37], (p) => {
    p.y = 1.13 + (p.y - 1.1245) * 0.938
    p.z *= 0.982
  })
  const pins = new Solid()
  for (const side of [-1, 1]) {
    const start = side * 0.8684
    pins.rod([-1.369, 1.154, start], [-1.369, 1.154, side * 0.88048], 0.0034, 'brass', 14)
    pins.rod([-1.369, 1.154, start], [-1.369, 1.154, side * 0.871], 0.0067, 'burnish', 16)
  }
  kit.solid(431, 'fallboard-pivots', pins)
  const bead = new Solid().box(-1.3504, 1.143, -0.859, -1.343, 1.151, 0.859, 'vermilion', 0.001)
  kit.solid(432, 'lining', bead)
  const stop = new Solid().box(-1.338, 1.4346, -0.869, -1.265, 1.44345, 0.869, 'black', 0.003)
  kit.solid(433, 'head-rail', stop, 0)
  // The covers stay outboard of the music rack and clear of the fallboard.
  for (const [i, k] of [675, 680].entries()) {
    kit.retain(k, [i === 0 ? 25 : 75], (p) => {
      p.y += 0.013
    })
    const sign = i === 0 ? 1 : -1,
      z = sign * 0.592
    const rail = new Solid()
    rail.box(-1.303, 1.445, z - 0.017, -1.088, 1.46, z + 0.017, 'ebony', 0.004)
    rail.box(-1.302, 1.4599, z - 0.004, -1.089, 1.462, z + 0.004, 'brass', 0.001)
    kit.solid(i === 0 ? 673 : 683, 'runner', rail)
  }
  kit.retain(709, [32, 33, 77, 78], (p) => {
    p.y = 1.444 + (p.y - 1.431) * 0.63
    p.z *= 0.887
  })
  kit.retain(678, [26, 27, 28, 29, 69, 70, 71, 72], (p) => {
    p.y += 0.0102
  })
  const rail = new Solid()
  rail.box(-1.18845, 1.445, -0.5744, -1.11, 1.458, 0.5744, 'ebony', 0.003)
  kit.solid(710, 'rack-bed', rail, 26)
  const lip = new Solid()
  lip.profile(
    'xy',
    -0.557,
    0.557,
    [
      [-1.304, 1.465],
      [-1.254, 1.465],
      [-1.254, 1.476],
      [-1.294, 1.476],
      [-1.295, 1.486],
      [-1.304, 1.486],
    ],
    'black',
  )
  lip.box(-1.293, 1.4759, -0.55, -1.256, 1.477, 0.55, 'vermilion')
  kit.solid(679, 'page-rest', lip)
}
function lid(kit: Kit) {
  kit.retain(435, [9, 10, 11, 12, 13, 14, 15, 16, 17, ...block(44, 20)])
  kit.retain(434, [5, 6, 40, 41], (p) => {
    p.y -= 0.005
  })
  for (const [i, id] of [462, 533, 584].entries()) {
    const z = [-0.652, -0.165, 0.327][i]!
    const s = new Solid(),
      x = -1.044
    const h = (z: number) => 2.139 + 0.67451 * z
    for (let j = -1; j <= 1; j++) {
      const v = z + j * 0.04
      s.rod([x, h(v - 0.019), v - 0.019], [x, h(v + 0.019), v + 0.019], 0.0057, 'brass', 12)
    }
    s.profile(
      'yz',
      -1.044,
      -1.03452,
      [
        [h(z - 0.046) + 0.018, z - 0.046],
        [h(z + 0.046) + 0.018, z + 0.046],
        [h(z + 0.046) + 0.027, z + 0.046],
        [h(z - 0.046) + 0.027, z - 0.046],
      ],
      'brass',
    )
    s.profile(
      'yz',
      -1.046,
      -1.042,
      [
        [h(z - 0.04), z - 0.04],
        [h(z + 0.04), z + 0.04],
        [h(z + 0.04) + 0.021, z + 0.04],
        [h(z - 0.04) + 0.021, z - 0.04],
      ],
      'burnish',
    )
    s.rod([x, h(z - 0.062), z - 0.062], [x, h(z + 0.062), z + 0.062], 0.0021, 'steel')
    kit.solid(id, 'fly-hinge', s)
  }
  const barrels = new Solid()
  for (const x of [-0.84, 0.2, 1.12]) {
    barrels.rod([x - 0.038, 1.45735, -0.94], [x + 0.038, 1.45735, -0.94], 0.0041, 'brass', 14)
    barrels.rod([x - 0.043, 1.45735, -0.94], [x + 0.043, 1.45735, -0.94], 0.0028, 'steel', 12)
  }
  kit.solid(534, 'hinge', barrels)
  const prop = new Solid()
  prop.rod([0.1, 1.478, 0.31], [0.1, 2.132, 0.075], 0.015, 'black', 12, 0.0101)
  prop.rod([0.1, 1.48, 0.309], [0.1, 1.496, 0.303], 0.0158, 'burnish', 12)
  kit.solid(465, 'prop', prop)
  const stowed = new Solid()
  stowed.rod([0.128, 1.475, 0.306], [0.351, 1.475, 0.281], 0.0117, 'black', 12, 0.0101)
  stowed.rod([0.13, 1.475, 0.306], [0.143, 1.475, 0.304], 0.01195, 'brass', 12)
  kit.solid(466, 'short-prop', stowed)
}
export function cabinet(kit: Kit) {
  const near = shell(kit)
  stands(kit)
  desk(kit)
  lid(kit)
  return near
}
