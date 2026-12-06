<script setup lang="ts">
import { onScopeDispose, ref, watch } from 'vue'
import type { ProductFacts } from '@/lib/systemTypes'
import { LatestRequest } from '@/lib/workbench/latest'
import { list, number, object, string } from '@/lib/workbench/validation'

const props = defineProps<{ slug: string }>()
const facts = ref<ProductFacts>()
const failed = ref(false)
const request = new LatestRequest()
function count(value: unknown): number | null {
  if (value === null) return null
  const result = number(value)
  if (!Number.isSafeInteger(result) || result < 0) throw new Error('展品数据无效')
  return result
}
function parse(value: unknown): ProductFacts {
  const data = object(value)
  if (typeof data.independentPartsEvidence !== 'string') throw new Error('展品数据无效')
  return {
    slug: string(data.slug),
    revision: number(data.revision),
    independentParts: count(data.independentParts),
    independentPartsEvidence: data.independentPartsEvidence,
    hotspotCount: count(data.hotspotCount),
    guideStepCount: count(data.guideStepCount),
    viewCount: count(data.viewCount),
    actionCount: count(data.actionCount),
    capabilities: list(data.capabilities, string),
    resourceBytes: count(data.resourceBytes),
  }
}
watch(
  () => props.slug,
  (slug) => {
    facts.value = undefined
    failed.value = false
    void request.run(
      async (signal) => {
        const response = await fetch(`/api/v1/products/${encodeURIComponent(slug)}/facts`, {
          mode: 'same-origin',
          credentials: 'omit',
          signal,
        })
        if (!response.ok) throw new Error('展品数据暂不可用')
        const result = parse(await response.json())
        if (result.slug !== slug) throw new Error('展品数据不匹配')
        return result
      },
      (result) => {
        facts.value = result
      },
      () => {
        failed.value = true
      },
    )
  },
  { immediate: true },
)
onScopeDispose(() => request.cancel())
</script>

<template>
  <div class="museum-facts" aria-label="展品数据">
    <template v-if="facts">
      <p
        v-if="facts.independentParts !== null || facts.hotspotCount !== null"
        class="museum-facts-counts"
      >
        <span v-if="facts.independentParts !== null" :title="facts.independentPartsEvidence">
          {{ facts.independentParts }} 个独立语义部件
        </span>
        <span v-if="facts.hotspotCount !== null && facts.hotspotCount !== facts.independentParts">
          {{ facts.hotspotCount }} 个重点部件
        </span>
      </p>
      <p v-if="facts.capabilities.length" class="museum-facts-capabilities">
        {{ facts.capabilities.join(' · ') }}
      </p>
      <p
        v-if="
          facts.independentParts === null &&
          facts.hotspotCount === null &&
          !facts.capabilities.length
        "
        class="museum-facts-state"
      >
        展品数据暂不可用
      </p>
    </template>
    <p v-else class="museum-facts-state">{{ failed ? '展品数据暂不可用' : '正在读取展品数据…' }}</p>
  </div>
</template>

<style scoped>
.museum-facts {
  color: #b5b3ad;
  font-size: 12px;
  line-height: 1.7;
  pointer-events: none;
}
.museum-identity .museum-facts p {
  margin: 0;
  font-size: 12px;
  line-height: 1.7;
}
.museum-facts-counts {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  color: #f1efea;
  font-variant-numeric: tabular-nums;
}
.museum-facts-capabilities {
  margin-top: 3px;
  text-wrap: balance;
}
.museum-facts-state {
  min-height: 20px;
}
</style>
