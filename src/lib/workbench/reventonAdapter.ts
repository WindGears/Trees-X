import {
  Box3,
  Color,
  CompressedTexture,
  DoubleSide,
  FrontSide,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Sphere,
  Texture,
  Vector3,
} from 'three'
import type { Camera, Group, Intersection, Object3D, Raycaster, Scene } from 'three'
import { prepareReventonMaterials } from '../reventon/materials'
import { fitCarMechanisms } from '../reventon/mechanicalEdition'
import { applyNeutralEdition } from '../reventon/neutralEdition'
import { isAuditedReventonSource } from './reventonCandidate'
import { bindGlb } from './glbAdapter'
import { createHighlightOverlay, type HighlightEntry } from './highlightOverlay'
import { createReventonStage } from './reventonStage'
import { createDetailLight } from './reventonDetailLight'
import { createCarInspection } from './reventonInspection'
import { prepareReventonDisassembly } from './reventonDisassembly'
import { prepareReventonSurfaces } from './reventonSurfaceRepair'
import { canonicalizeReventonTextures } from './reventonTextureBindings'
import type { SceneAdapter, HotspotHit } from './adapter'
import type { GlbSource, Hotspot, WorkbenchProduct } from './types'
import { isWebGpuRenderer, type WorkbenchRenderer } from './rendering/rendererTypes'
import type { WebGPURenderer } from 'three/webgpu'
import type { ReventonStage } from './reventonStage'
import type { ReventonStageOptions } from './reventonStage'
import {
  resolveCarStudioPaint,
  resolveCarStudioQuality,
  resolveCarStudioTrim,
} from './carStudioQuality'
import { applyCarStudioMaterials } from './carStudioMaterials'
import { isCarPaintStudy } from './carPaintStudies'
import { resolveReventonFinishBindings } from './reventonFinishBindings'
import { showcaseRequested } from './rendering/showcase'

export interface ReventonGpuDependencies {
  createStage(
    renderer: WebGPURenderer,
    scene: Scene,
    model: Group,
    options?: ReventonStageOptions,
  ): ReventonStage
  prepareMaterials(model: Group): { sync(): void; dispose(): void }
}

/** Reuse authored PBR surfaces; the shared v3 controller owns both motion channels. */
export function bindReventon(
  product: WorkbenchProduct,
  source: GlbSource,
  model: Group,
  release: () => void,
  gpu?: ReventonGpuDependencies,
  overrideSearch?: string,
): SceneAdapter {
  const search = overrideSearch ?? globalThis.location?.search ?? ''
  const stageSearch = overrideSearch === undefined ? {} : { search }
  const finishMaterials = resolveReventonFinishBindings(source, model)
  const disassembly = prepareReventonDisassembly(model, product.presentation)
  let adapter: SceneAdapter
  let edition: ReturnType<typeof applyNeutralEdition>
  let mechanisms: ReturnType<typeof fitCarMechanisms> | undefined
  try {
    adapter = bindGlb(product, { ...source, finishMaterials: [...finishMaterials] }, model, release)
    if (isAuditedReventonSource(source)) {
      edition = applyNeutralEdition(model)
      if (edition) mechanisms = fitCarMechanisms(model)
    }
  } catch (error) {
    // Restore the loader's original geometry before it releases a rejected model.
    mechanisms?.dispose()
    edition?.dispose()
    disassembly.dispose()
    throw error
  }
  prepareReventonMaterials(model)
  prepareReventonSurfaces(model)
  const highlightOverlay = createHighlightOverlay()
  const highlightEntries: HighlightEntry[] = []
  adapter.root.add(highlightOverlay.group)
  const finishes = new Map<MeshStandardMaterial, Color>()
  const emissive = new Map<MeshStandardMaterial, { color: Color; intensity: number }>()
  const textures = new Set<Texture>()
  const meshMaterials = new Map<Mesh, MeshStandardMaterial[]>()
  let sourceObjects = edition?.omittedObjects ?? 0
  model.traverse((object) => {
    if (!(object instanceof Mesh)) return
    const count: unknown = object.userData.source_object_count
    if (typeof count === 'number') sourceObjects += count
    const materials = Array.isArray(object.material) ? object.material : [object.material]
    meshMaterials.set(
      object,
      materials.filter((m): m is MeshStandardMaterial => m instanceof MeshStandardMaterial),
    )
    object.castShadow = !materials.some(
      (m) => m.transparent || (m instanceof MeshPhysicalMaterial && m.transmission > 0),
    )
    for (const material of materials) {
      for (const value of Object.values(material)) if (value instanceof Texture) textures.add(value)
      if (!(material instanceof MeshStandardMaterial)) continue
      if (finishMaterials.includes(material.name)) finishes.set(material, material.color.clone())
      emissive.set(material, {
        color: material.emissive.clone(),
        intensity: material.emissiveIntensity,
      })
    }
  })
  adapter.root.userData.adapter = 'reventon-v1'
  adapter.root.userData.sourceObjects = sourceObjects
  if (edition) {
    adapter.root.userData.displayEdition = edition.version
    adapter.root.userData.displayTriangles = mechanisms?.triangles ?? edition.triangles
  }
  adapter.root.userData.finishBinding = {
    corrected: finishMaterials !== source.finishMaterials,
    materials: [...finishMaterials],
  }
  let studio: ReturnType<typeof createReventonStage> | undefined
  let gpuMaterials: ReturnType<ReventonGpuDependencies['prepareMaterials']> | undefined
  let gpuTextures: ReturnType<typeof canonicalizeReventonTextures> | undefined
  let studioMaterials: ReturnType<typeof applyCarStudioMaterials> | undefined
  let textureRenderer: WebGPURenderer | undefined
  let disposed = false
  const clearSelection = () => {
    highlightOverlay.clear()
    highlightEntries.length = 0
    if (highlightOverlay.material.side === DoubleSide) {
      const material = highlightOverlay.material
      material.color.set('#e8c474')
      material.opacity = 0.115
      material.side = FrontSide
      material.needsUpdate = true
    }
    for (const [material, original] of emissive) {
      material.emissive.copy(original.color)
      material.emissiveIntensity = original.intensity
    }
  }
  const rootInverse = new Matrix4(),
    localMatrix = new Matrix4(),
    scratchBox = new Box3(),
    carLocalBox = new Box3(),
    carWorldBox = new Box3()
  const motionGroups = new Map<string, { node: Object3D; meshes: Mesh[]; worldBox: Box3 }>()
  adapter.root.updateMatrixWorld(true)
  rootInverse.copy(adapter.root.matrixWorld).invert()
  model.traverse((object) => {
    if (!(object instanceof Mesh)) return
    if (!object.geometry.boundingBox) object.geometry.computeBoundingBox()
    if (!object.geometry.boundingBox) return
    localMatrix.multiplyMatrices(rootInverse, object.matrixWorld)
    scratchBox.copy(object.geometry.boundingBox).applyMatrix4(localMatrix)
    carLocalBox.union(scratchBox)
  })
  for (const [name, node] of adapter.nodes) {
    if (!name.startsWith('Motion__') && !name.startsWith('ReventonPart__')) continue
    const meshes: Mesh[] = []
    node.traverse((object) => {
      if (!(object instanceof Mesh)) return
      if (!object.geometry.boundingBox) object.geometry.computeBoundingBox()
      if (object.geometry.boundingBox) meshes.push(object)
    })
    motionGroups.set(name, { node, meshes, worldBox: new Box3() })
  }
  const inspection = createCarInspection(model, motionGroups)
  let detailLight: ReturnType<typeof createDetailLight> | undefined
  const realShell = inspection.shell.some((mesh) => mesh.name === 'fixed__20159')
  if (realShell) highlightOverlay.material.opacity = 0.115
  const syncBounds = () => {
    carWorldBox.makeEmpty()
    if (!carLocalBox.isEmpty()) carWorldBox.copy(carLocalBox).applyMatrix4(adapter.root.matrixWorld)
    for (const entry of motionGroups.values()) {
      entry.worldBox.makeEmpty()
      for (let i = 0; i < entry.meshes.length; i++) {
        const mesh = entry.meshes[i]!
        if (!mesh.geometry.boundingBox) continue
        scratchBox.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld)
        entry.worldBox.union(scratchBox)
      }
      if (!entry.worldBox.isEmpty()) carWorldBox.union(entry.worldBox)
    }
  }
  disassembly.apply(adapter.pose, adapter.apply)
  adapter.root.updateMatrixWorld(true)
  syncBounds()
  const pickHits: Intersection[] = [],
    pickSphere = new Sphere(),
    sphereHit = new Vector3()
  return {
    ...adapter,
    attach(scene: Scene, renderer: WorkbenchRenderer, camera?: Camera) {
      if (disposed || studio) return
      if (isWebGpuRenderer(renderer)) {
        if (!gpu) throw new Error('汽车 WebGPU 舞台依赖未装配')
        try {
          const quality = resolveCarStudioQuality(source, search)
          if (quality) {
            const paintLook = resolveCarStudioPaint(source, search)
            studioMaterials = applyCarStudioMaterials(
              model,
              finishMaterials,
              paintLook,
              resolveCarStudioTrim(source, search),
            )
            adapter.root.userData.carStudioPaint = paintLook
            adapter.root.userData.carStudioQuality = quality
          }
          gpuTextures = canonicalizeReventonTextures(model)
          gpuMaterials = gpu.prepareMaterials(model)
          const query = new URLSearchParams(search)
          const showroom = quality && camera && query.get('carShowroom') === 'cold-studio'
          if (showroom && query.get('carCabinLight') === 'local')
            adapter.root.userData.carStudioCabinLighting = 'local'
          studio = showroom
            ? gpu.createStage(renderer, scene, adapter.root, {
                quality,
                camera,
                source,
                ...stageSearch,
              })
            : quality
              ? gpu.createStage(renderer, scene, adapter.root, { quality, ...stageSearch })
              : gpu.createStage(renderer, scene, adapter.root)
          if (
            showroom &&
            source.bundle.version === 2 &&
            showcaseRequested(search) &&
            query.get('showcaseLoading') !== 'previous' &&
            renderer.hasFeature('texture-compression-bc')
          )
            textureRenderer = renderer
          // Commit the new original swatch only after successful attachment.
          // Failed setup must leave both the material and its reset baseline native.
          if (isCarPaintStudy(adapter.root.userData.carStudioPaint))
            for (const [material, base] of finishes) base.copy(material.color)
          if (showroom) adapter.root.userData.carPaintChoices = true
        } catch (error) {
          gpuMaterials?.dispose()
          gpuMaterials = undefined
          gpuTextures?.dispose()
          gpuTextures = undefined
          studioMaterials?.dispose()
          studioMaterials = undefined
          delete adapter.root.userData.carStudioQuality
          delete adapter.root.userData.carStudioPaint
          delete adapter.root.userData.carStudioCabinLighting
          throw error
        }
      } else studio = createReventonStage(renderer, scene, adapter.root)
      if (camera && realShell) detailLight = createDetailLight(scene, camera, inspection.bounds)
      for (const texture of textures) {
        texture.anisotropy = isWebGpuRenderer(renderer)
          ? renderer.getMaxAnisotropy()
          : renderer.capabilities.getMaxAnisotropy()
        texture.needsUpdate = true
      }
    },
    async prepare(signal?: AbortSignal) {
      signal?.throwIfAborted()
      if (disposed) throw new Error('Car adapter has been disposed')
      gpuMaterials?.sync()
      const stage = studio?.prepare(signal)
      try {
        if (textureRenderer && gpuTextures) {
          // Submit the canonical texture uploads while the room is fetching and
          // verifying its assets. Materials later bind these same GPU textures.
          for (const texture of gpuTextures.textures) {
            signal?.throwIfAborted()
            if (texture instanceof CompressedTexture) textureRenderer.initTexture(texture)
          }
          textureRenderer = undefined
        }
      } finally {
        await stage
      }
      signal?.throwIfAborted()
    },
    beforeRender() {
      detailLight?.update(inspection.isolated, adapter.pose['explore-parts'] ?? 0)
      gpuMaterials?.sync()
      studio?.render()
    },
    apply() {
      disassembly.apply(adapter.pose, adapter.apply)
      adapter.root.updateMatrixWorld(true)
      syncBounds()
      highlightOverlay.sync()
      studio?.markDirty()
    },
    setFinish(color) {
      studioMaterials?.setPaint('source')
      const original = color.toLowerCase() === product.presentation.finishes[0]?.color.toLowerCase()
      for (const [material, base] of finishes) {
        if (original) material.color.copy(base)
        else material.color.set(color)
      }
    },
    setPaintStudy(paint) {
      if (disposed || !adapter.root.userData.carPaintChoices) return false
      return studioMaterials?.setPaint(paint) ?? false
    },
    selectionBounds: inspection.bounds,
    selectionAxis: inspection.axis,
    select(node, scope) {
      clearSelection()
      const wasIsolated = inspection.isolated
      const isolated = inspection.select(node, scope)
      if (wasIsolated || isolated) studio?.markDirty()
      if (isolated) {
        // With the background vehicle hidden, a transmitting pane can disappear
        // entirely against the studio floor. Tint only its borrowed triangles.
        if (
          realShell &&
          node &&
          (scope === 'lens' ||
            scope === 'glass' ||
            scope === 'window' ||
            (scope === 'assembly' && /__(windshield|quarter_window_(?:left|right))$/.test(node)))
        ) {
          for (const mesh of motionGroups.get(node)?.meshes ?? []) {
            if (
              !mesh.layers.mask ||
              !/^(?:fixed__(?:19931|21865|15103)(?:__|$)|door_-?1__21865$|rear_cover_assembly__19300$)/.test(
                mesh.name,
              )
            )
              continue
            highlightEntries.push({ geometry: mesh.geometry, matrixWorld: mesh.matrixWorld })
          }
          if (highlightEntries.length) {
            const material = highlightOverlay.material
            material.color.set('#8bb6cc')
            material.opacity = 0.27
            material.side = DoubleSide
            material.forceSinglePass = true
            material.needsUpdate = true
            highlightOverlay.setMeshes(highlightEntries)
          }
        }
        return
      }
      if (!node || node === 'Reventon__Studio_Validation') return
      const target = adapter.nodes.get(node)
      if (!target) return
      if (disassembly.isPartNode(node) || (realShell && node.startsWith('Motion__'))) {
        target.traverse((object) => {
          if (!(object instanceof Mesh)) return
          highlightEntries.push({
            geometry: object.geometry,
            matrixWorld: object.matrixWorld,
          })
        })
        highlightOverlay.setMeshes(highlightEntries)
        return
      }
      target.traverse((object) => {
        if (!(object instanceof Mesh)) return
        // Source identities survive the realtime coordinator's material bindings too.
        for (const material of meshMaterials.get(object) ?? []) {
          material.emissive.set('#d9be83')
          material.emissiveIntensity = 0.55
        }
      })
    },
    pickHotspot(raycaster: Raycaster, hotspots: readonly Hotspot[]): HotspotHit | undefined {
      if (inspection.isolated) {
        const layer = inspection.pickLayer(raycaster)
        const part = layer && hotspots.find((h) => h.node === layer.node)
        return part && layer ? { ...part, ...layer } : undefined
      }
      let bestMotionDist = Infinity
      let bestMotionHotspot: Hotspot | undefined
      pickHits.length = 0
      for (let i = 0; i < hotspots.length; i++) {
        const hotspot = hotspots[i]!
        const group = motionGroups.get(hotspot.node)
        if (!group || group.worldBox.isEmpty()) continue
        if (!raycaster.ray.intersectsBox(group.worldBox)) continue
        pickHits.length = 0
        raycaster.intersectObject(group.node, true, pickHits)
        for (let j = 0; j < pickHits.length; j++) {
          const distance = pickHits[j]!.distance
          if (distance < bestMotionDist) {
            bestMotionDist = distance
            bestMotionHotspot = hotspot
          }
        }
      }
      pickHits.length = 0

      const sphereRadius = 0.45 * (Math.abs(adapter.root.scale.x) || 1)
      let bestSphereDist = Infinity
      let bestSphereHotspot: Hotspot | undefined
      for (let i = 0; i < hotspots.length; i++) {
        const hotspot = hotspots[i]!
        const group = motionGroups.get(hotspot.node)
        if (group && !group.worldBox.isEmpty()) continue
        if (
          hotspot.id !== 'cabin' &&
          hotspot.id !== 'headlights' &&
          hotspot.id !== 'headlight_left' &&
          hotspot.id !== 'headlight_right'
        )
          continue
        if (!adapter.point(hotspot.node, pickSphere.center, hotspot.anchor)) continue
        pickSphere.radius = sphereRadius
        if (!raycaster.ray.intersectSphere(pickSphere, sphereHit)) continue
        const distance = raycaster.ray.origin.distanceTo(sphereHit)
        if (distance < bestSphereDist) {
          bestSphereDist = distance
          bestSphereHotspot = hotspot
        }
      }

      if (realShell) {
        // Empty space between exploded parts must remain draggable. A hull box
        // cannot tell an empty wheel arch from a hit on a painted fender.
        const body = hotspots.find((h) => h.node === model.name)
        if (body && raycaster.ray.intersectsBox(carWorldBox)) {
          pickHits.length = 0
          raycaster.intersectObjects(inspection.shell, false, pickHits)
          if (pickHits[0] && pickHits[0].distance < Math.min(bestSphereDist, bestMotionDist))
            return body
        }
        return bestMotionDist <= bestSphereDist ? bestMotionHotspot : bestSphereHotspot
      }
      if (bestMotionHotspot && bestMotionDist <= bestSphereDist) return bestMotionHotspot
      if (bestSphereHotspot) return bestSphereHotspot
      if (bestMotionHotspot) return bestMotionHotspot

      if (!carWorldBox.isEmpty() && raycaster.ray.intersectsBox(carWorldBox)) {
        return (
          hotspots.find((h) => h.id === 'body') ??
          hotspots.find((h) => h.node === 'Reventon__Studio_Validation')
        )
      }
      return undefined
    },
    dispose() {
      if (disposed) return
      disposed = true
      textureRenderer = undefined
      detailLight?.dispose()
      detailLight = undefined
      studio?.dispose()
      studio = undefined
      clearSelection()
      inspection.clear()
      highlightOverlay.dispose()
      motionGroups.clear()
      pickHits.length = 0
      gpuMaterials?.dispose()
      gpuMaterials = undefined
      gpuTextures?.dispose()
      gpuTextures = undefined
      studioMaterials?.dispose()
      studioMaterials = undefined
      delete adapter.root.userData.carStudioQuality
      delete adapter.root.userData.carStudioPaint
      delete adapter.root.userData.carPaintChoices
      delete adapter.root.userData.carStudioCabinLighting
      textures.clear()
      finishes.clear()
      emissive.clear()
      meshMaterials.clear()
      mechanisms?.dispose()
      edition?.dispose()
      disassembly.dispose()
      adapter.dispose()
    },
  }
}
