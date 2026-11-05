<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { apiRequest } from '../api/http';
import type { WorkflowRecord } from '../api/workflow';
import type { DirectoryPage } from '../api/file-directory';
import DirectoryFolders, { type DirectoryFolder } from '../components/files/DirectoryFolders.vue';
import HistoricalArchiveDialog from '../components/projects/HistoricalArchiveDialog.vue';
import WorkflowProjectPicker from '../components/workspace/WorkflowProjectPicker.vue';
import WorkflowTable from '../components/workspace/WorkflowTable.vue';
import PaginationControl from '../components/PaginationControl.vue';
import PageState from '../components/PageState.vue';
import ArtContextMenu from '../components/art/ArtContextMenu.vue';
import { useDefaultPageSize } from '../composables/useUserPreferences';
import '../styles/workflow-centers.css';

/** 材料中心先展示项目和活动汇总，末级复用原材料操作，避免改变上传、定稿及权限规则。 */
const route=useRoute(),router=useRouter(),defaultSize=useDefaultPageSize();
const result=ref<DirectoryPage<DirectoryFolder|WorkflowRecord>>(),search=ref(''),status=ref(''),period=ref(''),mine=ref(false),error=ref('');
const loading=ref(false),working=ref(false),archiving=ref(false),creating=ref(false),mode=ref<'grid'|'list'>('grid');
const folder=computed(()=>typeof route.query.folder==='string'?route.query.folder:'');
const page=computed(()=>Math.max(0,Number(route.query.page)||0)),size=computed(()=>[10,20,25,50,100].includes(Number(route.query.pageSize))?Number(route.query.pageSize):defaultSize.value);
const folders=computed(()=>result.value?.folders?result.value.items as DirectoryFolder[]:[]);
const rows=computed(()=>result.value?.folders?[]:result.value?.items as WorkflowRecord[]||[]);
const busy=computed(()=>loading.value||working.value);let request=0;
// 材料目录右键复用 Art 菜单，直接打开目录或转到同一归档文件位置。
const contextMenu=ref<InstanceType<typeof ArtContextMenu>>(),contextFolder=ref<DirectoryFolder>();
function context(event:MouseEvent,item:DirectoryFolder){if(busy.value)return;contextFolder.value=item;void contextMenu.value?.show(event);}
function contextAction(key:string){const item=contextFolder.value;if(!item)return;if(key==='open')navigate(item.id);else void router.push({path:'/files',query:{folder:item.id}});}
async function load(){
 if(working.value)return;const current=++request;loading.value=true;error.value='';result.value=undefined;
 try{const query=new URLSearchParams({folder:folder.value,search:search.value,status:status.value,period:period.value,mine:String(mine.value),page:String(page.value),pageSize:String(size.value)});const next=await apiRequest<DirectoryPage<DirectoryFolder|WorkflowRecord>>('/workflow/materials?'+query);if(current===request)result.value=next;}
 catch(cause){if(current===request)error.value=cause instanceof Error?cause.message:'材料目录加载失败，请重试。';}
 finally{if(current===request)loading.value=false;}
}
function navigate(path=folder.value,next=0,count=size.value){
 if(working.value)return;const query={...(path?{folder:path}:{}),...(search.value?{search:search.value}:{}),...(status.value?{status:status.value}:{}),...(period.value?{period:period.value}:{}),...(mine.value?{mine:'true'}:{}),...(next?{page:String(next)}:{}),...(count!==defaultSize.value?{pageSize:String(count)}:{})};
 if(JSON.stringify(query)===JSON.stringify(route.query))void load();else void router.push({path:'/materials',query});
}
function create(project:string){creating.value=false;void router.push({path:'/materials/'+project,query:{create:'1',returnTo:route.fullPath}});}
watch(()=>route.fullPath,()=>{search.value=typeof route.query.search==='string'?route.query.search:'';status.value=typeof route.query.status==='string'?route.query.status:'';period.value=typeof route.query.period==='string'?route.query.period:'';mine.value=route.query.mine==='true';void load();},{immediate:true});
onBeforeUnmount(()=>{request++;});
</script>
<template>
 <div class="workflow-center material-directory">
  <header class="page-heading"><div><h1>材料中心</h1><p class="identity-muted">先选项目，再按活动和材料分类查找。历史归档与结项材料统一查看。</p></div><div class="material-actions"><button class="secondary-action" :disabled="busy" @click="archiving=true">历史批量归档</button><RouterLink class="secondary-action" :to="{path:'/files',query:folder?{folder}: {}}">查看归档文件</RouterLink><button class="primary-action" :disabled="busy" @click="creating=true">新增材料</button></div></header>
  <section class="content-panel material-directory-panel">
   <div class="material-toolbar"><nav aria-label="材料位置"><button v-for="(item,index) in result?.breadcrumbs||[{id:'',name:'全部项目'}]" :key="item.id" :disabled="busy||index===(result?.breadcrumbs?.length||1)-1" @click="navigate(item.id)">{{ item.name }}<span v-if="index<(result?.breadcrumbs?.length||1)-1" aria-hidden="true"> / </span></button></nav><div v-if="result?.folders" class="material-actions"><button class="secondary-action" :aria-pressed="mode==='grid'" @click="mode='grid'">目录卡片</button><button class="secondary-action" :aria-pressed="mode==='list'" @click="mode='list'">目录列表</button></div></div>
   <form class="material-search" @submit.prevent="navigate()"><label class="material-keyword"><span class="material-label">关键词</span><input v-model="search" type="search" maxlength="160" placeholder="搜索材料、项目、活动或分类" :disabled="busy" /></label><label><span class="material-label">状态</span><ArtSelect v-model="status" :disabled="busy" @change="navigate()"><option value="">全部状态</option><option value="OPEN">待处理材料</option><option value="MISSING">待补材料</option><option value="UPLOADED">已上传</option><option value="PENDING">待确认</option><option value="COMPLETED">已完成</option><option value="EXEMPT">已豁免</option></ArtSelect></label><label><span class="material-label">时间</span><ArtSelect v-model="period" :disabled="busy" @change="navigate()"><option value="">全部时间</option><option value="TODAY">今天</option><option value="UPCOMING">七天内到期</option><option value="OVERDUE">已过截止日期</option></ArtSelect></label><label class="material-mine"><input v-model="mine" type="checkbox" :disabled="busy" @change="navigate()" />分配给我</label><button class="primary-action" :disabled="busy">搜索</button><button class="secondary-action" type="button" :disabled="busy" @click="search='';status='';period='';mine=false;navigate()">重置</button></form>
   <p v-if="error" role="alert" class="identity-error">{{ error }} <button class="identity-link" :disabled="busy" @click="load">重试</button></p>
   <PageState v-if="loading" kind="loading" title="正在读取材料目录" />
   <template v-else-if="result"><div class="material-toolbar"><span class="identity-muted">共 {{ result.total }} {{ result.folders?'个目录':'项材料' }}</span><button class="identity-link" :disabled="busy" @click="load">刷新</button></div>
    <DirectoryFolders v-if="folders.length" :items="folders" :mode="mode" :busy="busy" @open="navigate($event)" @context="context" />
    <WorkflowTable v-else-if="rows.length" kind="materials" :items="rows" :busy="busy||!!error" @updated="load" @working="working=$event" />
    <PageState v-else kind="empty" :title="search||status||mine?'没有符合条件的材料':'暂无材料'" />
    <PaginationControl :page="page" :page-size="size" :total="result.total" :busy="busy" @change="(next,count)=>navigate(folder,next,count)" />
   </template>
  </section>
  <HistoricalArchiveDialog v-if="archiving" @close="archiving=false;load()" @saved="load" />
  <ArtContextMenu ref="contextMenu" :items="[{key:'open',label:'打开目录',icon:'folder'},{key:'files',label:'查看归档文件',icon:'file'}]" label="材料目录快捷操作" @select="contextAction" />
  <WorkflowProjectPicker v-if="creating" kind="materials" @close="creating=false" @selected="create" />
 </div>
</template>
<style scoped>
/* 汇总入口保持紧凑，材料操作仅在末级出现；所有位置和筛选可通过浏览器返回恢复。 */
.material-directory-panel{padding:22px}.material-toolbar{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:20px;flex-wrap:wrap}.material-toolbar nav{display:flex;flex-wrap:wrap;gap:4px}.material-toolbar nav button{border:0;background:transparent;color:var(--rs-primary);padding:4px 2px;cursor:pointer;text-align:left;overflow-wrap:anywhere}.material-toolbar nav button:disabled{color:var(--rs-text);cursor:default}.material-toolbar nav span{padding:0 8px;color:var(--rs-text-secondary)}.material-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.material-actions [aria-pressed=true]{border-color:var(--rs-primary);color:var(--rs-primary);background:var(--rs-primary-soft)}.material-search{display:flex;align-items:flex-end;gap:12px;flex-wrap:wrap;padding-bottom:22px;margin-bottom:22px;border-bottom:1px solid var(--rs-border)}.material-search>label{display:grid;gap:8px;min-width:140px}.material-search .material-keyword{flex:1;min-width:200px}.material-label{font-size:var(--rs-font-size-body);color:var(--rs-text-secondary)}.material-search input[type=search]{padding:10px 12px;border:1px solid var(--rs-border);border-radius:7px;color:var(--rs-text);background:var(--rs-surface)}.material-search .material-mine{display:flex;align-items:center;gap:6px;min-width:0;padding-bottom:10px;font-size:var(--rs-font-size-body)}@media(max-width:600px){.material-directory-panel{padding:16px}.page-heading{align-items:stretch;flex-direction:column;gap:16px}.page-heading>div{width:100%;min-width:0}.page-heading h1{white-space:nowrap}.page-heading .identity-muted{line-height:1.8}.material-search .material-keyword{min-width:100%;width:100%}.material-search>label:not(.material-mine){flex:1}.material-actions{gap:6px}.material-toolbar{align-items:flex-start}}
</style>
