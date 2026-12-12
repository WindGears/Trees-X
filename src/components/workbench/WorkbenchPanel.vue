<script setup lang="ts">
import { computed } from 'vue'
import { Check, RotateCcw } from '@lucide/vue'
import { useWorkbenchStore } from '@/stores/workbench'
import { progressActions } from '@/lib/workbench/motionConfig'
import WorkbenchProgress from './WorkbenchProgress.vue'
import WorkbenchParts from './WorkbenchParts.vue'
import WorkbenchLayoutMotion from './WorkbenchLayoutMotion.vue'
import WorkbenchPianoMotion from './WorkbenchPianoMotion.vue'
import WorkbenchCarMotion from './WorkbenchCarMotion.vue'
import WorkbenchCarPaints from './WorkbenchCarPaints.vue'
import WorkbenchExhibitActions from './WorkbenchExhibitActions.vue'
import { carPaintStudies, isCarPaintStudy } from '@/lib/workbench/carPaintStudies'
import { adminExhibitionSearch } from '@/lib/workbench/exhibition'
import { productRenderSearch } from '@/lib/workbench/rendering/showcase'
import type { Panel } from '@/lib/workbench/types'
import '@/assets/styles/workbench-parts.css'
const store = useWorkbenchStore()
const props = defineProps<{ panel: Exclude<Panel, 'catalog'>; exhibition?: boolean }>()
const initialCarPaint = computed(() => {
  const search = props.exhibition ? adminExhibitionSearch(location.search) : location.search
  const selection = new URLSearchParams(
    productRenderSearch(store.presentation?.source, search),
  ).get('carStudioPaint')
  return isCarPaintStudy(selection) ? selection : undefined
})
const initialPaintColor = computed(() =>
  initialCarPaint.value ? carPaintStudies[initialCarPaint.value].color : undefined,
)
const step = computed(() => store.presentation?.guide[store.guideStep])
const motions = computed(() => (store.presentation ? progressActions(store.presentation) : []))
const car = computed(
  () =>
    store.presentation?.source.kind === 'glb' &&
    store.presentation.source.adapter === 'reventon-v1',
)
const discrete = computed(
  () => store.presentation?.actions.filter((a) => a.kind !== 'progress') ?? [],
)
</script>
<template>
  <div v-if="store.presentation" class="wb-panel-content">
    <template v-if="panel === 'appearance'">
      <WorkbenchCarPaints :initial="initialCarPaint" />
      <h3>{{ store.carPaintAvailable ? '其他配色' : '选择外壳颜色' }}</h3>
      <p>旋转商品，观察同一表面在不同角度的变化。</p>
      <div class="wb-finishes">
        <button
          v-for="(finish, index) in store.presentation.finishes"
          :key="finish.id"
          type="button"
          :disabled="!store.available"
          :aria-pressed="store.finishId === finish.id"
          @click="store.finish(finish.id)"
        >
          <span
            class="wb-swatch"
            :style="{
              background:
                store.carPaintAvailable && index === 0
                  ? (initialPaintColor ?? finish.color)
                  : finish.color,
            }"
          ></span
          >{{ store.carPaintAvailable && index === 0 ? '恢复初始外观' : finish.name }}
          <Check v-if="store.finishId === finish.id" :size="16" />
        </button>
      </div>
      <p class="wb-note">不同展示配色便于对比漆面反光与表面质感变化。</p>
    </template>
    <template v-else-if="panel === 'details'">
      <WorkbenchParts />
    </template>
    <template v-else-if="panel === 'actions'">
      <h3>看看它如何变化</h3>
      <p>播放时可旋转、缩放或查看部件。点「暂停」可停在当前位置。</p>
      <WorkbenchExhibitActions v-if="exhibition" :actions="motions" :discrete="discrete" />
      <div v-else class="wb-action-list">
        <WorkbenchCarMotion v-if="car" :actions="motions" />
        <template v-else>
          <button
            v-for="action in discrete"
            :key="action.id"
            type="button"
            :disabled="!store.available"
            :aria-pressed="action.kind === 'toggle' ? Boolean(store.actions[action.id]) : undefined"
            @click="store.action(action.id)"
          >
            {{ action.label
            }}<span v-if="action.kind === 'toggle'">{{
              store.actions[action.id] ? '已开启' : '未开启'
            }}</span>
          </button>
          <template v-for="action in motions" :key="action.id">
            <WorkbenchPianoMotion
              v-if="action.motion.program?.type === 'piano-sound-path-v1'"
              :action="action"
            />
            <WorkbenchLayoutMotion v-else-if="action.motion.program" :action="action" />
            <WorkbenchProgress v-else :action="action" />
          </template>
          <button
            v-if="store.presentation.structure && !store.presentation.structureActionId"
            type="button"
            :disabled="!store.available"
            :aria-pressed="store.exploded"
            @click="store.structure(!store.exploded)"
          >
            {{ store.exploded ? '合拢部件' : '展开部件' }}
          </button>
        </template>
      </div>
      <p class="wb-note">分层动画用于展示当前部件之间的空间与装配关系。</p>
    </template>
    <template v-else-if="panel === 'guide'">
      <h3>从整体，走到细节</h3>
      <p v-if="!step">
        按自己的节奏看完
        {{ store.presentation.guide.length }} 个观察点。任何时候拖动或缩放，都可以回到自由观察。
      </p>
      <button v-if="!step" type="button" :disabled="!store.available" @click="store.guide(0)">
        开始导览
      </button>
      <template v-else>
        <p class="wb-guide-count">
          {{ store.guideStep + 1 }} / {{ store.presentation.guide.length }}
        </p>
        <h3>{{ step.title }}</h3>
        <p role="status">{{ step.description }}</p>
        <div class="wb-inline-actions">
          <button
            type="button"
            :disabled="store.guideStep === 0 || !store.available"
            @click="store.guide(store.guideStep - 1)"
          >
            上一步
          </button>
          <button
            v-if="store.guideStep < store.presentation.guide.length - 1"
            type="button"
            :disabled="!store.available"
            @click="store.guide(store.guideStep + 1)"
          >
            下一步
          </button>
          <button v-else type="button" @click="store.manual()">完成导览</button>
        </div>
        <button type="button" class="wb-text-button" @click="store.manual()">
          退出导览，保留当前观察
        </button>
      </template>
    </template>
    <div class="wb-panel-reset">
      <button type="button" :disabled="!store.available" @click="store.restore()">
        <RotateCcw :size="16" />还原商品</button
      ><small>恢复默认配色、动作、结构与镜头。</small>
    </div>
  </div>
</template>
