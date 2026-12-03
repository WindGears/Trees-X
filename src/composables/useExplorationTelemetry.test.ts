import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { effectScope, nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { useWorkbenchStore } from '@/stores/workbench'
import { parseProduct } from '@/lib/workbench/api'
import { useExplorationTelemetry } from './useExplorationTelemetry'

const samples: unknown[] = JSON.parse(
  readFileSync('server/src/main/resources/samples/progress-products.json', 'utf8'),
)
const scopes: ReturnType<typeof effectScope>[] = []
const fetcher = vi.fn<typeof fetch>()
const settle = async () => {
  await nextTick()
  await Promise.resolve()
}
beforeEach(() => {
  vi.useFakeTimers()
  setActivePinia(createPinia())
  fetcher.mockReset().mockResolvedValue(new Response(null, { status: 204 }))
  vi.stubGlobal('fetch', fetcher)
})
afterEach(() => {
  scopes.splice(0).forEach((scope) => scope.stop())
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
function mount(ready = false) {
  const store = useWorkbenchStore()
  store.preview(parseProduct(samples[0]))
  if (ready) store.ready(store.slug, store.revision)
  const scope = effectScope()
  scopes.push(scope)
  scope.run(() => useExplorationTelemetry(store))
  return { store, scope }
}
const sent = () => fetcher.mock.calls.map(([, init]) => JSON.parse(String(init?.body)) as unknown)

it('records one registered view after the actual ready selection and again for the next revision', async () => {
  const { store } = mount()
  expect(fetcher).not.toHaveBeenCalled()
  store.ready(store.slug, store.revision)
  await settle()
  expect(sent()).toEqual([{ productSlug: store.slug, type: 'view', referenceId: 'perspective' }])
  expect(fetcher.mock.calls[0]?.[1]).toMatchObject({
    mode: 'same-origin',
    credentials: 'omit',
    method: 'POST',
  })
  expect(Object.keys(JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body))).sort()).toEqual([
    'productSlug',
    'referenceId',
    'type',
  ])
  store.view('perspective')
  store.ready(store.slug, store.revision)
  await settle()
  expect(fetcher).toHaveBeenCalledTimes(1)
  const product = parseProduct(samples[1])
  product.presentation.views = product.presentation.views.filter(
    (view) => view.id !== 'perspective',
  )
  store.preview(product)
  await settle()
  expect(fetcher).toHaveBeenCalledTimes(1)
  store.ready(store.slug, store.revision)
  await settle()
  expect(sent().at(-1)).toEqual({
    productSlug: product.slug,
    type: 'view',
    referenceId: product.presentation.views[0]!.id,
  })
})

it('ignores guide-generated states, initial values, invalid references and pause-only commands', async () => {
  const { store } = mount(true)
  await settle()
  store.guide(2)
  await settle()
  await vi.advanceTimersByTimeAsync(1000)
  expect(fetcher).toHaveBeenCalledTimes(1)
  store.selectedPart = 'unknown-part'
  store.manual()
  store.motion('pause', 'explore-layers')
  await settle()
  await vi.advanceTimersByTimeAsync(1000)
  expect(fetcher).toHaveBeenCalledTimes(1)
  store.focus(store.presentation!.hotspots[0]!.id)
  await settle()
  expect(sent().at(-1)).toEqual({
    productSlug: store.slug,
    type: 'part',
    referenceId: store.presentation!.hotspots[0]!.id,
  })
})

it('coalesces a continuous range drag per registered action while retaining distinct toggle and pulse intents', async () => {
  const { store } = mount(true)
  store.product!.presentation.actions.push({
    id: 'tap',
    label: '轻触',
    kind: 'pulse',
    node: 'shell',
  })
  await settle()
  for (let index = 1; index <= 20; index++) {
    store.motion('seek', 'explore-layers', index / 20)
    await settle()
    await vi.advanceTimersByTimeAsync(20)
  }
  expect(fetcher).toHaveBeenCalledTimes(1)
  store.action('turn-knob')
  store.action('tap')
  await settle()
  store.action('tap')
  await settle()
  await vi.advanceTimersByTimeAsync(600)
  expect(sent().slice(1)).toEqual([
    { productSlug: store.slug, type: 'structure', referenceId: 'explore-layers' },
    { productSlug: store.slug, type: 'structure', referenceId: 'turn-knob' },
    { productSlug: store.slug, type: 'structure', referenceId: 'tap' },
  ])
})

it('cancels in-flight requests and delayed old-slug records when selection changes or the scope ends', async () => {
  fetcher.mockImplementation(() => new Promise<Response>(() => undefined))
  const { store, scope } = mount(true)
  const oldSignal = fetcher.mock.calls[0]![1]!.signal!
  store.motion('seek', 'explore-layers', 0.374)
  await settle()
  store.preview(parseProduct(samples[1]))
  expect(oldSignal.aborted).toBe(true)
  store.ready(store.slug, store.revision)
  await settle()
  await vi.advanceTimersByTimeAsync(600)
  expect(fetcher).toHaveBeenCalledTimes(2)
  const currentSignal = fetcher.mock.calls[1]![1]!.signal!
  store.motion('seek', 'open-doors', 0.5)
  await settle()
  scope.stop()
  expect(currentSignal.aborted).toBe(true)
  await vi.advanceTimersByTimeAsync(10000)
  expect(fetcher).toHaveBeenCalledTimes(2)
  expect(vi.getTimerCount()).toBe(0)
})

it('bounds pending network work and makes failures best effort without retries', async () => {
  fetcher.mockRejectedValue(new Error('offline'))
  const { store } = mount(true)
  await settle()
  await vi.advanceTimersByTimeAsync(30000)
  expect(fetcher).toHaveBeenCalledTimes(1)
  fetcher.mockImplementation(() => new Promise<Response>(() => undefined))
  const part = store.presentation!.hotspots[0]!.id
  for (let index = 0; index < 10; index++) {
    store.view('perspective')
    await settle()
    store.focus(part)
    await settle()
  }
  expect(fetcher).toHaveBeenCalledTimes(5)
  await vi.advanceTimersByTimeAsync(8000)
  expect(fetcher.mock.calls.slice(1).every(([, init]) => init?.signal?.aborted)).toBe(true)
  expect(fetcher).toHaveBeenCalledTimes(5)
})
