import { Group, Matrix4, Mesh, MeshBasicMaterial, type BufferGeometry } from 'three'

export interface HighlightEntry {
  geometry: BufferGeometry
  matrixWorld: Matrix4
  visible?: boolean
}

const noopRaycast = () => {}

/** Owns a warm-brass translucent overlay group borrowing loader geometries without disposing them. */
export function createHighlightOverlay() {
  const group = new Group()
  group.name = 'workbench-highlight-overlay'
  group.userData.traceExclude = true
  group.renderOrder = 10

  const material = new MeshBasicMaterial({
    color: '#e8c474',
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    toneMapped: false,
  })

  const pool: Mesh[] = []
  let activeEntries: readonly HighlightEntry[] = []
  let activeCount = 0
  let disposed = false
  const parentInverse = new Matrix4()

  function slotMesh(index: number, geometry: BufferGeometry): Mesh {
    const existing = pool[index]
    if (existing && existing.geometry === geometry) return existing
    if (existing) existing.removeFromParent()
    const mesh = new Mesh(geometry, material)
    mesh.name = `workbench-highlight-${index}`
    mesh.userData.traceExclude = true
    mesh.renderOrder = 10
    mesh.castShadow = false
    mesh.receiveShadow = false
    mesh.frustumCulled = false
    mesh.matrixAutoUpdate = false
    mesh.raycast = noopRaycast
    pool[index] = mesh
    group.add(mesh)
    return mesh
  }

  function sync() {
    if (disposed || activeCount === 0) return
    if (group.parent) {
      group.parent.updateMatrixWorld(false)
      group.updateMatrixWorld(false)
      parentInverse.copy(group.matrixWorld).invert()
    } else {
      group.updateMatrixWorld(false)
      parentInverse.identity()
    }
    for (let i = 0; i < activeCount; i++) {
      const entry = activeEntries[i]!
      const mesh = pool[i]!
      mesh.visible = entry.visible ?? true
      mesh.matrix.multiplyMatrices(parentInverse, entry.matrixWorld)
      mesh.matrixWorld.copy(entry.matrixWorld)
    }
  }

  function setMeshes(entries: readonly HighlightEntry[]) {
    if (disposed) return
    activeEntries = entries
    activeCount = entries.length
    for (let i = 0; i < activeCount; i++) {
      const entry = entries[i]!
      const mesh = slotMesh(i, entry.geometry)
      mesh.visible = entry.visible ?? true
    }
    for (let i = activeCount; i < pool.length; i++) pool[i]!.visible = false
    sync()
  }

  function clear() {
    if (disposed) return
    activeEntries = []
    activeCount = 0
    for (let i = 0; i < pool.length; i++) pool[i]!.visible = false
  }

  function dispose() {
    if (disposed) return
    disposed = true
    activeEntries = []
    activeCount = 0
    for (let i = 0; i < pool.length; i++) pool[i]!.removeFromParent()
    pool.length = 0
    group.clear()
    group.removeFromParent()
    material.dispose()
  }

  return {
    group,
    material,
    setMeshes,
    sync,
    clear,
    dispose,
  }
}
