import { Color, Mesh, type Scene } from 'three'
import type { ReventonGpuDependencies } from '../reventonAdapter'
import { createReventonStageWithShadow } from '../reventonStage'
import { bindGpuAreaLights } from './studioEnvironment'
import { createGpuReventonShadow } from './reventonShadow'
import { prepareGpuReventonMaterials } from './reventonGlass'
import { createCarKeyAreaLight } from './realtime/carShadow/light'
import { coldStudioRequested, createColdShowroomStage } from './carShowroom/stage'
import { resolveColdStudioConfig } from './carShowroom/config'
import { createShowroomAreaLight } from './carShowroom/lights'
import { showcaseRequested } from './showcase'

function softenShowcasePanels(scene: Scene) {
  scene.traverse((object) => {
    if (
      !(object instanceof Mesh) ||
      !object.userData.carShowroom ||
      typeof object.userData.showroomLightId !== 'string' ||
      Array.isArray(object.material) ||
      !('color' in object.material) ||
      !(object.material.color instanceof Color)
    )
      return
    const { color } = object.material
    const peak = Math.max(color.r, color.g, color.b)
    if (object.userData.showroomLightId === 'rim') {
      if (peak > 0.06) color.multiplyScalar(0.06 / peak)
    } else if (object.userData.showroomLightId === 'fill' && peak > 0.18) {
      color.multiplyScalar(0.18 / peak)
    }
  })
}

/** Dynamically imported only for a car on the existing WebGPU renderer. */
export const reventonGpuDependencies: ReventonGpuDependencies = {
  createStage: (renderer, scene, model, options) => {
    const search = options?.search ?? location.search
    const showroom = coldStudioRequested(options, search) && Boolean(options?.camera)
    const showroomConfig = resolveColdStudioConfig(search)
    const base = createReventonStageWithShadow(
      scene,
      () => {
        bindGpuAreaLights()
        return createGpuReventonShadow(renderer, scene, model)
      },
      showroom
        ? {
            ...options,
            createKeyLight: () => createShowroomAreaLight(renderer, showroomConfig.lights.key),
            createStripLight: () => createShowroomAreaLight(renderer, showroomConfig.lights.strip),
          }
        : options?.quality === 'studio' && new URLSearchParams(search).get('carKeyShadow') === '1'
          ? { ...options, createKeyLight: () => createCarKeyAreaLight(renderer) }
          : options,
    )
    try {
      if (!(showroom && options?.camera)) return base
      const baseStage = createColdShowroomStage(
        renderer,
        scene,
        model,
        options.camera,
        base,
        search,
      )
      if (!showcaseRequested(search)) return baseStage
      let adjusted = false
      return {
        async prepare(signal?: AbortSignal) {
          await baseStage.prepare(signal)
          if (!adjusted) {
            adjusted = true
            softenShowcasePanels(scene)
          }
        },
        markDirty: () => baseStage.markDirty(),
        render: () => baseStage.render(),
        dispose: () => baseStage.dispose(),
      }
    } catch (cause) {
      base.dispose()
      throw cause
    }
  },
  prepareMaterials: prepareGpuReventonMaterials,
}
