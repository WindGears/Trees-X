<script setup lang="ts">
import { defineAsyncComponent, onScopeDispose, ref } from 'vue'
import { appSurface } from '@/lib/appSurface'
const surface = ref(appSurface(location.href))
const GalleryRoot = defineAsyncComponent(() => import('@/components/gallery/GalleryRoot.vue'))
const GalleryPrototype = defineAsyncComponent(
  () => import('@/components/gallery/GalleryPrototype.vue'),
)
const AdminRoot = defineAsyncComponent(() => import('@/components/admin/AdminRoot.vue'))
const LegacyExperience = defineAsyncComponent(() => import('@/components/LegacyExperience.vue'))
const WorkbenchRoot = defineAsyncComponent(() => import('@/components/workbench/WorkbenchRoot.vue'))
const read = () => {
  surface.value = appSurface(location.href)
}
window.addEventListener('popstate', read)
onScopeDispose(() => window.removeEventListener('popstate', read))
</script>

<template>
  <GalleryPrototype v-if="surface === 'prototype'" />
  <AdminRoot v-else-if="surface === 'admin'" />
  <GalleryRoot v-else-if="surface === 'gallery'" />
  <LegacyExperience v-else-if="surface === 'legacy'" />
  <WorkbenchRoot v-else />
</template>
