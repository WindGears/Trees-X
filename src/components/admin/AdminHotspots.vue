<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useProductDraft } from '@/lib/admin/productDraft'
import { copy, nextId, moveItem, removalReasons } from '@/lib/admin/editor'
import AdminField from './AdminField.vue'
import AdminVector from './AdminVector.vue'
import AdminRowTools from './AdminRowTools.vue'
const draft = useProductDraft()
const { presentation: p } = draft
const pageSize = 20
const ungroupedValue = '__ungrouped__'
const query = ref('')
const groupFilter = ref('')
const markerOnly = ref(false)
const page = ref(1)
const groups = computed(() => {
  const names = new Set<string>()
  for (const part of p.value.hotspots) {
    const group = part.group?.trim()
    if (group) names.add(group)
  }
  return [...names].sort((a, b) => a.localeCompare(b, 'zh-CN'))
})
const hasUngrouped = computed(() => p.value.hotspots.some((part) => !part.group?.trim()))
const filtered = computed(() => {
  const term = query.value.trim().toLowerCase()
  return p.value.hotspots.filter((part) => {
    const group = part.group?.trim() ?? ''
    if (groupFilter.value === ungroupedValue && group) return false
    if (groupFilter.value && groupFilter.value !== ungroupedValue && group !== groupFilter.value)
      return false
    if (markerOnly.value && part.marker === false) return false
    if (!term) return true
    return (
      part.name.toLowerCase().includes(term) ||
      part.id.toLowerCase().includes(term) ||
      part.node.toLowerCase().includes(term) ||
      group.toLowerCase().includes(term)
    )
  })
})
const pageCount = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize)))
const pagedEntries = computed(() =>
  filtered.value
    .slice((page.value - 1) * pageSize, page.value * pageSize)
    .map((part) => ({ part, index: p.value.hotspots.indexOf(part) })),
)
watch(
  [query, groupFilter, markerOnly],
  () => {
    if (!draft.focusHotspotId.value) page.value = 1
  },
  { flush: 'sync' },
)
watch(pageCount, (total) => {
  if (page.value > total) page.value = total
})
watch(
  () => draft.focusHotspotId.value,
  (id) => {
    if (!id) return
    query.value = ''
    groupFilter.value = ''
    markerOnly.value = false
    const idx = p.value.hotspots.findIndex((part) => part.id === id)
    page.value = idx >= 0 ? Math.floor(idx / pageSize) + 1 : 1
    draft.focusHotspotId.value = ''
  },
  { immediate: true, flush: 'sync' },
)
function add(index?: number) {
  const base =
    index === undefined
      ? { node: '', name: '', description: '', cameraOffset: [0, 1, 3] as [number, number, number] }
      : copy(p.value.hotspots[index]!)
  p.value.hotspots.push({ ...base, id: nextId(p.value.hotspots, 'part') })
  query.value = ''
  groupFilter.value = ''
  markerOnly.value = false
  page.value = Math.max(1, Math.ceil(p.value.hotspots.length / pageSize))
}
function remove(index: number) {
  if (!removalReasons(p.value, 'hotspots', p.value.hotspots[index]!.id).length) {
    p.value.hotspots.splice(index, 1)
    if (page.value > pageCount.value) page.value = pageCount.value
  }
}
</script>
<template>
  <section aria-label="部件热点">
    <header class="ad-section-title">
      <div>
        <h2>部件热点</h2>
        <p class="ad-muted">名称与说明供访客阅读；绑定节点需在模型预览中检查。</p>
      </div>
      <button type="button" @click="add()">新增部件</button>
    </header>
    <div v-if="p.hotspots.length" class="ad-hotspot-tools">
      <div class="ad-hotspot-filters">
        <input
          v-model="query"
          type="search"
          aria-label="搜索部件热点"
          placeholder="搜索名称、编号、节点或分组"
        />
        <select v-model="groupFilter" aria-label="按分组筛选">
          <option value="">全部分组</option>
          <option v-for="group in groups" :key="group" :value="group">{{ group }}</option>
          <option v-if="hasUngrouped" :value="ungroupedValue">未分组</option>
        </select>
        <label class="ad-checkbox">
          <input v-model="markerOnly" type="checkbox" />仅显示带三维引线
        </label>
      </div>
      <div class="ad-hotspot-pager">
        <span class="ad-muted" role="status">
          共 {{ filtered.length }} 项（第 {{ page }} / {{ pageCount }} 页）
        </span>
        <div class="ad-actions">
          <button type="button" :disabled="page <= 1" @click="page--">上一页</button>
          <button type="button" :disabled="page >= pageCount" @click="page++">下一页</button>
        </div>
      </div>
    </div>
    <p v-if="!p.hotspots.length" class="ad-empty">还没有部件。新增后填写说明与实际模型节点。</p>
    <p v-else-if="!filtered.length" class="ad-empty">没有符合当前筛选条件的热点。</p>
    <article v-for="entry in pagedEntries" :key="entry.part.id" class="ad-entry">
      <h3>
        {{ entry.part.name || '未命名部件' }} <small>{{ entry.part.id }}</small>
      </h3>
      <div class="ad-fields">
        <AdminField
          v-model="entry.part.name"
          label="部件名称"
          :path="`hotspots.${entry.part.id}.name`"
        /><AdminField
          v-model="entry.part.node"
          label="绑定节点"
          :path="`hotspots.${entry.part.id}.node`"
          help="区分大小写，需与模型节点名完全一致。本轮不提供节点拾取。"
        /><AdminField
          :model-value="entry.part.group ?? ''"
          label="分组"
          :path="`hotspots.${entry.part.id}.group`"
          @update:model-value="entry.part.group = $event.trim() || undefined"
        /><AdminField
          v-model="entry.part.description"
          label="部件说明"
          :path="`hotspots.${entry.part.id}.description`"
          multiline
          class="ad-wide"
        />
      </div>
      <label class="ad-checkbox">
        <input
          type="checkbox"
          :checked="entry.part.marker !== false"
          @change="entry.part.marker = ($event.target as HTMLInputElement).checked"
        />在三维场景显示引线
      </label>
      <details class="ad-coordinates">
        <summary>聚焦与锚点坐标</summary>
        <AdminVector
          :value="entry.part.cameraOffset"
          label="聚焦偏移"
          :path="`hotspots.${entry.part.id}.cameraOffset`"
          section="hotspots"
        />
        <label class="ad-checkbox"
          ><input
            type="checkbox"
            :checked="Boolean(entry.part.anchor)"
            @change="entry.part.anchor = entry.part.anchor ? undefined : [0, 0, 0]"
          />使用节点局部锚点</label
        >
        <AdminVector
          v-if="entry.part.anchor"
          :value="entry.part.anchor"
          label="局部锚点"
          :path="`hotspots.${entry.part.id}.anchor`"
          section="hotspots"
        />
      </details>
      <AdminRowTools
        :index="entry.index"
        :count="p.hotspots.length"
        :name="entry.part.name || entry.part.id"
        :reasons="removalReasons(p, 'hotspots', entry.part.id)"
        @move="moveItem(p.hotspots, entry.index, $event)"
        @copy="add(entry.index)"
        @remove="remove(entry.index)"
      />
    </article>
  </section>
</template>
