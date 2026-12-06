<script setup lang="ts">
import { Keyboard, Volume2, VolumeX } from '@lucide/vue'
import { useWorkbenchStore } from '@/stores/workbench'
import type { ShowcaseStudioMood } from '@/lib/workbench/studio/mood'

const store = useWorkbenchStore()

const moods: readonly { id: ShowcaseStudioMood; label: string }[] = [
  { id: 'bay', label: '展厅' },
  { id: 'light', label: '明亮' },
  { id: 'dark', label: '暖夜' },
]
</script>

<template>
  <div
    v-if="store.available && (store.supportsShowcaseMood || store.hasKeyboardStrike)"
    class="museum-mood-bar"
    role="region"
    aria-label="展台氛围与音效"
  >
    <template v-if="store.supportsShowcaseMood">
      <div class="museum-mood-segment" role="group" aria-label="展台氛围">
        <button
          v-for="item in moods"
          :key="item.id"
          type="button"
          :aria-pressed="store.showcaseMood === item.id"
          :disabled="!store.available"
          @click="store.setShowcaseMood(item.id)"
        >
          {{ item.label }}
        </button>
      </div>
      <span
        v-if="store.studioEnvStatus.phase === 'loading'"
        class="museum-mood-status"
        role="status"
      >
        正在切换环境…
      </span>
      <button
        v-else-if="store.studioEnvStatus.phase === 'error'"
        type="button"
        class="museum-mood-status is-error"
        :title="store.studioEnvStatus.error"
        @click="store.setShowcaseMood(store.showcaseMood)"
      >
        环境加载失败，重试
      </button>
    </template>
    <span
      v-if="store.supportsShowcaseMood && store.hasKeyboardStrike"
      class="museum-mood-divider"
      aria-hidden="true"
    />
    <template v-if="store.hasKeyboardStrike">
      <button
        type="button"
        class="museum-sound-toggle"
        :aria-pressed="store.soundMuted"
        :aria-label="store.soundMuted ? '开启打字音效' : '关闭打字音效'"
        :title="store.soundMuted ? '开启打字音效' : '关闭打字音效'"
        @click="store.setSoundMuted(!store.soundMuted)"
      >
        <VolumeX v-if="store.soundMuted" :size="16" aria-hidden="true" />
        <Volume2 v-else :size="16" aria-hidden="true" />
      </button>
      <span class="museum-keyboard-badge">
        <Keyboard :size="14" aria-hidden="true" />键盘可试打
      </span>
    </template>
  </div>
</template>
