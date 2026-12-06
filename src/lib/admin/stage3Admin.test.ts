// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { createApp, h, nextTick, type Component } from 'vue'
import { createPinia } from 'pinia'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { parseProduct } from '@/lib/workbench/api'
import { provideMotionSession } from '@/lib/workbench/motionSession'
import type { ProgressAction } from '@/lib/workbench/types'
import { useWorkbenchStore } from '@/stores/workbench'
import { adminApi, type AdminDetail, type Category } from './api'
import { adminConfirmationKey, createAdminConfirmation } from './confirmation'
import { createProductDraft, provideProductDraft } from './productDraft'
import AdminCategories from '@/components/admin/AdminCategories.vue'
import AdminHotspots from '@/components/admin/AdminHotspots.vue'
import AdminOverview from '@/components/admin/AdminOverview.vue'
import AdminProductEditor from '@/components/admin/AdminProductEditor.vue'
import WorkbenchExhibitActions from '@/components/workbench/WorkbenchExhibitActions.vue'

function sampleDetail(): AdminDetail {
  const samples: unknown[] = JSON.parse(
    readFileSync('server/src/main/resources/samples/progress-products.json', 'utf8'),
  )
  const product = parseProduct(samples[0])
  return {
    item: {
      ...product,
      categoryId: 1,
      cover: product.cover ?? null,
      displayStatus: 'formal',
      revision: 3,
      listed: true,
      sortOrder: 1,
    },
    presentation: product.presentation,
  }
}

function mountWithCleanup(
  root: Component,
  setupPlugins?: (app: ReturnType<typeof createApp>) => void,
) {
  const host = document.createElement('div')
  host.className = 'tx-admin'
  document.body.append(host)
  const app = createApp(root)
  setupPlugins?.(app)
  app.mount(host)
  return {
    host,
    cleanup: () => {
      app.unmount()
      host.remove()
    },
  }
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('stage3 admin UI & performance', () => {
  test('AdminProductEditor mounts only active tab with v-if', async () => {
    const detail = sampleDetail()
    vi.spyOn(adminApi, 'health').mockResolvedValue({
      slug: detail.item.slug,
      revision: detail.item.revision,
      scope: 'saved',
      checks: [],
      facts: {
        slug: detail.item.slug,
        revision: detail.item.revision,
        independentParts: 3,
        independentPartsEvidence: 'hotspots',
        hotspotCount: 3,
        guideStepCount: 1,
        viewCount: 1,
        actionCount: 1,
        capabilities: [],
        resourceBytes: null,
      },
    })
    const categories: Category[] = [
      { id: 1, name: '测试分类', sortOrder: 0, revision: 1, productCount: 1 },
    ]
    const { host, cleanup } = mountWithCleanup({
      setup() {
        return () => h(AdminProductEditor, { detail, categories, create: false })
      },
    })
    try {
      expect(host.querySelector('[aria-label="基本信息"]')).not.toBeNull()
      expect(host.querySelector('[aria-label="部件热点"]')).toBeNull()
      expect(host.querySelector('[aria-label="高级配置"]')).toBeNull()

      const hotspotsTab = Array.from(host.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('部件热点'),
      )!
      hotspotsTab.click()
      await nextTick()

      expect(host.querySelector('[aria-label="基本信息"]')).toBeNull()
      expect(host.querySelector('[aria-label="部件热点"]')).not.toBeNull()
    } finally {
      cleanup()
    }
  })

  test('AdminHotspots paginates 20/page, filters, edits group/marker, keeps true index, and jumps via focusHotspotId', async () => {
    const detail = sampleDetail()
    detail.presentation.guide = []
    detail.presentation.hotspots = Array.from({ length: 45 }, (_, i) => ({
      id: `part-${i + 1}`,
      node: `node_${i + 1}`,
      name: `部件 ${i + 1}`,
      description: `说明 ${i + 1}`,
      cameraOffset: [0, 1, 2],
      group: i % 3 === 0 ? '键盘' : i % 3 === 1 ? '机身' : undefined,
      marker: i % 2 === 0,
    }))
    const draft = createProductDraft(detail, false)

    const { host, cleanup } = mountWithCleanup({
      setup() {
        provideProductDraft(draft)
        return () => h(AdminHotspots)
      },
    })
    try {
      expect(host.querySelectorAll('.ad-entry')).toHaveLength(20)
      expect(host.textContent).toContain('共 45 项（第 1 / 3 页）')

      const nextButton = Array.from(host.querySelectorAll('button')).find(
        (b) => b.textContent?.trim() === '下一页',
      )!
      nextButton.click()
      await nextTick()
      expect(host.textContent).toContain('第 2 / 3 页')
      expect(host.querySelector('.ad-entry h3')?.textContent).toContain('part-21')

      // Move first item on page 2 (index 20 -> 19)
      host.querySelector<HTMLButtonElement>('button[aria-label="上移部件 21"]')!.click()
      await nextTick()
      expect(draft.presentation.value.hotspots[19]!.id).toBe('part-21')
      expect(draft.presentation.value.hotspots[20]!.id).toBe('part-20')

      // Delete part-22 (currently at index 21)
      host.querySelector<HTMLButtonElement>('button[aria-label="删除部件 22"]')!.click()
      await nextTick()
      expect(draft.presentation.value.hotspots.some((h) => h.id === 'part-22')).toBe(false)
      expect(draft.presentation.value.hotspots).toHaveLength(44)

      // Edit group & marker on first rendered item of page 2 (part-20)
      const groupInput = host.querySelector<HTMLInputElement>('#ad-field-hotspots-part-20-group')!
      groupInput.value = '自定义组'
      groupInput.dispatchEvent(new Event('input', { bubbles: true }))
      await nextTick()
      expect(draft.presentation.value.hotspots[20]!.group).toBe('自定义组')

      const markerCheckbox = host
        .querySelector('.ad-entry')!
        .querySelector<HTMLInputElement>('input[type="checkbox"]')!
      markerCheckbox.checked = false
      markerCheckbox.dispatchEvent(new Event('change', { bubbles: true }))
      await nextTick()
      expect(draft.presentation.value.hotspots[20]!.marker).toBe(false)

      // Search + group filter + marker filter
      const search = host.querySelector<HTMLInputElement>('input[type="search"]')!
      search.value = 'part-45'
      search.dispatchEvent(new Event('input', { bubbles: true }))
      await nextTick()
      expect(host.querySelectorAll('.ad-entry')).toHaveLength(1)
      expect(host.textContent).toContain('第 1 / 1 页')

      search.value = ''
      search.dispatchEvent(new Event('input', { bubbles: true }))
      await nextTick()

      const select = host.querySelector<HTMLSelectElement>('select[aria-label="按分组筛选"]')!
      select.value = '__ungrouped__'
      select.dispatchEvent(new Event('change', { bubbles: true }))
      await nextTick()
      expect(
        Array.from(host.querySelectorAll('.ad-entry')).every((el) => {
          const id = el.querySelector('h3 small')?.textContent?.trim()
          return !draft.presentation.value.hotspots.find((h) => h.id === id)?.group
        }),
      ).toBe(true)

      const markerOnly = host.querySelector<HTMLInputElement>(
        '.ad-hotspot-filters input[type="checkbox"]',
      )!
      markerOnly.checked = true
      markerOnly.dispatchEvent(new Event('change', { bubbles: true }))
      await nextTick()
      expect(host.querySelectorAll('.ad-entry').length).toBeGreaterThan(0)

      // Locate jumps to page 3 and clears filters
      await draft.locate({
        section: 'hotspots',
        path: 'hotspots.part-45.name',
        message: '请填写部件名称。',
      })
      await nextTick()
      expect(host.textContent).toContain('第 3 / 3 页')
      expect(host.querySelector('#ad-field-hotspots-part-45-name')).not.toBeNull()
    } finally {
      cleanup()
    }
  })

  test('AdminCategories uses Reka confirmation instead of window.confirm', async () => {
    const confirmSpy = vi.fn(() => false)
    vi.stubGlobal('confirm', confirmSpy)
    const cats: Category[] = [
      { id: 1, name: '机械', sortOrder: 1, revision: 1, productCount: 1 },
      { id: 2, name: '乐器', sortOrder: 2, revision: 1, productCount: 0 },
    ]
    vi.spyOn(adminApi, 'categories').mockResolvedValue(cats)
    const deleteSpy = vi.spyOn(adminApi, 'deleteCategory').mockResolvedValue(null)
    const confirmation = createAdminConfirmation(true)

    const { host, cleanup } = mountWithCleanup(
      {
        setup() {
          return () => h(AdminCategories)
        },
      },
      (app) => {
        app.provide(adminConfirmationKey, confirmation.ask)
      },
    )
    try {
      await nextTick()
      await new Promise((r) => setTimeout(r, 0))
      await nextTick()

      // Make form dirty
      const nameInput = host.querySelector<HTMLInputElement>('.ad-category-form input')!
      nameInput.value = '未保存名称'
      nameInput.dispatchEvent(new Event('input', { bubbles: true }))
      await nextTick()

      // Try switching category -> triggers Reka confirmation, NOT window.confirm
      const editBtn = Array.from(host.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('编辑机械'),
      )!
      editBtn.click()
      await nextTick()
      expect(confirmSpy).not.toHaveBeenCalled()
      expect(confirmation.pending.value?.title).toContain('放弃')
      confirmation.answer(false)
      await nextTick()
      expect(nameInput.value).toBe('未保存名称')

      // Try deleting unused category -> triggers Reka confirmation, NOT window.confirm
      const delBtn = Array.from(host.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('删除乐器'),
      )!
      delBtn.click()
      await nextTick()
      expect(confirmSpy).not.toHaveBeenCalled()
      expect(confirmation.pending.value?.title).toContain('删除分类')
      confirmation.answer(true)
      await nextTick()
      await new Promise((r) => setTimeout(r, 0))
      expect(deleteSpy).toHaveBeenCalledWith(cats[1])
    } finally {
      confirmation.dispose()
      cleanup()
    }
  })

  test('WorkbenchExhibitActions continuous 0.1% slider dispatches motion seek', async () => {
    const pinia = createPinia()
    const base = sampleDetail()
    const action: ProgressAction = {
      id: 'reveal',
      label: '结构分层',
      kind: 'progress',
      node: 'root',
      motion: { duration: 2, openLabel: '展开', closeLabel: '合拢', tracks: [] },
    }
    base.presentation.actions = [action]
    let storeRef: ReturnType<typeof useWorkbenchStore> | undefined
    const { host, cleanup } = mountWithCleanup(
      {
        setup() {
          const store = useWorkbenchStore()
          storeRef = store
          store.product = {
            slug: base.item.slug,
            name: base.item.name,
            category: base.item.category,
            description: base.item.description,
            presentation: base.presentation,
          }
          store.status = 'ready'
          provideMotionSession(store)
          return () => h(WorkbenchExhibitActions, { actions: [action], discrete: [] })
        },
      },
      (app) => {
        app.use(pinia)
      },
    )
    try {
      const slider = host.querySelector<HTMLInputElement>('.wb-preview-slider input[type="range"]')!
      expect(slider.step).toBe('0.1')
      slider.value = '37.4'
      slider.dispatchEvent(new Event('input', { bubbles: true }))
      await nextTick()
      expect(storeRef?.motionCommand.operation).toBe('seek')
      expect(storeRef?.motionCommand.id).toBe('reveal')
      expect(storeRef?.motionCommand.value).toBeCloseTo(0.374, 4)
    } finally {
      cleanup()
    }
  })

  test('AdminOverview displays group badge, emits edit, exports JSON, and resets counts via confirmation', async () => {
    const overviewData = {
      publishedProducts: 3,
      categories: 2,
      totals: { views: 10, parts: 5, structures: 4 },
      popularExhibits: [
        { productSlug: 'piano-cfx', name: '三角钢琴', views: 6, parts: 3, structures: 2 },
      ],
      popularParts: [
        {
          productSlug: 'piano-cfx',
          productName: '三角钢琴',
          referenceId: 'part-1',
          name: '击弦机构',
          group: '击弦系统',
          count: 4,
        },
      ],
    }
    const overviewSpy = vi.spyOn(adminApi, 'overview').mockResolvedValue(overviewData)
    const resetSpy = vi.spyOn(adminApi, 'resetOverviewCounts').mockResolvedValue(null)
    const createUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-overview')
    const revokeUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const confirmation = createAdminConfirmation(true)
    const edited: string[] = []

    const { host, cleanup } = mountWithCleanup(
      {
        setup() {
          return () =>
            h(AdminOverview, {
              onEdit: (slug: string) => edited.push(slug),
            })
        },
      },
      (app) => {
        app.provide(adminConfirmationKey, confirmation.ask)
      },
    )
    try {
      await nextTick()
      await new Promise((r) => setTimeout(r, 0))
      await nextTick()

      expect(host.querySelector('.ad-part-group')?.textContent).toBe('击弦系统')

      host.querySelector<HTMLButtonElement>('.ad-link-button')!.click()
      expect(edited).toEqual(['piano-cfx'])

      const exportBtn = Array.from(host.querySelectorAll('button')).find(
        (b) => b.textContent?.trim() === '导出统计',
      )!
      exportBtn.click()
      expect(createUrlSpy).toHaveBeenCalledTimes(1)
      expect(clickSpy).toHaveBeenCalledTimes(1)
      expect(revokeUrlSpy).toHaveBeenCalledWith('blob:mock-overview')

      const resetBtn = Array.from(host.querySelectorAll('button')).find(
        (b) => b.textContent?.trim() === '清空统计',
      )!
      resetBtn.click()
      await nextTick()
      expect(confirmation.pending.value?.title).toContain('清空')
      confirmation.answer(true)
      await nextTick()
      await new Promise((r) => setTimeout(r, 0))
      expect(resetSpy).toHaveBeenCalledTimes(1)
      expect(overviewSpy).toHaveBeenCalledTimes(2)
    } finally {
      confirmation.dispose()
      cleanup()
    }
  })

  test('productDraft lazy-syncs advanced JSON and debounces dirty serialization', () => {
    vi.useFakeTimers()
    const detail = sampleDetail()
    detail.presentation.guide = []
    detail.presentation.hotspots = Array.from({ length: 500 }, (_, i) => ({
      id: `part-${i + 1}`,
      node: `node_${i + 1}`,
      name: `部件 ${i + 1}`,
      description: `说明 ${i + 1}`,
      cameraOffset: [0, 1, 2],
    }))
    const draft = createProductDraft(detail, false)
    const stringifySpy = vi.spyOn(JSON, 'stringify')

    draft.presentation.value.hotspots[0]!.name = '修改后部件'
    expect(draft.dirty.value).toBe(true)
    expect(stringifySpy).not.toHaveBeenCalled()

    vi.advanceTimersByTime(160)
    expect(stringifySpy).toHaveBeenCalledTimes(1)
    expect(draft.dirty.value).toBe(true)

    draft.presentation.value.hotspots[0]!.name = '部件 1'
    expect(draft.dirty.value).toBe(true)
    vi.advanceTimersByTime(160)
    expect(draft.dirty.value).toBe(false)

    stringifySpy.mockClear()
    draft.choose('advanced')
    expect(stringifySpy).toHaveBeenCalledTimes(1)
    expect(draft.json.value).toContain('"part-500"')
  })
})
