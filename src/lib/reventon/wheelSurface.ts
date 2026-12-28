import { BufferGeometry, Float32BufferAttribute, ShapeUtils, Vector2, Vector3 } from 'three'
import { borrowedIndexGeometry, disposeIndexView } from './indexView'
import type { Mesh } from 'three'

export type Loop = Vector3[]
type Patch = {
  center: Vector3
  radius: number
  fan?: boolean
  minX?: number
  maxX?: number
}

// Work in the wheel's own YZ plane. Adjacent UV islands can have different
// indices for exactly the same point. Weld only the selected perimeter, never
// the painted source attributes or the rest of the wheel.
function perimeter(edges: Map<number, number>, points: Vector3[]) {
  const loop: Loop = []
  const first = edges.keys().next().value
  let next = first
  while (next !== undefined && edges.has(next)) {
    loop.push(points[next]!)
    const last = next
    next = edges.get(last)
    edges.delete(last)
  }
  if (next !== first || edges.size || loop.length < 3) throw new Error('车轮安装面边界未闭合')
  return loop
}

export function openPatches(mesh: Mesh, side: number, cuts: Patch[], restore: (() => void)[]) {
  const original: BufferGeometry = mesh.geometry
  const indices = original.getIndex()!.array
  const positions = original.getAttribute('position')
  const keep: number[] = []
  const points: Vector3[] = []
  const ids = new Map<string, number>()
  const boundaries = cuts.map(() => new Map<number, number>())
  function weld(index: number) {
    const p = new Vector3().fromBufferAttribute(positions, index)
    p.x *= side
    const key = [p.x, p.y, p.z].map((v) => v.toFixed(6)).join('/')
    const old = ids.get(key)
    if (old !== undefined) return old
    const id = points.push(p) - 1
    ids.set(key, id)
    return id
  }
  function inside(i: number, c: Patch) {
    const x = positions.getX(i) * side
    if ((c.minX !== undefined && x < c.minX) || (c.maxX !== undefined && x > c.maxX)) return false
    const y = positions.getY(i) - c.center.y,
      z = positions.getZ(i) - c.center.z
    return y * y + z * z < c.radius * c.radius
  }
  outer: for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i]!,
      b = indices[i + 1]!,
      c = indices[i + 2]!
    for (let k = 0; k < cuts.length; k++) {
      const cut = cuts[k]!
      const remove = cut.fan
        ? inside(a, cut) || inside(b, cut) || inside(c, cut)
        : inside(a, cut) && inside(b, cut) && inside(c, cut)
      if (!remove) continue
      const loop = boundaries[k]!
      // Store directed edges until the opposite edge cancels each interior
      // diagonal. A vertex may have several outgoing edges before completion.
      const pa = weld(a),
        pb = weld(b),
        pc = weld(c)
      for (const [u, v] of [
        [pa, pb],
        [pb, pc],
        [pc, pa],
      ] as const) {
        if (!loop.delete(v * positions.count + u)) loop.set(u * positions.count + v, v)
      }
      continue outer
    }
    keep.push(a, b, c)
  }
  const loops = boundaries.map((edges) => {
    const outgoing = new Map<number, number>()
    for (const [key, v] of edges) outgoing.set(Math.floor(key / positions.count), v)
    if (outgoing.size !== edges.size) throw new Error('车轮安装面出现分叉边')
    return perimeter(outgoing, points)
  })
  const view = borrowedIndexGeometry(
    original,
    positions.count > 65535 ? new Uint32Array(keep) : new Uint16Array(keep),
  )
  mesh.geometry = view
  restore.push(() => {
    mesh.geometry = original
    disposeIndexView(view)
  })
  return loops
}

export function ring(center: Vector3, x: number, radius: number, count = 16, phase = 0): Loop {
  return Array.from({ length: count }, (_, i) => {
    const angle = phase + (2 * Math.PI * i) / count
    return new Vector3(x, center.y + Math.cos(angle) * radius, center.z + Math.sin(angle) * radius)
  })
}

// Complete faces with holes, cylindrical bores and stepped shoulders. Rings
// share normals around the circumference, not across a machined hard edge.
export class TurnedSurface {
  private readonly positions: number[] = []
  private readonly indices: number[] = []
  private add(points: Loop) {
    const start = this.positions.length / 3
    for (const p of points) this.positions.push(p.x, p.y, p.z)
    return start
  }
  end(edge: Loop, holes: Loop[], outward: boolean) {
    const project = (loop: Loop) => loop.map((v) => new Vector2(v.y, v.z))
    const base = this.add(edge)
    for (const hole of holes) this.add(hole)
    const triangles = ShapeUtils.triangulateShape(project(edge), holes.map(project))
    if (!triangles.length) throw new Error('安装面三角化失败')
    for (const face of triangles) {
      const [a, b, c] = face as [number, number, number]
      this.indices.push(base + a, base + (outward ? b : c), base + (outward ? c : b))
    }
  }
  join(lo: Loop, hi: Loop, inner = false, flat = false) {
    if (lo.length !== hi.length) throw new Error('车轮截面分段不一致')
    const n = lo.length
    const base = flat ? 0 : this.add([...lo, ...hi])
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      const a = flat ? this.add([lo[i]!, lo[j]!, hi[i]!, hi[j]!]) : base + i
      const b = flat ? a + 1 : base + j,
        c = flat ? a + 2 : a + n,
        d = flat ? a + 3 : b + n
      if (inner) this.indices.push(a, c, b, c, d, b)
      else this.indices.push(a, b, c, c, b, d)
    }
  }
  strip(left: Loop, right: Loop, flip: boolean) {
    const start = this.add([...left, ...right]),
      n = left.length
    for (let i = 0; i < n - 1; i++) {
      const a = start + i,
        b = a + n
      if (flip) this.indices.push(a, b, a + 1, b, b + 1, a + 1)
      else this.indices.push(a, a + 1, b, b, a + 1, b + 1)
    }
  }
  fan(vertex: Vector3, arc: Loop, flip: boolean) {
    const base = this.add([vertex, ...arc])
    for (let i = 1; i < arc.length; i++) {
      const a = base + i
      this.indices.push(base, flip ? a : a + 1, flip ? a + 1 : a)
    }
  }
  geometry(side: number) {
    if (side < 0) {
      for (let i = 0; i < this.positions.length; i += 3) this.positions[i] = -this.positions[i]!
      for (let i = 0; i < this.indices.length; i += 3) {
        const b = this.indices[i + 1]!
        this.indices[i + 1] = this.indices[i + 2]!
        this.indices[i + 2] = b
      }
    }
    const result = new BufferGeometry()
    result.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    result.setIndex(this.indices)
    result.computeVertexNormals()
    result.computeBoundingBox()
    result.computeBoundingSphere()
    return result
  }
}
