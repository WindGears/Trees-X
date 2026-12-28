import {
  type Box3,
  type Matrix4,
  Vector3,
  type Group,
  type Object3D,
  type Raycaster,
  type Texture,
  type Scene,
  type Camera,
} from 'three'
import { modelKit } from './modelKit'
import { sampleBuilders } from './samples'
import type { Hotspot, Vec3, WorkbenchProduct } from './types'
import { bindMotionPose } from './motionPose'
import type { WorkbenchRenderer } from './rendering/rendererTypes'
import type { ShowcaseMoodUpdate, StudioMoodUpdate } from './studio/mood'
import type { CarPaintStudy } from './carPaintStudies'

export type HotspotHit = Hotspot & { layerId?: string }

export interface SceneAdapter {
  root: Group
  nodes: Map<string, Object3D>
  pose: Record<string, number>
  environment?: Texture
  traceBackground?: Texture
  hasKeyboardStrike?: boolean
  escapement?(
    pose: Record<string, number>,
    channel: string,
  ):
    { channel: string; to: number; line?: number; teeth?: number; ribbonSteps?: number } | undefined
  apply(): void
  setFinish(color: string): void
  setPaintStudy?(paint: CarPaintStudy): boolean
  point(node: string, result: Vector3, anchor?: Vec3): Vector3 | undefined
  focusPosition?(node: string, target: Vector3, result: Vector3): boolean
  dispose(): void
  attach?(scene: Scene, renderer: WorkbenchRenderer, camera?: Camera): void
  beforeRender?(): void
  /** Native preparation is serialized by the scene host; the adapter keeps
   * ownership until the awaited work settles, even after cancellation. */
  prepare?(signal?: AbortSignal): Promise<void>
  /** CPU assets needed by optional indirect light, after the first usable frame. */
  prepareIndirect?(): Promise<void>
  setStudioMood?(update: StudioMoodUpdate): void
  setShowcaseMood?(update: ShowcaseMoodUpdate): void
  select?(node?: string, scope?: string): void
  selectionBounds?(result: Box3, frame?: Matrix4): boolean
  selectionAxis?(result: Vector3): boolean
  nodeForHit?(object: Object3D, instanceId?: number): Object3D | undefined
  pickHotspot?(raycaster: Raycaster, hotspots: readonly Hotspot[]): HotspotHit | undefined
}

export function createSampleAdapter(product: WorkbenchProduct): SceneAdapter {
  const kit = modelKit()
  try {
    if (product.presentation.source.kind !== 'procedural') throw new Error('样板适配器不能读取 GLB')
    const animate = sampleBuilders[product.presentation.source.key](
      kit,
      new Set(product.presentation.actions.filter((a) => a.kind !== 'progress').map((a) => a.id)),
    )
    for (const item of [...product.presentation.hotspots, ...product.presentation.actions]) {
      if (!kit.nodes.has(item.node)) throw new Error('样板缺少部件：' + item.node)
    }
    kit.root.name = 'workbench-' + product.slug
    kit.root.userData.workbenchProduct = product.slug
    kit.root.userData.sourceKind = 'procedural'
    const pose: Record<string, number> = { explosion: 0 }
    for (const action of product.presentation.actions) pose[action.id] = 0
    const applyMotion = bindMotionPose(product.presentation, kit.nodes)
    const mappedStructure = Boolean(product.presentation.structureActionId)
    const apply = () => {
      kit.resetPositions(mappedStructure ? 0 : (pose.explosion ?? 0))
      animate(pose)
      applyMotion(pose)
      kit.root.updateMatrixWorld(true)
    }
    apply()
    return {
      root: kit.root,
      nodes: kit.nodes,
      pose,
      apply,
      setFinish(color: string) {
        kit.finish.color.set(color)
      },
      point(node: string, result: Vector3, anchor?: Vec3) {
        const target = kit.nodes.get(node)
        return anchor
          ? target?.localToWorld(result.fromArray(anchor))
          : target?.getWorldPosition(result)
      },
      dispose: kit.dispose,
    }
  } catch (error) {
    kit.dispose()
    throw error
  }
}
