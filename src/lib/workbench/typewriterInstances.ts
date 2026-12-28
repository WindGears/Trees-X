import {
  Box3,
  Color,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  Mesh,
  type BufferGeometry,
  type Material,
  type Intersection,
  type Object3D,
  type Raycaster,
} from 'three'
import type { TypewriterPart } from './typewriterRig'
import type { Hotspot } from './types'
import type { HighlightEntry } from './highlightOverlay'

export function instanceTypewriter(
  model: Object3D,
  parts: TypewriterPart[],
  nodes: Map<string, Object3D>,
) {
  interface Surface {
    original: Mesh
    node: Object3D
    local: Matrix4
    geometry: BufferGeometry
    world: Matrix4
  }
  interface PartBounds {
    node: Object3D
    name: string
    localBox: Box3
    worldBox: Box3
    surfaces: Surface[]
  }
  interface Batch {
    original: Mesh
    material: Material
    meshes: Mesh[]
    items: Surface[]
    mesh?: InstancedMesh
  }
  interface SavedSingleMesh {
    mesh: Mesh
    castShadow: boolean
    receiveShadow: boolean
    frustumCulled: boolean
  }
  let triangles = 0
  const batches = new Map<string, Batch>(),
    instancedBatches: Batch[] = [],
    singleMeshes: SavedSingleMesh[] = [],
    singleLookup = new Map<Object3D, Object3D>(),
    partBounds: PartBounds[] = [],
    partByName = new Map<string, PartBounds>()
  const inverse = new Matrix4(),
    localMatrix = new Matrix4(),
    scratchBox = new Box3(),
    modelBox = new Box3()
  model.updateMatrixWorld(true)
  for (const part of parts) {
    const node = nodes.get(part.node)!
    inverse.copy(node.matrixWorld).invert()
    const localBox = new Box3()
    const partSurfaces: Surface[] = []
    node.traverse((child) => {
      if (!(child instanceof Mesh)) return
      if (Array.isArray(child.material)) throw new Error('打字机多材质网格尚未分开')
      if (!child.geometry.boundingBox) child.geometry.computeBoundingBox()
      localMatrix.multiplyMatrices(inverse, child.matrixWorld)
      if (child.geometry.boundingBox) {
        scratchBox.copy(child.geometry.boundingBox).applyMatrix4(localMatrix)
        localBox.union(scratchBox)
      }
      triangles +=
        (child.geometry.index?.count ?? child.geometry.getAttribute('position').count) / 3
      const key = child.geometry.uuid + ':' + child.material.uuid
      let batch = batches.get(key)
      if (!batch) {
        batch = { original: child, material: child.material, meshes: [], items: [] }
        batches.set(key, batch)
      }
      const surface: Surface = {
        node,
        original: child,
        local:
          child.userData.flexibleLead || child.userData.movingSurface
            ? child.matrix
            : localMatrix.clone(),
        geometry: child.geometry,
        world: new Matrix4(),
      }
      batch.meshes.push(child)
      batch.items.push(surface)
      partSurfaces.push(surface)
    })
    // The upper section of both ribbon leads follows the lift fork. A
    // conservative local box covers its return with the outside ends fixed.
    if (
      partSurfaces.some(
        (s) => s.original.userData.flexibleLead || s.original.userData.movingSurface,
      )
    )
      localBox.min.y -= 0.19
    const entry: PartBounds = {
      node,
      name: part.node,
      localBox,
      worldBox: new Box3(),
      surfaces: partSurfaces,
    }
    partBounds.push(entry)
    partByName.set(part.node, entry)
  }
  const normal = new Color(1, 1, 1),
    selected = new Color(1.12, 1.08, 1)
  const lookup = new Map<Object3D, Surface[]>()
  for (const batch of batches.values()) {
    if (batch.items.length === 1) {
      const original = batch.original
      singleMeshes.push({
        mesh: original,
        castShadow: original.castShadow,
        receiveShadow: original.receiveShadow,
        frustumCulled: original.frustumCulled,
      })
      original.castShadow = !batch.material.transparent
      original.receiveShadow = true
      original.frustumCulled = false
      singleLookup.set(original, batch.items[0]!.node)
      continue
    }
    const mesh = new InstancedMesh(batch.original.geometry, batch.material, batch.items.length)
    mesh.name = 'typewriter-batch-' + lookup.size
    mesh.castShadow = !batch.material.transparent
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    for (let i = 0; i < batch.items.length; i++) mesh.setColorAt(i, normal)
    mesh.renderOrder = batch.original.renderOrder
    model.add(mesh)
    batch.mesh = mesh
    instancedBatches.push(batch)
    lookup.set(mesh, batch.items)
    for (const orig of batch.meshes) orig.removeFromParent()
  }
  const matrix = new Matrix4()
  let selectedPartName: string | undefined
  const activeHighlights: HighlightEntry[] = []
  let cachedHotspots: readonly Hotspot[] | undefined
  const boxEntries: { part: PartBounds; hotspot: Hotspot }[] = []
  const intersections: Intersection[] = []
  function syncSelectedSurfaces() {
    const selectedPart = selectedPartName ? partByName.get(selectedPartName) : undefined
    if (!selectedPart) return
    for (const surface of selectedPart.surfaces)
      surface.world.multiplyMatrices(surface.node.matrixWorld, surface.local)
  }
  return {
    triangles,
    update() {
      for (const batch of instancedBatches) {
        const mesh = batch.mesh!
        for (let i = 0; i < batch.items.length; i++) {
          const surface = batch.items[i]!
          surface.node.updateMatrix()
          mesh.setMatrixAt(i, matrix.multiplyMatrices(surface.node.matrix, surface.local))
        }
        mesh.instanceMatrix.needsUpdate = true
        mesh.boundingSphere = null
      }
      model.updateMatrixWorld(true)
      modelBox.makeEmpty()
      for (let i = 0; i < partBounds.length; i++) {
        const part = partBounds[i]!
        part.worldBox.copy(part.localBox).applyMatrix4(part.node.matrixWorld)
        modelBox.union(part.worldBox)
      }
      syncSelectedSurfaces()
    },
    select(name?: string) {
      selectedPartName = name
      for (const batch of instancedBatches) {
        const mesh = batch.mesh!
        batch.items.forEach((surface, index) =>
          mesh.setColorAt(index, !name || surface.node.name !== name ? normal : selected),
        )
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      }
      activeHighlights.length = 0
      if (name) {
        const part = partByName.get(name)
        if (part) {
          for (const surface of part.surfaces) {
            surface.world.multiplyMatrices(surface.node.matrixWorld, surface.local)
            activeHighlights.push({
              geometry: surface.geometry,
              matrixWorld: surface.world,
              visible: true,
            })
          }
        }
      }
    },
    highlightEntries(): readonly HighlightEntry[] {
      return activeHighlights
    },
    pickHotspot(raycaster: Raycaster, hotspots: readonly Hotspot[]): Hotspot | undefined {
      if (cachedHotspots !== hotspots) {
        cachedHotspots = hotspots
        boxEntries.length = 0
        for (let i = 0; i < hotspots.length; i++) {
          const hotspot = hotspots[i]!
          const part = partByName.get(hotspot.node)
          if (part) boxEntries.push({ part, hotspot })
        }
      }
      // A hood or a sloping wire has a mostly empty bounding box. Only
      // use those bounds for rejection. Test the indexed triangles with
      // the exact instance transform before choosing the nearest part.
      if (!raycaster.ray.intersectsBox(modelBox)) return
      let distance = Infinity,
        pick: Hotspot | undefined
      for (const entry of boxEntries) {
        const part = entry.part
        if (!raycaster.ray.intersectsBox(part.worldBox)) continue
        for (const surface of part.surfaces) {
          const mesh = surface.original
          if (!mesh.parent) mesh.matrixWorld.multiplyMatrices(part.node.matrixWorld, surface.local)
          intersections.length = 0
          mesh.raycast(raycaster, intersections)
          for (const hit of intersections) {
            if (hit.distance >= distance) continue
            distance = hit.distance
            pick = entry.hotspot
          }
        }
      }
      intersections.length = 0
      return pick
    },
    nodeForHit(object: Object3D, instanceId?: number) {
      return instanceId == null
        ? (singleLookup.get(object) ?? object)
        : lookup.get(object)?.[instanceId]?.node
    },
    dispose() {
      selectedPartName = undefined
      activeHighlights.length = 0
      boxEntries.length = 0
      cachedHotspots = undefined
      for (const batch of instancedBatches) {
        batch.mesh?.removeFromParent()
        batch.mesh?.dispose()
        batch.items.forEach((s) => s.node.add(s.original))
      }
      for (const saved of singleMeshes) {
        saved.mesh.castShadow = saved.castShadow
        saved.mesh.receiveShadow = saved.receiveShadow
        saved.mesh.frustumCulled = saved.frustumCulled
      }
      instancedBatches.length = 0
      singleMeshes.length = 0
      singleLookup.clear()
      lookup.clear()
      batches.clear()
      partBounds.length = 0
      partByName.clear()
      // Loader retains ownership of all shared geometry, materials and textures.
    },
  }
}
