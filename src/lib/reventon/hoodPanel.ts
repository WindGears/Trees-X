import { BufferAttribute, BufferGeometry, Vector3 } from 'three'

// VPB object 25066, paint batch 20159. Traverse the undisturbed outer loop
// once, starting at the upper centre crease. Both approved GLBs use the same
// index and vertex buffers. The old inset is closed, not a removable decal.
const boundary = [
  29674, 29671, 29899, 29893, 29890, 29887, 29842, 29839, 29822, 29820, 29821, 29788, 29780, 29774,
  29755, 29727, 29681, 29677,
]
// Measured intersection of the two original bonnet slopes. Extend the centre
// crease through that intersection so glossy paint follows both planes.
const crease = [
  [1, 7, 0.002],
  [0, 8, 0],
  [17, 9, -0.002],
] as const
const facets = [
  0, 1, 18, 0, 18, 19, 0, 19, 20, 0, 20, 17, 19, 18, 7, 19, 7, 8, 19, 8, 9, 19, 9, 20, 1, 2, 3, 1,
  3, 4, 1, 4, 18, 4, 5, 18, 5, 6, 7, 5, 7, 18, 9, 10, 11, 9, 11, 20, 11, 12, 20, 12, 13, 20, 13, 14,
  16, 14, 15, 16, 13, 16, 20, 16, 17, 20,
]

// Skinny tessellations along the former inset are still painted sheet metal.
// Keep the original one-ring neighbours out of the studio bevel mask too.
const coat = new WeakMap<BufferGeometry, ReadonlySet<number>>()
export function plainPaintFaces(geometry: BufferGeometry) {
  return coat.get(geometry)
}

// The split hood only needs its own referenced vertices. Keep the GLB seams,
// copy every attribute and interpolate at the new row, without modifying a
// loader or other panels sharing the original paint batch.
function panelGeometry(source: BufferGeometry, indices: number[]) {
  const remap = new Map<number, number>()
  const ids = indices.map((id) => {
    if (!remap.has(id)) remap.set(id, remap.size)
    return remap.get(id)!
  })
  const panel = new BufferGeometry()
  panel.userData = { ...source.userData }
  panel.setIndex(ids)
  const pos = source.getAttribute('position')
  for (const [name, attr] of Object.entries(source.attributes)) {
    const size = attr.itemSize
    const data = new BufferAttribute(new Float32Array(remap.size * size), size)
    for (const [id, slot] of remap) {
      if (id < pos.count) {
        for (let c = 0; c < size; c++) data.setComponent(slot, c, attr.getComponent(id, c))
        continue
      }
      const [top, bottom, x] = crease[id - pos.count]!
      const a = boundary[top]!,
        b = boundary[bottom]!
      const z = -2.46984
      const t = (z - pos.getZ(a)) / (pos.getZ(b) - pos.getZ(a))
      if (name === 'position') data.setXYZ(slot, x, -0.09616, z)
      else {
        for (let c = 0; c < size; c++) {
          const from = attr.getComponent(a, c),
            to = attr.getComponent(b, c)
          data.setComponent(slot, c, name === 'tangent' && c === 3 ? from : from + (to - from) * t)
        }
        if (name === 'normal' || name === 'tangent') {
          const n = new Vector3().fromBufferAttribute(data, slot).normalize()
          data.setXYZ(slot, n.x, n.y, n.z)
        }
      }
    }
    panel.setAttribute(name, data)
  }
  const patch = new Set(boundary)
  const painted = new Set<number>()
  const surface = panel.getAttribute('position')
  for (let i = 0; i < indices.length; i += 3) {
    if (!patch.has(indices[i]!) && !patch.has(indices[i + 1]!) && !patch.has(indices[i + 2]!))
      continue
    // Retain the genuine four-millimetre centre crease across the whole panel.
    if ([0, 1, 2].some((j) => Math.abs(surface.getX(ids[i + j]!)) > 0.0021)) painted.add(i / 3)
  }
  coat.set(panel, painted)
  panel.computeBoundingBox()
  panel.computeBoundingSphere()
  return panel
}

export function plainHoodPanel(geometry: BufferGeometry) {
  const index = geometry.index
  const position = geometry.getAttribute('position')
  if (!index || position.count !== 32782 || ![1329, 44811].includes(index.count / 3))
    throw new Error('前舱盖外板与核验过的网格不符。')
  const first = index.count / 3 === 1329 ? 0 : 40394
  const inPatch = (id: number) => {
    const z = position.getZ(id)
    return Math.abs(position.getX(id)) < 0.04 && z > -2.51 && z < -2.412
  }
  const kept: number[] = []
  for (let face = first; face < first + 1329; face++) {
    const i = face * 3
    const a = index.getX(i),
      b = index.getX(i + 1),
      c = index.getX(i + 2)
    if (!inPatch(a) || !inPatch(b) || !inPatch(c)) kept.push(a, b, c)
  }
  if (kept.length !== (1329 - 320) * 3) throw new Error('前舱盖压槽边界不符。')
  const points = [...boundary, ...crease.map((_, i) => position.count + i)]
  for (const corner of facets) kept.push(points[corner]!)
  if (first === 0) return panelGeometry(geometry, kept)
  return panelGeometry(geometry, [
    ...index.array.subarray(0, first * 3),
    ...kept,
    ...index.array.subarray((first + 1329) * 3),
  ])
}
