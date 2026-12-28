<script setup lang="ts">
import { computed } from 'vue'
import { Box, Layers, List } from '@lucide/vue'
import { useWorkbenchStore } from '@/stores/workbench'
import { assemblyLayers } from '@/lib/workbench/reventonLayers'
import type { Hotspot } from '@/lib/workbench/types'

const props = defineProps<{ part: Hotspot }>()
const emit = defineEmits<{ list: []; chapter: [] }>()
const store = useWorkbenchStore()
const layers = computed(() => assemblyLayers(props.part.node))
const description = computed(
  () =>
    layers.value.find((item) => item.id === store.partScope)?.description ?? props.part.description,
)
const isolated = computed(() => Boolean(store.partScope))
function layer(id: string) {
  store.inspectScope(store.partScope === id ? 'assembly' : id)
}
</script>

<template>
  <div class="museum-inspector-body car-part">
    <p>{{ description }}</p>
    <button
      class="museum-primary"
      :aria-pressed="isolated"
      @click="store.inspectScope(isolated ? '' : 'assembly')"
    >
      <Box :size="16" aria-hidden="true" />
      {{ isolated ? '放回整车' : '单独查看' }}
    </button>
    <template v-if="layers.length">
      <div class="car-layer-heading">
        <Layers :size="15" aria-hidden="true" />
        {{ store.partScope === 'assembly' ? '点击模型选层' : '分层查看' }}
        <button
          type="button"
          :aria-pressed="store.partScope === 'assembly'"
          @click="store.inspectScope('assembly')"
        >
          完整总成
        </button>
      </div>
      <div class="car-layers" role="group" aria-label="分层查看">
        <button
          v-for="item in layers"
          :key="item.id"
          :aria-pressed="store.partScope === item.id"
          @click="layer(item.id)"
        >
          {{ item.name }}
        </button>
      </div>
    </template>
    <div class="car-part-nav">
      <button class="museum-button" @click="emit('list')">
        <List :size="15" aria-hidden="true" />部件列表
      </button>
      <button class="museum-button" @click="emit('chapter')">回到本段</button>
    </div>
  </div>
</template>

<style scoped>
.car-part p {
  margin: 0 0 16px;
  font-size: 14px;
}
.car-part .museum-primary:hover:not(:disabled),
.car-part .museum-primary[aria-pressed='true']:hover:not(:disabled) {
  background: #ebcf93;
  color: #1c1912;
}
.car-part .museum-primary {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 40px;
  border-radius: 10px;
  font-size: 14px;
}
.car-layer-heading {
  display: flex;
  align-items: center;
  gap: 7px;
  margin: 16px 0 6px;
  font-size: 13px;
  color: #b5b3ad;
}
.car-part .car-layer-heading button,
.car-part .car-layer-heading button[aria-pressed='true']:hover:not(:disabled) {
  min-height: 30px;
  border: 0;
  background: transparent;
  margin-left: auto;
  padding: 6px 0 6px 8px;
  color: #f1efea;
}
.car-layers,
.car-part-nav {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}
.car-part .car-layers button {
  min-height: 36px;
  padding: 5px 3px;
  border-radius: 7px;
  font-size: 13px;
  color: #f1efea;
  background: #ffffff0b;
}
.car-part .car-layer-heading button[aria-pressed='true'],
.car-part .car-layer-heading button:hover:not(:disabled),
.car-part .car-layer-heading button[aria-pressed='true']:hover:not(:disabled) {
  background: transparent;
  color: #d9be83;
}
.car-part .car-layers button:hover,
.car-part .car-part-nav button:hover {
  background: #ffffff16;
}
.car-part .car-layers button[aria-pressed='true'],
.car-part .car-layers button[aria-pressed='true']:hover:not(:disabled) {
  border-color: transparent;
  background: #d9be8326;
  color: #f1d8a5;
  box-shadow: inset 0 0 0 1px #d9be8375;
}
</style>
