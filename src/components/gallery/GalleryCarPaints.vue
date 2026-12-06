<script setup lang="ts">
import { computed } from 'vue'
import { useWorkbenchStore } from '@/stores/workbench'
import { carPaintChoice, carPaintChoices, isCarPaintStudy } from '@/lib/workbench/carPaintStudies'
import { productRenderSearch } from '@/lib/workbench/rendering/showcase'

const store = useWorkbenchStore()

const initialPaint = computed(() => {
  const search = new URLSearchParams(location.search)
  if (!search.has('renderPipeline')) search.set('renderPipeline', 'showcase')
  const paint = new URLSearchParams(
    productRenderSearch(store.presentation?.source, search.toString()),
  ).get('carStudioPaint')
  return isCarPaintStudy(paint) ? paint : undefined
})

const selected = computed(() => {
  const choice = carPaintChoice(store.finishId)
  if (choice) return choice
  const baseFinish = store.presentation?.finishes[0]?.id ?? ''
  return store.finishId === baseFinish ? initialPaint.value : undefined
})

const activePaint = computed(() => carPaintChoices.find((item) => item.id === selected.value))
</script>

<template>
  <section
    v-if="store.available && store.carPaintAvailable"
    class="museum-paint-bar"
    aria-label="车身漆面方案"
  >
    <div class="museum-paint-swatches" role="group" aria-label="选择车漆">
      <button
        v-for="paint in carPaintChoices"
        :key="paint.id"
        type="button"
        class="museum-paint-swatch"
        :style="{ background: paint.color }"
        :aria-label="paint.name"
        :title="paint.name"
        :aria-pressed="selected === paint.id"
        :disabled="!store.available"
        @click="store.finish('@car-paint/' + paint.id)"
      />
    </div>
    <span class="museum-paint-label">{{ activePaint?.name ?? '车身漆面' }}</span>
  </section>
</template>
