// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, ref } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import GalleryCarPaints from '@/components/gallery/GalleryCarPaints.vue'
import GalleryInspector from '@/components/gallery/GalleryInspector.vue'
import GalleryStudioMood from '@/components/gallery/GalleryStudioMood.vue'
import GalleryTools from '@/components/gallery/GalleryTools.vue'
import WorkbenchCarPaints from '@/components/workbench/WorkbenchCarPaints.vue'
import ExhibitionViewer from '@/components/workbench/ExhibitionViewer.vue'
import { useWorkbenchStore } from '@/stores/workbench'
import { parseProduct } from './api'
import { carPaintChoices } from './carPaintStudies'
import { reventonOriginalBundle } from './reventonCandidate'
import type { GlbSource, WorkbenchProduct } from './types'

vi.mock('@/components/workbench/WorkbenchStage.vue', () => ({
  default: () => h('div', { class: 'wb-stage-stub' }),
}))

const samples: unknown[] = JSON.parse(
  readFileSync('server/src/main/resources/samples/progress-products.json', 'utf8'),
)

const cleanups: (() => void)[] = []

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(null, { status: 204 })),
  )
})

afterEach(() => {
  cleanups.splice(0).forEach((dispose) => dispose())
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
})

function makeReventonProduct(): WorkbenchProduct {
  const base = parseProduct(samples[1])
  if (base.presentation.version === 1) throw new Error('Expected v2/v3 presentation fixture')
  const source: GlbSource = {
    kind: 'glb',
    adapter: 'reventon-v1',
    bundle: { ...reventonOriginalBundle },
    transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: 1 },
    finishMaterials: [],
    explode: [],
  }
  return {
    ...base,
    slug: 'reventon',
    presentation: {
      ...base.presentation,
      version: 3,
      stage: base.presentation.stage,
      source,
      finishes: [
        { id: 'ivory', name: '象牙铬白', color: '#f3f1ea' },
        { id: 'slate', name: '深灰', color: '#33363b' },
      ],
      guide: [
        {
          id: 'guide-car-1',
          title: '楔形车身与进气',
          description: '观察低趴楔形轮廓。',
          view: 'perspective',
        },
        {
          id: 'guide-car-2',
          title: '座舱聚焦',
          description: '观察中控与仪表布局。',
          view: 'perspective',
          hotspotId: base.presentation.hotspots[0]?.id,
        },
        {
          id: 'guide-car-3',
          title: '尾部散热格栅',
          description: '检查发动机舱散热通道。',
          overview: true,
        },
      ],
    },
  }
}

function makeTypewriterProduct(): WorkbenchProduct {
  const base = parseProduct(samples[1])
  return {
    ...base,
    slug: 'typewriter-study',
    presentation: {
      ...base.presentation,
      guide: [
        {
          id: 'guide-tw-1',
          title: '键盘与字杆总览',
          description: '按下任意键触发字杆击打。',
          view: 'perspective',
          hotspotId: base.presentation.hotspots[0]?.id,
        },
        {
          id: 'guide-tw-2',
          title: '结构分层',
          description: '观察机架与杠杆联动。',
          explode: true,
        },
      ],
    },
  }
}

function setupStore(product: WorkbenchProduct, ready = true) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const store = useWorkbenchStore()
  store.preview(product)
  if (ready) store.ready(store.slug, store.revision)
  return { pinia, store }
}

function mountWithPinia(pinia: ReturnType<typeof createPinia>, render: () => ReturnType<typeof h>) {
  const root = document.createElement('div')
  document.body.append(root)
  const app = createApp(render)
  app.use(pinia)
  app.mount(root)
  cleanups.push(() => {
    app.unmount()
    root.remove()
  })
  return root
}

describe('Gallery Stage 2 UI', () => {
  it('lists all car parts with landmarks first and accepts common lamp names', async () => {
    const product = parseProduct(
      JSON.parse(
        readFileSync('server/src/main/resources/presentations/reventon-workbench-v1.json', 'utf8'),
      ),
    )
    const { pinia } = setupStore(product)
    const root = mountWithPinia(pinia, () =>
      h(GalleryInspector, { panel: 'parts', returnView: 'perspective' }),
    )
    await nextTick()
    const labels = () =>
      [...root.querySelectorAll('.museum-option-list button')].map((b) => b.textContent?.trim())
    expect(labels().slice(0, 9)).toEqual(
      product.presentation.hotspots.filter((h) => h.marker).map((h) => h.name),
    )
    root.querySelector<HTMLButtonElement>('.museum-inspector-body > .museum-button')!.click()
    await nextTick()
    expect(new Set(labels()).size).toBe(40)
    const input = root.querySelector('input')!
    const group = root.querySelector('select')!
    expect(group.options).toHaveLength(7)
    group.value = '车轮与悬架'
    group.dispatchEvent(new Event('change'))
    await nextTick()
    expect(labels()).toHaveLength(8)
    for (const term of ['轮毂', '卡钳', '制动盘', '刹车盘']) {
      input.value = term
      input.dispatchEvent(new Event('input'))
      await nextTick()
      expect(labels(), term).toHaveLength(4)
      expect(labels().every((label) => label?.includes('与制动'))).toBe(true)
    }
    group.value = ''
    group.dispatchEvent(new Event('change'))
    for (const term of ['前灯', '前大灯', '大灯', '尾灯', '后尾灯']) {
      input.value = term
      input.dispatchEvent(new Event('input'))
      await nextTick()
      expect(labels(), term).toEqual(
        term.includes('尾') ? ['左尾灯总成', '右尾灯总成'] : ['左前大灯总成', '右前大灯总成'],
      )
    }
  })

  it('uses one selected assembly for isolation, individual layers and a return to the car', async () => {
    const product = parseProduct(
      JSON.parse(
        readFileSync('server/src/main/resources/presentations/reventon-workbench-v1.json', 'utf8'),
      ),
    )
    const { store, pinia } = setupStore(product)
    const wheel = product.presentation.hotspots.find((h) => h.node === 'Motion__Wheel_1_1')!
    store.focus(wheel.id)
    const root = mountWithPinia(pinia, () =>
      h(GalleryInspector, { panel: 'details', part: store.hotspot, returnView: 'perspective' }),
    )
    const press = async (label: string) => {
      const button = [...root.querySelectorAll('button')].find(
        (b) => b.textContent?.trim() === label,
      )!
      button.click()
      await nextTick()
    }
    await nextTick()
    expect(root.querySelectorAll('.car-layers button')).toHaveLength(9)
    await press('单独查看')
    expect(store.partScope).toBe('assembly')
    await press('制动盘与盘帽')
    expect(root.textContent).toContain('盘面连接件随盘保留')
    expect(store.partScope).toBe('disc')
    store.motion('play', 'explore-parts', 1)
    store.orbit('horizontal', 1)
    expect(store.partScope).toBe('disc')
    expect(store.selectedPart).toBe(wheel.id)
    await press('完整总成')
    expect(store.partScope).toBe('assembly')
    await press('放回整车')
    expect(store.partScope).toBe('')
    expect(store.selectedPart).toBe(wheel.id)
    await press('轮胎')
    expect(store.partScope).toBe('tyre')
    await press('回到本段')
    expect(store.partScope).toBe('')
    expect(store.selectedPart).toBe('')
    expect(store.viewId).toBe('perspective')
  })

  it('renders floating 5-paint bar with silver default and switches all 5 car paints', async () => {
    window.history.replaceState(null, '', '/?product=reventon&renderPipeline=showcase')
    const { pinia, store } = setupStore(makeReventonProduct())
    store.carPaintAvailable = true
    const root = mountWithPinia(pinia, () => h(GalleryCarPaints))
    await nextTick()

    const swatches = [...root.querySelectorAll<HTMLButtonElement>('.museum-paint-swatch')]
    expect(swatches).toHaveLength(5)
    expect(swatches.map((btn) => btn.getAttribute('aria-label'))).toEqual(
      carPaintChoices.map((c) => c.name),
    )
    expect(swatches[0]?.getAttribute('aria-pressed')).toBe('true')
    expect(root.querySelector('.museum-paint-label')?.textContent).toBe('亮银金属')

    for (const choice of carPaintChoices) {
      const btn = swatches.find((item) => item.getAttribute('aria-label') === choice.name)!
      btn.click()
      await nextTick()
      expect(store.finishId).toBe(`@car-paint/${choice.id}`)
      expect(btn.getAttribute('aria-pressed')).toBe('true')
      expect(root.querySelector('.museum-paint-label')?.textContent).toBe(choice.name)
    }

    store.carPaintAvailable = false
    await nextTick()
    expect(root.querySelector('.museum-paint-bar')).toBeNull()
  })

  it('renders mood switcher, status/retry, mute toggle, and keyboard badge in GalleryStudioMood', async () => {
    const { pinia, store } = setupStore(makeTypewriterProduct())
    store.supportsShowcaseMood = true
    store.hasKeyboardStrike = true
    const root = mountWithPinia(pinia, () => h(GalleryStudioMood))
    await nextTick()

    const moodButtons = [...root.querySelectorAll<HTMLButtonElement>('.museum-mood-segment button')]
    expect(moodButtons.map((b) => b.textContent?.trim())).toEqual(['展厅', '明亮', '暖夜'])
    expect(moodButtons[0]?.getAttribute('aria-pressed')).toBe('true')

    moodButtons[1]?.click()
    await nextTick()
    expect(store.showcaseMood).toBe('light')
    expect(moodButtons[1]?.getAttribute('aria-pressed')).toBe('true')

    moodButtons[2]?.click()
    await nextTick()
    expect(store.showcaseMood).toBe('dark')

    store.studioEnvStatus = { phase: 'loading' }
    await nextTick()
    expect(root.querySelector('[role="status"]')?.textContent?.trim()).toBe('正在切换环境…')

    store.studioEnvStatus = { phase: 'error', error: 'load failed' }
    await nextTick()
    const retryBtn = root.querySelector<HTMLButtonElement>('.museum-mood-status.is-error')!
    expect(retryBtn.textContent?.trim()).toBe('环境加载失败，重试')
    const prevRetry = store.studioEnvRetry
    retryBtn.click()
    await nextTick()
    expect(store.studioEnvRetry).toBe(prevRetry + 1)

    const soundBtn = root.querySelector<HTMLButtonElement>('.museum-sound-toggle')!
    expect(soundBtn.getAttribute('aria-label')).toBe('关闭打字音效')
    expect(soundBtn.getAttribute('aria-pressed')).toBe('false')
    soundBtn.click()
    await nextTick()
    expect(store.soundMuted).toBe(true)
    expect(soundBtn.getAttribute('aria-pressed')).toBe('true')
    expect(soundBtn.getAttribute('aria-label')).toBe('开启打字音效')
    expect(root.querySelector('.museum-keyboard-badge')?.textContent).toContain('键盘可试打')
  })

  it('promotes guide button in GalleryTools and isolates guide vs finishes vs more in GalleryInspector', async () => {
    const { pinia, store } = setupStore(makeReventonProduct())
    store.carPaintAvailable = true
    const panel = ref('finishes')
    const onPanel = vi.fn((next: string) => {
      panel.value = next
    })
    const root = mountWithPinia(pinia, () =>
      h('div', [
        h(GalleryTools, { panel: panel.value, onPanel }),
        h(GalleryInspector, { panel: panel.value, returnView: 'perspective' }),
      ]),
    )
    await nextTick()

    const guideTool = [...root.querySelectorAll<HTMLButtonElement>('.museum-tools button')].find(
      (b) => b.textContent?.includes('导览'),
    )
    expect(guideTool).toBeDefined()
    guideTool!.click()
    expect(onPanel).toHaveBeenCalledWith('guide')

    // Finishes hides redundant legacy finishes list when carPaintAvailable is true
    expect(root.querySelectorAll('.museum-inspector .museum-option-list li')).toHaveLength(0)
    expect(root.querySelectorAll('.museum-inspector .wb-finishes button')).toHaveLength(5)

    // Switch to guide panel
    panel.value = 'guide'
    await nextTick()
    expect(root.querySelector('#museum-inspector-title')?.textContent).toBe('展品导览')
    expect(root.querySelectorAll('.museum-guide-steps button')).toHaveLength(3)

    // Start guide at step 1
    store.guide(0)
    await nextTick()
    expect(root.querySelector('.museum-guide-progress')?.textContent?.trim()).toBe('第 1 / 3 步')
    expect(root.querySelector('.museum-inspector h3')?.textContent).toBe('楔形车身与进气')

    const nextBtn = [
      ...root.querySelectorAll<HTMLButtonElement>('.museum-guide-actions button'),
    ].find((b) => b.textContent?.trim() === '下一步')!
    nextBtn.click()
    await nextTick()
    expect(root.querySelector('.museum-guide-progress')?.textContent?.trim()).toBe('第 2 / 3 步')

    // Looking around keeps the current step and navigation.
    store.manual('camera')
    await nextTick()
    expect(store.guideStep).toBe(1)
    expect(root.querySelector('.museum-guide-progress')?.textContent?.trim()).toBe('第 2 / 3 步')
    nextBtn.click()
    await nextTick()
    expect(store.guideStep).toBe(2)
    expect(root.querySelector('.museum-guide-progress')?.textContent?.trim()).toBe('第 3 / 3 步')

    // More panel contains only restore/reset/poster actions
    panel.value = 'more'
    await nextTick()
    expect(root.querySelector('#museum-inspector-title')?.textContent).toBe('更多操作')
    const moreLabels = [...root.querySelectorAll('.museum-inspector-body button')].map((b) =>
      b.textContent?.trim(),
    )
    expect(moreLabels).toEqual(['复原结构', '还原展品', '回到封面'])
  })

  it('renders all 5 paints in WorkbenchCarPaints', async () => {
    const { pinia, store } = setupStore(makeReventonProduct())
    store.carPaintAvailable = true
    const root = mountWithPinia(pinia, () => h(WorkbenchCarPaints, { initial: 'silver' }))
    await nextTick()
    const buttons = [...root.querySelectorAll<HTMLButtonElement>('.wb-finishes button')]
    expect(buttons).toHaveLength(5)
    expect(buttons[0]?.getAttribute('aria-pressed')).toBe('true')
  })

  it('auto-starts guide on ExhibitionViewer, preserves guide panel on hotspot steps, and wires keyboard bridge', async () => {
    const product = makeTypewriterProduct()
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useWorkbenchStore()
    vi.spyOn(store, 'select').mockImplementation(async () => {
      store.preview(product)
      store.ready(store.slug, store.revision)
      store.hasKeyboardStrike = true
      store.supportsShowcaseMood = true
    })
    const suspended = ref(false)
    const root = mountWithPinia(pinia, () =>
      h(ExhibitionViewer, {
        slug: 'typewriter-study',
        immersive: true,
        suspended: suspended.value,
      }),
    )
    await nextTick()
    await nextTick()

    expect(root.querySelector('.museum-hint')?.textContent?.trim()).toBe(
      '拖动旋转 · 滚轮缩放 · 键盘试打',
    )
    expect(root.querySelector('.museum-mood-bar')).not.toBeNull()
    const viewerRoot = root.querySelector('.museum-live')
    expect(viewerRoot?.getAttribute('data-showcase-mood')).toBe('bay')
    store.setShowcaseMood('light')
    await nextTick()
    expect(viewerRoot?.getAttribute('data-showcase-mood')).toBe('light')
    store.setShowcaseMood('dark')
    await nextTick()
    expect(viewerRoot?.getAttribute('data-showcase-mood')).toBe('dark')

    // Click top-level 导览 tool button -> opens guide AND starts Step 1 even though Step 1 has hotspotId
    const guideButton = [...root.querySelectorAll<HTMLButtonElement>('.museum-tools button')].find(
      (b) => b.textContent?.includes('导览'),
    )!
    guideButton.click()
    await nextTick()
    await nextTick()

    expect(store.guideStep).toBe(0)
    expect(root.querySelector('#museum-inspector-title')?.textContent).toBe('展品导览')
    expect(root.querySelector('.museum-guide-progress')?.textContent?.trim()).toBe('第 1 / 2 步')

    // Keyboard bridge strikes key when active, ignores when suspended
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA', key: 'a', bubbles: true }))
    expect(store.keyStrike.channel).toBe('__strike_idx_23')
    const prevRevision = store.keyStrike.revision

    suspended.value = true
    await nextTick()
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyS', key: 's', bubbles: true }))
    expect(store.keyStrike.revision).toBe(prevRevision)
  })
})
