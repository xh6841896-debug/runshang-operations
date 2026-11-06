<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute,useRouter } from 'vue-router';
import ActivityEditorDialog from './ActivityEditorDialog.vue';
import { activityApi, activityStates, type Activity } from '../../api/activities';
import type { ProjectDetail } from '../../api/projects';
import { projectDateTime } from '../../api/project-presentation';
import PageState from '../PageState.vue';
/** 项目提供活动概览和获授权的新建入口；与活动中心共用同一编辑表单和服务端权限。 */
const props=defineProps<{project:ProjectDetail}>(),route=useRoute(),router=useRouter();
const editing=ref(false);
async function created(id:string){editing.value=false;await router.push({path:`/activities/${props.project.id}/${id}`,query:{activityTab:'agenda',returnTo:route.fullPath}});}
const rows=ref<Activity[]>([]),busy=ref(true),error=ref('');
const next=computed(()=>rows.value.filter(row=>row.status==='PLANNED'&&new Date(row.ends_at).getTime()>=Date.now()).sort((a,b)=>a.starts_at.localeCompare(b.starts_at))[0]);
const preview=computed(()=>next.value?[next.value,...rows.value.filter(row=>row.id!==next.value!.id)].slice(0,5):rows.value.slice(0,5));
async function load(){busy.value=true;error.value='';try{rows.value=await activityApi.list(props.project.id);}catch(cause){error.value=cause instanceof Error?cause.message:'活动摘要读取失败。';}finally{busy.value=false;}}
const list=computed(()=>({path:`/activities/${props.project.id}`,query:{returnTo:route.fullPath}}));
onMounted(load);
</script>
<template>
 <section class="project-activity-summary">
  <header><h2>项目活动</h2><div class="identity-actions"><button v-if="project.canManage&&project.status==='ACTIVE'&&project.enabledModules.includes('activities')" class="primary-action" @click="editing=true">新建活动</button><RouterLink class="secondary-action" :to="list">管理本项目活动</RouterLink></div></header>
  <PageState v-if="busy" compact kind="loading" title="正在读取活动摘要" /><p v-else-if="error" role="alert">{{error}} <button type="button" class="identity-link" @click="load">重试</button></p>
  <template v-else><p>共 {{rows.length}} 场活动 · 已完成 {{rows.filter(row=>row.status==='COMPLETED').length}} 场</p><p v-if="next">下一场：{{next.name}} · {{projectDateTime(next.starts_at)}}</p><p v-if="!rows.length">暂无活动，可进入活动管理添加。</p><ul><li v-for="row in preview" :key="row.id"><RouterLink :to="{path:`/activities/${project.id}/${row.id}`,query:{returnTo:route.fullPath,activityTab:'agenda'}}">{{row.name}}</RouterLink><span>{{projectDateTime(row.starts_at)}}</span><span>{{activityStates[row.status]||row.status}}</span></li></ul><p v-if="rows.length>5">这里展示 5 场活动，完整安排请进入活动管理。</p></template>
  <ActivityEditorDialog v-if="editing" :project-id="project.id" :default-region="project.region" @close="editing=false" @saved="created" />
 </section>
</template>
<style scoped>
/* 摘要保留当前项目上下文，单场只给一个明确入口，手机记录自然换行。 */
header{display:flex;align-items:center;justify-content:space-between;gap:12px}h2{font-size:18px;margin:0}p{color:var(--rs-text-secondary);line-height:1.8}ul{list-style:none;padding:0}li{display:flex;gap:16px;padding:14px 0;border-bottom:1px solid var(--rs-border);align-items:center;flex-wrap:wrap}li a{flex:1;min-width:150px;overflow-wrap:anywhere;color:var(--rs-primary)}li span{font-size:var(--rs-font-size-body);color:var(--rs-text-secondary)}
</style>
