<script setup lang="ts">
import { computed } from 'vue';
import { richValueHtml } from '../../utils/richText';
// 只渲染经过白名单清洗的新富文本；历史文本通过转义转换，不把旧备注里的标签当作指令。
const props=defineProps<{value:string}>();
const html=computed(()=>richValueHtml(props.value));
</script>
<template><div class="art-rich-content" v-html="html" /></template>
<style scoped>
/* 长内容、代码与表格限制在记录范围内，防止正文挤坏业务列表或弹窗。 */
.art-rich-content{line-height:1.8;overflow-wrap:anywhere;overflow:auto;max-width:100%}.art-rich-content :deep(p){margin:0 0 8px}.art-rich-content :deep(table){border-collapse:collapse;max-width:100%}.art-rich-content :deep(td),.art-rich-content :deep(th){border:1px solid var(--rs-border);padding:6px 10px}.art-rich-content :deep(pre){white-space:pre-wrap;background:var(--rs-surface-subtle);padding:12px;border-radius:6px}
</style>
