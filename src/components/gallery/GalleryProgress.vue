<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  id: string
  label: string
  progress: number
  disabled?: boolean
}>()
const emit = defineEmits<{ hold: []; seek: [value: number] }>()
const percent = computed(() => Math.round(props.progress * 1000) / 10)
function seek(event: Event) {
  if (!(event.target instanceof HTMLInputElement)) return
  const value = event.target.valueAsNumber
  if (Number.isFinite(value) && value >= 0 && value <= 100) emit('seek', value / 100)
}
</script>

<template>
  <div class="museum-progress">
    <div class="museum-progress-heading">
      <label :for="id">{{ label }}</label>
      <output :for="id" aria-live="off">{{ percent.toFixed(1) }}%</output>
    </div>
    <input
      :id="id"
      type="range"
      min="0"
      max="100"
      step="0.1"
      :value="percent"
      :disabled="disabled"
      :aria-valuetext="percent.toFixed(1) + '%'"
      :style="{ '--museum-progress': percent + '%' }"
      @pointerdown.stop="emit('hold')"
      @keydown.stop
      @input="seek"
    />
  </div>
</template>
