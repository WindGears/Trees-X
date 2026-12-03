<script setup lang="ts">
import { computed } from 'vue'
import type { LoadPhase } from '@/lib/workbench/assetBundle'
const props = defineProps<{ phase: LoadPhase | 'config' }>()
const steps = ['读取配置', '读取资源', '解析模型与贴图', '准备场景']
const current = computed(() => {
  if (props.phase === 'config') return 0
  if (props.phase === 'manifest' || props.phase === 'download') return 1
  if (props.phase === 'parse') return 2
  return 3
})
</script>
<template>
  <ol class="wb-load-steps" aria-label="加载阶段">
    <li
      v-for="(step, index) in steps"
      :key="step"
      :aria-current="index === current ? 'step' : undefined"
      :class="{ 'is-complete': index < current }"
    >
      <span class="wb-load-step-line" aria-hidden="true" />
      <span>{{ step }}</span>
    </li>
  </ol>
  <small class="wb-load-stage-note">按实际准备阶段更新，资源读取与解析可能交叠。</small>
</template>
