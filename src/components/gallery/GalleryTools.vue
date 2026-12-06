<script setup lang="ts">
import { onScopeDispose, ref } from 'vue'
import { Box, Camera, Compass, Layers, MoreHorizontal, RotateCw } from '@lucide/vue'
import { useWorkbenchStore } from '@/stores/workbench'
defineProps<{ panel: string }>()
const emit = defineEmits<{ panel: [value: string] }>()
const store = useWorkbenchStore()
type AutoRotateStore = typeof store & {
  autoRotate?: boolean
  setAutoRotate?: (value: boolean) => void
}
const rotateStore = store as AutoRotateStore
const motionQuery =
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : undefined
const reducedMotion = ref(Boolean(motionQuery?.matches))
function onMotionChange(event: MediaQueryListEvent) {
  reducedMotion.value = event.matches
  if (event.matches && rotateStore.autoRotate) rotateStore.setAutoRotate?.(false)
}
motionQuery?.addEventListener('change', onMotionChange)
onScopeDispose(() => motionQuery?.removeEventListener('change', onMotionChange))
</script>
<template>
  <nav class="museum-tools" aria-label="观察工具">
    <button
      v-if="store.presentation?.hotspots.length"
      :aria-expanded="panel === 'parts'"
      @click="emit('panel', 'parts')"
    >
      <Box :size="17" aria-hidden="true" />部件
    </button>
    <button
      v-if="(store.presentation?.finishes.length ?? 0) > 1 || store.carPaintAvailable"
      :aria-expanded="panel === 'finishes'"
      @click="emit('panel', 'finishes')"
    >
      <Layers :size="17" aria-hidden="true" />外观
    </button>
    <button :aria-expanded="panel === 'views'" @click="emit('panel', 'views')">
      <Camera :size="17" aria-hidden="true" />视角
    </button>
    <button
      v-if="store.presentation?.guide.length"
      :aria-expanded="panel === 'guide'"
      @click="emit('panel', 'guide')"
    >
      <Compass :size="17" aria-hidden="true" />导览
    </button>
    <button
      type="button"
      :aria-pressed="Boolean(rotateStore.autoRotate)"
      :disabled="!store.available || reducedMotion"
      @click="rotateStore.setAutoRotate?.(!rotateStore.autoRotate)"
    >
      <RotateCw :size="17" aria-hidden="true" />展台自转
    </button>
    <button aria-label="更多操作" :aria-expanded="panel === 'more'" @click="emit('panel', 'more')">
      <MoreHorizontal :size="19" aria-hidden="true" />
    </button>
  </nav>
</template>
