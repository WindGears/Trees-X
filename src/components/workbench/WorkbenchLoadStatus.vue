<script setup lang="ts">
import { computed, onScopeDispose } from 'vue'
import { phaseLabels } from '@/lib/workbench/assetBundle'
import { createInterfaceMotion } from '@/lib/workbench/interfaceMotion'
import { exhibitionHome, isLocalLink, type ExhibitionPoster } from '@/lib/workbench/exhibition'
import { useWorkbenchStore } from '@/stores/workbench'
import WorkbenchLoadCard from './WorkbenchLoadCard.vue'

const props = defineProps<{
  preview?: boolean
  exhibition?: boolean
  exhibit?: ExhibitionPoster
}>()
const emit = defineEmits<{ overview: [] }>()
const store = useWorkbenchStore()
const motion = createInterfaceMotion('cover')
const shown = computed(() => store.status === 'loading' || store.status === 'error')
const failed = computed(() => store.status === 'error')
const title = computed(() => store.product?.name || props.exhibit?.name)

function leave(element: Element, done: () => void) {
  if (element.getAttribute('data-exhibit') === store.slug) motion.leave(element, done)
  else done()
}

function back(event: MouseEvent) {
  if (!isLocalLink(event)) return
  event.preventDefault()
  emit('overview')
}

onScopeDispose(motion.dispose)
</script>

<template>
  <Transition :css="false" @leave="leave" @leave-cancelled="motion.cancel">
    <WorkbenchLoadCard
      v-if="shown"
      :key="store.slug"
      :title="(exhibition && title) || (failed ? '暂时无法展示' : '正在准备商品')"
      :message="failed ? store.error : phaseLabels[store.loadPhase]"
      :slug="store.slug"
      :cover="exhibit?.cover"
      :description="exhibit?.description"
      :poster="exhibition"
      :failed="failed"
      :phase="store.loadPhase"
    >
      <div class="wb-inline-actions">
        <button type="button" @click="store.retry()">重新加载</button>
        <a v-if="exhibition" :href="exhibitionHome" @click="back">返回展厅</a>
        <button v-else-if="!preview" type="button" @click="store.panel = 'catalog'">
          打开目录
        </button>
      </div>
    </WorkbenchLoadCard>
  </Transition>
</template>
