// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, ref } from 'vue'
import GalleryFacts from './GalleryFacts.vue'
import type { ProductFacts } from '@/lib/systemTypes'

const fetcher = vi.fn<typeof fetch>()
const close: (() => void)[] = []
beforeEach(() => {
  fetcher.mockReset()
  vi.stubGlobal('fetch', fetcher)
})
afterEach(() => {
  close.splice(0).forEach((dispose) => dispose())
  vi.unstubAllGlobals()
})
const facts = (slug: string): ProductFacts => ({
  slug,
  revision: 2,
  independentParts: 572,
  independentPartsEvidence: '已核验语义部件',
  hotspotCount: 12,
  guideStepCount: 3,
  viewCount: 4,
  actionCount: 2,
  capabilities: [
    '自由观察',
    '预设视角',
    '部件详情',
    '结构探索',
    '可逆动作进度',
    '分步导览',
    '外观切换',
  ],
  resourceBytes: 1048576,
})
const settle = async () => {
  for (let i = 0; i < 6; i++) {
    await Promise.resolve()
    await nextTick()
  }
}
function mount() {
  const slug = ref('typewriter-study')
  const root = document.createElement('div')
  document.body.append(root)
  const app = createApp({ render: () => h(GalleryFacts, { slug: slug.value }) })
  app.mount(root)
  close.push(() => {
    app.unmount()
    root.remove()
  })
  return { slug, root, app }
}

it('renders server facts with deduplicated counts and full capabilities', async () => {
  fetcher.mockResolvedValue(new Response(JSON.stringify(facts('typewriter-study'))))
  const { root } = mount()
  await settle()
  expect(root.textContent).toContain('572 个独立语义部件')
  expect(root.textContent).toContain('12 个重点部件')
  expect(root.textContent).toContain('可逆动作进度')
  expect(root.textContent).toContain('外观切换')
  expect(root.textContent).not.toContain('1048576')
  expect(fetcher.mock.calls[0]?.[0]).toBe('/api/v1/products/typewriter-study/facts')
})

it('deduplicates independent-parts and hotspot counts when they match', async () => {
  fetcher.mockResolvedValue(
    new Response(
      JSON.stringify({ ...facts('typewriter-study'), independentParts: 12, hotspotCount: 12 }),
    ),
  )
  const { root } = mount()
  await settle()
  expect(root.textContent).toContain('12 个独立语义部件')
  expect(root.textContent).not.toContain('重点部件')
})

it('keeps unknown independent-parts counts absent rather than substituting hotspot counts', async () => {
  fetcher.mockResolvedValue(
    new Response(JSON.stringify({ ...facts('typewriter-study'), independentParts: null })),
  )
  const { root } = mount()
  await settle()
  expect(root.textContent).not.toContain('独立语义部件')
  expect(root.textContent).toContain('12 个重点部件')
})

it('aborts obsolete requests and rejects late results after an exhibit change', async () => {
  const resolves: ((response: Response) => void)[] = []
  fetcher.mockImplementation(() => new Promise<Response>((resolve) => resolves.push(resolve)))
  const { slug, root, app } = mount()
  const oldSignal = fetcher.mock.calls[0]![1]!.signal!
  slug.value = 'piano'
  await nextTick()
  expect(oldSignal.aborted).toBe(true)
  resolves[1]!(new Response(JSON.stringify({ ...facts('piano'), independentParts: 823 })))
  await settle()
  resolves[0]!(new Response(JSON.stringify(facts('typewriter-study'))))
  await settle()
  expect(root.textContent).toContain('823 个独立语义部件')
  expect(root.textContent).not.toContain('572')
  app.unmount()
  expect(fetcher.mock.calls[1]![1]!.signal!.aborted).toBe(true)
})

it('shows a compact unavailable state for malformed or failed facts without fabricated counts', async () => {
  fetcher.mockResolvedValue(
    new Response(JSON.stringify({ ...facts('typewriter-study'), hotspotCount: -1 })),
  )
  const { root } = mount()
  await settle()
  expect(root.textContent).toContain('展品数据暂不可用')
  expect(root.textContent).not.toContain('独立语义部件')
})
