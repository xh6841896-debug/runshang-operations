<script setup lang="ts">
/** 统一页头将定位、页面标题与主操作分层；可选眉题只用于工作台的阅读起点。 */
defineProps<{ title: string; subtitle?: string; eyebrow?: string }>();
</script>
<template>
  <header class="workspace-page-heading"><div class="workspace-page-title"><span v-if="eyebrow" class="workspace-page-eyebrow">{{ eyebrow }}</span><h1>{{ title }}</h1><p v-if="subtitle">{{ subtitle }}</p></div><div v-if="$slots.actions" class="workspace-page-actions"><slot name="actions" /></div></header>
</template>
<style scoped>
.workspace-page-heading{display:flex;justify-content:space-between;align-items:flex-start;gap:24px;padding:4px 0 24px}.workspace-page-title{min-width:0}.workspace-page-title h1{margin:0;font-size:26px;font-weight:600;line-height:1.4;letter-spacing:-.6px}.workspace-page-title p{margin:8px 0 0;font-size:var(--rs-font-size-body);color:var(--rs-text-secondary)}.workspace-page-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap;flex-shrink:0}@media(max-width:700px){.workspace-page-heading{padding-bottom:20px;gap:16px;flex-wrap:wrap}.workspace-page-title h1{font-size:23px}.workspace-page-actions{gap:8px}}
</style>
