<script setup lang="ts">
import { computed } from 'vue'
import { Box, List, Play } from '@lucide/vue'
import { useWorkbenchStore } from '@/stores/workbench'
import { useMotionSession } from '@/lib/workbench/motionSession'
import {
  chainStart,
  chainPeak,
  chainEnd,
  isNotePart,
  isSustainPart,
  pedalStart,
  pedalPeak,
  pedalEnd,
} from '@/lib/workbench/pianoCandidate'
import type { Hotspot } from '@/lib/workbench/types'

const props = defineProps<{ part: Hotspot }>()
defineEmits<{ list: []; chapter: [] }>()
const store = useWorkbenchStore()
const session = useMotionSession()
const action = computed(() => store.presentation?.structureActionId)
const note = computed(() => isNotePart(props.part.node))
const pedal = computed(() => isSustainPart(props.part.node))
const held = computed(() => Math.abs((playback.value?.progress ?? 0) - pedalPeak / 7) < 0.0001)
const playback = computed(() => session.states.value[action.value ?? ''])
const connected = computed(() => store.partScope === 'linkage')
function trial() {
  const id = action.value
  if (!id || playback.value?.playing) return
  if (!connected.value) store.inspectScope('linkage')
  if (pedal.value) {
    if (held.value) store.motion('play', id, pedalEnd / 7)
    else {
      store.motion('seek', id, pedalStart / 7)
      store.motion('play', id, pedalPeak / 7)
    }
    return
  }
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const atRest = Math.abs((playback.value?.progress ?? 0) - chainPeak / 7) > 0.0001
    store.motion('seek', id, (atRest ? chainPeak : chainStart) / 7)
  } else {
    store.motion('seek', id, chainStart / 7)
    store.motion('play', id, chainEnd / 7)
  }
}
</script>

<template>
  <div class="museum-inspector-body piano-part">
    <p>{{ part.description }}</p>
    <button
      class="museum-primary"
      :aria-pressed="store.partScope === 'assembly'"
      @click="store.inspectScope(store.partScope === 'assembly' ? '' : 'assembly')"
    >
      <Box :size="16" aria-hidden="true" />{{
        store.partScope === 'assembly' ? '放回钢琴' : '单独查看'
      }}
    </button>
    <div v-if="note || pedal" class="actions">
      <button
        class="museum-button"
        :class="{ 'full-action': pedal && !connected }"
        :aria-pressed="connected"
        @click="store.inspectScope(connected ? '' : 'linkage')"
      >
        {{ connected ? '放回钢琴' : pedal ? '查看延音传动' : '查看本键传动' }}
      </button>
      <button
        v-if="note || connected"
        class="museum-button"
        :disabled="playback?.playing"
        @click="trial"
      >
        <Play :size="14" aria-hidden="true" /><span v-if="pedal">{{
          held ? '松开右踏板' : '踩下右踏板'
        }}</span>
        <template v-else
          ><span class="play-label">试按本键</span
          ><span class="step-label">切换击弦位置</span></template
        >
      </button>
    </div>
    <p v-if="connected && pedal" class="caption">
      沿右踏板向上看顶杆和延音托架。其余两只踏板暂时隐藏。
    </p>
    <p v-else-if="connected" class="caption">
      横梁和底座只保留本键附近的截面。看顶杆如何推起滚轮，再从它下方让开。
    </p>
    <div class="actions">
      <button class="museum-button" @click="$emit('list')">
        <List :size="15" aria-hidden="true" />部件列表
      </button>
      <button class="museum-button" @click="$emit('chapter')">回到本段</button>
    </div>
  </div>
</template>

<style scoped>
.full-action {
  grid-column: 1/-1;
}
.piano-part p {
  margin: 0 0 16px;
  font-size: 14px;
}
.piano-part .caption {
  color: #beb9ae;
  font-size: 13px;
  margin: 12px 0 0;
}
.piano-part button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 40px;
  font-size: 14px;
}
.piano-part .museum-primary {
  border-radius: 10px;
}
.piano-part .museum-primary:hover,
.piano-part .museum-primary[aria-pressed='true'] {
  background: #ebcf93;
  color: #1c1912;
}
.piano-part .actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
  margin-top: 8px;
}
.piano-part .museum-button[aria-pressed='true'] {
  background: #d9be8326;
  color: #f1d8a5;
  box-shadow: inset 0 0 0 1px #d9be8375;
}
.piano-part .museum-button {
  padding: 5px 3px;
  border-radius: 8px;
}
.piano-part button:disabled {
  opacity: 0.52;
  cursor: default;
}
.step-label {
  display: none;
}
@media (prefers-reduced-motion: reduce) {
  .play-label {
    display: none;
  }
  .step-label {
    display: inline;
  }
}
</style>
