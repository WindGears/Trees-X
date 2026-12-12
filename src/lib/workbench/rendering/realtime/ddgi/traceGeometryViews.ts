import { BufferAttribute, BufferGeometry } from 'three'

// Only immutable, rigid index slices created by our adapters opt in. A GLB
// cannot enable this by setting extras, and other geometries stay borrowed.
const slices = new WeakSet<BufferGeometry>()

export function registerRigidTraceSlice(geometry: BufferGeometry) {
  slices.add(geometry)
  return geometry
}

/** Speedball 0.8 packs position.count vertices per geometry, even when only a
 * few are indexed. Remap only referenced vertices, preserving triangle order,
 * winding and distinct normal/UV seams. The visible geometry is never edited.
 */
function compactSlice(source: BufferGeometry) {
  const index = source.index
  const position = source.getAttribute('position')
  if (!index || !position || !index.count) return source
  const remap = new Uint32Array(position.count)
  let count = 0
  for (let i = 0; i < index.count; i++) {
    const v = index.getX(i)
    if (v >= position.count) throw new Error('拆解网格索引超出顶点范围')
    if (!remap[v]) remap[v] = ++count
  }
  if (count === position.count) return source

  const indices = count <= 65535 ? new Uint16Array(index.count) : new Uint32Array(index.count)
  for (let i = 0; i < index.count; i++) indices[i] = remap[index.getX(i)]! - 1
  const view = new BufferGeometry()
  view.setIndex(new BufferAttribute(indices, 1))
  for (const name of ['position', 'normal', 'uv']) {
    const attribute = source.getAttribute(name)
    if (!attribute) continue
    const size = attribute.itemSize
    const values = new Float32Array(count * size)
    for (let v = 0; v < remap.length; v++) {
      const slot = remap[v]!
      if (!slot) continue
      for (let j = 0; j < size; j++) values[(slot - 1) * size + j] = attribute.getComponent(v, j)
    }
    view.setAttribute(name, new BufferAttribute(values, size))
  }
  return view
}

/** One cache per tracing scene. Rigid transforms and paint changes reuse the view. */
export function createTraceGeometryViews() {
  const entries = new Map<BufferGeometry, { view: BufferGeometry; seen: number }>()
  function prune(revision?: number) {
    for (const [source, entry] of entries) {
      if (entry.seen === revision) continue
      if (entry.view !== source) entry.view.dispose()
      entries.delete(source)
    }
  }
  return {
    binding(source: BufferGeometry, revision: number) {
      if (!slices.has(source)) return source
      let entry = entries.get(source)
      if (!entry) {
        entry = { view: compactSlice(source), seen: revision }
        entries.set(source, entry)
      }
      entry.seen = revision
      return entry.view
    },
    prune,
    dispose: () => prune(),
  }
}
