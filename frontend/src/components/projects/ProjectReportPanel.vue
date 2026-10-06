<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { apiRequest, ApiError } from "../../api/http";
/** 首页与项目详情共用服务端统计口径，企业覆盖不把多次使用当成多家企业。 */
const props = defineProps<{ projectId?: string }>();
const data = ref<{ summary: Record<string, number>; groups: { type_id: string; type: string; region: string; total: number }[] }>();
const error = ref(""), busy = ref(false);
// 图表只使用当前账号有权读取的真实汇总，分母为零时不生成虚假完成率。
const highlights = {projects:"项目总数",enterprises:"覆盖企业",activities:"活动场次",formal_roster:"参与人次"};
const charts = computed(() => [{label:"任务完成",done:"completed_tasks",total:"tasks"},{label:"材料定稿",done:"completed_materials",total:"materials"},{label:"指标达标",done:"achieved_indicators",total:"indicators"}].map(item=>{
 const total=Number(data.value?.summary[item.total]||0),done=Number(data.value?.summary[item.done]||0);
 return {...item,count:total,doneCount:done,percent:total?Math.min(100,Math.round(done/total*100)):0};
}));
async function load() { busy.value=true; error.value=""; try { data.value=await apiRequest(`/projects/reports${props.projectId ? `?projectId=${props.projectId}` : ''}`); } catch (cause) { error.value=cause instanceof ApiError ? cause.message : "统计读取失败。"; } finally { busy.value=false; } }
onMounted(load);
</script>
<template>
<section class="report-section"><div class="project-section-heading"><h2>{{ projectId?'项目进展':'工作概览' }}</h2><button class="identity-link" :disabled="busy" @click="load">刷新</button></div>
<p v-if="error" class="identity-error" role="alert">{{ error }}</p><p v-if="busy" role="status">正在更新…</p>
<template v-if="data"><div class="report-hero"><article v-for="(label,key) in highlights" :key="key"><span>{{ label }}</span><strong>{{ data.summary[key] || 0 }}</strong></article></div>
<div class="report-charts"><article v-for="chart in charts" :key="chart.total" class="report-chart"><div class="report-ring" :style="{'--progress':`${chart.percent}%`}" role="img" :aria-label="`${chart.label}：${chart.doneCount}/${chart.count}`"><span>{{ chart.count?`${chart.percent}%`:'—' }}</span></div><div><h3>{{ chart.label }}</h3><p>{{ chart.count?`${chart.doneCount} / ${chart.count}`:'暂无数据' }}</p></div></article></div>
</template></section>
</template>
<style scoped>
/* 汇总卡片强调数值层级，环图配有文本说明，并沿用全局减弱动效设置。 */
.report-section{margin-bottom:24px}.report-hero article{background:#fff;border:1px solid #e2e7ef;border-radius:14px;padding:22px;display:grid;gap:16px}.report-hero article span{font-size:14px;color:#5b6980}.report-hero article strong{font-size:32px;font-weight:650;color:#1f2b3d}.report-hero article:first-child{background:var(--rs-primary);border-color:var(--rs-primary)}.report-hero article:first-child :is(span,strong){color:white}.report-chart{display:flex;align-items:center;gap:20px}.report-chart h3{font-size:15px;margin:0 0 8px}.report-chart p{color:#5b6980;margin:0}.report-ring{background:conic-gradient(#2157d5 var(--progress),#edf1f7 0)}
</style>
