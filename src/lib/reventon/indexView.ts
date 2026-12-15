import { Box3, BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three'
import { registerRigidTraceSlice } from '../workbench/rendering/realtime/ddgi/traceGeometryViews'

export type Span = readonly [number, number]

const origins = new WeakMap<BufferGeometry, { source: BufferGeometry; spans: readonly Span[] }>()

export function sourceRanges(geometry: BufferGeometry) {
  return (
    origins.get(geometry) ?? {
      source: geometry,
      spans: [[0, (geometry.index?.count ?? 0) / 3]] as const,
    }
  )
}

/** A slice owns only its index. UV seams, tangents, normals and positions remain
 * borrowed from the GLB. Cached trace views are separate compact geometries. */
export function carIndexView(source: BufferGeometry, spans: readonly Span[]) {
  const sourceIndex = source.getIndex()!
  const size = spans.reduce((n, [start, end]) => n + 3 * (end - start), 0)
  const values =
    sourceIndex.array instanceof Uint32Array ? new Uint32Array(size) : new Uint16Array(size)
  let cursor = 0
  for (const [start, end] of spans) {
    values.set(sourceIndex.array.subarray(start * 3, end * 3), cursor)
    cursor += (end - start) * 3
  }
  const geometry = borrowedIndexGeometry(source, values)
  origins.set(geometry, { source, spans })
  return geometry
}

export function borrowedIndexGeometry(source: BufferGeometry, values: Uint16Array | Uint32Array) {
  const geometry = new BufferGeometry()
  for (const [name, attribute] of Object.entries(source.attributes))
    geometry.setAttribute(name, attribute)
  geometry.userData = { ...source.userData }
  geometry.setIndex(new BufferAttribute(values, 1))
  const point = new Vector3()
  const pos = source.getAttribute('position')
  const bounds = new Box3()
  for (const index of values) bounds.expandByPoint(point.fromBufferAttribute(pos, index))
  geometry.boundingBox = bounds
  geometry.boundingSphere = bounds.getBoundingSphere(new Sphere())
  return registerRigidTraceSlice(geometry)
}

export function disposeIndexView(geometry: BufferGeometry) {
  origins.delete(geometry)
  for (const name of Object.keys(geometry.attributes)) geometry.deleteAttribute(name)
  geometry.dispose()
}
