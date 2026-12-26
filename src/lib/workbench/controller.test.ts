// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { gsap } from 'gsap'
import { PerspectiveCamera, Raycaster, Scene, Vector3, type WebGLRenderer } from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { createStageController } from './controller'
import { createSampleAdapter, type SceneAdapter } from './adapter'
import { parseProduct } from './api'
import { loadAdapter } from './loadAdapter'
import type { WorkbenchProduct } from './types'

vi.mock('./loadAdapter', () => ({ loadAdapter: vi.fn() }))

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function loadedStage(immersive = false) {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  const samples: WorkbenchProduct[] = JSON.parse(
    readFileSync('server/src/main/resources/samples/progress-products.json', 'utf8'),
  ).map(parseProduct)
  const product = samples[0]!,
    adapter = createSampleAdapter(product),
    select = vi.fn()
  adapter.select = select
  vi.mocked(loadAdapter).mockResolvedValueOnce(adapter)
  const added = vi.spyOn(OrbitControls.prototype, 'addEventListener'),
    canvas = document.createElement('canvas'),
    camera = new PerspectiveCamera(38, 1, 0.05, 250),
    interaction = vi.fn(),
    changed = vi.fn(),
    manual = vi.fn(),
    feedback = vi.fn()
  Object.assign(canvas, { setPointerCapture: vi.fn(), releasePointerCapture: vi.fn() })
  document.body.append(canvas)
  const controller = createStageController(
    { domElement: canvas } as unknown as WebGLRenderer,
    new Scene(),
    camera,
    vi.fn(),
    manual,
    vi.fn(),
    feedback,
    () => ({}),
    { interaction, changed, immersive },
  )
  const controls = added.mock.contexts.find((value) => value instanceof OrbitControls)
  if (!(controls instanceof OrbitControls)) throw new Error('Controls listener was not registered')
  await controller.load(product, vi.fn())
  controller.enableInteraction()
  return {
    controller,
    controls,
    camera,
    canvas,
    product,
    adapter,
    select,
    interaction,
    changed,
    manual,
    feedback,
    dispose() {
      controller.dispose()
      canvas.remove()
    },
  }
}

function hold(canvas: HTMLCanvasElement, pointerId = 17) {
  canvas.dispatchEvent(
    new PointerEvent('pointerdown', {
      pointerId,
      pointerType: 'mouse',
      button: 0,
      buttons: 1,
      clientX: 30,
      clientY: 30,
    }),
  )
}

it('requests numeric frames when OrbitControls changes at rest and unregisters the same listener', () => {
  const added = vi.spyOn(OrbitControls.prototype, 'addEventListener')
  const removed = vi.spyOn(OrbitControls.prototype, 'removeEventListener')
  const canvas = document.createElement('canvas')
  const camera = new PerspectiveCamera(38, 1, 0.05, 250)
  camera.position.set(3.5, 2.3, 5)
  let pendingFrames = 0
  const invalidate = vi.fn((frames = 1) => {
    pendingFrames = Math.min(60, pendingFrames + frames)
  })
  const controller = createStageController(
    { domElement: canvas } as unknown as WebGLRenderer,
    new Scene(),
    camera,
    invalidate,
    vi.fn(),
    vi.fn(),
  )
  const controls = added.mock.contexts.find((value) => value instanceof OrbitControls)
  if (!(controls instanceof OrbitControls)) throw new Error('Controls listener was not registered')
  const listener = added.mock.calls.find(([type]) => type === 'change')?.[1]
  controls.dispatchEvent({ type: 'change' })
  expect(invalidate).toHaveBeenLastCalledWith()
  expect(pendingFrames).toBe(1)
  pendingFrames = 0
  controls.dispatchEvent({ type: 'change' })
  expect(pendingFrames).toBe(1)
  controller.dispose()
  expect(removed.mock.calls.some(([type, fn]) => type === 'change' && fn === listener)).toBe(true)
  const calls = invalidate.mock.calls.length
  controls.dispatchEvent({ type: 'change' })
  expect(invalidate).toHaveBeenCalledTimes(calls)
})
it('stops input immediately without disposing a model still used by native preparation', async () => {
  const item = await loadedStage()
  try {
    const dispose = vi.spyOn(item.adapter, 'dispose'),
      before = item.camera.position.clone()
    item.controller.cancelLoading()
    expect(item.controls.enabled).toBe(false)
    item.controller.command({ kind: 'zoom', direction: 1, revision: 1 })
    expect(item.camera.position.equals(before)).toBe(true)
    expect(dispose).not.toHaveBeenCalled()
    item.controller.unload()
    expect(dispose).toHaveBeenCalledOnce()
  } finally {
    item.dispose()
  }
})

it('cancels the actual captured pointer when switching products and accepts a fresh drag with the same ID', async () => {
  const item = await loadedStage()
  try {
    hold(item.canvas)
    expect(item.interaction.mock.calls).toEqual([[true]])
    item.controller.unload()
    expect(item.interaction.mock.calls).toEqual([[true], [false]])
    expect(item.canvas.releasePointerCapture).toHaveBeenCalledWith(17)
    const next = createSampleAdapter(item.product)
    vi.mocked(loadAdapter).mockResolvedValueOnce(next)
    await item.controller.load(item.product, vi.fn())
    item.controller.enableInteraction()
    hold(item.canvas)
    expect(item.interaction.mock.calls).toEqual([[true], [false], [true]])
    expect(item.manual).toHaveBeenCalledTimes(2)
    expect(item.controls.enabled).toBe(true)
  } finally {
    item.dispose()
  }
})

it('hands the camera to the user without stopping a running pose', async () => {
  const item = await loadedStage(true)
  const tweens = vi.spyOn(gsap, 'to')
  const id = item.product.presentation.actions.find((a) => a.kind === 'progress')!.id
  try {
    item.controller.motionCommand({ revision: 1, operation: 'play', id, value: 1 })
    const motion = tweens.mock.results.at(-1)!.value as gsap.core.Tween
    motion.progress(0.2)
    hold(item.canvas)
    expect(item.manual).toHaveBeenCalledWith('camera')
    item.controls.dispatchEvent({ type: 'end' })
    item.controller.command({ revision: 1, kind: 'zoom', direction: 1 })
    item.controller.command({ revision: 2, kind: 'orbit', axis: 'horizontal', direction: -1 })
    item.controller.command({
      revision: 3,
      kind: 'view',
      id: item.product.presentation.views[0]!.id,
    })
    expect(motion.parent).not.toBeNull()
    motion.progress(0.65)
    expect(item.adapter.pose[id]).toBeCloseTo(0.65)
    item.controller.motionCommand({ revision: 2, operation: 'pause', id })
    expect(motion.parent).toBeNull()
    expect(item.feedback.mock.calls.at(-1)?.[1]).toMatchObject({ playing: false, paused: true })
  } finally {
    item.dispose()
  }
})

it('cancels captured input on hide and never resumes a paused action on reentry', async () => {
  const item = await loadedStage()
  try {
    hold(item.canvas)
    const action = item.product.presentation.actions.find((value) => value.kind === 'progress')!
    item.controller.motionCommand({ revision: 1, operation: 'play', id: action.id })
    const tween = gsap.globalTimeline
      .getChildren()
      .filter((value): value is gsap.core.Tween => 'targets' in value)
      .find((value) =>
        value
          .targets()
          .some(
            (target) =>
              typeof target === 'object' &&
              target !== null &&
              'playing' in target &&
              target.playing,
          ),
      )
    expect(tween).toBeDefined()
    tween!.progress(0.4)
    item.controller.setActive(false)
    const retained = item.adapter.pose[action.id]
    expect(retained).toBeGreaterThan(0)
    expect(item.interaction.mock.calls).toEqual([[true], [false]])
    expect(item.feedback.mock.calls.at(-1)?.[1]).toMatchObject({
      playing: false,
      progress: retained,
    })
    expect(item.controller.snapshotCamera()).toBeUndefined()
    expect(item.controller.snapshotCamera(true)).toBeDefined()
    item.controller.setActive(true)
    gsap.globalTimeline.time(gsap.globalTimeline.time() + 3, false)
    expect(item.adapter.pose[action.id]).toBe(retained)
    expect(item.feedback.mock.calls.at(-1)?.[1]).toMatchObject({
      playing: false,
      progress: retained,
    })
    hold(item.canvas)
    expect(item.interaction.mock.calls.at(-1)).toEqual([true])
  } finally {
    item.dispose()
  }
})

it('restores semantic selection without focusing, moving the camera or resuming actions', async () => {
  const item = await loadedStage()
  try {
    const hotspot = item.product.presentation.hotspots[0]!,
      position = item.camera.position.toArray(),
      target = item.controls.target.toArray(),
      tween = vi.spyOn(gsap, 'to')
    item.manual.mockClear()
    item.changed.mockClear()
    item.controller.restoreSelection(hotspot.id)
    expect(item.select).toHaveBeenLastCalledWith(hotspot.node)
    expect(item.changed.mock.calls).toEqual([['materials']])
    expect(item.camera.position.toArray()).toEqual(position)
    expect(item.controls.target.toArray()).toEqual(target)
    expect(tween).not.toHaveBeenCalled()
    expect(item.manual).not.toHaveBeenCalled()
    item.controller.restoreSelection()
    expect(item.select).toHaveBeenLastCalledWith(undefined)
    item.controller.restoreSelection('stale-hotspot')
    expect(item.select).toHaveBeenLastCalledWith(undefined)
  } finally {
    item.dispose()
  }
})

it('allows inactive device-checkpoint capture only for a loaded and ready product and returns detached arrays', async () => {
  const item = await loadedStage()
  try {
    item.controller.setActive(false)
    expect(item.controller.snapshotCamera()).toBeUndefined()
    const snapshot = item.controller.snapshotCamera(true)!
    expect(snapshot.position).toEqual(item.camera.position.toArray())
    expect(snapshot.target).toEqual(item.controls.target.toArray())
    snapshot.position[0] += 100
    snapshot.target[0] += 100
    expect(item.camera.position.x).not.toBe(snapshot.position[0])
    expect(item.controls.target.x).not.toBe(snapshot.target[0])
    item.controller.unload()
    expect(item.controller.snapshotCamera(true)).toBeUndefined()
  } finally {
    item.dispose()
  }
})

it('forwards seek/reset jumps from the real playback while retaining continuous action history', async () => {
  const item = await loadedStage(),
    tweens = vi.spyOn(gsap, 'to'),
    action = item.product.presentation.actions.find((value) => value.kind === 'progress')!
  try {
    item.changed.mockClear()
    item.controller.motionCommand({ revision: 1, operation: 'seek', id: action.id, value: 0.4 })
    expect(item.adapter.pose[action.id]).toBe(0.4)
    expect(item.changed.mock.calls).toEqual([['pose-jump']])
    item.controller.motionCommand({ revision: 2, operation: 'play', id: action.id, value: 1 })
    const tween = tweens.mock.results.at(-1)!.value as gsap.core.Tween
    item.changed.mockClear()
    tween.progress(0.5)
    tween.progress(1)
    expect(item.changed.mock.calls.length).toBeGreaterThan(1)
    expect(item.changed.mock.calls.every(([kind]) => kind === 'pose')).toBe(true)
    item.controller.resetMotion()
    expect(item.adapter.pose[action.id]).toBe(0)
    expect(item.changed.mock.calls.at(-1)).toEqual(['pose-jump'])
    item.changed.mockClear()
    item.controller.sync(item.product.presentation.finishes[0]!.id, true, {}, true)
    expect(item.changed.mock.calls.at(-1)).toEqual(['pose-jump'])
  } finally {
    item.dispose()
  }
})

it('distinguishes smooth view transitions from camera restores and reduced-motion jumps', async () => {
  const item = await loadedStage(),
    tweens = vi.spyOn(gsap, 'to'),
    view = item.product.presentation.views[0]!
  try {
    item.changed.mockClear()
    item.controller.command({ revision: 1, kind: 'view', id: view.id })
    const tween = tweens.mock.results.at(-1)!.value as gsap.core.Tween
    tween.progress(0.5)
    expect(item.changed.mock.calls).toContainEqual(['camera'])
    expect(item.changed.mock.calls).not.toContainEqual(['camera-cut'])
    item.changed.mockClear()
    item.controller.restoreCamera({ position: [4, 3, 5], target: [0, 0.5, 0] })
    item.camera.position.toArray().forEach((value, index) => {
      expect(value).toBeCloseTo([4, 3, 5][index]!, 12)
    })
    expect(item.changed.mock.calls.at(-1)).toEqual(['camera-cut'])
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    item.changed.mockClear()
    item.controller.command({ revision: 2, kind: 'view', id: view.id })
    expect(item.changed.mock.calls.at(-1)).toEqual(['camera-cut'])
    item.changed.mockClear()
    const action = item.product.presentation.actions.find((value) => value.kind === 'progress')!
    item.controller.motionCommand({ revision: 3, operation: 'play', id: action.id, value: 1 })
    expect(item.adapter.pose[action.id]).toBe(1)
    expect(item.changed.mock.calls).toEqual([['pose-jump']])
  } finally {
    item.dispose()
  }
})

it('clears residual orbit damping before the next restored or loaded camera pose', async () => {
  const item = await loadedStage()
  try {
    item.controls.rotateLeft(0.75)
    item.controller.restoreCamera({ position: [4, 3, 5], target: [0, 0.5, 0] })
    item.controller.beforeRender()
    expect(item.camera.position.distanceTo(new Vector3(4, 3, 5))).toBeLessThan(1e-10)
    item.controls.rotateLeft(0.4)
    vi.mocked(loadAdapter).mockResolvedValueOnce(createSampleAdapter(item.product))
    await item.controller.load(item.product, vi.fn())
    item.controller.enableInteraction()
    item.controller.beforeRender()
    const expected = new Vector3(...item.product.presentation.camera.position)
    expect(item.camera.position.distanceTo(expected)).toBeLessThan(1e-10)
  } finally {
    item.dispose()
  }
})

it.each([true, false])(
  'frames a moving car while preserving the visitor orbit and relative zoom (immersive=%s)',
  async (immersive) => {
    const item = await loadedStage(immersive)
    const product = parseProduct(
      JSON.parse(
        readFileSync('server/src/main/resources/presentations/reventon-workbench-v1.json', 'utf8'),
      ),
    )
    const { camera, views } = product.presentation
    const wide = views.find((v) => v.id === 'car-structure')!
    const seek = (value: number) =>
      item.controller.motionCommand({ revision: 1, operation: 'seek', id: 'explore-parts', value })
    try {
      vi.mocked(loadAdapter).mockResolvedValueOnce(createSampleAdapter(item.product))
      await item.controller.load(product, vi.fn())
      item.controller.enableInteraction()
      item.changed.mockClear()
      seek(0.6)
      seek(1)
      const end = immersive ? wide : camera
      expect(item.camera.position.distanceTo(new Vector3(...end.position))).toBeLessThan(1e-10)
      expect(item.controls.target.distanceTo(new Vector3(...end.target))).toBeLessThan(1e-10)
      expect(item.changed.mock.calls.some(([kind]) => kind === 'camera-cut')).toBe(immersive)
      seek(0)
      expect(item.camera.position.distanceTo(new Vector3(...camera.position))).toBeLessThan(1e-10)
      seek(0.5)
      item.controller.command({ revision: 2, kind: 'orbit', axis: 'horizontal', direction: 1 })
      item.controller.command({ revision: 3, kind: 'zoom', direction: 1 })
      const manual = item.camera.position.clone().sub(item.controls.target)
      seek(1)
      const final = item.camera.position.clone().sub(item.controls.target)
      const radius = new Vector3(...end.position).distanceTo(new Vector3(...end.target))
      expect(final.length()).toBeCloseTo(radius * 0.82, 8)
      expect(final.normalize().distanceTo(manual.normalize())).toBeLessThan(1e-10)
      vi.stubGlobal('matchMedia', () => ({ matches: true }))
      item.controller.command({ revision: 3, kind: 'view', id: 'car-cabin' })
      const cabin = item.camera.position.clone()
      item.controller.command({ revision: 4, kind: 'view', id: 'perspective' })
      expect(item.camera.position.distanceTo(new Vector3(...end.position))).toBeLessThan(1e-10)
      item.controller.command({ revision: 5, kind: 'view', id: 'car-cabin' })
      seek(0)
      expect(item.camera.position.equals(cabin)).toBe(true)
    } finally {
      item.dispose()
    }
  },
)

it('keeps an unfinished car overview through paint and separation but yields to a drag', async () => {
  const item = await loadedStage(true)
  const tweens = vi.spyOn(gsap, 'to')
  const product = parseProduct(
    JSON.parse(
      readFileSync('server/src/main/resources/presentations/reventon-workbench-v1.json', 'utf8'),
    ),
  )
  const wide = product.presentation.views.find((view) => view.id === 'car-structure')!
  const startReturn = () => {
    item.controller.restoreCamera({ position: [2.6, 1, 0.8], target: [0, 0.5, -0.5] })
    item.controller.command({ revision: 1, kind: 'view', id: 'perspective' })
    const tween = tweens.mock.results.at(-1)!.value as gsap.core.Tween
    tween.progress(0.2)
    return tween
  }
  try {
    vi.mocked(loadAdapter).mockResolvedValueOnce(createSampleAdapter(item.product))
    await item.controller.load(product, vi.fn())
    item.controller.enableInteraction()
    const tween = startReturn()
    item.controller.sync(product.presentation.finishes[0]!.id, false, {})
    item.controller.motionCommand({ revision: 2, operation: 'seek', id: 'open-doors', value: 1 })
    item.controller.motionCommand({ revision: 3, operation: 'seek', id: 'explore-parts', value: 1 })
    expect(tween.progress()).toBeCloseTo(0.2)
    tween.progress(1)
    expect(item.camera.position.distanceTo(new Vector3(...wide.position))).toBeLessThan(1e-10)
    expect(item.controls.target.distanceTo(new Vector3(...wide.target))).toBeLessThan(1e-10)

    const interrupted = startReturn()
    const held = item.camera.position.clone()
    hold(item.canvas)
    item.controller.motionCommand({ revision: 4, operation: 'seek', id: 'explore-parts', value: 0 })
    expect(interrupted.progress()).toBeCloseTo(0.2)
    expect(item.camera.position.distanceTo(held)).toBeLessThan(1e-10)
  } finally {
    item.dispose()
  }
})

it('does not emit late scene changes or load new resources after disposal', async () => {
  const item = await loadedStage()
  item.dispose()
  item.changed.mockClear()
  const loads = vi.mocked(loadAdapter).mock.calls.length
  item.controller.restoreCamera({ position: [5, 3, 2], target: [0, 0, 0] })
  item.controller.resetMotion()
  item.controller.setActive(true)
  item.controller.enableInteraction()
  await item.controller.load(item.product, vi.fn())
  expect(item.changed).not.toHaveBeenCalled()
  expect(vi.mocked(loadAdapter).mock.calls).toHaveLength(loads)
})

it('routes local paint intent through the adapter and invalidates material history without moving camera', async () => {
  const item = await loadedStage()
  try {
    const camera = item.camera.position.clone()
    const setPaint = vi.fn(() => true)
    item.adapter.setPaintStudy = setPaint
    item.adapter.root.userData.carPaintChoices = true
    expect(item.controller.hasCarPaintStudies()).toBe(true)
    item.changed.mockClear()
    item.controller.sync('@car-paint/silver', false, {})
    expect(setPaint).toHaveBeenCalledWith('silver')
    expect(item.changed.mock.calls).toContainEqual(['materials'])
    expect(item.camera.position).toEqual(camera)
    item.controller.sync('@car-paint/unknown', false, {})
    expect(setPaint).toHaveBeenCalledTimes(1)
  } finally {
    item.dispose()
  }
})

it('configures damping & auto-rotate, settles without infinite dirty events, and retains auto-rotate through drag and exits on view/focus', async () => {
  const item = await loadedStage()
  try {
    expect(item.controls.enableDamping).toBe(true)
    expect(item.controls.dampingFactor).toBe(0.08)
    expect(item.controls.autoRotate).toBe(false)
    expect(item.controls.autoRotateSpeed).toBe(0.65)

    // At rest with autoRotate off, beforeRender settles without emitting dirty('camera').
    const beforeAdapterRender = vi.fn()
    item.adapter.beforeRender = beforeAdapterRender
    item.controller.restoreCamera({ position: [3, 2, 5], target: [0, 0.5, 0] })
    item.changed.mockClear()
    item.controller.beforeRender()
    expect(item.changed).not.toHaveBeenCalled()
    expect(beforeAdapterRender).toHaveBeenCalledTimes(1)

    // Enabling auto-rotate runs controls.update() and emits dirty('camera') before adapter.beforeRender().
    const order: string[] = []
    const origUpdate = item.controls.update.bind(item.controls)
    vi.spyOn(item.controls, 'update').mockImplementation(() => {
      order.push('controls')
      return origUpdate()
    })
    beforeAdapterRender.mockImplementation(() => order.push('adapter'))
    item.controller.setAutoRotate(true)
    expect(item.controls.autoRotate).toBe(true)
    item.changed.mockClear()
    item.controller.beforeRender()
    expect(item.changed).toHaveBeenCalledWith('camera')
    expect(order).toEqual(['controls', 'adapter'])

    // OrbitControls suspends its turntable while the pointer owns rotation.
    item.controls.dispatchEvent({ type: 'start' })
    expect(item.controls.autoRotate).toBe(true)
    item.controls.dispatchEvent({ type: 'end' })

    // View and focus commands also turn off auto-rotate.
    item.controller.setAutoRotate(true)
    item.controller.command({
      revision: 1,
      kind: 'view',
      id: item.product.presentation.views[0]!.id,
    })
    expect(item.controls.autoRotate).toBe(false)

    item.controller.setAutoRotate(true)
    item.controller.command({
      revision: 2,
      kind: 'focus',
      id: item.product.presentation.hotspots[0]!.id,
    })
    expect(item.controls.autoRotate).toBe(false)
  } finally {
    item.dispose()
  }
})

it('orbits around the target on opposite views instead of passing through the origin', async () => {
  const item = await loadedStage()
  const tweens = vi.spyOn(gsap, 'to')
  try {
    const view = item.product.presentation.views[0]!
    const target = new Vector3(...view.target)
    const opposite: [number, number, number] = [
      view.target[0] * 2 - view.position[0],
      view.position[1],
      view.target[2] * 2 - view.position[2],
    ]
    item.controller.restoreCamera({ position: opposite, target: view.target })
    const startRadius = item.camera.position.distanceTo(target)
    item.controller.command({ revision: 1, kind: 'view', id: view.id })
    const tween = tweens.mock.results.at(-1)!.value as gsap.core.Tween
    tween.progress(0.5)
    expect(item.camera.position.distanceTo(target)).toBeCloseTo(startRadius, 2)
  } finally {
    item.dispose()
  }
})

it('routes click and hover picking through adapter.pickHotspot when available', async () => {
  const item = await loadedStage()
  try {
    const hotspot = item.product.presentation.hotspots[0]!
    const pickHotspot = vi.fn<NonNullable<SceneAdapter['pickHotspot']>>(() => hotspot)
    item.adapter.pickHotspot = pickHotspot
    vi.spyOn(item.canvas, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 200,
      height: 200,
      right: 200,
      bottom: 200,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    })
    item.canvas.dispatchEvent(
      new PointerEvent('pointermove', {
        pointerType: 'mouse',
        buttons: 0,
        clientX: 100,
        clientY: 100,
      }),
    )
    expect(pickHotspot).toHaveBeenCalledTimes(1)
    expect(pickHotspot.mock.calls[0]![0]).toBeInstanceOf(Raycaster)
    expect(item.canvas.style.cursor).toBe('pointer')

    item.canvas.dispatchEvent(
      new PointerEvent('pointerdown', { button: 0, clientX: 100, clientY: 100 }),
    )
    item.canvas.dispatchEvent(
      new PointerEvent('pointerup', { button: 0, clientX: 100, clientY: 100 }),
    )
    expect(pickHotspot).toHaveBeenCalledTimes(2)
  } finally {
    item.dispose()
  }
})

it('serializes strokes on a shared type guide, feeds once on release and forgets pending input on reset', async () => {
  const item = await loadedStage()
  const tweens = vi.spyOn(gsap, 'to')
  const last = () => tweens.mock.results.at(-1)!.value as gsap.core.Tween
  const first = '__strike_idx_7',
    next = '__strike_idx_23'
  const release = vi.fn(() => ({ channel: '__strike_columns', to: 1 }))
  item.adapter.escapement = release
  item.adapter.pose.__strike_columns = 0
  try {
    item.controller.strikeKey(first)
    const strike = last()
    strike.totalProgress(0.48)
    item.controller.strikeKey(next)
    expect(last()).toBe(strike)
    expect(item.adapter.pose[first]).toBeGreaterThan(0.9)
    expect(item.adapter.pose[next] ?? 0).toBe(0)
    strike.totalProgress(1)
    expect(release).toHaveBeenCalledExactlyOnceWith(item.adapter.pose, first)
    expect(item.adapter.pose[first]).toBe(0)
    last().totalProgress(0.5)
    expect(item.adapter.pose[next]).toBe(1)
    item.controller.strikeKey(first)
    item.controller.resetMotion()
    expect(item.adapter.pose.__strike_columns).toBe(0)
    expect(item.adapter.pose[next]).toBe(0)
    gsap.globalTimeline.time(gsap.globalTimeline.time() + 2, false)
    expect(release).toHaveBeenCalledTimes(1)
    expect(item.adapter.pose[first]).toBe(0)
    item.controller.strikeKey(next)
    last().totalProgress(0.48)
    item.controller.strikeKey(first)
    item.controller.setActive(false)
    item.controller.setActive(true)
    expect(item.adapter.pose[next]).toBe(0)
    expect(item.adapter.pose[first]).toBe(0)
    expect(release).toHaveBeenCalledTimes(1)
  } finally {
    item.dispose()
  }
})

it('releases active keystrokes while help is open and accepts new input after return', async () => {
  const item = await loadedStage()
  const tweens = vi.spyOn(gsap, 'to')
  try {
    for (const id of ['__strike_idx_0', '__strike_idx_1']) {
      item.controller.strikeKey(id)
      const tween = tweens.mock.results.at(-1)!.value as gsap.core.Tween
      tween.progress(0.6)
      expect(item.adapter.pose[id]).toBeGreaterThan(0)
    }
    item.controller.setActive(false)
    expect(item.adapter.pose.__strike_idx_0).toBe(0)
    expect(item.adapter.pose.__strike_idx_1).toBe(0)
    item.controller.setActive(true)
    item.controller.strikeKey('__strike_idx_1')
    const next = tweens.mock.results.at(-1)!.value as gsap.core.Tween
    next.progress(0.5)
    expect(item.adapter.pose.__strike_idx_1).toBeGreaterThan(0)
    next.totalProgress(1)
    expect(item.adapter.pose.__strike_idx_1).toBe(0)
  } finally {
    item.dispose()
  }
})

it('drives independent key strike tweens, zeros on completion/reset, and forwards showcase mood', async () => {
  const item = await loadedStage()
  const tweens = vi.spyOn(gsap, 'to')
  try {
    expect(item.controller.hasKeyboardStrike()).toBe(false)
    item.adapter.hasKeyboardStrike = true
    expect(item.controller.hasKeyboardStrike()).toBe(true)

    const setShowcaseMood = vi.fn()
    item.adapter.setShowcaseMood = setShowcaseMood
    const changed = vi.fn(),
      report = vi.fn()
    item.controller.setShowcaseMood({ mood: 'dark', changed, report })
    expect(setShowcaseMood).toHaveBeenCalledWith({ mood: 'dark', changed, report })

    item.changed.mockClear()
    item.controller.strikeKey('__strike_idx_0')
    const tween = tweens.mock.results.at(-1)!.value as gsap.core.Tween
    tween.progress(0.5)
    expect(item.adapter.pose.__strike_idx_0).toBeGreaterThan(0)
    expect(item.changed.mock.calls).toContainEqual(['pose'])

    tween.totalProgress(1)
    expect(item.adapter.pose.__strike_idx_0).toBe(0)

    item.controller.strikeKey('__strike_idx_1')
    const second = tweens.mock.results.at(-1)!.value as gsap.core.Tween
    second.progress(0.5)
    expect(item.adapter.pose.__strike_idx_1).toBeGreaterThan(0)
    item.controller.resetMotion()
    expect(item.adapter.pose.__strike_idx_1).toBe(0)

    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    const countBefore = tweens.mock.calls.length
    item.controller.strikeKey('__strike_idx_2')
    expect(tweens.mock.calls.length).toBe(countBefore)
  } finally {
    item.dispose()
  }
})
