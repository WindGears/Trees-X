import { BufferAttribute, BufferGeometry, Vector3, type Mesh } from 'three'

// Rebuild only referenced vertices. Most source views share attributes with
// unrelated parts of the same material. Never write through to those buffers.
export function shapeMesh(
  mesh: Mesh,
  restore: (() => void)[],
  move: (v: Vector3, sourceIndex: number) => void,
) {
  const source: BufferGeometry = mesh.geometry
  const index = source.getIndex()!
  const result = new BufferGeometry()
  const packed = new Map<number, number>()
  const ids: number[] = []
  const indices: number[] = []
  for (const id of index.array) {
    let k = packed.get(id)
    if (k === undefined) {
      k = ids.push(id) - 1
      packed.set(id, k)
    }
    indices.push(k)
  }
  result.setIndex(indices)
  for (const [name, attr] of Object.entries(source.attributes)) {
    const array = new Float32Array(ids.length * attr.itemSize)
    const next = new BufferAttribute(array, attr.itemSize)
    let n = 0
    for (const id of ids)
      for (let j = 0; j < attr.itemSize; j++) array[n++] = attr.getComponent(id, j)
    result.setAttribute(name, next)
  }
  const v = new Vector3()
  const pos = result.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    move(v, ids[i]!)
    pos.setXYZ(i, v.x, v.y, v.z)
  }
  result.userData = { ...source.userData }
  result.computeVertexNormals()
  result.computeBoundingBox()
  result.computeBoundingSphere()
  mesh.geometry = result
  restore.push(() => {
    mesh.geometry = source
    result.dispose()
  })
}
