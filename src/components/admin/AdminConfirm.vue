<script setup lang="ts">
import {
  AlertDialogRoot,
  AlertDialogPortal,
  AlertDialogOverlay,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogCancel,
  AlertDialogAction,
} from 'reka-ui'
import type { AdminConfirmation } from '@/lib/admin/confirmation'
defineProps<{ request?: AdminConfirmation }>()
const emit = defineEmits<{ answer: [value: boolean]; closed: [] }>()
</script>
<template>
  <AlertDialogRoot :open="Boolean(request)">
    <AlertDialogPortal to=".tx-admin">
      <AlertDialogOverlay class="ad-confirm-overlay" />
      <AlertDialogContent
        class="ad-confirm-content"
        @escape-key-down="emit('answer', false)"
        @close-auto-focus.prevent="emit('closed')"
      >
        <AlertDialogTitle>{{ request?.title }}</AlertDialogTitle>
        <AlertDialogDescription>{{ request?.description }}</AlertDialogDescription>
        <div class="ad-confirm-actions">
          <AlertDialogCancel @click="emit('answer', false)">保留编辑</AlertDialogCancel>
          <AlertDialogAction class="ad-primary" @click="emit('answer', true)">{{
            request?.accept
          }}</AlertDialogAction>
        </div>
      </AlertDialogContent>
    </AlertDialogPortal>
  </AlertDialogRoot>
</template>
