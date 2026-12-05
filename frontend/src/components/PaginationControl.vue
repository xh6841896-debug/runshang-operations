<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { computed } from "vue";
/** 所有列表共用零起始页码；更换每页条数回到首页，防止保留越界页。 */
const props = defineProps<{ page: number; pageSize: number; total?: number; hasNext?: boolean; busy?: boolean; maxPageSize?: number }>();
const emit = defineEmits<{ change: [page: number, pageSize: number] }>();
// 无总数接口只展示当前页，不能把当前已取条数伪装成所有记录的总数。
const pages = computed(() => Math.max(1, Math.ceil((props.total ?? 0) / props.pageSize)));
// 首页可选择较短的待办分页，当前条数始终出现在选项中，其他列表保留既有选择。
// 个别中心的接口有独立分页上限，菜单只显示后端实际接收的选项。
const pageSizes = computed(() => [...new Set([props.pageSize,10,20,25,50,100])].filter(size=>size<=(props.maxPageSize??Infinity)).sort((left,right)=>left-right));
const nextDisabled = computed(() => props.total === undefined ? !props.hasNext : props.page + 1 >= pages.value);
function resize(event: Event) { emit("change", 0, Number((event.target as HTMLSelectElement).value)); }
</script>
<template><nav class="identity-pagination" :aria-label="$t('列表分页')"><label class="pagination-size">{{ $t("每页") }}<ArtSelect :value="pageSize" :disabled="busy" :aria-label="$t('每页显示条数')" @change="resize"><option v-for="size in pageSizes" :key="size" :value="size">{{ size }}{{ $t(" 条") }}</option></ArtSelect></label><span v-if="total !== undefined">{{ $t("共 ") }}{{ total }}{{ $t(" 条 · 第 ") }}{{ page + 1 }} / {{ pages }}{{ $t(" 页") }}</span><span v-else>{{ $t("第 ") }}{{ page + 1 }}{{ $t(" 页") }}</span><span class="pagination-buttons"><button type="button" class="secondary-action" :disabled="busy || page <= 0" @click="emit('change',page-1,pageSize)">{{ $t("上一页") }}</button><button type="button" class="secondary-action" :disabled="busy || nextDisabled" @click="emit('change',page+1,pageSize)">{{ $t("下一页") }}</button></span></nav></template>
<style scoped>/* 上一页和下一页始终成组，窄屏不把单个翻页按钮挤成独占一行。 */
.identity-pagination{flex-wrap:wrap}.pagination-buttons{display:inline-flex;gap:8px}.pagination-size{display:inline-flex;align-items:center;gap:8px;white-space:nowrap;flex:0 0 auto}.pagination-size>.art-select{width:96px;flex:0 0 96px}</style>
