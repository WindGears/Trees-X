<script setup lang="ts">
import { onScopeDispose, ref } from 'vue'
import { getProduct } from '@/lib/workbench/api'
import { prepareCarResources, type PreparationProgress } from '@/lib/workbench/demoPreparation'
import { clearPreparedAssets, preparedAssetsAvailable } from '@/lib/workbench/preparedAssets'

const props = defineProps<{ slug: string }>()
const status = ref<'idle' | 'preparing' | 'ready' | 'cancelled' | 'error' | 'clearing'>('idle')
const progress = ref<PreparationProgress>()
const message = ref('')
const supported = preparedAssetsAvailable()
let abort: AbortController | undefined
let disposed = false
const mb = (bytes: number) => (bytes / 1024 ** 2).toFixed(1)
async function prepare() {
  abort?.abort()
  const owner = (abort = new AbortController())
  progress.value = undefined
  status.value = 'preparing'
  message.value = '正在核对汽车资源与本机纹理格式…'
  let lastProgressAt = -Infinity
  try {
    const product = await getProduct(props.slug, owner.signal)
    const result = await prepareCarResources(product, owner.signal, (value) => {
      if (
        !disposed &&
        abort === owner &&
        (performance.now() - lastProgressAt >= 80 || value.completed === value.total)
      ) {
        lastProgressAt = performance.now()
        progress.value = value
      }
    })
    if (disposed || abort !== owner) return
    progress.value = result
    status.value = 'ready'
    message.value = '模型资源已准备。进入后仍需解析模型、准备光照与着色器。'
  } catch (error) {
    if (disposed || abort !== owner) return
    if (owner.signal.aborted) {
      status.value = 'cancelled'
      message.value = '准备已取消，已校验的资源保留在本机。'
    } else {
      status.value = 'error'
      message.value =
        error instanceof Error ? error.message : '资源准备失败，可重试或直接进入展品。'
    }
  }
}
async function clear() {
  const owner = (abort = new AbortController())
  status.value = 'clearing'
  try {
    await clearPreparedAssets(owner.signal)
    if (disposed || abort !== owner) return
    progress.value = undefined
    status.value = 'idle'
    message.value = '已清除 Trees X 的演示资源缓存，模型原件与浏览器其他数据不受影响。'
  } catch (error) {
    if (disposed || abort !== owner) return
    status.value = 'error'
    message.value = error instanceof Error ? error.message : '清除失败，请重试。'
  }
}
onScopeDispose(() => {
  disposed = true
  abort?.abort()
})
</script>
<template>
  <section class="museum-preparation" aria-labelledby="museum-preparation-title">
    <h3 id="museum-preparation-title">答辩前准备</h3>
    <p>提前将汽车模型与纹理保存到本机浏览器，进入展品时直接复用，保留现有 4K 画质。</p>
    <template v-if="supported">
      <p v-if="message" role="status">{{ message }}</p>
      <template v-if="progress">
        <progress :value="progress.bytes" :max="progress.totalBytes" aria-label="已校验资源" />
        <p class="museum-preparation-count">
          {{ progress.completed }} / {{ progress.total }} 个文件 · {{ mb(progress.bytes) }} /
          {{ mb(progress.totalBytes) }} MiB
        </p>
      </template>
      <div class="museum-preparation-actions">
        <button
          v-if="status !== 'preparing'"
          class="museum-primary"
          :disabled="status === 'clearing'"
          @click="prepare"
        >
          {{ status === 'ready' ? '重新检查资源' : '准备汽车演示' }}
        </button>
        <button v-else class="museum-button" @click="abort?.abort()">取消准备</button>
        <button
          class="museum-button"
          :disabled="status === 'preparing' || status === 'clearing'"
          @click="clear"
        >
          {{ status === 'clearing' ? '正在清除…' : '清除演示缓存' }}
        </button>
      </div>
    </template>
    <p v-else>当前浏览器不支持本机资源缓存，仍可直接进入展品。</p>
  </section>
</template>
