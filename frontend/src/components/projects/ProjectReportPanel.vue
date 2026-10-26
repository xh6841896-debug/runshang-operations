<script setup lang="ts">
import { useAppearancePreferences } from "../../composables/useAppearancePreferences";
import { computed, onMounted, ref } from "vue";
import { apiRequest, ApiError } from "../../api/http";
import AppIcon from "../AppIcon.vue";
/** 全局指标和项目进展共享真实统计口径；首页按设计稿展示带图标指标条，项目内展示三项进展。 */
const props=defineProps<{ projectId?: string }>();
const appearance=useAppearancePreferences();
const data=ref<{summary:Record<string,number>}>();
const error=ref(""),busy=ref(false);
const highlights=[
 {key:"projects",label:"项目总数",icon:"folder",unit:"个"},
 {key:"enterprises",label:"覆盖企业",icon:"building",unit:"家"},
 {key:"activities",label:"活动场次",icon:"calendar",unit:"场"},
 {key:"formal_roster",label:"参与人次",icon:"users",unit:"人次"}
];
const charts=computed(()=>[
 {label:"任务完成",done:"completed_tasks",total:"tasks",icon:"check-square"},
 {label:"材料定稿",done:"completed_materials",total:"materials",icon:"file"},
 {label:"指标达标",done:"achieved_indicators",total:"indicators",icon:"chart"}
].map(item=>{const total=Number(data.value?.summary[item.total] || 0),done=Number(data.value?.summary[item.done] || 0);return {...item,count:total,doneCount:done,percent:total?Math.min(100,Math.round(done/total*100)):null};}));
async function load(){busy.value=true;error.value="";data.value=undefined;try{data.value=await apiRequest("/projects/reports"+(props.projectId?"?projectId="+props.projectId:""));}catch(cause){error.value=cause instanceof ApiError?cause.message:"统计读取失败。";}finally{busy.value=false;}}
onMounted(load);
</script>
<template>
 <section class="report-section" :class="{'project-report':!!projectId}">
  <header class="project-section-heading"><h2><AppIcon :name="projectId?'chart':'grid'" :size="17" />{{ projectId?'项目进展':'工作概览' }}</h2><button class="identity-link" :disabled="busy" @click="load">刷新</button></header>
  <p v-if="error" class="identity-error" role="alert">{{ error }}</p><p v-if="busy" class="report-loading" role="status">正在更新…</p>
  <template v-if="data">
   <dl v-if="!projectId && appearance==='linear'" class="workspace-insights" aria-label="项目运营指标"><div v-for="item in highlights" :key="item.key"><dt><AppIcon :name="item.icon" :size="15" />{{ item.label }}</dt><dd>{{ data.summary[item.key] || 0 }}<small>{{ item.unit }}</small></dd></div></dl>
   <div v-else-if="!projectId" class="report-hero" aria-label="项目运营指标"><article v-for="item in highlights" :key="item.key"><div class="metric-label"><AppIcon :name="item.icon" :size="16" /><span>{{ item.label }}</span></div><strong>{{ data.summary[item.key] || 0 }}<small>{{ item.unit }}</small></strong></article></div>
   <div v-else class="detail-stat-grid"><article v-for="chart in charts" :key="chart.total" class="detail-stat"><small><AppIcon :name="chart.icon" :size="15" />{{ chart.label }}</small><strong>{{ chart.total==='tasks' ? chart.percent===null?'—':chart.percent+'%' : chart.doneCount+' / '+chart.count }}</strong><span>{{ chart.count ? chart.doneCount+' / '+chart.count+' 已完成' : '暂无数据' }}</span></article></div>
  </template>
 </section>
</template>
<style scoped>
/* 统计只保留真实值与单位，去除演示稿的趋势说明和虚构比较。 */
.report-section{margin-bottom:24px}.project-section-heading{display:flex;align-items:center;justify-content:space-between;gap:12px}.project-section-heading h2{display:flex;align-items:center;gap:9px;margin:0;font-size:15px}.project-section-heading h2 svg,.metric-label svg{color:var(--rs-primary)}.report-loading{padding:18px;color:var(--rs-text-secondary);font-size:12px}.metric-label{display:flex;align-items:center;gap:8px}.report-hero strong small{margin-left:7px;font-size:11px;font-weight:400;color:var(--rs-text-secondary)}.project-report{background:white;border:1px solid var(--rs-border);border-radius:10px;overflow:hidden}.project-report .project-section-heading{padding:18px 22px;border-bottom:1px solid var(--rs-border);margin:0}.project-report .identity-error{margin:18px 22px}.detail-stat-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;padding:24px}.detail-stat{padding:16px;background:var(--rs-surface-subtle);border:1px solid var(--rs-border);border-radius:7px;min-width:0}.detail-stat>small{display:flex;align-items:center;gap:7px;font-size:11px;color:var(--rs-text-secondary)}.detail-stat strong{display:block;margin-top:9px;font-size:27px;line-height:1.4;font-weight:600;white-space:nowrap}.detail-stat>span{display:block;margin-top:4px;font-size:10px;color:var(--rs-text-secondary)}
@media(max-width:700px){.detail-stat-grid{padding:18px 16px;gap:8px}.detail-stat{padding:12px 8px}.detail-stat strong{font-size:20px}.detail-stat>small{gap:4px;font-size:10px}.detail-stat>small svg{width:12px}.project-report .project-section-heading{padding-inline:16px}}
</style>
