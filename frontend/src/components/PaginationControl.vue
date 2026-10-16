<script setup lang="ts">
import { computed } from "vue";
/** 所有列表共用零起始页码；更换每页条数回到首页，防止保留越界页。 */
const props = defineProps<{ page: number; pageSize: number; total?: number; hasNext?: boolean; busy?: boolean }>();
const emit = defineEmits<{ change: [page: number, pageSize: number] }>();
// 无总数接口只展示当前页，不能把当前已取条数伪装成所有记录的总数。
const pages = computed(() => Math.max(1, Math.ceil((props.total ?? 0) / props.pageSize)));
// 首页可选择较短的待办分页，当前条数始终出现在选项中，其他列表保留既有选择。
const pageSizes = computed(() => [...new Set([props.pageSize,10,20,25,50,100])].sort((left,right)=>left-right));
const nextDisabled = computed(() => props.total === undefined ? !props.hasNext : props.page + 1 >= pages.value);
function resize(event: Event) { emit("change", 0, Number((event.target as HTMLSelectElement).value)); }
</script>
<template><nav class="identity-pagination" aria-label="列表分页"><label class="pagination-size">每页<select :value="pageSize" :disabled="busy" aria-label="每页显示条数" @change="resize"><option v-for="size in pageSizes" :key="size" :value="size">{{ size }} 条</option></select></label><span v-if="total !== undefined">共 {{ total }} 条 · 第 {{ page + 1 }} / {{ pages }} 页</span><span v-else>第 {{ page + 1 }} 页</span><span class="pagination-buttons"><button type="button" class="secondary-action" :disabled="busy || page <= 0" @click="emit('change',page-1,pageSize)">上一页</button><button type="button" class="secondary-action" :disabled="busy || nextDisabled" @click="emit('change',page+1,pageSize)">下一页</button></span></nav></template>
<style scoped>/* 上一页和下一页始终成组，窄屏不把单个翻页按钮挤成独占一行。 */
.identity-pagination{flex-wrap:wrap}.pagination-buttons{display:inline-flex;gap:8px}.pagination-size{display:inline-flex;align-items:center;gap:8px}.pagination-size select{min-height:36px;border:1px solid var(--rs-border);border-radius:6px;padding:6px 9px;background:var(--rs-surface);color:var(--rs-text);font:inherit}</style>
