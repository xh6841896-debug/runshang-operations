<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
/** 视图选项是小型浮层，不把表格设置叠成编辑对话框；必需列始终保留。 */
import { computed } from "vue";
import { VueDraggable } from "vue-draggable-plus";
import { useArtPreferences } from "../../composables/useArtPreferences";
import type { TableColumn } from "../../composables/useTablePreferences";
import type { useTablePreferences } from "../../composables/useTablePreferences";
const props=defineProps<{ preferences: ReturnType<typeof useTablePreferences>; disabled?: boolean }>();
// Art 同款拖拽手柄直接调整业务表格列序，只保存列标识，隐藏状态和必需列保持不变。
const art=useArtPreferences();
const ordered=computed({get:()=>[...props.preferences.visible.value,...props.preferences.definitions.value.filter(column=>!props.preferences.value.columns.includes(column.id))],set:(columns:TableColumn[])=>props.preferences.reorder(columns.map(column=>column.id))});
</script>
<template>
  <ElPopover trigger="click" placement="bottom-end" :width="230" :disabled="disabled" popper-class="table-display-popover">
    <template #reference><button type="button" class="secondary-action" :disabled="disabled">{{ $t("显示设置") }}</button></template>
    <div class="table-display-menu">
      <strong v-if="preferences.definitions.value.length">{{ $t("显示列") }}</strong>
      <VueDraggable v-if="preferences.definitions.value.length" v-model="ordered" handle=".column-drag-handle" :disabled="disabled" :animation="art.motion?150:0"><div v-for="column in ordered" :key="column.id" class="table-column-option"><button type="button" class="column-drag-handle" :aria-label="$t('拖动调整')+column.label+$t('列顺序')" :disabled="disabled">⠿</button><label><input type="checkbox" :checked="preferences.value.columns.includes(column.id)" :disabled="disabled || column.required" @change="preferences.toggle(column.id, ($event.target as HTMLInputElement).checked)" />{{ $t(column.label) }}</label></div></VueDraggable>
      <label class="table-density-label">{{ $t("行间距") }}<ArtSelect v-model="preferences.value.density"><option value="comfortable">{{ $t("舒适") }}</option><option value="compact">{{ $t("紧凑") }}</option></ArtSelect></label>
      <!-- 与 Art 基础及高级表格一致，斑马纹和单元格边框由员工按表设置。 -->
      <label><input type="checkbox" v-model="preferences.value.stripe" :disabled="disabled" />{{ $t("斑马纹") }}</label>
      <label><input type="checkbox" v-model="preferences.value.border" :disabled="disabled" />{{ $t("单元格边框") }}</label>
      <button type="button" class="identity-link" @click="preferences.reset">{{ $t("恢复默认") }}</button>
    </div>
  </ElPopover>
</template>

<style scoped>
/* 手柄与勾选分离，调整列顺序不误触显示状态，恢复默认仍可一键撤销个人排列。 */
.table-column-option{display:flex;align-items:center;gap:4px}.table-column-option label{flex:1}.column-drag-handle{border:0;background:transparent;color:var(--rs-text-secondary);cursor:grab;padding:2px 6px;font-size:18px}.column-drag-handle:active{cursor:grabbing}
</style>
