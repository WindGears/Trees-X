<script setup lang="ts">
import { editorSections, type EditorSection } from '@/lib/admin/editor'
defineProps<{ section: EditorSection; busy: boolean }>()
const emit = defineEmits<{ choose: [section: EditorSection] }>()
const groups: { label: string; ids: EditorSection[] }[] = [
  { label: '商品资料', ids: ['info', 'finishes'] },
  { label: '展示内容', ids: ['hotspots', 'camera', 'actions', 'guide'] },
  { label: '高级设置', ids: ['advanced'] },
]
const sections = groups.map((group) => ({
  label: group.label,
  items: editorSections.filter(([id]) => group.ids.includes(id)),
}))
</script>
<template>
  <nav class="ad-editor-tabs" aria-label="商品编辑分区">
    <div v-for="group in sections" :key="group.label" role="group" :aria-label="group.label">
      <span aria-hidden="true">{{ group.label }}</span>
      <div class="ad-editor-section-buttons">
        <button
          v-for="[id, label] in group.items"
          :key="id"
          type="button"
          :aria-current="section === id ? 'page' : undefined"
          :disabled="busy"
          @click="emit('choose', id)"
        >
          {{ label }}
        </button>
      </div>
    </div>
  </nav>
</template>
