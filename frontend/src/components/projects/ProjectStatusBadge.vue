<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { computed } from "vue";
import { projectStates } from "../../api/execution";
/** 生命周期状态同时提供中文文字与语义颜色，不能仅靠颜色传达项目状态。 */
const props=defineProps<{ status: string }>();
const tone=computed(()=>({DRAFT:"muted",PENDING_CONFIRMATION:"orange",ACTIVE:"blue",PENDING_CLOSE:"purple",CLOSED:"green",CANCELLED:"red"}[props.status] || "muted"));
</script>
<template><span class="project-status-tag" :class="tone"><i aria-hidden="true"></i>{{ $t($t(projectStates[status]) || status) }}</span></template>
<style scoped>
.project-status-tag{display:inline-flex;align-items:center;gap:5px;white-space:nowrap;padding:3px 8px;border-radius:4px;font-size:var(--rs-font-size-body);font-weight:500;background:var(--rs-surface-subtle);color:var(--rs-text-secondary)}.project-status-tag i{width:4px;height:4px;border-radius:50%;background:currentColor}.blue{background:var(--rs-primary-soft);color:var(--rs-primary)}.orange{background:var(--rs-warning-soft);color:var(--rs-warning)}.purple{background:var(--rs-primary-soft);color:#7451a8}.green{background:var(--rs-success-soft);color:var(--rs-success)}.red{background:var(--rs-danger-soft);color:var(--rs-danger)}
</style>
