<script setup lang="ts">
import { onMounted, onScopeDispose, provide, ref } from 'vue'
import { adminConfirmationKey, createAdminConfirmation } from '@/lib/admin/confirmation'
import { galleryLocation } from '@/lib/workbench/galleryRoute'
import { adminApi, message, ApiError } from '@/lib/admin/api'
import { createInterfaceMotion } from '@/lib/workbench/interfaceMotion'
import UiLoadingTrack from '@/components/ui/UiLoadingTrack.vue'
import AdminLogin from './AdminLogin.vue'
import AdminProducts from './AdminProducts.vue'
import AdminCategories from './AdminCategories.vue'
import AdminConfirm from './AdminConfirm.vue'
import AdminOverview from './AdminOverview.vue'
import '@/assets/styles/admin.css'
import '@/assets/styles/admin-museum.css'
history.replaceState(history.state, '', galleryLocation(location.href))
const confirmation = createAdminConfirmation(true)
provide(adminConfirmationKey, confirmation.ask)
const session = ref<{ username: string } | null>(null)
const checked = ref(false),
  ever = ref(false),
  error = ref(''),
  busy = ref(false)
const tab = ref<'overview' | 'products' | 'categories'>('overview'),
  editProductSlug = ref(''),
  dirty = ref(false)
const motion = createInterfaceMotion('soft')
async function check() {
  error.value = ''
  try {
    session.value = await adminApi.session()
    ever.value = true
  } catch (e) {
    if (!(e instanceof ApiError && e.status === 401)) error.value = message(e)
  } finally {
    checked.value = true
  }
}
function authenticated(value: { username: string }) {
  session.value = value
  ever.value = true
  error.value = ''
}
async function change(value: typeof tab.value) {
  if (
    value === tab.value ||
    (dirty.value &&
      !(await confirmation.ask({
        title: '离开当前编辑？',
        description: '尚有未保存的修改，离开后将丢弃。',
        accept: '丢弃并离开',
      })))
  )
    return
  dirty.value = false
  tab.value = value
}
async function openProductFromOverview(slug: string) {
  if (!slug) return
  await change('products')
  if (tab.value === 'products') editProductSlug.value = slug
}
async function logout() {
  if (
    dirty.value &&
    !(await confirmation.ask({
      title: '退出登录？',
      description: '尚有未保存的修改，退出后将丢弃。',
      accept: '丢弃并退出',
    }))
  )
    return
  busy.value = true
  try {
    await adminApi.logout()
    session.value = null
    ever.value = false
    dirty.value = false
  } catch (e) {
    error.value = message(e)
  } finally {
    busy.value = false
  }
}
const expired = () => {
  confirmation.dispose()
  session.value = null
}
function leaving(event: BeforeUnloadEvent) {
  if (dirty.value) event.preventDefault()
}
onMounted(() => {
  document.title = '商品管理 · Trees X'
  void check()
  window.addEventListener('trees-admin-expired', expired)
  window.addEventListener('beforeunload', leaving)
})
onScopeDispose(() => {
  confirmation.dispose()
  motion.dispose()
  window.removeEventListener('trees-admin-expired', expired)
  window.removeEventListener('beforeunload', leaving)
})
</script>
<template>
  <div class="tx-admin ad-museum">
    <AdminConfirm
      :request="confirmation.pending.value"
      @answer="confirmation.answer"
      @closed="confirmation.restoreFocus"
    />
    <a class="skip-link" href="#admin-main">跳转到管理内容</a>
    <header class="ad-header">
      <a class="ad-brand" href="/">Trees X <span>内容管理</span></a>
      <a href="/">打开商品展厅</a>
      <span v-if="session">{{ session.username }}</span>
      <button v-if="session" type="button" :disabled="busy" @click="logout">退出登录</button>
    </header>
    <main id="admin-main">
      <div v-if="!checked" class="ad-loading ad-request">
        <p role="status">正在检查管理员会话…</p>
        <UiLoadingTrack />
      </div>
      <div v-if="error" role="alert" class="ad-error">
        {{ error }} <button type="button" @click="check">重试连接</button>
      </div>
      <Transition :css="false" @enter="motion.enter" @enter-cancelled="motion.cancel">
        <AdminLogin v-if="checked && !session" :expired="ever" @authenticated="authenticated" />
      </Transition>
      <div v-if="ever" v-show="session" class="ad-shell">
        <nav aria-label="管理模块" class="ad-nav">
          <button
            type="button"
            :aria-current="tab === 'overview' ? 'page' : undefined"
            @click="change('overview')"
          >
            展品概览
          </button>
          <button
            type="button"
            :aria-current="tab === 'products' ? 'page' : undefined"
            @click="change('products')"
          >
            商品与展示配置
          </button>
          <button
            type="button"
            :aria-current="tab === 'categories' ? 'page' : undefined"
            @click="change('categories')"
          >
            商品分类
          </button>
          <p>管理内容保存到本机数据库。上架商品的修改会在访客重新加载后生效。</p>
        </nav>
        <AdminOverview
          v-if="tab === 'overview'"
          @products="change('products')"
          @edit="openProductFromOverview"
        />
        <AdminProducts
          v-if="tab === 'products'"
          :initial-slug="editProductSlug"
          @consumed-slug="editProductSlug = ''"
          @dirty="dirty = $event"
        />
        <Transition :css="false" @enter="motion.enter" @enter-cancelled="motion.cancel">
          <AdminCategories v-if="tab === 'categories'" @dirty="dirty = $event" />
        </Transition>
      </div>
    </main>
  </div>
</template>
