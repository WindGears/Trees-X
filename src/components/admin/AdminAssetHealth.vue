<script setup lang="ts">
import { onScopeDispose, ref, watch } from 'vue'
import { adminApi, message } from '@/lib/admin/api'
import type { AssetHealth } from '@/lib/systemTypes'
import { LatestRequest } from '@/lib/workbench/latest'
const props = defineProps<{ slug: string; revision: number; dirty: boolean }>()
const data = ref<AssetHealth>(),
  error = ref(''),
  loading = ref(false)
const request = new LatestRequest()
const names: Record<string, string> = {
  cover: '目录封面',
  configuration: '配置校验',
  manifest: '资源清单',
  resources: '运行资源',
  bindings: '节点绑定',
  actions: '动作轨道',
}
const labels: Record<string, string> = {
  ready: '已核验',
  missing: '缺失',
  invalid: '需要修正',
  unavailable: '暂不可核验',
  unknown: '证据不足',
}
async function load() {
  data.value = undefined
  error.value = ''
  loading.value = true
  await request.run(
    (signal) => adminApi.health(props.slug, signal),
    (result) => {
      data.value = result
      loading.value = false
    },
    (cause) => {
      error.value = message(cause)
      loading.value = false
    },
  )
}
watch(
  () => [props.slug, props.revision],
  () => void load(),
  { immediate: true },
)
onScopeDispose(() => request.cancel())
</script>
<template>
  <section class="ad-asset-health" aria-label="配置与资产体检">
    <h2>配置与资产体检</h2>
    <p class="ad-muted">
      检查已保存版本。{{
        dirty ? '当前有未保存修改，保存后会重新检查。' : '预览仍需确认实际取景和动作。'
      }}
    </p>
    <p v-if="loading" role="status">正在检查本地资源与配置…</p>
    <p v-if="error" class="ad-error" role="alert">
      {{ error }} <button type="button" @click="load">重试体检</button>
    </p>
    <template v-if="data">
      <div class="ad-health-checks">
        <details v-for="check in data.checks" :key="check.id" :data-status="check.status">
          <summary>
            <strong>{{ names[check.id] ?? check.id }}</strong
            ><span>{{ labels[check.status] ?? check.status }}</span>
          </summary>
          <p>{{ check.message }}</p>
          <ul v-if="check.details.length">
            <li v-for="detail in check.details" :key="detail">{{ detail }}</li>
          </ul>
        </details>
      </div>
      <p v-if="data.facts.resourceBytes !== null" class="ad-muted">
        清单资源体积：{{ (data.facts.resourceBytes / 1024 / 1024).toFixed(1) }} MiB ·
        不等同于显存占用。
      </p>
    </template>
  </section>
</template>
