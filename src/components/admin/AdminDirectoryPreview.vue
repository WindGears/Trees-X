<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useProductDraft } from '@/lib/admin/productDraft'
import { galleryCover } from '@/lib/workbench/galleryCatalog'
import { localPath } from '@/lib/workbench/validation'
import type { Category } from '@/lib/admin/api'
const props = defineProps<{ categories: Category[] }>()
const { item } = useProductDraft()
const failed = ref(false)
const category = computed(
  () => props.categories.find((value) => value.id === item.value.categoryId)?.name ?? '未选择分类',
)
const cover = computed(() => {
  try {
    return localPath(galleryCover({ slug: item.value.slug, cover: item.value.cover ?? undefined }))
  } catch {
    return ''
  }
})
watch(cover, () => {
  failed.value = false
})
</script>
<template>
  <aside class="ad-directory-preview" aria-label="目录卡片预览">
    <h2>目录效果</h2>
    <div class="ad-directory-image">
      <img v-if="cover && !failed" :src="cover" alt="当前目录封面" @error="failed = true" />
      <span v-else>{{ failed ? '封面未能加载' : '尚未设置封面' }}</span>
    </div>
    <p class="ad-directory-category">{{ category }}</p>
    <h3>{{ item.name.trim() || '展品名称' }}</h3>
    <p>{{ item.description || '填写一句具体的观察看点。' }}</p>
    <small>{{ item.listed ? '上架中 · 修改保存后生效' : '未上架 · 不会出现在公开展品库' }}</small>
  </aside>
</template>
