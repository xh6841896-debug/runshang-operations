<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts" generic="T extends {id:string}">
import { computed } from 'vue';
import { ElTable, ElTableColumn } from 'element-plus';
import 'element-plus/es/components/table/style/css';
import 'element-plus/es/components/table-column/style/css';
// 与 Art 表格一致复用 Element Plus：只呈现调用方已授权的本页数据，固定列与排序不扩大查询范围。
export interface ArtBusinessColumn {id:string;label:string;minWidth?:number;fixed?:boolean;sortable?:boolean}
const props=withDefaults(defineProps<{rows:T[];columns:ArtBusinessColumn[];label:string;density?:'comfortable'|'compact';stripe?:boolean;border?:boolean;selection?:boolean;selected?:string[];disabled?:boolean;height?:number;selectable?:(row:T)=>boolean}>(),{density:'comfortable',stripe:false,border:false});
const selectableRows=computed(()=>props.rows.filter(row=>!props.selectable||props.selectable(row)));
const emit=defineEmits<{selection:[ids:string[]];open:[event:MouseEvent,id:string];context:[row:T,event:MouseEvent]}>();
// Element 原样回传 rows 中的记录；公共插槽显式保留业务泛型，避免下游退化成无字段的表格行。
defineSlots<{default(props:{row:T;column:ArtBusinessColumn}):unknown;actions(props:{row:T}):unknown;empty():unknown}>();
</script>
<template>
 <ElTable :data="rows" row-key="id" class="art-business-table" :class="{'art-table-compact':density==='compact'}" :aria-label="label" :max-height="height||560" :stripe="stripe" :border="border" table-layout="fixed" @row-click="(row:T,_column:unknown,event:MouseEvent)=>emit('open',event,row.id)" @row-contextmenu="(row:T,_column:unknown,event:MouseEvent)=>emit('context',row,event)">
  <ElTableColumn v-if="selection" width="48" fixed="left" align="center"><template #header><input type="checkbox" :aria-label="$t('选择本页全部记录')" :checked="!!selectableRows.length&&selectableRows.every(row=>selected?.includes(row.id))" :indeterminate="!!selected?.length&&!selectableRows.every(row=>selected?.includes(row.id))" :disabled="disabled||!selectableRows.length" @change="emit('selection',($event.target as HTMLInputElement).checked?selectableRows.map(row=>row.id):[])" /></template><template #default="{row}"><input type="checkbox" :aria-label="$t('选择')+(row.name||row.id)" :checked="selected?.includes(row.id)" :disabled="disabled||(selectable&&!selectable(row))" @change="emit('selection',($event.target as HTMLInputElement).checked?[...(selected||[]),row.id]:(selected||[]).filter(id=>id!==row.id))" /></template></ElTableColumn>
  <ElTableColumn v-for="column in columns" :key="column.id" :prop="column.id" :label="$t(column.label)" :min-width="column.minWidth||140" :fixed="column.fixed?'left':undefined" :sortable="column.sortable"><template #default="{row}"><slot :row="row as T" :column="column" /></template></ElTableColumn>
  <ElTableColumn v-if="$slots.actions" :label="$t('操作')" :min-width="190" fixed="right" align="left" header-align="left" class-name="art-table-actions"><template #default="{row}"><slot name="actions" :row="row as T" /></template></ElTableColumn>
  <template #empty><slot name="empty">{{ $t("暂无记录") }}</slot></template>
 </ElTable>
</template>
<style scoped>
/* 操作标题与文字按钮共用单元格起始线，链接和按钮不因默认内边距错开。 */
.art-business-table :deep(.art-table-actions .identity-link){padding-inline:0;min-height:32px}.art-business-table :deep(.art-table-actions :is(.business-row-actions,.identity-row-actions)){justify-content:flex-start;gap:14px}
/* 固定列只在表格内部滚动，窄屏保留完整记录；全局暗色变量同步给 Element 表格。 */
.art-business-table{--el-fill-color-lighter:var(--rs-surface-subtle);--el-fill-color-light:var(--rs-surface-soft);--el-bg-color:var(--rs-surface);--el-table-bg-color:var(--rs-surface);--el-table-tr-bg-color:var(--rs-surface);--el-table-header-bg-color:var(--rs-surface-subtle);--el-table-row-hover-bg-color:var(--rs-primary-soft);--el-table-border-color:var(--rs-border);--el-table-text-color:var(--rs-text);--el-table-header-text-color:var(--rs-text-secondary);width:100%;border-radius:8px}.art-business-table :deep(.el-table__cell){padding:14px 0}.art-business-table :deep(.cell){padding-inline:16px;line-height:1.7;overflow-wrap:anywhere}.art-business-table.art-table-compact :deep(.el-table__cell){padding:8px 0}.art-business-table :deep(input[type=checkbox]){accent-color:var(--rs-primary);width:16px;height:16px}
</style>
