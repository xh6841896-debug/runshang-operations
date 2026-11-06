<script setup lang="ts">
import AppIcon from './AppIcon.vue';
/** 项目与共享资源复用同一图标切换；只改变排列，不触发查询或改变筛选。 */
defineProps<{modelValue:'list'|'grid';label?:string}>();
const emit=defineEmits<{'update:modelValue':[value:'list'|'grid']}>();
</script>
<template>
 <div class="view-mode-switch" role="group" :aria-label="label || $t('布局切换')">
  <button v-for="mode in (['list','grid'] as const)" :key="mode" type="button" :aria-label="$t(mode==='list'?'列表视图':'卡片视图')" :title="$t(mode==='list'?'列表视图':'卡片视图')" :aria-pressed="modelValue===mode" @click="emit('update:modelValue',mode)"><AppIcon :name="mode" :size="16" /></button>
 </div>
</template>
<style scoped>
/* 沿用项目列表的分段外观，按钮包含键盘焦点和读屏名称。 */
.view-mode-switch{display:flex;gap:3px;padding:3px;border:1px solid var(--rs-border);border-radius:6px;background:var(--rs-surface-subtle);flex:none}.view-mode-switch button{width:32px;height:32px;display:grid;place-items:center;background:transparent;border:0;border-radius:4px;color:var(--rs-text-secondary);cursor:pointer}.view-mode-switch button[aria-pressed=true]{background:var(--rs-surface);color:var(--rs-primary);box-shadow:0 1px 3px #172b4210}.view-mode-switch button:focus-visible{outline:2px solid var(--rs-primary);outline-offset:1px}
</style>
