<script setup lang="ts">
import { computed, onScopeDispose, ref, watch } from 'vue'
import { Minus, Plus, X } from '@lucide/vue'
import { useWorkbenchStore } from '@/stores/workbench'
import { createInterfaceMotion } from '@/lib/workbench/interfaceMotion'
import { isCarPaintStudy } from '@/lib/workbench/carPaintStudies'
import { productRenderSearch } from '@/lib/workbench/rendering/showcase'
import WorkbenchCarPaints from '@/components/workbench/WorkbenchCarPaints.vue'
import { hasPianoStudy } from '@/lib/workbench/pianoCandidate'
import GalleryPianoPart from './GalleryPianoPart.vue'
import GalleryCarPart from './GalleryCarPart.vue'
import { assemblyLayers } from '@/lib/workbench/reventonLayers'
import type { Hotspot } from '@/lib/workbench/types'
const props = defineProps<{
  panel: string
  part?: Hotspot
  requiresExpansion?: boolean
  returnView: string
}>()
const emit = defineEmits<{
  close: []
  focus: [id: string]
  reveal: [id: string]
  poster: []
  list: []
}>()
const store = useWorkbenchStore()
const query = ref('')
const closeButton = ref<HTMLButtonElement>()
const limit = ref(20)
const motion = createInterfaceMotion('inspector')
const heading = computed(
  () =>
    props.part?.name ??
    {
      parts: '部件',
      views: '观察视角',
      finishes: '外观',
      guide: '展品导览',
      more: '更多操作',
    }[props.panel] ??
    '观察',
)
const car = computed(() => {
  const source = store.presentation?.source
  return source?.kind === 'glb' && source.adapter === 'reventon-v1'
})
const piano = computed(() => hasPianoStudy(store.presentation))
const browseAll = computed(() => car.value || piano.value)
const group = ref('')
const parts = computed(() => store.presentation?.hotspots ?? [])
const groups = computed(() => [...new Set(parts.value.map((p) => p.group).filter(Boolean))])
const results = computed(() => {
  const normalize = (text: string) => {
    const plain = text.replace(/\s+/g, '').toLocaleLowerCase()
    if (piano.value) return plain.replaceAll('#', '♯').replaceAll('中央c', 'c4')
    return car.value
      ? plain
          .replaceAll('前大灯', '前灯')
          .replaceAll('后尾灯', '尾灯')
          .replaceAll('轮毂', '轮辋')
          .replaceAll('刹车盘', '制动盘')
          .replaceAll('刹车', '制动')
          .replaceAll('侧车门', '车门')
      : plain
  }
  const term = normalize(query.value)
  const pool =
    browseAll.value && group.value
      ? parts.value.filter((p) => p.group === group.value)
      : parts.value
  if (term)
    return pool.filter((part) => {
      const name = `${part.name} ${part.group ?? ''}`
      if (normalize(name).includes(term) || (car.value && name.includes(term))) return true
      return (
        car.value && assemblyLayers(part.node).some((layer) => normalize(layer.name).includes(term))
      )
    })
  const landmarks = pool.filter((part) => part.marker !== false)
  return browseAll.value
    ? [...landmarks, ...pool.filter((part) => part.marker === false)]
    : landmarks
})
const guide = computed(() => store.presentation?.guide ?? [])
const activeGuide = computed(() => guide.value[store.guideStep])
const initialPaint = computed(() => {
  const search = new URLSearchParams(location.search)
  if (!search.has('renderPipeline')) search.set('renderPipeline', 'showcase')
  const paint = new URLSearchParams(
    productRenderSearch(store.presentation?.source, search.toString()),
  ).get('carStudioPaint')
  return isCarPaintStudy(paint) ? paint : undefined
})
function chapter() {
  store.view(props.returnView)
  emit('close')
}
function reset() {
  store.resetActions()
  emit('close')
}
function restore() {
  store.restore()
  emit('close')
}
watch(
  () => store.revision,
  () => {
    query.value = ''
    group.value = ''
  },
)
watch([query, group, () => store.revision], () => {
  limit.value = 20
})
onScopeDispose(motion.dispose)
defineExpose({ focusClose: () => closeButton.value?.focus({ preventScroll: true }) })
</script>
<template>
  <Transition
    :css="false"
    @enter="motion.enter"
    @leave="motion.leave"
    @enter-cancelled="motion.cancel"
    @leave-cancelled="motion.cancel"
  >
    <aside
      v-if="panel"
      class="museum-inspector"
      aria-labelledby="museum-inspector-title"
      @keydown.esc.stop="emit('close')"
    >
      <header>
        <h2 id="museum-inspector-title">{{ heading }}</h2>
        <button
          ref="closeButton"
          class="museum-icon"
          aria-label="关闭检查面板"
          @click="emit('close')"
        >
          <X :size="18" aria-hidden="true" />
        </button>
      </header>
      <GalleryCarPart v-if="part && car" :part="part" @list="emit('list')" @chapter="chapter" />
      <GalleryPianoPart
        v-else-if="part && piano"
        :part="part"
        @list="emit('list')"
        @chapter="chapter"
      />
      <div v-else-if="part" class="museum-inspector-body">
        <p>{{ part.description }}</p>
        <button v-if="requiresExpansion" class="museum-primary" @click="emit('reveal', part.id)">
          展开后查看</button
        ><button v-else class="museum-button" @click="chapter">回到本段</button>
      </div>
      <div v-else-if="panel === 'parts'" class="museum-inspector-body">
        <label class="museum-search"
          ><input
            v-model="query"
            aria-label="查找部件"
            :placeholder="piano ? '搜索部件或音名，如 C4' : '搜索部件名称'"
        /></label>
        <div v-if="browseAll" class="part-group">
          <select v-model="group" aria-label="部件分组">
            <option value="">全部部件</option>
            <option v-for="item in groups" :key="item" :value="item">{{ item }}</option>
          </select>
          <output aria-label="部件数量">{{ results.length }} / {{ parts.length }}</output>
        </div>
        <ul class="museum-option-list">
          <li v-for="item in results.slice(0, limit)" :key="item.id">
            <button :aria-pressed="store.selectedPart === item.id" @click="emit('focus', item.id)">
              {{ item.name }}
            </button>
          </li>
        </ul>
        <p v-if="!results.length" role="status">没有找到部件，试试其他名称。</p>
        <button v-if="limit < results.length" class="museum-button" @click="limit += 20">
          查看更多部件
        </button>
      </div>
      <div v-else-if="panel === 'views'" class="museum-inspector-body">
        <ul class="museum-option-list">
          <li v-for="view in store.presentation?.views" :key="view.id">
            <button :aria-pressed="store.viewId === view.id" @click="store.view(view.id)">
              {{ view.label }}
            </button>
          </li>
        </ul>
        <div class="museum-zoom">
          <button class="museum-button" aria-label="缩小" @click="store.zoom(-1)">
            <Minus :size="17" /></button
          ><button class="museum-button" aria-label="放大" @click="store.zoom(1)">
            <Plus :size="17" />
          </button>
        </div>
        <button class="museum-button" @click="store.view()">复位视角</button>
      </div>
      <div v-else-if="panel === 'finishes'" class="museum-inspector-body">
        <WorkbenchCarPaints :initial="initialPaint" />
        <ul v-if="!store.carPaintAvailable" class="museum-option-list">
          <li v-for="finish in store.presentation?.finishes" :key="finish.id">
            <button :aria-pressed="store.finishId === finish.id" @click="store.finish(finish.id)">
              <span class="museum-swatch" :style="{ background: finish.color }" />{{ finish.name }}
            </button>
          </li>
        </ul>
      </div>
      <div v-else-if="panel === 'guide'" class="museum-inspector-body">
        <template v-if="activeGuide">
          <span class="museum-guide-progress"
            >第 {{ store.guideStep + 1 }} / {{ guide.length }} 步</span
          >
          <h3>{{ activeGuide.title }}</h3>
          <p>{{ activeGuide.description }}</p>
          <div class="museum-guide-actions">
            <button
              class="museum-button"
              :disabled="store.guideStep <= 0"
              @click="store.guide(store.guideStep - 1)"
            >
              上一步
            </button>
            <button
              class="museum-button"
              :disabled="store.guideStep >= guide.length - 1"
              @click="store.guide(store.guideStep + 1)"
            >
              下一步
            </button>
          </div>
          <button class="museum-button" @click="store.manual()">退出导览</button>
        </template>
        <template v-else>
          <button v-if="guide.length" class="museum-primary" @click="store.guide(0)">
            开始导览
          </button>
          <ol v-if="guide.length" class="museum-guide-steps">
            <li v-for="(step, index) in guide" :key="step.title">
              <button type="button" @click="store.guide(index)">
                <span class="museum-guide-step-index">{{ index + 1 }}</span>
                <span>{{ step.title }}</span>
              </button>
            </li>
          </ol>
          <p v-else>当前展品暂无导览步骤。</p>
        </template>
      </div>
      <div v-else class="museum-inspector-body">
        <button
          v-if="store.presentation?.structure || store.presentation?.actions.length"
          class="museum-button"
          @click="reset"
        >
          复原结构</button
        ><button class="museum-button" @click="restore">还原展品</button
        ><button class="museum-button" @click="emit('poster')">回到封面</button>
      </div>
    </aside>
  </Transition>
</template>

<style scoped>
.part-group {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-top: 10px;
  color: #b5b3ad;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}
.part-group select {
  flex: 1;
  padding: 8px 6px;
  border: 1px solid #ffffff24;
  border-radius: 8px;
  background-color: #252629;
  color: #f1efea;
  cursor: pointer;
}
</style>
