<script setup lang="ts">
import { computed } from 'vue'
import { Pause, Play, ChevronLeft, ChevronRight } from '@lucide/vue'
import { useWorkbenchStore } from '@/stores/workbench'
import { useMotionSession } from '@/lib/workbench/motionSession'
import { galleryInteraction } from '@/lib/workbench/galleryInteraction'
import ExhibitionChapterMenu from '@/components/workbench/ExhibitionChapterMenu.vue'
import GalleryProgress from './GalleryProgress.vue'
import '@/assets/styles/museum-progress.css'
const emit = defineEmits<{ view: [id: string] }>()
const store = useWorkbenchStore()
const session = useMotionSession()
const CHAPTER_TOLERANCE = 0.002
const descriptor = computed(() => galleryInteraction(store.presentation))
const state = computed(() =>
  descriptor.value.chapterMotion
    ? session.states.value[descriptor.value.chapterMotion.id]
    : undefined,
)
const chapterProgress = computed(() =>
  state.value?.playing ? state.value.target : (state.value?.progress ?? 0),
)
const selected = computed(() =>
  descriptor.value.steps.findIndex(
    (step) => Math.abs(step.value - chapterProgress.value) <= CHAPTER_TOLERANCE,
  ),
)
const previous = computed(() =>
  descriptor.value.steps.reduce(
    (prior, step, index) =>
      step.value < chapterProgress.value - CHAPTER_TOLERANCE ? index : prior,
    -1,
  ),
)
const next = computed(() =>
  descriptor.value.steps.findIndex(
    (step) => step.value > chapterProgress.value + CHAPTER_TOLERANCE,
  ),
)
const progressActions = computed(() => [
  ...(descriptor.value.chapterMotion ? [descriptor.value.chapterMotion] : []),
  ...descriptor.value.independent,
])
const playing = computed(() => Object.values(session.states.value).some((state) => state.playing))
const pending = computed(() => Object.values(session.states.value).some((state) => state.paused))
const playback = computed(() => playing.value || pending.value)
const idleStatus = computed(() => {
  if (descriptor.value.steps.length)
    return descriptor.value.steps[selected.value]?.label ?? '自由观察'
  if (!descriptor.value.independent.some((a) => a.id === 'open-doors' || a.id === 'explore-parts'))
    return '自由观察'
  const d = session.states.value['open-doors']?.progress ?? 0
  const s = session.states.value['explore-parts']?.progress ?? 0
  const doorsOpen = d >= 0.999
  const partsSplit = s >= 0.999
  if (doorsOpen && partsSplit) return '双门已开 · 部件已分离'
  if (doorsOpen && s <= 0.001) return '双门已打开'
  if (partsSplit && d <= 0.001) return '部件已分离'
  if (d <= 0.001 && s <= 0.001) return '整车'
  return `双门 ${Math.round(d * 100)}% · 分离 ${Math.round(s * 100)}%`
})
function go(index: number) {
  const { chapterMotion, steps } = descriptor.value
  const step = steps[index]
  if (!chapterMotion || !step) return
  if (step.view) {
    store.view(step.view)
    emit('view', step.view)
  }
  store.motion('play', chapterMotion.id, step.value)
}
function toggled(id: string) {
  const status = session.states.value[id]
  return (status?.playing ? status.target : (status?.progress ?? 0)) > 0.5
}
function toggle(id: string) {
  const target = toggled(id) ? 0 : 1
  store.motion('play', id, target)
}
function play() {
  const pause = playing.value
  for (const [id, state] of Object.entries(session.states.value)) {
    if (pause ? state.playing : state.paused) store.motion(pause ? 'pause' : 'resume', id)
  }
}
function hold(id: string) {
  if (session.states.value[id]?.playing) store.motion('pause', id)
}
function seek(id: string, value: number) {
  store.motion('seek', id, value)
}
function cabin() {
  if (!descriptor.value.cabin) return
  if ((session.states.value['open-doors']?.progress ?? 0) < 0.999) {
    store.motion('play', 'open-doors', 1)
  }
  store.view(descriptor.value.cabin.id)
  emit('view', descriptor.value.cabin.id)
}
</script>
<template>
  <section class="museum-controls" aria-label="展品操作">
    <div class="museum-control-panel">
      <p class="museum-action-status" role="status">
        {{ playing ? '播放中 · 可旋转和缩放' : pending ? '已暂停 · 可自由观察或继续' : idleStatus }}
      </p>
      <div v-if="progressActions.length" class="museum-progress-list">
        <GalleryProgress
          v-for="action in progressActions"
          :id="'museum-progress-' + action.id"
          :key="action.id"
          :label="action === descriptor.chapterMotion ? '结构进度' : action.label"
          :progress="session.states.value[action.id]?.progress ?? 0"
          :disabled="!store.available"
          @hold="hold(action.id)"
          @seek="seek(action.id, $event)"
        />
      </div>
      <div class="museum-dock" :class="{ 'museum-dock-numbered': descriptor.numbered }">
        <template v-if="descriptor.numbered">
          <button :disabled="previous < 0" aria-label="上一章" @click="go(previous)">
            <ChevronLeft :size="17" />
          </button>
          <ExhibitionChapterMenu :steps="descriptor.steps" :selected="selected" @select="go" />
          <button :disabled="next < 0" aria-label="下一章" @click="go(next)">
            <ChevronRight :size="17" />
          </button>
          <div class="museum-chapter-numbers" aria-label="章节直达">
            <button
              v-for="(step, index) in descriptor.steps"
              :key="step.value"
              :aria-label="step.label"
              :aria-pressed="selected === index"
              @click="go(index)"
            >
              {{ index + 1 }}
            </button>
          </div>
        </template>
        <template v-else
          ><button
            v-for="(step, index) in descriptor.steps"
            :key="step.value"
            :aria-pressed="selected === index"
            @click="go(index)"
          >
            {{ step.label }}
          </button></template
        >
        <button
          v-for="action in descriptor.independent"
          :key="action.id"
          :aria-pressed="toggled(action.id)"
          @click="toggle(action.id)"
        >
          {{ toggled(action.id) ? action.motion.closeLabel : action.motion.openLabel }}
        </button>
        <button
          v-for="action in descriptor.actions"
          :key="action.id"
          class="museum-strike"
          :aria-pressed="action.kind === 'toggle' ? Boolean(store.actions[action.id]) : undefined"
          @click="store.action(action.id)"
        >
          {{ action.label }}
        </button>
        <button v-if="descriptor.cabin" @click="cabin">观察座舱</button>
        <button
          class="museum-playback"
          :class="{ 'is-idle': !playback }"
          :disabled="!playback"
          :aria-hidden="!playback"
          :tabindex="playback ? 0 : -1"
          @click="play"
        >
          <component :is="playing ? Pause : Play" :size="15" />{{ playing ? '暂停' : '继续' }}
        </button>
      </div>
    </div>
  </section>
</template>
