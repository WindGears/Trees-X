<script setup lang="ts">
import { computed, nextTick, onMounted, onScopeDispose, ref, watch } from 'vue'
import GalleryControls from '@/components/gallery/GalleryControls.vue'
import GalleryTools from '@/components/gallery/GalleryTools.vue'
import GalleryInspector from '@/components/gallery/GalleryInspector.vue'
import GalleryCarPaints from '@/components/gallery/GalleryCarPaints.vue'
import GalleryStudioMood from '@/components/gallery/GalleryStudioMood.vue'
import { useExplorationTelemetry } from '@/composables/useExplorationTelemetry'
import { useWorkbenchStore } from '@/stores/workbench'
import type { ExhibitionPoster } from '@/lib/workbench/exhibition'
import { provideMotionSession } from '@/lib/workbench/motionSession'
import { progressActions } from '@/lib/workbench/motionConfig'
import { isAuditedTypewriterSource } from '@/lib/workbench/typewriterCandidate'
import { createTypewriterKeyboardBridge } from '@/lib/workbench/typewriterKeyboard'
import {
  representativeTypebar,
  typebarInspectionOffset,
} from '@/lib/workbench/typewriterInspection'
import WorkbenchStage from './WorkbenchStage.vue'
import ExhibitionControls from './ExhibitionControls.vue'
import ExhibitionPartDetail from './ExhibitionPartDetail.vue'
import '@/assets/styles/workbench.css'
import '@/assets/styles/workbench-accessibility.css'
import '@/assets/styles/workbench-exhibition.css'

const props = defineProps<{
  slug: string
  exhibit?: ExhibitionPoster
  immersive?: boolean
  suspended?: boolean
}>()
const emit = defineEmits<{ overview: []; poster: []; mounted: []; compact: [value: boolean] }>()
const activePanel = ref('')
const inspector = ref<InstanceType<typeof GalleryInspector>>()
const dismissedPart = ref('')
let focusReturn: HTMLElement | null = null
const store = useWorkbenchStore()
useExplorationTelemetry(store)
const session = provideMotionSession(store)
const keyboard = createTypewriterKeyboardBridge({
  enabled: () => Boolean(!props.suspended && store.available && store.hasKeyboardStrike),
  muted: () => store.soundMuted,
  onStrike: (channel) => store.strikeKey(channel),
})
const chapterView = ref('perspective')
const pendingId = ref('')
const revealId = ref('')
const query = new URLSearchParams(location.search)
if (!query.has('renderPipeline')) query.set('renderPipeline', 'showcase')
const renderSearch = query.toString()
const layout = computed(() => {
  const presentation = store.presentation
  const source = presentation?.source
  if (
    !presentation ||
    store.slug !== 'typewriter-study' ||
    source?.kind !== 'glb' ||
    !isAuditedTypewriterSource(source)
  )
    return
  return progressActions(presentation).find(
    (action) => action.motion.program?.type === 'typewriter-layout-v1',
  )
})
const layoutMotion = computed(() =>
  layout.value ? session.states.value[layout.value.id] : undefined,
)
const part = computed(() =>
  pendingId.value
    ? store.presentation?.hotspots.find((item) => item.id === pendingId.value)
    : store.hotspot,
)
const carMarkers = computed(() => {
  const source = store.presentation?.source
  if (source?.kind !== 'glb' || source.adapter !== 'reventon-v1') return
  const view = store.presentation?.guide[store.guideStep]?.view ?? store.viewId
  const split = session.states.value['explore-parts']?.progress ?? 0
  if (view === 'car-wheel') return ['右前轮']
  if (view === 'car-engine') return ['V12 发动机', '百叶后舱盖']
  if (view === 'car-cabin' || split === 0) return ['右侧车门', '座舱驾驶座椅']
  if (split < 0.3) return ['前舱盖', '右侧车门', '后扩散器', '百叶后舱盖']
  if (split < 0.68) return ['右前轮', '前风挡', '右侧车门', '百叶后舱盖']
  return ['V12 发动机', '座舱驾驶座椅', '右前轮', '百叶后舱盖']
})
const markers = computed(() => {
  if (part.value) return 0
  const states = Object.values(session.states.value)
  return states.some((state) => state.progress > 0.02 || state.playing)
    ? (carMarkers.value?.length ?? 5)
    : 0
})
const markerNames: Record<string, readonly string[]> = {
  structure: ['字杆', '按键', '色带', '机架'],
  knoll: ['字杆', '按键', '色带', '滚筒', '机架'],
  'piano-section': ['主琴盖', '弧形琴壳', '键盘框架'],
  'piano-keys': ['键盘框架', '击弦机构'],
  'piano-action': ['击弦机构', '键盘框架', '弦桥'],
  'piano-strings': ['铸铁板', '弦列', '弦桥'],
  'piano-soundboard': ['音板', '弦桥'],
  'piano-dampers': ['踏板', '击弦机构', '音板'],
  'car-cabin': ['座舱', '左侧车门', '右侧车门'],
  'car-structure': ['楔形车身', '前轮', '后轮', '后舱盖'],
}
const compact = computed(
  () =>
    store.available &&
    (Boolean(store.selectedPart) ||
      Boolean(activePanel.value) ||
      Object.values(session.states.value).some((s) => s.progress > 0.02 || s.playing)),
)
watch(compact, (value) => emit('compact', value), { immediate: true })

function inspect(id: string) {
  if (!store.available || !store.presentation?.hotspots.some((item) => item.id === id)) return
  revealId.value = ''
  dismissedPart.value = ''
  if (props.immersive) {
    activePanel.value = 'details'
    void nextTick(() => inspector.value?.focusClose())
  }
  const state = layoutMotion.value
  if (
    layout.value &&
    id === representativeTypebar &&
    (!state || state.playing || !typebarInspectionOffset(state.progress))
  ) {
    pendingId.value = id
    store.manual()
    return
  }
  pendingId.value = ''
  store.focus(id)
}

function reveal(id: string) {
  if (!layout.value) return
  revealId.value = id
  pendingId.value = ''
  chapterView.value = 'structure'
  store.view('structure')
  store.motion('play', layout.value.id, 0.6)
}

function dismiss() {
  revealId.value = ''
  pendingId.value = ''
  if (props.immersive) {
    if (store.partScope) store.view()
    dismissedPart.value = store.selectedPart
    activePanel.value = ''
    void nextTick(() => focusReturn?.isConnected && focusReturn.focus({ preventScroll: true }))
  } else if (store.hotspot) store.view(chapterView.value)
}
function togglePanel(panel: string) {
  focusReturn = document.activeElement instanceof HTMLElement ? document.activeElement : null
  pendingId.value = ''
  revealId.value = ''
  if (store.partScope) store.view()
  const next = activePanel.value === panel ? '' : panel
  activePanel.value = next
  if (
    next === 'guide' &&
    store.guideStep < 0 &&
    store.presentation?.guide.length &&
    !Object.values(session.states.value).some((s) => s.playing || s.paused || s.progress > 0)
  )
    store.guide(0)
  if (next) void nextTick(() => inspector.value?.focusClose())
}
watch(
  () => props.suspended,
  (hidden) => {
    if (hidden) store.manual()
  },
)
watch(
  () => store.selectedPart,
  (id) => {
    if (props.immersive && id && id !== dismissedPart.value && store.guideStep < 0)
      activePanel.value = 'details'
  },
)

function navigateChapter(view: string) {
  chapterView.value = view
  activePanel.value = ''
  dismissedPart.value = ''
  pendingId.value = ''
  revealId.value = ''
}

watch(layoutMotion, (state) => {
  if (revealId.value && state && !state.playing && Math.abs(state.progress - 0.6) < 0.001)
    inspect(revealId.value)
})
watch(
  () => props.slug,
  (slug) => {
    navigateChapter('perspective')
    void store.select(slug)
  },
  { immediate: true, flush: 'sync' },
)
onMounted(() => emit('mounted'))
onScopeDispose(() => {
  keyboard.dispose()
  emit('compact', false)
  store.dispose()
})
</script>

<template>
  <div
    :class="
      immersive
        ? ['workbench', 'exhibit-live', 'museum-live']
        : ['workbench', 'wb-exhibition', 'exhibit-live']
    "
    :data-status="store.status"
    :data-slug="store.slug"
    :data-showcase-mood="store.supportsShowcaseMood ? store.showcaseMood : undefined"
  >
    <div class="exhibit-live-stage" @keydown.esc="dismiss">
      <WorkbenchStage
        :exhibit="exhibit"
        :inspect-part="inspect"
        :marker-limit="markers"
        :marker-names="carMarkers ?? markerNames[chapterView]"
        :render-search="renderSearch"
        :suspended="suspended"
        :gallery="immersive"
        :inspector="immersive && Boolean(activePanel)"
        :immersive="immersive"
        exhibition
        @overview="emit('overview')"
      />
      <ExhibitionPartDetail
        v-if="!immersive"
        :part="part"
        :current-view="chapterView"
        :requires-expansion="Boolean(pendingId)"
        @dismiss="dismiss"
        @reveal="reveal"
      />
      <GalleryInspector
        v-else
        ref="inspector"
        :panel="activePanel"
        :part="activePanel === 'details' ? part : undefined"
        :requires-expansion="Boolean(pendingId)"
        :return-view="chapterView"
        @close="dismiss"
        @focus="inspect"
        @list="togglePanel('parts')"
        @reveal="reveal"
        @poster="emit('poster')"
      />
    </div>
    <ExhibitionControls
      v-if="store.available && !immersive"
      :key="store.revision"
      @focus="inspect"
      @view="navigateChapter"
    />
    <template v-if="store.available && immersive">
      <GalleryControls :key="store.revision" @view="navigateChapter" />
      <GalleryCarPaints />
      <GalleryStudioMood />
      <GalleryTools :panel="activePanel" @panel="togglePanel" />
      <p class="museum-hint">
        {{ store.hasKeyboardStrike ? '拖动旋转 · 滚轮缩放 · 键盘试打' : '拖动旋转 · 滚轮缩放' }}
      </p>
    </template>
  </div>
</template>
