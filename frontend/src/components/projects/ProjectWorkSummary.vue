<script setup lang="ts">
import {computed,ref,watch} from 'vue';
import {useRoute} from 'vue-router';
import {executionApi,kindLabels,stateLabels,type WorkKind,type WorkRecord} from '../../api/execution';
import type {ProjectDetail} from '../../api/projects';
import PageState from '../PageState.vue';
/** 项目只展示工作摘要；创建、编辑和进度操作统一到任务中心，返回时保留原项目分区。 */
const props=defineProps<{project:ProjectDetail;kind:WorkKind}>(),route=useRoute();
const rows=ref<WorkRecord[]>([]),total=ref(0),busy=ref(false),error=ref('');
const target=computed(()=>({path:`/tasks/${props.project.id}`,query:{kind:props.kind,returnTo:route.fullPath}}));
let request=0;
async function load(){const current=++request;busy.value=true;error.value='';try{const result=await executionApi.work(props.project.id,props.kind,0,5);if(current===request){rows.value=result.items;total.value=result.total;}}catch(cause){if(current===request)error.value=cause instanceof Error?cause.message:'工作摘要读取失败。';}finally{if(current===request)busy.value=false;}}
watch(()=>[props.project.id,props.kind],load,{immediate:true});
</script>
<template>
 <section class="project-work-summary">
  <header><div><h2>{{ $t(kindLabels[kind]) }}</h2><p>{{ $t('项目内查看摘要，进入任务中心统一处理。') }}</p></div><RouterLink class="secondary-action" :to="target">{{ $t('进入任务中心') }}</RouterLink></header>
  <PageState v-if="busy" compact kind="loading" :title="$t('正在读取工作摘要')" />
  <p v-else-if="error" role="alert">{{error}} <button type="button" class="identity-link" @click="load">{{ $t('重试') }}</button></p>
  <template v-else><p class="summary-count">{{ $t('共') }} {{total}} {{ $t('项') }}<span v-if="total>5"> · {{ $t('展示前 5 项') }}</span></p><p v-if="!total">{{ $t('暂无记录') }}</p><ul><li v-for="row in rows" :key="row.id"><RouterLink :to="{...target,path:`/tasks/${project.id}/${row.id}`}">{{row.name}}</RouterLink><span>{{row.ownerName||$t('未分配')}}</span><span>{{ $t(stateLabels[row.status]) }}</span><span>{{row.dueDate||$t('未设期限')}}</span></li></ul></template>
 </section>
</template>
<style scoped>
/* 摘要没有写操作，长名称与手机上的附加信息自然换行。 */
header{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}h2{font-size:18px;margin:0}p{color:var(--rs-text-secondary);line-height:1.7;margin:8px 0}.summary-count{margin-top:20px}ul{list-style:none;margin:0;padding:0}li{display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:14px 0;border-bottom:1px solid var(--rs-border)}li a{flex:1;min-width:160px;overflow-wrap:anywhere;color:var(--rs-primary)}li span{color:var(--rs-text-secondary);font-size:var(--rs-font-size-body)}
</style>
