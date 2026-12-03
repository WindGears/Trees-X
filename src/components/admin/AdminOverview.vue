<script setup lang="ts">
import { onMounted, onScopeDispose, ref } from 'vue'
import { adminApi, message } from '@/lib/admin/api'
import type { AdminOverview } from '@/lib/systemTypes'
import { LatestRequest } from '@/lib/workbench/latest'
import UiLoadingTrack from '@/components/ui/UiLoadingTrack.vue'
const emit = defineEmits<{ products: [] }>()
const data = ref<AdminOverview>(),
  error = ref(''),
  loading = ref(false)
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
      <button class="ad-primary" @click="emit('products')">管理展品</button>
    </header>
    <div v-if="loading" class="ad-request">
      <p role="status">正在读取概览…</p>
      <UiLoadingTrack />
    </div>
    <p v-if="error" class="ad-error" role="alert">
      {{ error }} <button @click="load">重新读取</button>
    </p>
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
                <th>{{ item.name }}</th>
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
                <strong>{{ part.name }}</strong
                ><small>{{ part.productName }}</small>
              </div>
              <span>{{ part.count }} 次</span>
            </li>
          </ol>
        </section>
      </div>
      <button :disabled="loading" @click="load">刷新统计</button>
    </template>
  </section>
</template>
