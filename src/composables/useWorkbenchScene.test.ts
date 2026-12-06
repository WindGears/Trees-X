// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick, reactive, ref, shallowRef, type App } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { PerspectiveCamera, Scene, Texture } from 'three'
import { useWorkbenchScene, type WorkbenchSceneProps } from './useWorkbenchScene'
import { useWorkbenchStore } from '@/stores/workbench'
import { parseProduct } from '@/lib/workbench/api'
import type { WorkbenchProduct } from '@/lib/workbench/types'
import type { LoadPhase } from '@/lib/workbench/assetBundle'
import type { OwnedEnvironment } from '@/lib/workbench/rendering/environment'
import type {
  HybridCoordinatorOptions,
  RefinementStatus,
} from '@/lib/workbench/rendering/refinementTypes'
import {
  afterPreparation,
  retirePreparedRenderer,
  waitForPreparations,
  withPreparationLease,
} from '@/lib/workbench/rendering/preparationLease'

type Listener = () => void
function hook() {
  const listeners = new Set<Listener>()
  return {
    listeners,
    on(callback: Listener) {
      listeners.add(callback)
      return { off: vi.fn(() => listeners.delete(callback)) }
    },
    trigger() {
      for (const callback of [...listeners]) callback()
    },
  }
}
function deferred() {
  let resolve!: () => void, reject!: (cause: Error) => void
  const promise = new Promise<void>((yes, no) => {
    resolve = yes
    reject = no
  })
  return { promise, resolve, reject }
}
function controller() {
  return {
    load: vi
      .fn<(product: WorkbenchProduct, phase: (value: LoadPhase) => void) => Promise<object>>()
      .mockResolvedValue({}),
    unload: vi.fn(),
    cancelLoading: vi.fn(),
    dispose: vi.fn(),
    sync: vi.fn(),
    enableInteraction: vi.fn(),
    setActive: vi.fn(),
    setAutoRotate: vi.fn(),
    beforeRender: vi.fn(),
    command: vi.fn(),
    pauseObservation: vi.fn(),
    motionCommand: vi.fn(),
    resetMotion: vi.fn(),
    pulse: vi.fn(),
    project: vi.fn(),
    restoreCamera: vi.fn(),
    restoreSelection: vi.fn(),
    snapshotCamera: vi.fn(),
  }
}
function coordinator(options: HybridCoordinatorOptions) {
  const status: RefinementStatus = {
    phase: 'raster',
    slug: null,
    revision: 0,
    generation: 0,
    samples: null,
    target: 128,
    realtime: false,
    error: null,
  }
  let firstRasterMs: number | null = null
  return {
    options,
    render: vi.fn((notify: Listener) => {
      options.beforeRaster()
      firstRasterMs = 1
      notify()
    }),
    invalidate: vi.fn(() => options.invalidate()),
    unload: vi.fn(),
    dispose: vi.fn(),
    ready: vi.fn((slug: string, revision: number) => {
      Object.assign(status, { slug, revision, phase: 'waiting' })
      options.report({ ...status })
    }),
    setActive: vi.fn(),
    setInteracting: vi.fn(),
    refine: vi.fn(),
    setRealtime: vi.fn(),
    retry: vi.fn(),
    snapshot: vi.fn(() => ({ ...status, firstRasterMs })),
  }
}
function environment() {
  const texture = new Texture()
  return { texture, dispose: vi.fn(() => texture.dispose()) }
}
function runtime() {
  const scene = shallowRef(new Scene()),
    camera = shallowRef(new PerspectiveCamera()),
    render = hook(),
    ready = hook(),
    isActive = ref(true)
  const renderer = {
    isWebGPURenderer: true,
    isWebGLRenderer: false,
    initialized: true,
    backend: {
      isWebGPUBackend: true,
      device: {
        queue: { onSubmittedWorkDone: vi.fn<() => Promise<void>>().mockResolvedValue(undefined) },
      },
    },
    toneMappingExposure: 1,
    domElement: document.createElement('canvas'),
    init: vi.fn(async () => {}),
    compileAsync: vi.fn(async () => {}),
    render: vi.fn(),
    dispose: vi.fn(),
  }
  let draw: (notify: Listener) => void = (notify) => notify()
  const context = {
    renderer: {
      instance: renderer,
      isInitialized: ref(true),
      onRender: render.on,
      onReady: ready.on,
      replaceRenderFunction: vi.fn((callback: (notify: Listener) => void) => {
        draw = callback
      }),
    },
  }
  return {
    scene,
    camera,
    renderer,
    context,
    render,
    ready,
    sizes: { width: ref(1440), height: ref(1000) },
    invalidate: vi.fn(),
    loop: {
      isActive,
      start: vi.fn(() => {
        isActive.value = true
      }),
      stop: vi.fn(() => {
        isActive.value = false
      }),
      onBeforeRender: vi.fn(),
    },
    present: () => draw(render.trigger),
    draw: (notify: Listener) => draw(notify),
  }
}
const mocks = vi.hoisted(() => ({
  runtime: undefined as ReturnType<typeof runtime> | undefined,
  controllers: [] as ReturnType<typeof controller>[],
  coordinators: [] as ReturnType<typeof coordinator>[],
  environments: [] as ReturnType<typeof environment>[],
  createEnvironment: vi.fn<(renderer: unknown, signal: AbortSignal) => Promise<OwnedEnvironment>>(),
  registerCapture: vi.fn<() => Listener>(),
  unregisterCapture: vi.fn(),
}))
vi.mock('@tresjs/core', () => ({
  useTres: () => mocks.runtime,
  useTresContext: () => mocks.runtime!.context,
  useLoop: () => mocks.runtime!.loop,
}))
vi.mock('@/lib/workbench/controller', () => ({
  createStageController: () => {
    const value = controller()
    mocks.controllers.push(value)
    return value
  },
}))
vi.mock('@/lib/workbench/rendering/environment', () => ({
  createBaseEnvironment: (renderer: unknown, signal: AbortSignal) =>
    mocks.createEnvironment(renderer, signal),
}))
vi.mock('@/lib/workbench/rendering/coordinator', () => ({
  createHybridCoordinator: (options: HybridCoordinatorOptions) => {
    const value = coordinator(options)
    mocks.coordinators.push(value)
    return value
  },
}))
vi.mock('@/lib/workbench/cameraCapture', () => ({
  useCameraCaptureSession: () => ({ register: mocks.registerCapture }),
}))
vi.mock('@/lib/workbench/motionSession', () => ({
  useMotionSession: () => ({ report: vi.fn(), snapshot: () => ({}) }),
}))
vi.mock('@/lib/workbench/viewportFraming', () => ({
  createViewportFraming: () => ({ update: vi.fn(), finish: vi.fn(), dispose: vi.fn() }),
}))

const samples: unknown[] = JSON.parse(
  readFileSync('server/src/main/resources/samples/products.json', 'utf8'),
)
let app: App | undefined
let mountedScene: ReturnType<typeof useWorkbenchScene> | undefined
function mount() {
  const props = reactive<WorkbenchSceneProps>({ active: true, place: vi.fn(), commit: vi.fn() })
  app = createApp(
    defineComponent({
      setup() {
        mountedScene = useWorkbenchScene(props, vi.fn(), vi.fn())
        return () => h('div')
      },
    }),
  )
  app.mount(document.createElement('div'))
  return props
}
async function awaitFrame() {
  await vi.waitFor(() => expect(mocks.runtime!.renderer.compileAsync).toHaveBeenCalled())
  // Loading and compile success alone must not open interaction.
  expect(useWorkbenchStore().available).toBe(false)
  mocks.runtime!.present()
  await nextTick()
  expect(useWorkbenchStore().available).toBe(true)
}
async function awaitFirstSubmission() {
  await vi.waitFor(() => expect(mocks.runtime!.renderer.compileAsync).toHaveBeenCalled())
  await vi.waitFor(() => expect(mocks.runtime!.loop.isActive.value).toBe(true))
  expect(useWorkbenchStore().available).toBe(false)
}
beforeEach(() => {
  setActivePinia(createPinia())
  mocks.runtime = runtime()
  mountedScene = undefined
  mocks.controllers = []
  mocks.coordinators = []
  mocks.environments = []
  mocks.createEnvironment.mockReset().mockImplementation(async () => {
    const value = environment()
    mocks.environments.push(value)
    return value
  })
  mocks.unregisterCapture.mockReset()
  mocks.registerCapture.mockReset().mockReturnValue(mocks.unregisterCapture)
  useWorkbenchStore().preview(parseProduct(samples[0]))
})
afterEach(() => {
  app?.unmount()
  app = undefined
  useWorkbenchStore().dispose()
  vi.restoreAllMocks()
})

describe('shared workbench scene setup and recovery', () => {
  it('opens GPU interaction only after its first captured prefix and ignores repeated submitted-frame notifications', async () => {
    const host = mocks.runtime!,
      store = useWorkbenchStore(),
      fence = deferred(),
      queue = host.renderer.backend.device.queue.onSubmittedWorkDone,
      ready = vi.spyOn(store, 'ready')
    queue.mockReturnValueOnce(fence.promise)
    mount()
    await vi.waitFor(() => expect(host.renderer.compileAsync).toHaveBeenCalledOnce())
    await vi.waitFor(() => expect(host.loop.isActive.value).toBe(true))
    const controller = mocks.controllers[0]!,
      hybrid = mocks.coordinators[0]!
    host.present()
    expect(queue).toHaveBeenCalledOnce()
    expect(store.status).toBe('loading')
    expect(store.loadPhase).toBe('first-frame')
    expect(store.available).toBe(false)
    expect(controller.enableInteraction).not.toHaveBeenCalled()
    expect(hybrid.ready).not.toHaveBeenCalled()
    expect(host.loop.isActive.value).toBe(false)
    expect(controller.setActive).toHaveBeenLastCalledWith(false)
    const invalidations = host.invalidate.mock.calls.length
    hybrid.options.invalidate()
    expect(host.invalidate).toHaveBeenCalledTimes(invalidations)
    host.render.trigger()
    host.render.trigger()
    expect(queue).toHaveBeenCalledOnce()
    expect(ready).not.toHaveBeenCalled()
    fence.resolve()
    await vi.waitFor(() => expect(store.available).toBe(true))
    expect(host.loop.isActive.value).toBe(false)
    hybrid.options.invalidate()
    expect(host.loop.isActive.value).toBe(true)
    expect(controller.enableInteraction).toHaveBeenCalledOnce()
    expect(hybrid.ready).toHaveBeenCalledExactlyOnceWith(store.slug, store.revision)
    expect(ready).toHaveBeenCalledOnce()
    host.render.trigger()
    expect(queue).toHaveBeenCalledOnce()
  })

  it('does not resume drawing from visibility or invalidation while the first GPU prefix is pending', async () => {
    const host = mocks.runtime!,
      store = useWorkbenchStore(),
      fence = deferred()
    host.renderer.backend.device.queue.onSubmittedWorkDone.mockReturnValueOnce(fence.promise)
    const props = mount()
    await awaitFirstSubmission()
    host.present()
    const starts = host.loop.start.mock.calls.length,
      hybrid = mocks.coordinators[0]!
    props.active = false
    await nextTick()
    props.active = true
    await nextTick()
    hybrid.options.invalidate()
    host.ready.trigger()
    expect(host.loop.start).toHaveBeenCalledTimes(starts)
    expect(host.loop.isActive.value).toBe(false)
    expect(store.available).toBe(false)
    props.active = false
    await nextTick()
    fence.resolve()
    await vi.waitFor(() => expect(store.available).toBe(true))
    expect(host.loop.isActive.value).toBe(false)
    expect(mocks.controllers[0]!.setActive).toHaveBeenLastCalledWith(false)
    props.active = true
    await nextTick()
    expect(host.loop.isActive.value).toBe(true)
    expect(mocks.controllers[0]!.enableInteraction).toHaveBeenCalledOnce()
  })

  it.each(['resolve', 'reject'] as const)(
    'keeps the submitted GPU owner leased during A→B→C until its prefix %s, without old readiness clearing the new preparation',
    async (outcome) => {
      const host = mocks.runtime!,
        store = useWorkbenchStore(),
        first = deferred(),
        latestCompile = deferred(),
        ready = vi.spyOn(store, 'ready'),
        failed = vi.spyOn(store, 'failed')
      host.renderer.backend.device.queue.onSubmittedWorkDone.mockReturnValueOnce(first.promise)
      const props = mount()
      await awaitFirstSubmission()
      host.present()
      const controller = mocks.controllers[0]!,
        unloads = controller.unload.mock.calls.length,
        cleanup = vi.fn()
      afterPreparation(host.renderer, cleanup)
      let drained = false
      const draining = waitForPreparations(host.renderer).then(() => (drained = true))
      host.renderer.compileAsync.mockReturnValueOnce(latestCompile.promise)
      store.preview(parseProduct(samples[1]))
      await nextTick()
      const latest = parseProduct(samples[2])
      store.preview(latest)
      await nextTick()
      expect(controller.load).toHaveBeenCalledOnce()
      expect(controller.unload).toHaveBeenCalledTimes(unloads)
      expect(cleanup).not.toHaveBeenCalled()
      expect(drained).toBe(false)
      if (outcome === 'resolve') first.resolve()
      else first.reject(new Error('retired GPU prefix rejected'))
      await draining
      await vi.waitFor(() => expect(host.renderer.compileAsync).toHaveBeenCalledTimes(2))
      expect(cleanup).toHaveBeenCalledOnce()
      expect(controller.load).toHaveBeenCalledTimes(2)
      expect(controller.load.mock.calls[1]?.[0]).toEqual(latest)
      expect(controller.unload).toHaveBeenCalledTimes(unloads + 1)
      expect(ready).not.toHaveBeenCalled()
      expect(failed).not.toHaveBeenCalled()
      expect(controller.enableInteraction).not.toHaveBeenCalled()
      props.active = false
      await nextTick()
      props.active = true
      await nextTick()
      expect(host.loop.isActive.value).toBe(false)
      latestCompile.resolve()
      await vi.waitFor(() => expect(host.loop.isActive.value).toBe(true))
      expect(store.available).toBe(false)
      host.present()
      await vi.waitFor(() => expect(store.available).toBe(true))
      expect(ready).toHaveBeenCalledExactlyOnceWith(latest.slug, store.revision)
      expect(failed).not.toHaveBeenCalled()
      expect(controller.enableInteraction).toHaveBeenCalledOnce()
    },
  )

  it.each(['resolve', 'reject'] as const)(
    'retains source, coordinator and renderer after unmount until the submitted prefix %s',
    async (outcome) => {
      const host = mocks.runtime!,
        store = useWorkbenchStore(),
        fence = deferred(),
        ready = vi.spyOn(store, 'ready'),
        failed = vi.spyOn(store, 'failed')
      host.renderer.backend.device.queue.onSubmittedWorkDone.mockReturnValueOnce(fence.promise)
      mount()
      await awaitFirstSubmission()
      host.present()
      const controller = mocks.controllers[0]!,
        hybrid = mocks.coordinators[0]!,
        env = mocks.environments[0]!
      app!.unmount()
      app = undefined
      retirePreparedRenderer(host.renderer, host.renderer.dispose)
      expect(controller.dispose).not.toHaveBeenCalled()
      expect(hybrid.dispose).not.toHaveBeenCalled()
      expect(env.dispose).not.toHaveBeenCalled()
      expect(host.renderer.dispose).not.toHaveBeenCalled()
      expect(host.loop.isActive.value).toBe(false)
      if (outcome === 'resolve') fence.resolve()
      else fence.reject(new Error('retired device lost'))
      await vi.waitFor(() => expect(host.renderer.dispose).toHaveBeenCalledOnce())
      expect(controller.dispose).toHaveBeenCalledOnce()
      expect(hybrid.dispose).toHaveBeenCalledOnce()
      expect(env.dispose).toHaveBeenCalledOnce()
      expect(ready).not.toHaveBeenCalled()
      expect(failed).not.toHaveBeenCalled()
      expect(host.loop.isActive.value).toBe(false)
    },
  )

  it('keeps a queue rejection stopped and retryable on the same GPU host', async () => {
    const host = mocks.runtime!,
      store = useWorkbenchStore(),
      fence = deferred(),
      ready = vi.spyOn(store, 'ready')
    host.renderer.backend.device.queue.onSubmittedWorkDone.mockReturnValueOnce(fence.promise)
    const props = mount()
    await awaitFirstSubmission()
    host.present()
    fence.reject(new Error('first GPU prefix failed'))
    await vi.waitFor(() => expect(store.status).toBe('error'))
    expect(store.error).toBe('first GPU prefix failed')
    expect(host.loop.isActive.value).toBe(false)
    expect(mocks.controllers[0]!.enableInteraction).not.toHaveBeenCalled()
    expect(ready).not.toHaveBeenCalled()
    const starts = host.loop.start.mock.calls.length
    props.active = false
    await nextTick()
    props.active = true
    await nextTick()
    mocks.coordinators[0]!.options.invalidate()
    expect(host.loop.start).toHaveBeenCalledTimes(starts)
    await store.retry()
    await vi.waitFor(() => expect(host.renderer.compileAsync).toHaveBeenCalledTimes(2))
    await vi.waitFor(() => expect(host.loop.isActive.value).toBe(true))
    host.present()
    await vi.waitFor(() => expect(store.available).toBe(true))
    expect(ready).toHaveBeenCalledOnce()
    expect(mocks.controllers).toHaveLength(1)
    expect(mocks.coordinators).toHaveLength(1)
    expect(host.renderer.dispose).not.toHaveBeenCalled()
    expect(mocks.controllers[0]!.enableInteraction).toHaveBeenCalledOnce()
  })

  it('does not overwrite a later renderer error when the submitted GPU prefix completes', async () => {
    const host = mocks.runtime!,
      store = useWorkbenchStore(),
      fence = deferred(),
      ready = vi.spyOn(store, 'ready')
    host.renderer.backend.device.queue.onSubmittedWorkDone.mockReturnValueOnce(fence.promise)
    mount()
    await awaitFirstSubmission()
    host.present()
    store.failed(store.slug, store.revision, 'late GPU validation error')
    fence.resolve()
    await waitForPreparations(host.renderer)
    await nextTick()
    expect(store.status).toBe('error')
    expect(store.error).toBe('late GPU validation error')
    expect(ready).not.toHaveBeenCalled()
    expect(host.loop.isActive.value).toBe(false)
  })

  it('preserves immediate submitted-frame readiness on WebGL without a GPU queue', async () => {
    const host = mocks.runtime!,
      store = useWorkbenchStore()
    host.renderer.isWebGPURenderer = false
    host.renderer.isWebGLRenderer = true
    const queue = host.renderer.backend.device.queue.onSubmittedWorkDone
    mount()
    await vi.waitFor(() => expect(host.renderer.compileAsync).toHaveBeenCalledOnce())
    await vi.waitFor(() => expect(host.loop.isActive.value).toBe(true))
    expect(store.available).toBe(false)
    host.present()
    expect(store.available).toBe(true)
    expect(queue).not.toHaveBeenCalled()
    expect(mocks.controllers[0]!.enableInteraction).toHaveBeenCalledOnce()
  })

  it.each(['switch', 'unmount'] as const)(
    'keeps current source owners alive until a native probe tick settles during %s',
    async (operation) => {
      const host = mocks.runtime!,
        store = useWorkbenchStore()
      mount()
      await awaitFrame()
      const controller = mocks.controllers[0]!,
        hybrid = mocks.coordinators[0]!,
        env = mocks.environments[0]!,
        unloads = controller.unload.mock.calls.length
      let finish!: () => void
      const tick = withPreparationLease(
        host.renderer,
        () => new Promise<void>((resolve) => (finish = resolve)),
      )
      if (operation === 'switch') {
        store.preview(parseProduct(samples[1]))
        await nextTick()
        await Promise.resolve()
        expect(controller.load).toHaveBeenCalledOnce()
        expect(controller.unload).toHaveBeenCalledTimes(unloads)
        expect(controller.cancelLoading).toHaveBeenCalled()
      } else {
        app!.unmount()
        app = undefined
        retirePreparedRenderer(host.renderer, host.renderer.dispose)
        expect(controller.dispose).not.toHaveBeenCalled()
        expect(hybrid.dispose).not.toHaveBeenCalled()
        expect(env.dispose).not.toHaveBeenCalled()
        expect(host.renderer.dispose).not.toHaveBeenCalled()
      }
      finish()
      await tick
      if (operation === 'switch') {
        await vi.waitFor(() => expect(controller.load).toHaveBeenCalledTimes(2))
        expect(controller.unload).toHaveBeenCalledTimes(unloads + 1)
      } else {
        expect(controller.dispose).toHaveBeenCalledOnce()
        expect(hybrid.dispose).toHaveBeenCalledOnce()
        expect(env.dispose).toHaveBeenCalledOnce()
        expect(host.renderer.dispose).toHaveBeenCalledOnce()
      }
    },
  )
  it.each(['resolve', 'reject'] as const)(
    'serializes A→B→C while an old native compile settles by %s and freezes lighting until handoff',
    async (outcome) => {
      const store = useWorkbenchStore(),
        host = mocks.runtime!
      const original = parseProduct(
        JSON.parse(
          readFileSync('server/src/main/resources/presentations/typewriter-kimi-v1.json', 'utf8'),
        ) as unknown,
      )
      store.preview(original)
      let finish!: () => void, fail!: (error: Error) => void
      host.renderer.compileAsync.mockImplementationOnce(
        () =>
          new Promise<void>((resolve, reject) => {
            finish = resolve
            fail = reject
          }),
      )
      const failed = vi.spyOn(store, 'failed')
      mount()
      await vi.waitFor(() => expect(host.renderer.compileAsync).toHaveBeenCalledOnce())
      const controller = mocks.controllers[0]!,
        hybrid = mocks.coordinators[0]!
      const unloads = controller.unload.mock.calls.length,
        hybridUnloads = hybrid.unload.mock.calls.length
      const syncs = controller.sync.mock.calls.length
      expect(mountedScene!.studio.value).toBe(true)
      store.preview(parseProduct(samples[1]))
      await nextTick()
      const latest = parseProduct(samples[2])
      store.preview(latest)
      await nextTick()
      expect(controller.load).toHaveBeenCalledOnce()
      expect(controller.unload).toHaveBeenCalledTimes(unloads)
      expect(hybrid.unload).toHaveBeenCalledTimes(hybridUnloads)
      expect(controller.sync).toHaveBeenCalledTimes(syncs)
      expect(mountedScene!.studio.value).toBe(true)
      expect(host.loop.isActive.value).toBe(false)
      const notification = vi.fn()
      host.draw(notification)
      expect(notification).not.toHaveBeenCalled()
      // Native renderer callbacks can arrive while the old compiler is still
      // alive. They belong to A, not the newer selection C.
      hybrid.options.report({
        ...hybrid.snapshot(),
        phase: 'error',
        error: 'old renderer validation callback',
      })
      expect(failed).not.toHaveBeenCalled()
      expect(store.status).not.toBe('error')
      if (outcome === 'reject') fail(new Error('old compile failed'))
      else finish()
      await vi.waitFor(() => expect(host.renderer.compileAsync).toHaveBeenCalledTimes(2))
      expect(controller.load).toHaveBeenCalledTimes(2)
      expect(controller.load.mock.calls[1]?.[0]).toEqual(latest)
      expect(mountedScene!.studio.value).toBe(false)
      expect(failed).not.toHaveBeenCalled()
      expect(store.available).toBe(false)
      host.present()
      await nextTick()
      expect(store.available).toBe(true)
      expect(hybrid.ready).toHaveBeenCalledWith(latest.slug, store.revision)
      expect(controller.enableInteraction).toHaveBeenCalledOnce()
    },
  )

  it.each(['resolve', 'reject'] as const)(
    'defers every scene owner and native renderer disposal after unmount until compile %s',
    async (outcome) => {
      const host = mocks.runtime!,
        store = useWorkbenchStore()
      let finish!: () => void, fail!: (error: Error) => void
      host.renderer.compileAsync.mockImplementationOnce(
        () =>
          new Promise<void>((resolve, reject) => {
            finish = resolve
            fail = reject
          }),
      )
      const ready = vi.spyOn(store, 'ready'),
        failed = vi.spyOn(store, 'failed')
      mount()
      await vi.waitFor(() => expect(host.renderer.compileAsync).toHaveBeenCalledOnce())
      const controller = mocks.controllers[0]!,
        hybrid = mocks.coordinators[0]!,
        env = mocks.environments[0]!
      app!.unmount()
      app = undefined
      retirePreparedRenderer(host.renderer, host.renderer.dispose)
      expect(controller.dispose).not.toHaveBeenCalled()
      expect(hybrid.dispose).not.toHaveBeenCalled()
      expect(env.dispose).not.toHaveBeenCalled()
      expect(host.renderer.dispose).not.toHaveBeenCalled()
      expect(host.render.listeners.size).toBe(0)
      expect(host.loop.isActive.value).toBe(false)
      if (outcome === 'reject') fail(new Error('unmounted compile failed'))
      else finish()
      await vi.waitFor(() => expect(host.renderer.dispose).toHaveBeenCalledOnce())
      expect(hybrid.dispose).toHaveBeenCalledOnce()
      expect(controller.dispose).toHaveBeenCalledOnce()
      expect(env.dispose).toHaveBeenCalledOnce()
      const order = [hybrid.dispose, controller.dispose, env.dispose, host.renderer.dispose].map(
        (spy) => spy.mock.invocationCallOrder[0]!,
      )
      expect(order).toEqual([...order].sort((a, b) => a - b))
      expect(ready).not.toHaveBeenCalled()
      expect(failed).not.toHaveBeenCalled()
      expect(host.loop.isActive.value).toBe(false)
    },
  )
  it('keeps a rejected preparation stopped through late wake-ups and resumes only an explicit retry frame', async () => {
    const host = mocks.runtime!,
      store = useWorkbenchStore(),
      ready = vi.spyOn(store, 'ready')
    host.renderer.compileAsync.mockRejectedValueOnce(new Error('shader preparation failed'))
    const props = mount()
    await vi.waitFor(() => expect(store.status).toBe('error'))
    await nextTick()
    const controller = mocks.controllers[0]!,
      hybrid = mocks.coordinators[0]!
    expect(store.error).toBe('shader preparation failed')
    expect(store.available).toBe(false)
    expect(controller.setActive).toHaveBeenLastCalledWith(false)
    expect(hybrid.setActive).toHaveBeenLastCalledWith(false)
    expect(host.loop.isActive.value).toBe(false)
    expect(host.loop.start).not.toHaveBeenCalled()
    expect(controller.enableInteraction).not.toHaveBeenCalled()
    expect(ready).not.toHaveBeenCalled()
    const invalidations = host.invalidate.mock.calls.length
    hybrid.options.invalidate()
    expect(host.invalidate).toHaveBeenCalledTimes(invalidations)
    props.active = false
    await nextTick()
    props.active = true
    await nextTick()
    expect(host.loop.start).not.toHaveBeenCalled()
    expect(host.loop.isActive.value).toBe(false)
    expect(hybrid.setActive).toHaveBeenLastCalledWith(false)
    expect(store.error).toBe('shader preparation failed')

    let finishRetry!: () => void
    host.renderer.compileAsync.mockImplementationOnce(
      () => new Promise<void>((resolve) => (finishRetry = resolve)),
    )
    await store.retry()
    await vi.waitFor(() => expect(host.renderer.compileAsync).toHaveBeenCalledTimes(2))
    expect(store.status).toBe('loading')
    expect(store.available).toBe(false)
    expect(host.loop.isActive.value).toBe(false)
    finishRetry()
    await vi.waitFor(() => expect(host.loop.isActive.value).toBe(true))
    expect(store.available).toBe(false)
    expect(controller.enableInteraction).not.toHaveBeenCalled()
    expect(ready).not.toHaveBeenCalled()
    host.present()
    await nextTick()
    expect(store.available).toBe(true)
    expect(store.error).toBe('')
    expect(ready).toHaveBeenCalledOnce()
    expect(hybrid.ready).toHaveBeenCalledWith(store.slug, store.revision)
    expect(controller.enableInteraction).toHaveBeenCalledOnce()
    expect(controller.load).toHaveBeenCalledTimes(2)
    expect(mocks.controllers).toHaveLength(1)
    expect(mocks.coordinators).toHaveLength(1)
    expect(host.renderer.dispose).not.toHaveBeenCalled()
  })

  it('cleans every partial GPU owner after capture registration fails and rebuilds on retry', async () => {
    mocks.registerCapture.mockImplementationOnce(() => {
      throw new Error('camera registration failed')
    })
    mount()
    const store = useWorkbenchStore(),
      host = mocks.runtime!
    await vi.waitFor(() => expect(store.status).toBe('error'))
    expect(store.error).toBe('camera registration failed')
    expect(mocks.controllers).toHaveLength(1)
    expect(mocks.controllers[0]!.dispose).toHaveBeenCalledOnce()
    expect(mocks.coordinators[0]!.dispose).toHaveBeenCalledOnce()
    expect(mocks.environments[0]!.dispose).toHaveBeenCalledOnce()
    expect(host.scene.value.environment).toBeNull()
    expect(host.renderer.dispose).not.toHaveBeenCalled()
    expect(host.loop.isActive.value).toBe(false)
    const notify = vi.fn()
    host.draw(notify)
    expect(host.renderer.render).toHaveBeenCalledWith(host.scene.value, host.camera.value)
    expect(notify).toHaveBeenCalledOnce()
    host.renderer.render.mockImplementationOnce(() => {
      throw new Error('raster unavailable')
    })
    expect(() => host.draw(notify)).toThrow('raster unavailable')
    expect(notify).toHaveBeenCalledTimes(2)
    const oldDraw = host.context.renderer.replaceRenderFunction.mock.lastCall?.[0]
    await store.retry()
    await awaitFrame()
    expect(mocks.controllers).toHaveLength(2)
    expect(mocks.coordinators).toHaveLength(2)
    expect(mocks.environments).toHaveLength(2)
    expect(host.context.renderer.replaceRenderFunction.mock.lastCall?.[0]).not.toBe(oldDraw)
    expect(mocks.controllers[1]!.enableInteraction).toHaveBeenCalledOnce()
    expect(mocks.controllers[1]!.dispose).not.toHaveBeenCalled()
    app!.unmount()
    app = undefined
    for (const value of [...mocks.controllers, ...mocks.coordinators, ...mocks.environments])
      expect(value.dispose).toHaveBeenCalledOnce()
    expect(mocks.unregisterCapture).toHaveBeenCalledOnce()
    expect(host.render.listeners.size).toBe(0)
    expect(host.ready.listeners.size).toBe(0)
    expect(host.renderer.dispose).not.toHaveBeenCalled()
  })

  it('keeps a failed base environment retryable without a stale controller or replacement renderer', async () => {
    mocks.createEnvironment.mockRejectedValueOnce(new Error('environment readback failed'))
    mount()
    const store = useWorkbenchStore(),
      host = mocks.runtime!
    await vi.waitFor(() => expect(store.status).toBe('error'))
    expect(store.error).toBe('environment readback failed')
    expect(mocks.controllers).toHaveLength(0)
    expect(mocks.coordinators).toHaveLength(0)
    const notify = vi.fn()
    host.draw(notify)
    expect(notify).toHaveBeenCalledOnce()
    await store.retry()
    await awaitFrame()
    expect(mocks.controllers).toHaveLength(1)
    expect(mocks.coordinators).toHaveLength(1)
    expect(host.renderer.init).toHaveBeenCalledTimes(2)
    expect(host.renderer.dispose).not.toHaveBeenCalled()
  })

  it('aborts unmounting setup and releases a late environment without attaching or reporting failure', async () => {
    let resolve!: (value: OwnedEnvironment) => void
    const pending = new Promise<OwnedEnvironment>((done) => {
      resolve = done
    })
    mocks.createEnvironment.mockReturnValueOnce(pending)
    const store = useWorkbenchStore(),
      failed = vi.spyOn(store, 'failed')
    mount()
    await vi.waitFor(() => expect(mocks.createEnvironment).toHaveBeenCalledOnce())
    const signal = mocks.createEnvironment.mock.calls[0]![1]
    app!.unmount()
    app = undefined
    expect(signal.aborted).toBe(true)
    const late = environment()
    resolve(late)
    await vi.waitFor(() => expect(late.dispose).toHaveBeenCalledOnce())
    expect(mocks.controllers).toHaveLength(0)
    expect(mocks.coordinators).toHaveLength(0)
    expect(mocks.runtime!.scene.value.environment).toBeNull()
    expect(failed).not.toHaveBeenCalled()
    expect(mocks.runtime!.renderer.dispose).not.toHaveBeenCalled()
  })

  it('loads only the latest selection when product changes during asynchronous environment preparation', async () => {
    let resolve!: (value: OwnedEnvironment) => void
    mocks.createEnvironment.mockReturnValueOnce(
      new Promise((done) => {
        resolve = done
      }),
    )
    mount()
    await vi.waitFor(() => expect(mocks.createEnvironment).toHaveBeenCalledOnce())
    const store = useWorkbenchStore(),
      latest = parseProduct(samples[2])
    store.preview(latest)
    await nextTick()
    const owned = environment()
    resolve(owned)
    await awaitFrame()
    expect(mocks.controllers).toHaveLength(1)
    expect(mocks.controllers[0]!.load).toHaveBeenCalledOnce()
    expect(mocks.controllers[0]!.load.mock.calls[0]?.[0]).toEqual(latest)
    expect(mocks.coordinators[0]!.ready).toHaveBeenCalledWith(latest.slug, store.revision)
    expect(mocks.createEnvironment).toHaveBeenCalledOnce()
    app!.unmount()
    app = undefined
    expect(owned.dispose).toHaveBeenCalledOnce()
  })

  it('restarts a settled Tres clock for new work and keeps it stopped while the stage is hidden', async () => {
    const props = mount()
    await awaitFrame()
    const host = mocks.runtime!,
      hybrid = mocks.coordinators[0]!
    expect(host.loop.isActive.value).toBe(false)
    hybrid.options.invalidate()
    expect(host.loop.isActive.value).toBe(true)
    const status = hybrid.snapshot()
    hybrid.options.report({ ...status, phase: 'ready' })
    host.present()
    expect(host.loop.isActive.value).toBe(false)
    hybrid.options.invalidate()
    expect(host.loop.isActive.value).toBe(true)
    props.active = false
    await nextTick()
    expect(hybrid.setActive).toHaveBeenLastCalledWith(false)
    expect(host.loop.isActive.value).toBe(false)
    const starts = host.loop.start.mock.calls.length
    hybrid.options.invalidate()
    expect(host.loop.start).toHaveBeenCalledTimes(starts)
  })

  it('syncs store.autoRotate to controller after ready and clears controller auto-rotate when inactive', async () => {
    const props = mount()
    await awaitFrame()
    const store = useWorkbenchStore()
    const ctrl = mocks.controllers[0]!
    expect(ctrl.setAutoRotate).toHaveBeenLastCalledWith(false)

    store.setAutoRotate(true)
    await nextTick()
    expect(ctrl.setAutoRotate).toHaveBeenLastCalledWith(true)

    props.active = false
    await nextTick()
    expect(ctrl.setAutoRotate).toHaveBeenLastCalledWith(false)

    props.active = true
    await nextTick()
    expect(ctrl.setAutoRotate).toHaveBeenLastCalledWith(true)
  })
})
