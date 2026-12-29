import type { Kit } from './kit'
import { pivot } from './kit'
import { Solid, ellipse, corners, type Pair } from './solid'
import { damperX, damperY, sustainAngle } from './drive'

const pin = -0.998,
  axle = 0.162,
  rod = -0.942
const rows = [-0.081, 0, 0.081]
function lyreFrame(kit: Kit) {
  const frame = new Solid()
  const holes = rows.map((z) => ellipse(rod, z, 0.012, 0.012, 16))
  frame.profile('xz', 0.938, 0.97845, corners(-1.082, -0.222, -0.884, 0.222, 0.012), 'black', holes)
  frame.profile('xz', 0.214, 0.242, corners(-1.046, -0.202, -0.908, 0.202, 0.011), 'black', holes)
  frame.box(-1.046, 0.118, -0.202, -0.908, 0.13, 0.202, 'black', 0.01)
  // Separate openings leave the three pedal heels free to swing.
  for (const [i, z] of [-0.159, -0.0405, 0.0405, 0.159].entries()) {
    const w = i === 0 || i === 3 ? 0.039 : 0.006
    frame.box(-1.042, 0.129, z - w, -0.911, 0.217, z + w, 'black', 0.003)
    frame.box(-1.043, 0.13, z - w, -1.041, 0.214, z + w, 'vermilion')
  }
  frame.rod([pin, axle, -0.187], [pin, axle, 0.187], 0.0058, 'steel', 14)
  for (const side of [-1, 1]) {
    const z = side * 0.17
    frame.profile(
      'xy',
      z - 0.022,
      z + 0.022,
      [
        [-1.039, 0.242],
        [-0.939, 0.242],
        [-0.95, 0.288],
        [-0.958, 0.33],
        [-0.962, 0.852],
        [-0.947, 0.894],
        [-0.928, 0.939],
        [-1.052, 0.939],
        [-1.03, 0.879],
        [-1.021, 0.337],
      ],
      'ebony',
    )
    for (const y of [0.25, 0.29, 0.89, 0.924])
      frame.box(-1.041, y, z - 0.024, -0.94, y + 0.009, z + 0.024, 'edge', 0.006)
    frame.box(-1.024, 0.316, z - 0.005, -1.019, 0.884, z + 0.005, 'burnish')
  }
  for (const z of rows)
    frame.profile('xz', 0.241, 0.248, ellipse(rod, z, 0.016, 0.016), 'brass', [
      ellipse(rod, z, 0.012, 0.012),
    ])
  kit.solid(718, 'lyre', frame)
  for (const [i, k] of [759, 760].entries()) {
    const z = i === 0 ? -0.14 : 0.14
    const s = new Solid()
    s.rod([-0.912, 0.246, z], [-0.46, 1.072, 1.71 * z], 0.009, 'iron', 12)
    s.box(-0.925, 0.2425, z - 0.013, -0.899, 0.256, z + 0.013, 'brass', 0.003)
    s.box(-0.49, 1.069, 1.71 * z - 0.022, -0.433, 1.0795, 1.71 * z + 0.022, 'iron', 0.004)
    kit.solid(k, 'stay', s)
  }
}
function pedal(s: Solid, z: number) {
  s.profile(
    'xy',
    z - 0.014,
    z + 0.014,
    [
      [-1.191, 0.144],
      [-1.16, 0.135],
      [-1.084, 0.141],
      [-1.014, 0.147],
      [-0.981, 0.149],
      [-0.917, 0.17],
      [-0.919, 0.19],
      [-0.951, 0.19],
      [-0.993, 0.178],
      [-1.075, 0.16],
      [-1.157, 0.155],
      [-1.191, 0.161],
    ],
    'brass',
    [ellipse(pin, axle, 0.00655, 0.00655, 18)],
  )
  const toe: Pair[] = []
  for (let k = 0; k < 24; k++) {
    const a = (2 * Math.PI * k) / 24,
      t = (Math.cos(a) + 1) * 0.5
    toe.push([-1.223 + 0.1 * t, z + (0.032 - 0.013 * t) * Math.sin(a)])
  }
  s.profile('xz', 0.136, 0.161, toe, 'brass')
  s.profile('xz', 0.16, 0.164, ellipse(-1.179, z, 0.038, 0.0195, 20), 'brass')
}
export function lyre(kit: Kit) {
  lyreFrame(kit)
  const pedals = rows.map((z, i) => {
    const s = new Solid(),
      stem = new Solid()
    pedal(s, z)
    const end = i === 2 ? 1.095 : 1.018
    stem.rod([rod, 0.197, z], [rod, end, z], 0.00433, 'brass', 10)
    stem.profile(
      'xy',
      z - 0.0066,
      z + 0.0066,
      ellipse(rod, 0.1975, 0.00695, 0.00695, 16),
      'burnish',
    )
    stem.rod([rod, end - 0.033, z], [rod, end + 0.002, z], 0.00563, 'brass', 10)
    stem.rod([rod, end - 0.027, z], [rod, end - 0.02, z], 0.0073, 'iron', 6)
    stem.rod([rod, end, z], [rod, end + 0.005, z], 0.0074, 'vermilion', 12)
    const foot = kit.solid([809, 811, 814][i]!, 'pedal', s)
    const push = kit.solid(756 + i, 'pedal-rod', stem)
    return { foot, push }
  })
  const cross = new Solid()
  cross.box(-0.954, 1.108, -0.742, -0.924, 1.122, 0.42, 'beech', 0.005)
  cross.box(-0.951, 1.121, -0.739, -0.927, 1.12535, 0.418, 'teal')
  cross.box(-0.953, 1.10094, 0.065, -0.928, 1.109, 0.097, 'iron')
  for (const z of [-0.748, 0.429]) {
    cross.profile(
      'xy',
      z - 0.004,
      z + 0.004,
      [
        [-0.949, 1.108],
        [-0.925, 1.108],
        [damperX + 0.004, 1.136],
        [damperX + 0.003, 1.144],
        [damperX - 0.006, 1.144],
        [-0.934, 1.122],
        [-0.949, 1.12],
      ],
      'end',
      [ellipse(damperX, damperY, 0.00215, 0.00215, 10)],
    )
  }
  const tray = kit.solid(717, 'sustain-tray', cross)
  const { foot, push } = pedals[2]!
  return (t: number) => {
    const a = -sustainAngle * t
    pivot(foot.matrix, pin, axle, a)
    const dy = (rod - pin) * Math.tan(a) + (0.1975 - axle) * (1 / Math.cos(a) - 1)
    push.matrix.makeTranslation(0, dy, 0)
    pivot(tray.matrix, damperX, damperY, -a)
  }
}
