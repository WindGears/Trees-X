import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  BoxGeometry,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  PerspectiveCamera,
  RectAreaLight,
  Scene,
  SpotLight,
  Texture,
  Vector3,
} from 'three'
import { MeshPhysicalNodeMaterial, type WebGPURenderer } from 'three/webgpu'
import type { SceneAdapter } from '../adapter'
import { loadShowroomAssets } from './carShowroom/assets'
import { withShowcaseBay } from './showcaseBay'

vi.mock('./carShowroom/assets', () => ({ loadShowroomAssets: vi.fn() }))

function createAssetsMock() {
  const floor = {
    map: new Texture(),
    normalMap: new Texture(),
    roughnessMap: new Texture(),
  }
  return {
    floor,
    dispose: vi.fn(() => {
      floor.map.dispose()
      floor.normalMap.dispose()
      floor.roughnessMap.dispose()
    }),
  }
}

function gpuRenderer() {
  return { isWebGPURenderer: true } as unknown as WebGPURenderer
}

function baseAdapter(
  root: Group,
  extras: Partial<SceneAdapter> = {},
): SceneAdapter & { disposeSpy: ReturnType<typeof vi.fn> } {
  const disposeSpy = vi.fn()
  return {
    root,
    nodes: new Map(),
    pose: {},
    apply: vi.fn(),
    setFinish: vi.fn(),
    point: (_node, result) => result.copy(new Vector3()),
    dispose: disposeSpy,
    ...extras,
    disposeSpy,
  }
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('showcase bay wrapper', () => {
  it('preserves loungeLook pedestal material and toggles bay / light / dark moods for typewriter', async () => {
    const assets = createAssetsMock()
    vi.mocked(loadShowroomAssets).mockResolvedValueOnce(assets)

    const scene = new Scene(),
      camera = new PerspectiveCamera(38, 1.44, 0.05, 250),
      root = new Group(),
      box = new BoxGeometry(1, 1, 1),
      modelMesh = new Mesh(box, new MeshPhysicalMaterial())
    root.add(modelMesh)

    const workbenchGround = new Group()
    workbenchGround.name = 'workbench-ground'
    const studioGroup = new Group()
    const skybox = new Mesh(box, new MeshPhysicalMaterial())
    skybox.name = 'Trees X / studio skybox'
    const studioFloor = new Mesh(box, new MeshPhysicalMaterial())
    studioFloor.name = 'Trees X / studio floor'
    const loungeMaterial = new MeshPhysicalNodeMaterial()
    const pedestal = new Mesh(box, loungeMaterial)
    pedestal.name = 'Trees X / studio pedestal'
    studioGroup.add(skybox, studioFloor, pedestal)

    const studioLight = new RectAreaLight('#fffaf1', 4, 2, 2)
    studioLight.name = 'Trees X / studio key light'
    scene.add(root, workbenchGround, studioGroup, studioLight)

    const setStudioMood = vi.fn()
    const inner = baseAdapter(root, { setStudioMood })
    const wrapped = withShowcaseBay(inner, 'typewriter', -0.0192)
    const renderer = gpuRenderer()

    wrapped.attach?.(scene, renderer, camera)
    const bayRoom = scene.getObjectByName('Trees X / typewriter bay')!
    expect(bayRoom).toBeDefined()
    expect(bayRoom.visible).toBe(true)
    expect(workbenchGround.visible).toBe(false)
    expect(skybox.visible).toBe(false)
    expect(studioFloor.visible).toBe(false)
    expect(studioLight.parent).toBe(scene)
    expect(pedestal.material).not.toBe(loungeMaterial)
    expect(pedestal.material).toBeInstanceOf(MeshPhysicalMaterial)
    const bayPedestalMat = pedestal.material as unknown as MeshPhysicalMaterial
    expect(bayPedestalMat.color.getHexString()).toBe('b3b3b5')
    expect(bayPedestalMat.roughness).toBe(0.45)
    const rectLights = scene.children.filter(
      (child): child is RectAreaLight => child instanceof RectAreaLight,
    )
    expect(rectLights).toHaveLength(3)
    const ownedLights = rectLights.filter((light) => light !== studioLight)
    expect(ownedLights).toHaveLength(2)
    expect(studioLight.intensity).not.toBe(4)

    await wrapped.prepare?.()
    expect(bayPedestalMat.map).toBe(assets.floor.map)
    expect(bayPedestalMat.normalMap).toBe(assets.floor.normalMap)
    expect(bayPedestalMat.roughnessMap).toBe(assets.floor.roughnessMap)
    expect(bayPedestalMat.normalScale.x).toBeCloseTo(0.16)
    expect(loungeMaterial.map).toBeNull()

    const changed = vi.fn(),
      report = vi.fn()
    wrapped.setShowcaseMood?.({ mood: 'dark', changed, report })
    expect(bayRoom.visible).toBe(false)
    expect(skybox.visible).toBe(true)
    expect(studioFloor.visible).toBe(true)
    expect(studioLight.parent).toBe(scene)
    expect(studioLight.intensity).toBe(4)
    expect(ownedLights.every((light) => light.intensity === 0)).toBe(true)
    expect(pedestal.material).toBe(loungeMaterial)
    expect(scene.children.filter((child) => child instanceof RectAreaLight)).toHaveLength(3)
    expect(setStudioMood).toHaveBeenCalledWith({ mood: 'dark', changed, report })

    wrapped.setShowcaseMood?.({ mood: 'bay', changed, report })
    expect(bayRoom.visible).toBe(true)
    expect(skybox.visible).toBe(false)
    expect(studioFloor.visible).toBe(false)
    expect(studioLight.parent).toBe(scene)
    expect(studioLight.intensity).not.toBe(4)
    expect(ownedLights.every((light) => light.intensity > 0)).toBe(true)
    expect(pedestal.material).toBe(bayPedestalMat)
    expect(scene.children.filter((child) => child instanceof RectAreaLight)).toHaveLength(3)
    expect(report).toHaveBeenLastCalledWith({ phase: 'idle' })
    expect(changed).toHaveBeenCalledTimes(1)

    const disposeBayMat = vi.spyOn(bayPedestalMat, 'dispose')
    const disposeOwned = ownedLights.map((light) => vi.spyOn(light, 'dispose'))
    wrapped.dispose()
    expect(disposeBayMat).toHaveBeenCalledOnce()
    for (const spy of disposeOwned) expect(spy).toHaveBeenCalledOnce()
    expect(pedestal.material).toBe(loungeMaterial)
    expect(workbenchGround.visible).toBe(true)
    expect(skybox.visible).toBe(true)
    expect(studioFloor.visible).toBe(true)
    expect(studioLight.parent).toBe(scene)
    expect(studioLight.intensity).toBe(4)
    expect(ownedLights.every((light) => light.parent === null)).toBe(true)
    expect(assets.dispose).toHaveBeenCalledOnce()
    expect(inner.disposeSpy).toHaveBeenCalledOnce()

    box.dispose()
    loungeMaterial.dispose()
    studioLight.dispose()
    ;(modelMesh.material as MeshPhysicalMaterial).dispose()
    ;(skybox.material as MeshPhysicalMaterial).dispose()
    ;(studioFloor.material as MeshPhysicalMaterial).dispose()
  })

  it('adds concert spotlight and soft floor reflection for piano and hides reflection in knoll view', async () => {
    const assets = createAssetsMock()
    vi.mocked(loadShowroomAssets).mockResolvedValueOnce(assets)

    const scene = new Scene(),
      camera = new PerspectiveCamera(38, 1.44, 0.05, 250),
      root = new Group(),
      box = new BoxGeometry(1, 1, 1),
      modelMesh = new Mesh(box, new MeshPhysicalMaterial())
    root.add(modelMesh)
    scene.add(root)

    const inner = baseAdapter(root)
    inner.pose['piano-sound-path'] = 0
    const wrapped = withShowcaseBay(inner, 'piano', 0)

    wrapped.attach?.(scene, gpuRenderer(), camera)
    await wrapped.prepare?.()

    const bayRoom = scene.getObjectByName('Trees X / piano bay')!
    expect(bayRoom).toBeDefined()
    const floor = scene.getObjectByName('Trees X / cold studio floor') as Mesh
    const floorMat = floor.material as MeshPhysicalMaterial
    expect(floorMat.color.getHexString()).toBe('36383f')
    expect(floorMat.roughness).toBe(0.34)
    expect(floorMat.envMapIntensity).toBe(0.42)
    expect(floorMat.specularIntensity).toBe(0.55)
    expect(floorMat.clearcoat).toBe(0.18)

    const spot = scene.getObjectByName('Trees X / piano concert spotlight') as SpotLight
    expect(spot).toBeInstanceOf(SpotLight)
    expect(spot.intensity).toBe(3.4)
    expect(spot.target.parent).toBe(scene)
    expect(scene.children.filter((child) => child instanceof RectAreaLight)).toHaveLength(3)

    const reflection = scene.getObjectByName('Trees X / piano bay reflection') as Mesh
    expect(reflection).toBeInstanceOf(Mesh)
    expect(reflection.userData.traceExclude).toBe(true)

    const ceiling = scene.getObjectByName('Trees X / cold studio ceiling') as Mesh
    expect(ceiling).toBeInstanceOf(Mesh)

    wrapped.beforeRender?.()
    expect(reflection.visible).toBe(true)
    expect(ceiling.visible).toBe(true)

    inner.pose['piano-sound-path'] = 0.5
    wrapped.beforeRender?.()
    expect(reflection.visible).toBe(true)
    expect(ceiling.visible).toBe(false)

    inner.pose['piano-sound-path'] = 0.9
    wrapped.beforeRender?.()
    expect(reflection.visible).toBe(false)
    expect(ceiling.visible).toBe(false)

    inner.pose['piano-sound-path'] = 0.4
    wrapped.beforeRender?.()
    expect(reflection.visible).toBe(true)
    expect(ceiling.visible).toBe(true)

    const spotDispose = vi.spyOn(spot, 'dispose')
    const reflectionGeoDispose = vi.spyOn(reflection.geometry, 'dispose')
    wrapped.dispose()
    expect(spotDispose).toHaveBeenCalledOnce()
    expect(spot.parent).toBeNull()
    expect(spot.target.parent).toBeNull()
    expect(reflectionGeoDispose).toHaveBeenCalledOnce()
    expect(reflection.parent).toBeNull()
    expect(assets.dispose).toHaveBeenCalledOnce()
    expect(inner.disposeSpy).toHaveBeenCalledOnce()

    box.dispose()
    ;(modelMesh.material as MeshPhysicalMaterial).dispose()
  })
})
