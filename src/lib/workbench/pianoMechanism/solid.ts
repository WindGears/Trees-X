import { BufferGeometry, Float32BufferAttribute, ShapeUtils, Vector2, Vector3 } from 'three'

// Linear vertex colour and one texel of surface data per finish. Different
// materials of a rigid part then share one draw without sharing ownership.
export const finishes = {
  beech: [0xb47940, 0.58, 0],
  end: [0x995931, 0.62, 0],
  maple: [0xd8ac70, 0.53, 0],
  spruce: [0xf3d89f, 0.62, 0],
  walnut: [0x724329, 0.49, 0],
  edge: [0x44251c, 0.5, 0],
  ebony: [0x151518, 0.28, 0],
  vermilion: [0x9d2436, 0.86, 0],
  felt: [0xd7c7ae, 0.85, 0],
  teal: [0x205248, 0.86, 0],
  ivory: [0xfffae9, 0.24, 0],
  black: [0x0d0e11, 0.18, 0],
  leather: [0x8f5635, 0.72, 0],
  steel: [0xb6c0cc, 0.27, 0.87],
  iron: [0x5d6266, 0.39, 0.7],
  brass: [0xe1ae58, 0.29, 0.76],
  gilt: [0xd69b49, 0.35, 0.52],
  burnish: [0xae712b, 0.42, 0.69],
  copper: [0xcb824e, 0.34, 0.74],
  nickel: [0xe4dfce, 0.24, 0.84],
  wire: [0xbab6a9, 0.23, 0.72],
} as const
export type Finish = keyof typeof finishes
export type Point = [number, number, number]
export type Pair = [number, number]
export const swatches = Object.values(finishes)
const unit = (x: number) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)
const shades = new Map(
  (Object.keys(finishes) as Finish[]).map((k, i) => {
    const n = finishes[k][0]
    return [
      k,
      [
        unit((n >> 16) / 255),
        unit(((n >> 8) & 255) / 255),
        unit((n & 255) / 255),
        (i + 0.5) / swatches.length,
      ],
    ] as const
  }),
)
export const ellipse = (u: number, v: number, r: number, s = r, count = 16): Pair[] =>
  Array.from({ length: count }, (_, i) => {
    const t = (i * 2 * Math.PI) / count
    return [u + r * Math.cos(t), v + s * Math.sin(t)]
  })
export const corners = (u: number, v: number, U: number, V: number, b = 0): Pair[] => {
  if (!(u < U && v < V)) throw Error('无效剖面边界')
  const t = Math.min(b, (U - u) * 0.49, (V - v) * 0.49)
  return t > 0
    ? [
        [u + t, v],
        [U - t, v],
        [U, v + t],
        [U, V - t],
        [U - t, V],
        [u + t, V],
        [u, V - t],
        [u, v + t],
      ]
    : [
        [u, v],
        [U, v],
        [U, V],
        [u, V],
      ]
}
type Plane = 'xy' | 'xz' | 'yz'
const pt = (d: Plane, u: number, v: number, w: number): Point =>
  d === 'xy' ? [u, v, w] : d === 'xz' ? [u, w, v] : [w, u, v]
function point(x: Point) {
  return new Vector3(...x)
}
const tau = 2 * Math.PI
export class Solid {
  private pos: number[] = []
  private rgb: number[] = []
  private uv: number[] = []
  private norm: number[] = []
  private grainUv: number[] = []
  private index: number[] = []
  private vertex(p: Point, n: Vector3, f: Finish) {
    const c = shades.get(f)!
    this.pos.push(...p)
    if (f === 'maple' || f === 'beech' || f === 'end' || f === 'walnut' || f === 'spruce') {
      this.grainUv.push(p[0] * 2.86 + p[2] * 0.22, p[1] * 12.4 + p[2] * 9.1 + p[0] * 0.08)
    } else this.grainUv.push(0.005, 0.01)
    this.rgb.push(c[0]!, c[1]!, c[2]!)
    this.uv.push(c[3]!, 0.5)
    this.norm.push(n.x, n.y, n.z)
    return this.pos.length / 3 - 1
  }
  private face(a: Point, b: Point, c: Point, f: Finish, d?: Point) {
    const n = point(b)
      .sub(point(a))
      .cross(point(c).sub(point(a)))
      .normalize()
    const i = this.vertex(a, n, f)
    this.vertex(b, n, f)
    this.vertex(c, n, f)
    this.index.push(i, i + 1, i + 2)
    if (d) {
      this.vertex(d, n, f)
      this.index.push(i, i + 2, i + 3)
    }
  }
  // Through holes are removed from the end faces and closed with inward walls.
  profile(axis: Plane, lo: number, hi: number, outer: Pair[], f: Finish, holes: Pair[][] = []) {
    if (!(hi > lo)) throw Error('剖面厚度无效')
    const loops = [outer, ...holes].map((p, i) => {
      const ring = p.map(([u, v]) => new Vector2(u, v))
      if (ShapeUtils.isClockWise(ring) !== (i !== 0)) ring.reverse()
      return ring
    })
    const tri = ShapeUtils.triangulateShape(loops[0]!, loops.slice(1))
    const coords = loops.flat()
    const w = axis === 'xz' ? [hi, lo] : [lo, hi]
    const [a, b] = w.map((depth) => coords.map((p) => pt(axis, p.x, p.y, depth))) as [
      Point[],
      Point[],
    ]
    for (let side = 0; side < 2; side++) {
      const n = point(pt(axis, 0, 0, (side ? 1 : -1) * (axis === 'xz' ? -1 : 1)))
      const start = this.pos.length / 3
      for (const q of side ? b : a) this.vertex(q, n, f)
      for (const t of tri) {
        const i = t[0]!,
          j = t[1]!,
          k = t[2]!
        if (
          Math.abs(
            (coords[j]!.x - coords[i]!.x) * (coords[k]!.y - coords[i]!.y) -
              (coords[k]!.x - coords[i]!.x) * (coords[j]!.y - coords[i]!.y),
          ) < 1e-14
        )
          continue
        this.index.push(start + i, start + (side ? j : k), start + (side ? k : j))
      }
    }
    let offset = 0
    for (const ring of loops) {
      for (let i = 0; i < ring.length; i++) {
        const j = offset + i,
          k = offset + ((i + 1) % ring.length)
        this.face(a[j]!, a[k]!, b[k]!, f, b[j]!)
      }
      offset += ring.length
    }
    return this
  }
  box(x: number, y: number, z: number, X: number, Y: number, Z: number, f: Finish, b = 0) {
    return this.profile('xz', y, Y, corners(x, z, X, Z, b), f)
  }
  // Tapered rods also carry the correct normal for a sloping flank.
  rod(from: Point, to: Point, r: number, f: Finish, count = 10, top = r) {
    const a = point(from),
      b = point(to),
      axis = b.clone().sub(a)
    const length = axis.length()
    if (!(length > 0 && r > 0 && top > 0)) throw Error('无效杆件')
    axis.normalize()
    const u = new Vector3(0, 1, 0)
    if (Math.abs(axis.y) > 0.89) u.set(1, 0, 0)
    u.cross(axis).normalize()
    const v = new Vector3().crossVectors(axis, u)
    const start = this.pos.length / 3
    for (let i = 0; i < count; i++) {
      const t = (tau * i) / count,
        h = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(v, Math.sin(t))
      const n = h
        .clone()
        .addScaledVector(axis, (r - top) / length)
        .normalize()
      const x = a.clone().addScaledVector(h, r).toArray(),
        y = b.clone().addScaledVector(h, top).toArray()
      this.vertex(x, n, f)
      this.vertex(y, n, f)
      this.vertex(x, axis.clone().negate(), f)
      this.vertex(y, axis, f)
      const j = start + 4 * i,
        k = start + 4 * ((i + 1) % count)
      this.index.push(j, k, k + 1, j, k + 1, j + 1)
      if (i > 0 && i + 1 < count) this.index.push(start + 2, k + 2, j + 2, start + 3, j + 3, k + 3)
    }
    return this
  }
  get size() {
    return this.index.length / 3
  }
  bake() {
    if (this.size === 0) throw Error('没有建模曲面')
    const g = new BufferGeometry()
    g.setIndex(this.index)
    g.setAttribute('position', new Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new Float32BufferAttribute(this.norm, 3))
    g.setAttribute('color', new Float32BufferAttribute(this.rgb, 3))
    g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2))
    g.setAttribute('uv1', new Float32BufferAttribute(this.grainUv, 2))
    g.computeBoundingBox()
    g.computeBoundingSphere()
    return g
  }
}
