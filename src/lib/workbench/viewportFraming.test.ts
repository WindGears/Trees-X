import { afterEach, expect, test, vi } from 'vitest'
import { PerspectiveCamera } from 'three'
import { createViewportFraming } from './viewportFraming'

afterEach(() => vi.unstubAllGlobals())

test('floating panels change projection without changing observation pose or shrinking the product', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  const camera = new PerspectiveCamera(38, 1.44, 0.05, 250)
  camera.position.set(4, 3, 6)
  camera.lookAt(0, 1, 0)
  const position = camera.position.toArray(),
    rotation = camera.quaternion.toArray()
  const invalidate = vi.fn()
  const framing = createViewportFraming(invalidate)
  framing.update(camera, 1440, 1000, true, false, false)
  const fullZoom = camera.zoom
  framing.update(camera, 1440, 1000, true, true, false)
  expect(camera.view?.offsetX).toBeGreaterThan(0)
  expect(camera.zoom).toBe(fullZoom)
  expect(camera.position.toArray()).toEqual(position)
  expect(camera.quaternion.toArray()).toEqual(rotation)
  framing.update(camera, 1440, 1000, true, false, true)
  expect(camera.view?.offsetX).toBeLessThan(0)
  framing.update(camera, 1440, 1000, true, false, false)
  expect(camera.zoom).toBe(fullZoom)
  framing.dispose()
})

test('management projection keeps its original framing and invalid sizes cannot corrupt the camera', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  const camera = new PerspectiveCamera(),
    invalidate = vi.fn()
  const framing = createViewportFraming(invalidate)
  framing.update(camera, 1440, 924, false, false, false)
  expect(camera.view?.offsetX).toBe(0)
  expect(camera.view?.offsetY).toBe(28)
  const matrix = camera.projectionMatrix.toArray()
  framing.update(camera, 0, 0, true, true, false)
  expect(camera.projectionMatrix.toArray()).toEqual(matrix)
  expect(invalidate).toHaveBeenCalledTimes(1)
  framing.dispose()
})

test('the exhibition centers its stage and fits the inspector by changing only projection', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  const camera = new PerspectiveCamera(38, 1.44)
  camera.position.set(4, 3, 6)
  camera.lookAt(0, 1, 0)
  const position = camera.position.toArray()
  const rotation = camera.quaternion.toArray()
  const framing = createViewportFraming(vi.fn())
  framing.update(camera, 1440, 1000, true, false, false, true)
  const fullZoom = camera.zoom
  expect(camera.view?.offsetX).toBe(0)
  framing.update(camera, 1440, 1000, true, true, false, true)
  expect(camera.view?.offsetX).toBeGreaterThan(0)
  expect(camera.zoom).toBeLessThan(fullZoom)
  expect(camera.position.toArray()).toEqual(position)
  expect(camera.quaternion.toArray()).toEqual(rotation)
  framing.update(camera, 1440, 1000, true, false, false, true)
  expect(camera.zoom).toBe(fullZoom)
  framing.dispose()
})

test.each([
  [1280, 720],
  [1366, 768],
  [1440, 1000],
  [1920, 1080],
])(
  'fits the measured car motion above the controls at %i × %i without changing the orbit',
  (width, height) => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    const camera = new PerspectiveCamera(38, width / height, 0.05, 250)
    const framing = createViewportFraming(vi.fn())
    framing.update(camera, width, height, true, false, false, true, true, 'overview')
    const center = height / 2 - camera.view!.offsetY
    // Extrema projected from the GLB during the default opening sequence.
    expect(center - 0.365 * height * camera.zoom).toBeGreaterThan(64)
    expect(center + 0.43 * height * camera.zoom).toBeLessThan(height - 210)
    framing.update(camera, width, height, true, true, false, true, true, 'detail')
    expect(camera.view!.offsetY).toBe(74)
    expect(camera.view!.offsetX).toBeGreaterThan(140)
    framing.dispose()
  },
)
