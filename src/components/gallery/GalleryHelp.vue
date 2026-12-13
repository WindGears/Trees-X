<script setup lang="ts">
import { X } from '@lucide/vue'
import GalleryPreparation from './GalleryPreparation.vue'
import {
  DialogRoot,
  DialogPortal,
  DialogOverlay,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogClose,
} from 'reka-ui'
defineProps<{ open: boolean; carSlug?: string }>()
const emit = defineEmits<{ 'update:open': [value: boolean] }>()
</script>
<template>
  <DialogRoot :open="open" @update:open="emit('update:open', $event)">
    <DialogPortal
      ><DialogOverlay class="museum-dialog-shade" /><DialogContent
        class="museum-help museum-popover"
      >
        <header>
          <DialogTitle>亲手观察机械</DialogTitle
          ><DialogClose class="museum-icon" aria-label="关闭帮助"><X :size="18" /></DialogClose>
        </header>
        <DialogDescription>先自由观察，再选择一个章节，看看部件如何运动。</DialogDescription>
        <dl>
          <div>
            <dt>旋转与缩放</dt>
            <dd>左键拖动 · 滚轮缩放</dd>
          </div>
          <div>
            <dt>结构探索</dt>
            <dd>播放中可拖动旋转、滚轮缩放。点「暂停」定格，拖动滑轨可单独调整进度。</dd>
          </div>
          <div>
            <dt>查看部件</dt>
            <dd v-if="carSlug">
              在「部件」中按分组筛选，或搜索「制动盘」等零件。点「单独查看」隐藏整车，再点「展开本组」。点击模型选择一层，点「完整总成」返回。
            </dd>
            <dd v-else>点击引线标签，或在“部件”中搜索。</dd>
          </div>
          <div>
            <dt>键盘操作</dt>
            <dd>
              Tab 切换控件，Enter 确认，Esc 收起浮层。舞台获得焦点后，方向键旋转，＋／－缩放，Home
              复位视角。
            </dd>
          </div>
        </dl>
        <div class="museum-help-note">
          <h3>展示说明</h3>
          <p>
            本系统用于三维结构与表面质感观察。模型比例、外观配色与分步展开动画仅展示已整理的数字化配置，不构成真实制造尺寸、性能参数、维修顺序或实车选购依据。
          </p>
        </div>
        <GalleryPreparation v-if="open && carSlug" :slug="carSlug" /> </DialogContent
    ></DialogPortal>
  </DialogRoot>
</template>
<style scoped>
.museum-help-note {
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid #ffffff24;
}
.museum-help-note h3 {
  margin: 0 0 8px;
  font-size: 15px;
  font-weight: 600;
}
.museum-help-note p {
  margin: 0;
  font-size: 13px;
}
</style>
