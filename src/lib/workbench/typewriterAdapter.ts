import { MeshStandardMaterial, Vector3, type Group, type Scene } from 'three'
import type { SceneAdapter } from './adapter'
import { bindGlb } from './glbAdapter'
import { bindTypewriterRig, parseTypewriterRig } from './typewriterRig'
import { instanceTypewriter } from './typewriterInstances'
import { applyTypewriterFinishes } from './typewriterFinishes'
import type { GlbSource, WorkbenchProduct } from './types'
import { createTypewriterStudio } from './studio/stage'
import { isWebGpuRenderer, type WorkbenchRenderer } from './rendering/rendererTypes'
import type { WorkbenchStudio, WorkbenchStudioFactory } from './rendering/studio'
import type { StudioMoodUpdate } from './studio/mood'
import { isVerifiedTypewriterBundle, isAuditedTypewriterSource } from './typewriterCandidate'
import { assembleTypewriter } from './typewriterMechanism'
import { applyTypewriterShell } from './typewriterShell'
import { representativeTypebar, typebarInspectionOffset } from './typewriterInspection'
import { createHighlightOverlay } from './highlightOverlay'

export function bindTypewriter(
  product: WorkbenchProduct,
  source: GlbSource,
  model: Group,
  data: unknown,
  release: () => void,
  studioFactory?: WorkbenchStudioFactory,
  exhibition = false,
): SceneAdapter {
  const parts = parseTypewriterRig(data)
  const adapter = bindGlb(product, source, model, release)
  const materials = new Set<MeshStandardMaterial>()
  model.traverse((node) => {
    if ('material' in node) {
      const values: unknown[] = Array.isArray(node.material) ? node.material : [node.material]
      for (const material of values)
        if (material instanceof MeshStandardMaterial) materials.add(material)
    }
  })
  applyTypewriterFinishes(materials, source.transform.scale)
  const shell = isVerifiedTypewriterBundle(source) ? applyTypewriterShell(model) : undefined
  if (shell) adapter.root.userData.displayEdition = shell.version
  let mechanism: ReturnType<typeof assembleTypewriter> | undefined
  let applyRig: ReturnType<typeof bindTypewriterRig>
  let instances: ReturnType<typeof instanceTypewriter>
  try {
    if (shell) {
      mechanism = assembleTypewriter(parts, adapter.nodes, product.presentation)
      adapter.root.userData.mechanism = mechanism.edition
      adapter.pose.__strike_columns = 0
      adapter.pose.__strike_target = 0
      adapter.pose.__strike_lines = 0
      adapter.pose.__strike_teeth = 0
      adapter.pose.__strike_ribbon = 0
      adapter.pose.__strike_targetRibbon = 0
      adapter.pose.__strike_targetTeeth = 0
    }
    applyRig = mechanism?.apply ?? bindTypewriterRig(parts, adapter.nodes, product.presentation)
    instances = instanceTypewriter(
      model.getObjectByName('typewriter-product') ?? model,
      parts,
      adapter.nodes,
    )
  } catch (error) {
    mechanism?.dispose()
    shell?.dispose()
    throw error
  }
  adapter.root.userData.sourceTriangles = adapter.root.userData.triangles
  adapter.root.userData.triangles = instances.triangles
  const overlay = createHighlightOverlay()
  adapter.root.add(overlay.group)
  adapter.root.userData.parts = parts.length
  adapter.root.userData.adapter = source.adapter
  const inspectionLayout =
    exhibition && product.slug === 'typewriter-study' && isAuditedTypewriterSource(source)
      ? product.presentation.actions.find(
          (action) => action.motion?.program?.type === 'typewriter-layout-v1',
        )?.id
      : undefined
  const originalAnchors = new Map(parts.map((p) => [p.node, p.anchor]))
  const modelOrigin = new Vector3()
  let studio: WorkbenchStudio | undefined
  const apply = () => {
    adapter.apply()
    applyRig(adapter.pose)
    instances.update()
    overlay.sync()
    studio?.markDirty()
  }
  apply()
  let disposed = false
  return {
    ...adapter,
    hasKeyboardStrike: true,
    escapement: mechanism?.escapement,
    point(node, result, anchor) {
      const pos = mechanism?.anchors.get(node)
      const original = originalAnchors.get(node)
      // Migrate only the old coordinates provided by the GLB rig. Honor
      // anchors recorded by the curator in the administration workbench.
      if (pos && (!anchor || original?.every((x, i) => Math.abs(x - anchor[i]!) < 1e-7)))
        return adapter.nodes.get(node)?.localToWorld(result.copy(pos))
      return adapter.point(node, result, anchor)
    },
    apply,
    select(name?: string) {
      instances.select(name)
      overlay.setMeshes(name ? instances.highlightEntries() : [])
    },
    pickHotspot: instances.pickHotspot,
    nodeForHit: instances.nodeForHit,
    focusPosition(node, target, result) {
      if (!inspectionLayout || node !== representativeTypebar) return false
      const offset = typebarInspectionOffset(adapter.pose[inspectionLayout] ?? 0)
      if (!offset) return false
      modelOrigin.setFromMatrixPosition(adapter.root.matrixWorld)
      result.fromArray(offset).multiplyScalar(1 / 0.16)
      adapter.root.localToWorld(result).sub(modelOrigin).add(target)
      return true
    },
    attach(scene: Scene, renderer: WorkbenchRenderer) {
      if (disposed || studio) return
      if (studioFactory)
        studio = studioFactory(renderer, scene, adapter.root, product.presentation.stage?.groundY)
      else if (!isWebGpuRenderer(renderer))
        studio = createTypewriterStudio(
          renderer,
          scene,
          adapter.root,
          product.presentation.stage?.groundY,
        )
      else throw new Error('WebGPU 打字机舞台尚未准备完成')
    },
    beforeRender: () => studio?.render(),
    setStudioMood: (update: StudioMoodUpdate) => studio?.setMood?.(update),
    dispose() {
      if (disposed) return
      disposed = true
      studio?.dispose()
      studio = undefined
      overlay.dispose()
      instances.dispose()
      mechanism?.dispose()
      shell?.dispose()
      adapter.dispose()
    },
  }
}
