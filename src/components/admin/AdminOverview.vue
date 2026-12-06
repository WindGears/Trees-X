<script setup lang="ts">
import { onMounted, onScopeDispose, ref } from 'vue'
import { adminApi, message } from '@/lib/admin/api'
import { useAdminConfirmation } from '@/lib/admin/confirmation'
import type { AdminOverview } from '@/lib/systemTypes'
import { LatestRequest } from '@/lib/workbench/latest'
import UiLoadingTrack from '@/components/ui/UiLoadingTrack.vue'
const emit = defineEmits<{ products: []; edit: [slug: string] }>()
const confirm = useAdminConfirmation()
const data = ref<AdminOverview>(),
  error = ref(''),
  notice = ref(''),
  loading = ref(false),
  resetting = ref(false)
const request = new LatestRequest()
async function load() {
  loading.value = true
  error.value = ''
  await request.run(
    (signal) => adminApi.overview(signal),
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
function exportOverview() {
  if (!data.value) return
  const blob = new Blob([JSON.stringify(data.value, null, 2)], {
    type: 'application/json;charset=utf-8',
  })
  const url = URL.createObjectURL(blob)
  try {
    const link = document.createElement('a')
    link.href = url
    link.download = 'trees-x-overview.json'
    document.body.append(link)
    link.click()
    link.remove()
    notice.value = '已导出概览统计 JSON。'
  } finally {
    URL.revokeObjectURL(url)
  }
}
async function resetCounts() {
  if (loading.value || resetting.value) return
  if (
    !(await confirm({
      title: '清空探索统计？',
      description: '将清零展品进入互动、部件观察和结构探索累计次数，不可恢复。',
      accept: '确认清空',
    }))
  )
    return
  resetting.value = true
  error.value = ''
  notice.value = ''
  try {
    await adminApi.resetOverviewCounts()
    await load()
    notice.value = '探索统计已清空。'
  } catch (e) {
    error.value = message(e)
  } finally {
    resetting.value = false
  }
}
onMounted(() => void load())
onScopeDispose(() => request.cancel())
</script>
<template>
  <section class="ad-content ad-overview" aria-label="展品概览">
    <header class="ad-title">
      <div>
        <h1>展品概览</h1>
        <p>查看上架内容与实际探索记录。</p>
      </div>
      <button type="button" class="ad-primary" @click="emit('products')">管理展品</button>
    </header>
    <div v-if="loading" class="ad-request">
      <p role="status">正在读取概览…</p>
      <UiLoadingTrack />
    </div>
    <p v-if="error" class="ad-error" role="alert">
      {{ error }} <button type="button" @click="load">重新读取</button>
    </p>
    <p v-if="notice" class="ad-muted" role="status">{{ notice }}</p>
    <template v-if="data">
      <dl class="ad-overview-metrics">
        <div>
          <dt>已上架展品</dt>
          <dd>{{ data.publishedProducts }}</dd>
        </div>
        <div>
          <dt>商品分类</dt>
          <dd>{{ data.categories }}</dd>
        </div>
        <div>
          <dt>进入互动次数</dt>
          <dd>{{ data.totals.views }}</dd>
        </div>
        <div>
          <dt>部件与结构探索</dt>
          <dd>{{ data.totals.parts + data.totals.structures }}</dd>
        </div>
      </dl>
      <p class="ad-muted">累计操作次数，不代表独立访客。拖动结构滑轨按一次完成的操作记录。</p>
      <div class="ad-overview-columns">
        <section>
          <h2>展品探索热度</h2>
          <p v-if="!data.popularExhibits.length" class="ad-muted">
            还没有探索记录。进入前台互动后，这里会显示真实数据。
          </p>
          <table v-else>
            <thead>
              <tr>
                <th>展品</th>
                <th>进入互动</th>
                <th>部件</th>
                <th>结构</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in data.popularExhibits" :key="item.productSlug">
                <th scope="row">
                  <button
                    type="button"
                    class="ad-link-button"
                    @click="emit('edit', item.productSlug)"
                  >
                    <span>{{ item.name }}</span>
                    <small>编辑</small>
                  </button>
                </th>
                <td>{{ item.views }}</td>
                <td>{{ item.parts }}</td>
                <td>{{ item.structures }}</td>
              </tr>
            </tbody>
          </table>
        </section>
        <section>
          <h2>常被观察的部件</h2>
          <p v-if="!data.popularParts.length" class="ad-muted">还没有部件观察记录。</p>
          <ol v-else class="ad-part-ranking">
            <li v-for="part in data.popularParts" :key="part.productSlug + ':' + part.referenceId">
              <div>
                <strong>{{ part.name }}</strong>
                <small>
                  {{ part.productName }}
                  <span v-if="part.group" class="ad-part-group">{{ part.group }}</span>
                </small>
              </div>
              <span>{{ part.count }} 次</span>
            </li>
          </ol>
        </section>
      </div>
      <div class="ad-actions ad-overview-actions">
        <button type="button" :disabled="loading || resetting" @click="load">刷新统计</button>
        <button type="button" :disabled="loading || resetting" @click="exportOverview">
          导出统计
        </button>
        <button type="button" :disabled="loading || resetting" @click="resetCounts">
          清空统计
        </button>
      </div>
    </template>
  </section>
</template>
