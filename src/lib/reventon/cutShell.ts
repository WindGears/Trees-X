import { BufferGeometry, Float32BufferAttribute, type Mesh } from 'three'

type Vertex = number[]
// xmin, xmax, ymin, ymax, zmin, zmax in model coordinates at rest.
export type Opening = readonly [number, number, number, number, number, number]

// These are single-sheet liners. Clip the actual triangles at the aperture
// perimeter, including the UVs and authored split normals at the new edges.
// Discard the inside only when it is inside *every* half-space of the opening.
function cut(sheet: Vertex[], bounds: Opening) {
  let inside = sheet
  const outside: Vertex[][] = []
  for (let i = 0; i < 6; i++) {
    const axis = i >> 1,
      sign = i % 2 === 0 ? 1 : -1
    const distance = (p: Vertex) => sign * (p[axis]! - bounds[i]!)
    if (inside.every((p) => distance(p) <= 0)) return [...outside, inside]
    if (inside.every((p) => distance(p) >= 0)) continue
    const next: Vertex[] = [],
      kept: Vertex[] = []
    let a = inside[inside.length - 1]!,
      da = distance(a)
    for (const b of inside) {
      const db = distance(b)
      if (da * db < 0) {
        const ratio = da / (da - db)
        const point = a.map((v, k) => v + (b[k]! - v) * ratio)
        next.push(point)
        kept.push(point)
      }
      if (db >= 0) next.push(b)
      if (db <= 0) kept.push(b)
      a = b
      da = db
    }
    if (kept.length > 2) outside.push(kept)
    if (next.length < 3) return outside
    inside = next
  }
  return outside
}

export function openLiner(mesh: Mesh, holes: readonly Opening[], restore: (() => void)[]) {
  const original: BufferGeometry = mesh.geometry
  const values = original.getIndex()!.array
  const fields = [
    'position',
    ...Object.keys(original.attributes).filter((name) => name !== 'position'),
  ].map((name) => ({
    name,
    attr: original.getAttribute(name),
    data: [] as number[],
  }))
  const cache = new Map<number, Vertex>()
  function read(id: number) {
    const found = cache.get(id)
    if (found) return found
    const row: Vertex = []
    for (const { attr } of fields)
      for (let j = 0; j < attr.itemSize; j++) row.push(attr.getComponent(id, j))
    row[1] = row[1]! + mesh.position.y
    cache.set(id, row)
    return row
  }
  const ids = new Map<Vertex, number>()
  function add(v: Vertex) {
    const existing = ids.get(v)
    if (existing !== undefined) return existing
    const id = ids.size
    ids.set(v, id)
    let j = 0
    for (const { attr, data, name } of fields) {
      const length =
        name === 'normal' || name === 'tangent' ? Math.hypot(v[j]!, v[j + 1]!, v[j + 2]!) || 1 : 1
      for (let k = 0; k < attr.itemSize; k++, j++)
        data.push(j === 1 ? v[j]! - mesh.position.y : v[j]! / (k === 3 ? 1 : length))
    }
    return id
  }
  const next = new BufferGeometry()
  const indices: number[] = []
  for (let i = 0; i < values.length; i += 3) {
    const triangle = [read(values[i]!), read(values[i + 1]!), read(values[i + 2]!)]
    let fragments = [triangle]
    for (const hole of holes) {
      if (
        hole.some((limit, j) =>
          triangle.every((v) => (j % 2 === 0 ? v[j >> 1]! <= limit : v[j >> 1]! >= limit)),
        )
      )
        continue
      fragments = fragments.flatMap((p) => cut(p, hole))
    }
    for (const f of fragments)
      for (let k = 2; k < f.length; k++) indices.push(add(f[0]!), add(f[k - 1]!), add(f[k]!))
  }
  if (!indices.length) throw new Error('内衬开口超出边界')
  next.setIndex(indices)
  for (const { name, data, attr } of fields)
    next.setAttribute(name, new Float32BufferAttribute(data, attr.itemSize))
  next.userData = { ...original.userData }
  next.computeBoundingBox()
  next.computeBoundingSphere()
  mesh.geometry = next
  restore.push(() => {
    mesh.geometry = original
    next.dispose()
  })
}
