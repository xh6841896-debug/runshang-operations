<script setup lang="ts">
import { ref } from "vue";
import AppIcon from "./AppIcon.vue";

/** 两套外观共用主操作和更多菜单；功能入口只受调用方权限与忙碌状态影响。 */
withDefaults(defineProps<{ label?: string; hasMore?: boolean }>(), { label: "更多操作", hasMore: true });
const open=ref(false);
</script>
<template>
  <div class="record-actions">
    <slot name="primary" />
    <el-popover v-if="hasMore" v-model:visible="open" placement="bottom-end" trigger="click" :width="200" popper-class="record-action-popover">
      <template #reference><button type="button" class="record-more-trigger" :aria-label="label" :title="label" :aria-expanded="open"><AppIcon name="more" :size="18" /></button></template>
      <div class="record-action-options" @click="open=false"><slot /></div>
    </el-popover>
  </div>
</template>
<style scoped>
/* 菜单不裁切在表格滚动容器内；触发区在窄屏保留拇指点击尺寸。 */
.record-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px 12px}.record-more-trigger{display:grid;place-items:center;width:36px;height:36px;border:1px solid var(--rs-border);border-radius:6px;background:var(--rs-surface);color:var(--rs-text-secondary);cursor:pointer}.record-more-trigger:hover{background:var(--rs-surface-subtle);color:var(--rs-text)}.record-action-options{display:grid;gap:3px}.record-action-options :deep(button),.record-action-options :deep(a){display:block;width:100%;min-height:38px;text-align:left;padding:9px 12px;border:0;border-radius:4px;white-space:normal}.record-more-trigger:focus-visible{outline:2px solid var(--rs-primary);outline-offset:3px}@media(max-width:760px){.record-more-trigger{width:44px;height:44px}}
</style>
