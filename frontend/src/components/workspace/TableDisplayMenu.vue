<script setup lang="ts">
/** 视图选项是小型浮层，不把表格设置叠成编辑对话框；必需列始终保留。 */
import type { useTablePreferences } from "../../composables/useTablePreferences";
defineProps<{ preferences: ReturnType<typeof useTablePreferences>; disabled?: boolean }>();
</script>
<template>
  <ElPopover trigger="click" placement="bottom-end" :width="230" :disabled="disabled" popper-class="table-display-popover">
    <template #reference><button type="button" class="secondary-action" :disabled="disabled">显示设置</button></template>
    <div class="table-display-menu">
      <strong>显示列</strong>
      <label v-for="column in preferences.definitions.value" :key="column.id"><input type="checkbox" :checked="preferences.value.columns.includes(column.id)" :disabled="column.required" @change="preferences.toggle(column.id, ($event.target as HTMLInputElement).checked)" />{{ column.label }}</label>
      <label class="table-density-label">行间距<select v-model="preferences.value.density"><option value="comfortable">舒适</option><option value="compact">紧凑</option></select></label>
      <button type="button" class="identity-link" @click="preferences.reset">恢复默认</button>
    </div>
  </ElPopover>
</template>
