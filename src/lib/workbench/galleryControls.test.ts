// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { afterEach, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick, onScopeDispose, watch } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { Group } from 'three'
import { gsap } from 'gsap'
import GalleryControls from '@/components/gallery/GalleryControls.vue'
import { useWorkbenchStore } from '@/stores/workbench'
import { parseProduct } from './api'
import { provideMotionSession } from './motionSession'
import { createMotionPlayback } from './motionPlayback'
import { progressActions } from './motionConfig'
import { pianoMotionSteps } from './exhibitionMotion'
import type { SceneAdapter } from './adapter'
import type { Action, GlbSource, ProgressAction, WorkbenchProduct } from './types'

const samples: unknown[] = JSON.parse(
  readFileSync('server/src/main/resources/samples/progress-products.json', 'utf8'),
)
const close: (() => void)[] = []
afterEach(() => {
  close.splice(0).forEach((dispose) => dispose())
})
function exhibit(actions: Action[], car = false): WorkbenchProduct {
  const base = parseProduct(samples[1])
  if (base.presentation.version === 1) throw new Error('Expected the progress fixture')
  const carSource: GlbSource = {
    kind: 'glb',
    adapter: 'reventon-v1',
    bundle: { id: 'fixture', manifest: '/fixture.json', version: 1, sha256: 'fixture' },
    transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: 1 },
    finishMaterials: [],
    explode: [],
  }
  return {
    ...base,
    presentation: {
      ...base.presentation,
      actions,
      source: car ? carSource : base.presentation.source,
      views: [
        'perspective',
        'structure',
        'knoll',
        'car-cabin',
        ...pianoMotionSteps.map((s) => s.view!),
      ]
        .filter((id, index, ids) => ids.indexOf(id) === index)
        .map((id) => ({ id, label: id, position: [1, 1, 1], target: [0, 0, 0] })),
    },
  }
}
function chapter(program: 'typewriter-layout-v1' | 'piano-sound-path-v1'): ProgressAction {
  return {
    id: 'structure-motion',
    label: '结构探索',
    kind: 'progress',
    node: 'body',
    motion: {
      duration: 7,
      openLabel: '展开',
      closeLabel: '合拢',
      program: { type: program, file: '/rig.json' },
    },
  }
}
function independent(id: string, label: string): ProgressAction {
  return {
    id,
    label,
    kind: 'progress',
    node: 'body',
    motion: {
      duration: 2,
      openLabel: label,
      closeLabel: '复原' + label,
      tracks: [{ node: 'body', type: 'translate', offset: [1, 0, 0], range: [0, 1] }],
    },
  }
}
function mount(product: WorkbenchProduct, reduced = false) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const store = useWorkbenchStore()
  store.preview(product)
  store.ready(store.slug, store.revision)
  const root = document.createElement('div')
  document.body.append(root)
  const view = vi.fn()
  const adapter: SceneAdapter = {
    root: new Group(),
    nodes: new Map(),
    pose: {},
    apply: vi.fn(),
    setFinish: vi.fn(),
    point: () => undefined,
    dispose: vi.fn(),
  }
  let playback!: ReturnType<typeof createMotionPlayback>
  const app = createApp(
    defineComponent({
      setup() {
        const session = provideMotionSession(store)
        playback = createMotionPlayback(
          adapter,
          progressActions(product.presentation),
          vi.fn(),
          (id, state) => session.report(store.slug, store.revision, id, state),
          () => reduced,
        )
        watch(
          () => store.motionCommand,
          (command) => playback.command(command),
          { flush: 'sync' },
        )
        onScopeDispose(() => playback.dispose())
        return () => h(GalleryControls, { onView: view })
      },
    }),
  )
  app.use(pinia)
  app.mount(root)
  close.push(() => {
    app.unmount()
    root.remove()
  })
  const button = (label: string) => {
    const found = [...root.querySelectorAll('button')].find(
      (item) => item.getAttribute('aria-label') === label || item.textContent?.trim() === label,
    )
    if (!found) throw new Error('Missing control: ' + label)
    return found
  }
  const input = (id: string) => root.querySelector<HTMLInputElement>('#museum-progress-' + id)!
  const seek = async (id: string, value: number) => {
    input(id).value = String(value)
    input(id).dispatchEvent(new Event('input', { bubbles: true }))
    await nextTick()
  }
  return { root, store, adapter, playback: () => playback, button, input, seek, view }
}
function activeTween() {
  const tween = gsap.globalTimeline
    .getChildren()
    .find(
      (child): child is gsap.core.Tween =>
        'targets' in child &&
        child.targets().some((target: object) => 'playing' in target && target.playing === true),
    )
  if (!tween) throw new Error('Missing active structure tween')
  return tween
}

it('keeps the three milestones and special action while exact manual seeks stop the previous tween without showing pause', async () => {
  const action = chapter('typewriter-layout-v1')
  const item = mount(
    exhibit([action, { id: 'strike', label: '击发字杆', kind: 'pulse', node: 'body' }]),
  )
  for (const label of ['整机', '分层', '平铺', '击发字杆']) expect(item.button(label)).toBeDefined()
  item.button('分层').click()
  await nextTick()
  expect(item.store.motionCommand).toMatchObject({ operation: 'play', value: 0.6 })
  const tween = activeTween()
  tween.totalTime(0.5)
  await item.seek(action.id, 37.4)
  expect(tween.parent).toBeNull()
  expect(item.adapter.pose[action.id]).toBeCloseTo(0.374)
  expect(item.root.querySelector('output')?.textContent).toBe('37.4%')
  expect(item.button('整机').getAttribute('aria-pressed')).toBe('false')
  expect(item.button('分层').getAttribute('aria-pressed')).toBe('false')
  expect(item.button('平铺').getAttribute('aria-pressed')).toBe('false')
  expect(item.root.querySelector('[role="status"]')?.textContent?.trim()).toBe('自由观察')
  expect(item.root.querySelector('.museum-playback')?.classList.contains('is-idle')).toBe(true)
  for (const percent of [81.2, 0, 100, 60, 37.4]) {
    await item.seek(action.id, percent)
    expect(item.adapter.pose[action.id]).toBeCloseTo(percent / 100)
    expect(item.root.querySelector('.museum-playback')?.classList.contains('is-idle')).toBe(true)
  }
  item.button('击发字杆').click()
  expect(item.store.pulse.id).toBe('strike')
})

it('retains eight piano chapters, matches quantized 0.1% slider positions, and finds adjacent chapters', async () => {
  const action = chapter('piano-sound-path-v1')
  const item = mount(exhibit([action]))
  expect(item.root.querySelectorAll('.museum-chapter-numbers button')).toHaveLength(8)
  await item.seek(action.id, 14.3)
  expect(item.button('剖切').getAttribute('aria-pressed')).toBe('true')
  expect(item.root.querySelector('[role="status"]')?.textContent?.trim()).toBe('剖切')
  await item.seek(action.id, 42.9)
  expect(item.button('击弦机构').getAttribute('aria-pressed')).toBe('true')
  expect(item.root.querySelector('[role="status"]')?.textContent?.trim()).toBe('击弦机构')
  await item.seek(action.id, 37.4)
  expect(item.button('整机').getAttribute('aria-pressed')).toBe('false')
  expect(item.root.querySelector('[role="status"]')?.textContent?.trim()).toBe('自由观察')
  item.button('上一章').click()
  expect(item.store.motionCommand.value).toBeCloseTo(2 / 7)
  await item.seek(action.id, 37.4)
  item.button('下一章').click()
  expect(item.store.motionCommand.value).toBeCloseTo(3 / 7)
  await item.seek(action.id, 100)
  expect(item.button('下一章').disabled).toBe(true)
  await item.seek(action.id, 0)
  expect(item.button('上一章').disabled).toBe(true)
})

it('composes independent car ranges, reports real car status, auto-opens doors for cabin, and keeps the other channel moving while seeking', async () => {
  const item = mount(
    exhibit(
      [independent('open-doors', '打开车门'), independent('explore-parts', '分离部件')],
      true,
    ),
  )
  expect(item.root.querySelectorAll('input[type="range"]')).toHaveLength(2)
  expect(item.root.querySelector('[role="status"]')?.textContent?.trim()).toBe('整车')
  expect(item.button('观察座舱').disabled).toBe(false)
  item.button('观察座舱').click()
  await nextTick()
  expect(item.store.motionCommand).toMatchObject({
    operation: 'play',
    id: 'open-doors',
    value: 1,
  })
  expect(item.view).toHaveBeenCalledWith('car-cabin')
  await item.seek('open-doors', 37.4)
  await item.seek('explore-parts', 68.2)
  expect(item.adapter.pose['open-doors']).toBeCloseTo(0.374)
  expect(item.adapter.pose['explore-parts']).toBeCloseTo(0.682)
  expect(item.root.querySelector('[role="status"]')?.textContent?.trim()).toBe(
    '双门 37% · 分离 68%',
  )
  await item.seek('open-doors', 100)
  await item.seek('explore-parts', 0)
  expect(item.root.querySelector('[role="status"]')?.textContent?.trim()).toBe('双门已打开')
  await item.seek('open-doors', 0)
  await item.seek('explore-parts', 100)
  expect(item.root.querySelector('[role="status"]')?.textContent?.trim()).toBe('部件已分离')
  await item.seek('open-doors', 100)
  expect(item.root.querySelector('[role="status"]')?.textContent?.trim()).toBe(
    '双门已开 · 部件已分离',
  )
  item.button('关闭打开车门' in item ? '关闭打开车门' : '复原打开车门').click()
  await nextTick()
  const tween = activeTween()
  item.input('explore-parts').dispatchEvent(new Event('pointerdown', { bubbles: true }))
  expect(tween.parent).not.toBeNull()
  await item.seek('explore-parts', 25.5)
  tween.progress(0.5)
  expect(item.adapter.pose['open-doors']).toBeCloseTo(0.5)
  expect(item.adapter.pose['explore-parts']).toBeCloseTo(0.255)
  tween.progress(1)
  await nextTick()
  expect(item.root.querySelector('.museum-playback')?.classList.contains('is-idle')).toBe(true)
})

it('pauses and resumes both concurrent channels, including opposite directions', async () => {
  const item = mount(
    exhibit(
      [independent('open-doors', '打开车门'), independent('explore-parts', '分离部件')],
      true,
    ),
  )
  await item.seek('explore-parts', 100)
  item.button('打开车门').click()
  item.button('复原分离部件').click()
  await nextTick()
  const motions = () =>
    gsap.globalTimeline
      .getChildren()
      .filter(
        (t): t is gsap.core.Tween =>
          'targets' in t &&
          t.targets().some((obj: object) => 'playing' in obj && obj.playing === true),
      )
  expect(motions()).toHaveLength(2)
  motions().forEach((t) => t.progress(0.4))
  item.button('暂停').click()
  await nextTick()
  expect(motions()).toHaveLength(0)
  expect(item.adapter.pose['open-doors']).toBeCloseTo(0.4)
  expect(item.adapter.pose['explore-parts']).toBeCloseTo(0.6)
  item.button('继续').click()
  await nextTick()
  expect(motions()).toHaveLength(2)
  motions().forEach((t) => t.progress(1))
  await nextTick()
  expect(item.adapter.pose['open-doors']).toBe(1)
  expect(item.adapter.pose['explore-parts']).toBe(0)
  expect(item.root.querySelector('.museum-playback')?.classList.contains('is-idle')).toBe(true)
})

it('keeps resume for explicit pause and leaves native range keys available', async () => {
  const action = chapter('typewriter-layout-v1')
  const item = mount(exhibit([action]))
  item.button('平铺').click()
  await nextTick()
  activeTween().totalTime(0.5)
  item.store.manual('camera')
  await nextTick()
  expect(item.root.querySelector('[role="status"]')?.textContent).toContain('播放中')
  item.button('暂停').click()
  await nextTick()
  expect(item.root.querySelector('.museum-playback')?.classList.contains('is-idle')).toBe(false)
  expect(item.root.querySelector('[role="status"]')?.textContent).toContain('已暂停')
  item.button('继续').click()
  await nextTick()
  expect(item.store.motionCommand).toMatchObject({ operation: 'resume', id: action.id })
  expect(activeTween()).toBeDefined()
  item.playback().pauseAll()
  await nextTick()
  await item.seek(action.id, 50)
  expect(item.root.querySelector('.museum-playback')?.classList.contains('is-idle')).toBe(true)
  expect(item.root.querySelector('[role="status"]')?.textContent?.trim()).toBe('自由观察')
  const input = item.input(action.id)
  expect([input.min, input.max, input.step]).toEqual(['0', '100', '0.1'])
  expect(item.root.querySelector(`label[for="${input.id}"]`)?.textContent).toBe('结构进度')
  const bubble = vi.fn()
  item.root.addEventListener('keydown', bubble)
  const key = new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })
  input.dispatchEvent(key)
  expect(key.defaultPrevented).toBe(false)
  expect(bubble).not.toHaveBeenCalled()
})

it('keeps the playback slot fixed and reaches reduced-motion milestones without a tween', async () => {
  const action = chapter('typewriter-layout-v1')
  const item = mount(exhibit([action]), true)
  const slot = item.root.querySelector('.museum-playback')!
  expect(slot.classList.contains('is-idle')).toBe(true)
  item.button('分层').click()
  await nextTick()
  expect(item.adapter.pose[action.id]).toBe(0.6)
  expect(item.root.querySelector('output')?.textContent).toBe('60.0%')
  expect(item.root.querySelector('.museum-playback')).toBe(slot)
  expect(slot.classList.contains('is-idle')).toBe(true)
})

it('replays only the selected assembly window on the car slider without changing the door angle', async () => {
  const product = parseProduct(
    JSON.parse(
      readFileSync('server/src/main/resources/presentations/reventon-workbench-v1.json', 'utf8'),
    ),
  )
  const item = mount(product, true)
  await item.seek('open-doors', 53)
  item.button('拆解至灯组 · 44%').click()
  expect(item.adapter.pose['explore-parts']).toBe(0.44)
  await item.seek('explore-parts', 100)
  item.store.focus('wheel_1_1')
  item.store.inspectScope('disc')
  await nextTick()
  expect(item.root.querySelector('.museum-part-range')?.textContent).toContain('35–61%')
  item.button('展开本组').click()
  expect(item.store.partScope).toBe('assembly')
  expect(item.adapter.pose['explore-parts']).toBe(0.61)
  item.button('合拢本组').click()
  expect(item.adapter.pose['explore-parts']).toBe(0.35)
  expect(item.adapter.pose['open-doors']).toBe(0.53)
  item.store.view()
  await nextTick()
  expect(item.root.querySelector('.museum-part-range')).toBeNull()
  expect(item.root.querySelectorAll('.museum-milestones button')).toHaveLength(6)
})
