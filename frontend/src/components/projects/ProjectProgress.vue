<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { computed } from "vue";
/** 仅展示服务端真实进度；标签随任务、阶段或事项用途传入，没有统计时不伪造百分比。 */
const props=withDefaults(defineProps<{ value?: number | null; label?: string }>(), {label:"任务完成率"});
const percent=computed(()=>typeof props.value==="number" && Number.isFinite(props.value) ? Math.max(0,Math.min(100,props.value)) : null);
</script>
<template><span v-if="percent===null" class="project-progress-empty">{{ $t("暂无任务") }}</span><div v-else class="project-progress"><span class="project-progress-track" role="progressbar" :aria-label="label" :aria-valuenow="percent" aria-valuemin="0" aria-valuemax="100"><i :style="{width:percent+'%'}"></i></span><strong>{{ percent }}%</strong></div></template>
<style scoped>
.project-progress{display:flex;align-items:center;gap:9px;min-width:110px}.project-progress-track{width:85px;height:5px;border-radius:5px;background:var(--rs-primary-soft);overflow:hidden}.project-progress-track i{display:block;height:100%;border-radius:5px;background:var(--rs-primary);transition:width .35s ease}.project-progress strong{font-size:var(--rs-font-size-body);font-weight:500;color:var(--rs-text-secondary);font-variant-numeric:tabular-nums}.project-progress-empty{color:var(--rs-text-secondary);font-size:var(--rs-font-size-body)}
</style>
