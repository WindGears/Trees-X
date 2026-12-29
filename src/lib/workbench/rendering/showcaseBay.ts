import {
  Box3,
  Color,
  Mesh,
  MeshPhysicalMaterial,
  Quaternion,
  RectAreaLight,
  SpotLight,
  Vector3,
  type Camera,
  type Material,
  type Object3D,
  type Scene,
} from 'three'
import { acquireRectAreaUniforms } from '@/lib/three/rectAreaUniforms'
import type { SceneAdapter } from '../adapter'
import { studioDesign } from '../studio/design'
import type { ShowcaseMoodUpdate } from '../studio/mood'
import { loadShowroomAssets } from './carShowroom/assets'
import {
  wrapWideColdStudioConfig,
  type CarShowroomConfig,
  type CarShowroomLight,
  type ShowroomVector3,
} from './carShowroom/config'
import { createShowroomCutaway } from './carShowroom/fade'
import { createColdStudioGeometry } from './carShowroom/geometry'
import { createPianoFloorReflection } from './pianoFloorReflection'
import { isWebGpuRenderer } from './rendererTypes'
import { createShadowRefresh } from './shadowRefresh'
import { bindGpuAreaLights } from './studioEnvironment'

type Exhibit = 'typewriter' | 'piano'

function exhibitRoom(exhibit: Exhibit, supportY: number): CarShowroomConfig {
  const base = wrapWideColdStudioConfig,
    scale = exhibit === 'typewriter' ? 0.82 : 1.12,
    groundY = exhibit === 'typewriter' ? supportY - studioDesign.height : supportY,
    ceilingLift = exhibit === 'typewriter' ? 1.5 : 1.24
  const position = ([x, y, z]: ShowroomVector3): ShowroomVector3 => [
    x * scale,
    groundY + (y - base.groundY) * scale,
    z * scale,
  ]
  const lamp = (light: CarShowroomLight): CarShowroomLight => {
    const [x, y, z] = position(light.position)
    const overhead = light.id === 'key' || light.id === 'strip'
    const pianoFill = exhibit === 'piano' && light.id === 'fill'
    const [targetX, targetY, targetZ] = position(light.target)
    const intensityScale =
      exhibit === 'typewriter'
        ? overhead
          ? 0.68
          : 0.46
        : overhead
          ? 0.78
          : light.id === 'rim'
            ? 0.55
            : 0.42
    return {
      ...light,
      width: light.width * scale * (pianoFill ? 0.76 : 1),
      height: light.height * scale,
      position: [x, y + (overhead ? ceilingLift : pianoFill ? 0.92 : 0), z],
      target: [targetX, targetY + (pianoFill ? 0.8 : 0), targetZ],
      intensity: light.intensity * intensityScale,
      radiance: light.radiance * 0.14,
    }
  }
  const [right, top, back] = position(base.roomBox.max)
  return {
    ...base,
    groundY,
    wallColor: exhibit === 'typewriter' ? '#5c5e63' : '#303238',
    roomBox: { min: position(base.roomBox.min), max: [right, top + ceilingLift, back] },
    floor: { ...base.floor, width: base.floor.width * scale, depth: base.floor.depth * scale },
    coveRadius: base.coveRadius * scale,
    lights: {
      key: lamp(base.lights.key),
      strip: lamp(base.lights.strip),
      fill: lamp(base.lights.fill),
      rim: lamp(base.lights.rim),
    },
  }
}

/** Reuse the R18 shell and stone finish with the exhibit's own native material path. */
export function withShowcaseBay(adapter: SceneAdapter, exhibit: Exhibit, supportY: number) {
  let bay: ReturnType<typeof createBay> | undefined
  const result: SceneAdapter = {
    ...adapter,
    attach(scene, renderer, camera) {
      adapter.attach?.(scene, renderer, camera)
      if (!bay && camera && isWebGpuRenderer(renderer))
        bay = createBay(scene, camera, adapter, exhibit, supportY)
    },
    async prepare(signal) {
      await adapter.prepare?.(signal)
      await bay?.prepare(signal)
    },
    apply() {
      adapter.apply()
      bay?.markDirty()
    },
    beforeRender() {
      bay?.beforeRender()
      adapter.beforeRender?.()
    },
    setShowcaseMood:
      exhibit === 'typewriter'
        ? (update: ShowcaseMoodUpdate) => bay?.setShowcaseMood(update)
        : undefined,
    dispose() {
      bay?.dispose()
      bay = undefined
      adapter.dispose()
    },
  }
  return result
}

function createBay(
  scene: Scene,
  camera: Camera,
  adapter: SceneAdapter,
  exhibit: Exhibit,
  supportY: number,
) {
  const config = exhibitRoom(exhibit, supportY),
    room = createColdStudioGeometry(config),
    lifecycle = new AbortController(),
    releaseUniforms = acquireRectAreaUniforms(),
    bayLamps = [config.lights.key, config.lights.fill, config.lights.rim] as const,
    ownedLights: RectAreaLight[] = [],
    bayLightSlots: RectAreaLight[] = [],
    savedStudioLights: {
      light: RectAreaLight
      position: Vector3
      quaternion: Quaternion
      width: number
      height: number
      color: Color
      intensity: number
    }[] = [],
    restore: (() => void)[] = []
  let cutaway: ReturnType<typeof createShowroomCutaway> | undefined
  let shadow: ReturnType<typeof createShadowRefresh> | undefined
  let pianoReflection: ReturnType<typeof createPianoFloorReflection> | undefined
  let spotLight: SpotLight | undefined
  let assets: Awaited<ReturnType<typeof loadShowroomAssets>> | undefined
  let bayPedestalMaterial: MeshPhysicalMaterial | undefined
  let pedestalMesh: Mesh | undefined
  let originalPedestalMaterial: Material | Material[] | undefined
  let skybox: Object3D | undefined,
    skyboxVisible = true
  let studioFloor: Object3D | undefined,
    studioFloorVisible = true

  function applyBayLights() {
    for (let i = 0; i < bayLamps.length; i++) {
      const lamp = bayLamps[i]!,
        light = bayLightSlots[i]
      if (!light) continue
      light.color.set(lamp.color)
      light.intensity = lamp.intensity
      light.width = lamp.width
      light.height = lamp.height
      light.position.set(...lamp.position)
      light.lookAt(...lamp.target)
    }
    for (let i = bayLamps.length; i < savedStudioLights.length; i++) {
      savedStudioLights[i]!.light.intensity = 0
    }
  }

  function applyStudioLights() {
    for (const saved of savedStudioLights) {
      saved.light.position.copy(saved.position)
      saved.light.quaternion.copy(saved.quaternion)
      saved.light.width = saved.width
      saved.light.height = saved.height
      saved.light.color.copy(saved.color)
      saved.light.intensity = saved.intensity
    }
    for (const light of ownedLights) {
      light.intensity = 0
    }
  }

  function dispose() {
    if (lifecycle.signal.aborted) return
    lifecycle.abort()
    for (const mesh of room.fadeMeshes) mesh.visible = true
    cutaway?.dispose()
    shadow?.dispose()
    pianoReflection?.dispose()
    pianoReflection = undefined
    if (spotLight) {
      spotLight.target.removeFromParent()
      spotLight.removeFromParent()
      spotLight.dispose()
      spotLight = undefined
    }
    if (exhibit === 'typewriter') applyStudioLights()
    ownedLights.forEach((light) => {
      light.removeFromParent()
      light.dispose()
    })
    if (pedestalMesh && originalPedestalMaterial) pedestalMesh.material = originalPedestalMaterial
    bayPedestalMaterial?.dispose()
    bayPedestalMaterial = undefined
    restore.forEach((apply) => apply())
    room.dispose()
    assets?.dispose()
    releaseUniforms()
  }
  function hide(name: string) {
    const mesh = scene.getObjectByName(name)
    if (!mesh) return
    const visible = mesh.visible
    mesh.visible = false
    restore.push(() => {
      mesh.visible = visible
    })
    return { mesh, visible }
  }
  try {
    bindGpuAreaLights()
    room.root.name = `Trees X / ${exhibit} bay`
    delete room.root.userData.carShowroom
    room.root.userData.showcaseBay = exhibit
    room.floor.receiveShadow = true
    if (exhibit === 'piano' && room.floor.material instanceof MeshPhysicalMaterial) {
      room.floor.material.color.set('#36383f')
      room.floor.material.roughness = 0.34
      room.floor.material.envMapIntensity = 0.42
      room.floor.material.specularIntensity = 0.55
      room.floor.material.clearcoat = 0.18
      room.floor.material.clearcoatRoughness = 0.28
    }
    hide('workbench-ground')
    if (exhibit === 'typewriter') {
      const hiddenSky = hide('Trees X / studio skybox')
      if (hiddenSky) {
        skybox = hiddenSky.mesh
        skyboxVisible = hiddenSky.visible
      }
      const hiddenFloor = hide('Trees X / studio floor')
      if (hiddenFloor) {
        studioFloor = hiddenFloor.mesh
        studioFloorVisible = hiddenFloor.visible
      }
      const top = scene.getObjectByName('Trees X / studio pedestal')
      if (top instanceof Mesh) {
        pedestalMesh = top
        originalPedestalMaterial = top.material
        bayPedestalMaterial = new MeshPhysicalMaterial({
          color: '#b3b3b5',
          roughness: 0.45,
          metalness: 0.055,
          clearcoat: 0.2,
          clearcoatRoughness: 0.3,
        })
        bayPedestalMaterial.normalScale.setScalar(0.16)
        top.material = bayPedestalMaterial
      }
      for (const light of scene.children) {
        if (!(light instanceof RectAreaLight) || !light.name.startsWith('Trees X / studio '))
          continue
        savedStudioLights.push({
          light,
          position: light.position.clone(),
          quaternion: light.quaternion.clone(),
          width: light.width,
          height: light.height,
          color: light.color.clone(),
          intensity: light.intensity,
        })
      }
      for (let i = 0; i < bayLamps.length; i++) {
        const reused = savedStudioLights[i]?.light
        if (reused) {
          bayLightSlots.push(reused)
        } else {
          const lamp = bayLamps[i]!
          const light = new RectAreaLight(lamp.color, lamp.intensity, lamp.width, lamp.height)
          ownedLights.push(light)
          bayLightSlots.push(light)
        }
      }
      applyBayLights()
    } else {
      shadow = createShadowRefresh(scene.getObjectByName('workbench-lighting') ?? scene)
      spotLight = new SpotLight('#fff2dc', 3.4, 18, Math.PI * 0.24, 0.72, 1.4)
      spotLight.name = 'Trees X / piano concert spotlight'
      spotLight.position.set(0.35, supportY + 5.2, 1.1)
      spotLight.target.position.set(0, supportY + 0.85, 0)
      scene.add(spotLight, spotLight.target)
      pianoReflection = createPianoFloorReflection(room.floor, adapter.root)
      scene.add(pianoReflection.mesh)
      for (const lamp of bayLamps) {
        const light = new RectAreaLight(lamp.color, lamp.intensity, lamp.width, lamp.height)
        light.position.set(...lamp.position)
        light.lookAt(...lamp.target)
        ownedLights.push(light)
      }
    }
    scene.add(room.root, ...ownedLights)
    cutaway = createShowroomCutaway(room.fadeMeshes, camera, new Box3().setFromObject(adapter.root))
  } catch (error) {
    dispose()
    throw error
  }
  return {
    async prepare(signal?: AbortSignal) {
      const active = signal ? AbortSignal.any([signal, lifecycle.signal]) : lifecycle.signal
      const loaded = await loadShowroomAssets(active)
      if (active.aborted) {
        loaded.dispose()
        active.throwIfAborted()
      }
      assets = loaded
      room.applySurfaces(assets)
      if (bayPedestalMaterial) {
        bayPedestalMaterial.map = assets.floor.map
        bayPedestalMaterial.normalMap = assets.floor.normalMap
        bayPedestalMaterial.roughnessMap = assets.floor.roughnessMap
        bayPedestalMaterial.normalScale.setScalar(0.16)
        bayPedestalMaterial.needsUpdate = true
      }
    },
    setShowcaseMood(update: ShowcaseMoodUpdate) {
      if (lifecycle.signal.aborted) return
      if (update.mood === 'bay') {
        room.root.visible = true
        applyBayLights()
        if (skybox) skybox.visible = false
        if (studioFloor) studioFloor.visible = false
        if (pedestalMesh && bayPedestalMaterial) pedestalMesh.material = bayPedestalMaterial
        update.report({ phase: 'idle' })
        update.changed()
        return
      }
      room.root.visible = false
      applyStudioLights()
      if (skybox) skybox.visible = skyboxVisible
      if (studioFloor) studioFloor.visible = studioFloorVisible
      if (pedestalMesh && originalPedestalMaterial) pedestalMesh.material = originalPedestalMaterial
      adapter.setStudioMood?.({
        mood: update.mood,
        changed: update.changed,
        report: update.report,
      })
    },
    beforeRender() {
      const progress =
        exhibit === 'piano'
          ? (adapter.pose['piano-sound-path'] ??
            Object.values(adapter.pose).reduce((m, v) => Math.max(m, v), 0))
          : 0
      // Only the plan view extends outside the fitted piano's concert bay.
      const fitted = adapter.root.userData.pianoMechanism === 'grand-action-1'
      const hideKnollBay =
        exhibit === 'piano' &&
        (fitted
          ? camera.position.y > 5 || (progress > 0.88 && !adapter.root.userData.pianoInspection)
          : progress > 0.45)
      if (exhibit === 'piano') {
        for (const mesh of room.fadeMeshes) mesh.visible = !hideKnollBay
      }
      if (room.root.visible && !hideKnollBay) cutaway?.tick(0, true)
      if (pianoReflection)
        pianoReflection.mesh.visible = fitted ? !hideKnollBay : !(progress > 0.85)
      shadow?.beforeRender()
    },
    markDirty: () => shadow?.markDirty(),
    dispose,
  }
}
