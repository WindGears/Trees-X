import { ExtrudeGeometry, Path, Shape, Vector3 } from 'three'
import { dimensions, type Kit } from './kit'

// Reviewed against the small, sometimes merged silhouettes. These keys refer
// to exhibit IDs, not factory part numbers. Every drilled hole or slot is a
// design decision; the rendered plate is a study of the outline only.
const groups = {
  tongue: ['单耳长片', [120, 211, 280, 348, 373, 400, 436, 437, 244, 269, 287, 294, 314, 370]],
  eye: ['偏心孔耳片', [155, 189, 230, 267, 302, 371, 391, 426, 249]],
  fork: ['双齿叉片', [239, 282, 296, 417, 419, 393, 383, 435]],
  stop: ['阶梯挡片', [228, 243, 253, 360, 363, 425, 430, 368]],
  crank: ['曲柄形双孔片', [256, 261, 283, 397, 423, 332, 315, 316, 401, 427]],
  hex: ['六角垫片', [260, 320, 398]],
  slotted: ['长圆孔调整片', [328, 349, 384, 334, 290, 305, 313, 321, 335]],
  plate: ['开窗支片', [359, 379, 432, 268, 299, 309, 333, 338, 339, 376, 392, 418]],
  bow: ['弧形支片', [247, 293, 343]],
  comb: ['弧形梳片', [241]],
  bridge: ['横梁形支片', [231, 337]],
} as const

type Family = keyof typeof groups
const profiles = new Map<number, Family>()
for (const family of Object.keys(groups) as Family[])
  for (const id of groups[family][1]) {
    if (profiles.has(id)) throw Error('轮廓索引冲突 ' + id)
    profiles.set(id, family)
  }

export function profileLabel(id: number) {
  const family = profiles.get(id)
  return family ? groups[family][0] : undefined
}

function hole(x: number, y: number, r: number) {
  const p = new Path()
  p.absarc(x, y, r, 0, Math.PI * 2)
  return p
}

function outline(family: Family, w: number, h: number) {
  const base = Math.min(w, h)
  const r = base * 0.104
  const s = new Shape()
  function pilot(x: number, y: number, radius = r) {
    s.holes.push(hole(w * x, h * y, radius))
  }
  function path(points: [number, number][]) {
    // Small radii at changes of direction replace the thin spikes of the
    // thresholded photo. Corners remain inside their original envelope.
    const pts = points.map(([x, y]) => new Vector3(x * w, y * h, 0))
    for (const [i, b] of pts.entries()) {
      const a = pts[(i + pts.length - 1) % pts.length]!
      const c = pts[(i + 1) % pts.length]!
      const bend = Math.min(base * 0.038, b.distanceTo(a) * 0.24, b.distanceTo(c) * 0.24)
      const m = b.clone().lerp(a, bend / b.distanceTo(a))
      const n = b.clone().lerp(c, bend / b.distanceTo(c))
      if (i === 0) s.moveTo(m.x, m.y)
      else s.lineTo(m.x, m.y)
      s.quadraticCurveTo(b.x, b.y, n.x, n.y)
    }
    s.closePath()
  }
  if (family === 'hex') {
    path(
      Array.from({ length: 6 }, (_, i) => [
        Math.cos((i * Math.PI) / 3) * 0.5,
        Math.sin((i * Math.PI) / 3) * 0.5,
      ]),
    )
    pilot(0, 0, base * 0.228)
  } else if (family === 'fork') {
    path([
      [-0.46, 0.5],
      [-0.201, 0.5],
      [-0.201, -0.027],
      [0.201, -0.027],
      [0.201, 0.5],
      [0.46, 0.5],
      [0.46, -0.272],
      [0.19, -0.5],
      [-0.19, -0.5],
      [-0.46, -0.272],
    ])
    pilot(0, -0.253, r * 1.14)
  } else if (family === 'stop') {
    path([
      [-0.5, 0.163],
      [-0.5, -0.344],
      [-0.29, -0.5],
      [0.34, -0.5],
      [0.488, -0.342],
      [0.488, -0.108],
      [0.28, -0.108],
      [0.28, 0.463],
      [-0.048, 0.463],
      [-0.048, 0.163],
    ])
    pilot(-0.201, -0.204)
  } else if (family === 'eye') {
    path([
      [-0.481, 0.131],
      [-0.44, 0.336],
      [-0.256, 0.492],
      [0.271, 0.492],
      [0.461, 0.268],
      [0.46, 0.081],
      [0.147, -0.139],
      [0.331, -0.404],
      [-0.047, -0.491],
      [-0.156, -0.092],
    ])
    pilot(0, 0.201, r * 1.67)
  } else if (family === 'crank') {
    path([
      [-0.49, 0.48],
      [-0.137, 0.48],
      [-0.088, 0.188],
      [0.464, -0.049],
      [0.464, -0.471],
      [0.128, -0.471],
      [0.073, -0.212],
      [-0.458, 0.032],
    ])
    pilot(-0.298, 0.319, r * 0.83)
    pilot(0.287, -0.311, r * 0.83)
  } else if (family === 'tongue') {
    path([
      [-0.15, 0.476],
      [0.137, 0.476],
      [0.158, -0.143],
      [0.444, -0.164],
      [0.444, -0.264],
      [0.19, -0.286],
      [0.116, -0.47],
      [-0.158, -0.47],
      [-0.348, -0.279],
      [-0.346, -0.12],
      [-0.145, -0.107],
    ])
    pilot(-0.049, -0.26, r * 0.8)
  } else if (family === 'plate') {
    path([
      [-0.47, 0.266],
      [-0.287, 0.266],
      [-0.287, 0.473],
      [0.337, 0.473],
      [0.337, 0.249],
      [0.478, 0.249],
      [0.478, -0.354],
      [0.238, -0.354],
      [0.238, -0.476],
      [-0.469, -0.476],
    ])
    pilot(0.016, -0.038, r * 1.973)
    pilot(0.192, 0.313, r * 0.71)
    pilot(-0.313, -0.314, r * 0.71)
  } else if (family === 'slotted') {
    const l = Math.max(w, h),
      b = base
    const a = l / 2 - b * 0.21
    const p = new Path()
    const long = h > w
    const angle = long ? Math.PI / 2 : 0
    for (const [target, run, rad] of [
      [s, a, 0.206 * b],
      [p, a * 0.66, 0.086 * b],
    ] as const) {
      const dx = long ? 0 : run,
        dy = long ? run : 0
      target.absarc(dx, dy, rad, angle - Math.PI / 2, angle + Math.PI / 2, false)
      target.absarc(-dx, -dy, rad, angle + Math.PI / 2, angle + Math.PI * 1.5, false)
      target.closePath()
    }
    s.holes.push(p)
  } else if (family === 'bridge') {
    path([
      [-0.489, -0.323],
      [0.489, -0.323],
      [0.489, 0.414],
      [0.42, 0.414],
      [0.42, -0.058],
      [-0.42, -0.058],
      [-0.42, 0.414],
      [-0.489, 0.414],
    ])
    pilot(-0.454, 0.168, r * 0.6)
    pilot(0.454, 0.168, r * 0.6)
  } else {
    // A single continuous curved web. The comb pitch follows the old
    // silhouette length, not the working 44-slot typebar segment.
    const swap = h > w,
      teeth = family === 'comb' ? 18 : 8
    const points: [number, number][] = []
    function sample(f: number, depth: number) {
      const x = 0.946 * (f - 0.5)
      const y = 0.272 - 2.53 * x * x - depth
      points.push(swap ? [y, x] : [x, y])
    }
    for (let i = 0; i < teeth; i++) {
      sample(i / teeth, 0)
      if (family === 'comb') {
        sample((i + 0.26) / teeth, 0)
        sample((i + 0.26) / teeth, -0.161)
        sample((i + 0.76) / teeth, -0.161)
        sample((i + 0.76) / teeth, 0)
      }
    }
    sample(1, 0)
    for (let i = teeth; i >= 0; i--) sample(i / teeth, 0.154)
    path(points)
    pilot(swap ? 0.195 : 0, swap ? 0 : 0.195, r * 0.418)
  }
  return s
}

export function redrawPlates(kit: Kit) {
  for (const [id, family] of profiles) {
    const source = kit.objects[id]!
    const span = dimensions(source).getSize(new Vector3())
    const mirrored = id === 316 || id === 419 || id === 189 || id === 373
    const g = kit.geometry('study-' + id, () => {
      const plane = outline(family, span.x, span.z)
      const thickness = Math.min(span.y * 0.68, Math.min(span.x, span.z) * 0.165)
      const eased = thickness * 0.063
      const geo = new ExtrudeGeometry(plane, {
        depth: thickness,
        curveSegments: 6,
        bevelSegments: 2,
        bevelSize: eased,
        bevelThickness: eased,
      })
        .translate(0, 0, -thickness / 2)
        .rotateX(-Math.PI / 2)
      if (mirrored) geo.rotateZ(Math.PI)
      return geo
    })
    const n = kit.replace(id, source.position, source.quaternion)
    kit.add(n, g, kit.ordered[id]!.group === 'frame' ? 'iron' : 'steel', new Vector3())
  }
}
