<script setup lang="ts">
import { computed, ref } from "vue";
import AppIcon from "./AppIcon.vue";
import { useAppearancePreferences } from "../composables/useAppearancePreferences";

/** 主操作直接可见，低频操作收进浮层；经典外观仍平铺，按钮沿用调用方的权限与忙碌状态。 */
withDefaults(defineProps<{ label?: string; hasMore?: boolean }>(), { label: "更多操作", hasMore: true });
const appearance=useAppearancePreferences(), compact=computed(()=>appearance.value==='linear'), open=ref(false);
</script>
<template>
  <div class="record-actions">
    <slot name="primary" />
    <el-popover v-if="compact && hasMore" v-model:visible="open" placement="bottom-end" trigger="click" :width="200" popper-class="record-action-popover">
      <template #reference><button type="button" class="record-more-trigger" :aria-label="label" :title="label" :aria-expanded="open"><AppIcon name="more" :size="18" /></button></template>
      <div class="record-action-options" @click="open=false"><slot /></div>
    </el-popover>
    <slot v-else-if="!compact" />
  </div>
</template>
<style scoped>
/* 菜单不裁切在表格滚动容器内；触发区在窄屏保留拇指点击尺寸。 */
.record-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px 12px}.record-more-trigger{display:grid;place-items:center;width:36px;height:36px;border:1px solid var(--rs-border);border-radius:6px;background:var(--rs-surface);color:var(--rs-text-secondary);cursor:pointer}.record-more-trigger:hover{background:var(--rs-surface-subtle);color:var(--rs-text)}.record-action-options{display:grid;gap:3px}.record-action-options :deep(button),.record-action-options :deep(a){display:block;width:100%;min-height:38px;text-align:left;padding:9px 12px;border:0;border-radius:4px;white-space:normal}.record-more-trigger:focus-visible{outline:2px solid var(--rs-primary);outline-offset:3px}@media(max-width:760px){.record-more-trigger{width:44px;height:44px}}
</style>
