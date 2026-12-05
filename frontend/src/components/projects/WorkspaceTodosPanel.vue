<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
// 现有业务表单使用 Art 容器，字段名称、原生校验及提交权限沿用本组件的处理。
import { useAppearancePreferences } from "../../composables/useAppearancePreferences";
import PaginationControl from "../PaginationControl.vue";
import { computed, onMounted, reactive, ref } from "vue";
import { ApiError, apiRequest } from "../../api/http";
import { projectApi, type Project } from "../../api/projects";
import { executionApi, priorityLabels, riskLabels, workTab, type Workspace, type Todo } from "../../api/execution";
import PageState from "../PageState.vue";
import AppIcon from "../AppIcon.vue";

/** 待办由服务端按本人职责筛选；项目概览锁定项目范围，阅读状态不冒充业务完成状态。 */
// 首页概览只汇总当前查询返回的真实数量；筛选变化后同步更新其范围说明。
const emit=defineEmits<{summary:[number|undefined]}>();
const props=withDefaults(defineProps<{ projectId?: string; initialPageSize?: number }>(),{initialPageSize:10});
// 工作台首屏显示较短的待办分页，项目内部面板仍保留原有默认条数。
const pageSize=ref(props.initialPageSize);
const appearance=useAppearancePreferences(), linear=computed(()=>appearance.value==='linear');
const data=ref<Workspace>(),busy=ref(false),error=ref("");
const filters=reactive({status:"",priority:"",deadline:"",projectId:props.projectId || "",page:0});
const search=ref(""),projects=ref<Project[]>([]),projectBusy=ref(false),projectError=ref(""),projectTotal=ref(0);
let projectOptionsLoaded=false;
const statusTabs=[{value:"",name:"待处理"},{value:"IN_PROGRESS",name:"进行中"},{value:"BLOCKED",name:"已阻塞"}];
let request=0;
async function load(){
 const current=++request;busy.value=true;error.value="";data.value=undefined;emit('summary',undefined);
 try{const response=await executionApi.workspace(filters, pageSize.value);if(request===current){data.value=response;emit('summary',response.todos.total);}}
 catch(cause){if(request===current)error.value=cause instanceof ApiError?cause.message:"待办读取失败。";}
 finally{if(request===current)busy.value=false;}
}
async function findProjects(){
 if(projectBusy.value)return;projectBusy.value=true;projectError.value="";
 try{const response=await projectApi.list(search.value,"",0);projects.value=response.items;projectTotal.value=response.total;projectOptionsLoaded=true;}
 catch(cause){projects.value=[];projectError.value=cause instanceof ApiError?cause.message:"项目搜索失败。";}
 finally{projectBusy.value=false;}
}
async function mark(item:Todo){
 if(busy.value)return;busy.value=true;error.value="";
 try{await apiRequest("/projects/notices",{method:"POST",body:JSON.stringify({...filters,projectId:filters.projectId || null,itemId:item.id,kind:item.kind,read:!item.read})});await load();}
 catch(cause){error.value=cause instanceof ApiError?cause.message:"阅读状态更新失败。";}
 finally{busy.value=false;}
}
function apply(){filters.page=0;void load();}
// 条数变化回到首页，待办筛选仍由服务端按当前账号核验。
function changePageSize(value:number,size:number){filters.page=value;pageSize.value=size;void load();}
function chooseStatus(value:string){filters.status=value;apply();}
function itemIcon(kind:string){return ({TASK:"check-square",EXECUTION:"briefcase",ISSUE:"alert",MATERIAL:"file",ACTIVITY:"calendar",CONFIRMATION:"shield",CLOSURE:"folder"} as Record<string,string>)[kind] || "check-square";}
// 收起时不再预取项目筛选项，首次展开后按当前权限读取，失败仍可手动搜索。
function openFilters(event:Event){
 if((event.currentTarget as HTMLDetailsElement).open&&!props.projectId&&!projectOptionsLoaded)void findProjects();
}
onMounted(()=>void load());
</script>
<template>
 <section class="content-panel execution-section">
  <header class="todo-panel-heading"><h2><AppIcon name="check-square" :size="17" />{{ $t("我的待办") }}</h2><div><span v-if="data" class="todo-total">{{ data.todos.total }}{{ $t(" 项") }}</span><button class="identity-link" :disabled="busy" @click="load">{{ $t("刷新") }}</button></div></header>
  <nav class="todo-tabs" :aria-label="$t('待办分类')"><button v-for="item in statusTabs" :key="item.value" :class="{selected:filters.status===item.value}" :aria-pressed="filters.status===item.value" @click="chooseStatus(item.value)">{{ $t(item.name) }}</button></nav>
  <details class="todo-filters" @toggle="openFilters"><summary>{{ $t("筛选待办") }}</summary>
   <ArtForm v-if="!projectId" class="identity-form execution-filters" @submit.prevent="findProjects"><label>{{ $t("查找项目") }}<input v-model="search" :placeholder="$t('项目名称或编号')" maxlength="160" /></label><button class="secondary-action" :disabled="projectBusy">{{ projectBusy?$t("搜索中…"):$t("搜索项目") }}</button></ArtForm>
   <p v-if="projectError" class="identity-error" role="alert">{{ $t(projectError) }}</p><p v-if="projectTotal>25" class="identity-muted">{{ $t("匹配 ") }}{{ projectTotal }}{{ $t(" 个项目，显示前25个，请缩小搜索范围。") }}</p>
   <ArtForm class="identity-form execution-filters" @submit.prevent="apply"><label v-if="!projectId">{{ $t("项目范围") }}<ArtSelect v-model="filters.projectId"><option value="">{{ $t("全部项目") }}</option><option v-if="filters.projectId && !projects.some(p=>p.id===filters.projectId)" :value="filters.projectId">{{ $t("已选择的项目") }}</option><option v-for="p in projects" :key="p.id" :value="p.id">{{ p.name }}</option></ArtSelect></label><label>{{ $t("状态") }}<ArtSelect v-model="filters.status"><option value="">{{ $t("全部未完成状态") }}</option><option value="NOT_STARTED">{{ $t("未开始") }}</option><option value="IN_PROGRESS">{{ $t("进行中") }}</option><option value="BLOCKED">{{ $t("已阻塞") }}</option></ArtSelect></label><label>{{ $t("期限") }}<ArtSelect v-model="filters.deadline"><option value="">{{ $t("全部期限") }}</option><option value="OVERDUE">{{ $t("已逾期") }}</option><option value="DUE_SOON">{{ $t("3天内到期") }}</option><option value="UNDATED">{{ $t("未设截止日期") }}</option></ArtSelect></label><label>{{ $t("优先级") }}<ArtSelect v-model="filters.priority"><option value="">{{ $t("全部优先级") }}</option><option value="LOW">{{ $t("低") }}</option><option value="NORMAL">{{ $t("普通") }}</option><option value="HIGH">{{ $t("高") }}</option></ArtSelect></label><button class="primary-action" :disabled="busy">{{ $t("应用筛选") }}</button></ArtForm>
  </details>
  <div class="todo-content">
   <PageState v-if="busy" kind="loading" :title="$t('正在读取待办')" />
   <PageState v-else-if="error" kind="error" :title="$t('待办加载失败')" :description="$t(error)"><button class="secondary-action" @click="load">{{ $t("重试") }}</button></PageState>
   <template v-else-if="data"><p v-if="!data.todos.items.length" class="project-empty-inline">{{ $t("暂无待办") }}</p><ul v-else-if="linear" class="work-inbox"><li v-for="item in data.todos.items" :key="item.kind+'-'+item.id" class="task-row work-inbox-row" :class="{'todo-read':item.read}"><span class="work-item-kind"><AppIcon :name="itemIcon(item.kind)" :size="18" /></span><div class="work-item-copy"><RouterLink class="work-item-title" :to="{path:'/projects/'+item.projectId,query:{tab:workTab(item.kind),focus:item.id,...(item.kind==='ACTIVITY'?{activity:item.id}:{})}}">{{ item.name }}</RouterLink><span>{{ item.projectName }}<small v-if="item.risk!=='TODO'">{{ $t(riskLabels[item.risk]) }}</small></span></div><div class="work-item-meta"><span :class="{'work-item-high':item.priority==='HIGH'}">{{ $t($t(priorityLabels[item.priority]) || $t("普通")) }}</span><time>{{ item.dueDate || $t("未设期限") }}</time></div><RouterLink class="work-item-open" :aria-label="$t('处理')+item.name" :to="{path:'/projects/'+item.projectId,query:{tab:workTab(item.kind),focus:item.id,...(item.kind==='ACTIVITY'?{activity:item.id}:{})}}"><AppIcon name="arrow" :size="16" /></RouterLink><details class="work-item-more"><summary :aria-label="item.name+$t('的更多操作')">⋯</summary><button type="button" class="identity-link" :disabled="busy" @click="mark(item)">{{ item.read?$t("标为未读"):$t("标为已读") }}</button></details></li></ul><ul v-else class="todo-list"><li v-for="item in data.todos.items" :key="item.kind+'-'+item.id" class="task-row" :class="{'todo-read':item.read}"><span class="task-kind" aria-hidden="true"><AppIcon :name="itemIcon(item.kind)" :size="17" /></span><div class="task-copy"><RouterLink class="task-title" :to="{path:'/projects/'+item.projectId,query:{tab:workTab(item.kind),focus:item.id,...(item.kind==='ACTIVITY'?{activity:item.id}:{})}}">{{ item.name }}</RouterLink><small>{{ item.projectName }}</small><span v-if="item.risk!=='TODO'" class="task-risk">{{ $t(riskLabels[item.risk]) }}</span></div><div class="task-meta"><span class="task-priority" :class="(item.priority || 'NORMAL').toLowerCase()">{{ $t($t(priorityLabels[item.priority]) || $t("普通")) }}{{ $t("优先级") }}</span><time>{{ item.dueDate || $t("未设截止日期") }}</time><RouterLink class="identity-link" :to="{path:'/projects/'+item.projectId,query:{tab:workTab(item.kind),focus:item.id,...(item.kind==='ACTIVITY'?{activity:item.id}:{})}}">{{ $t("去处理") }}</RouterLink><button class="identity-link task-read-action" :disabled="busy" @click="mark(item)">{{ item.read?$t("标为未读"):$t("标为已读") }}</button></div></li></ul>
    <PaginationControl :page="filters.page" :page-size="pageSize" :total="data.todos.total" :busy="busy" @change="changePageSize" />
   </template>
  </div>
 </section>
</template>
<style scoped>
/* 待办相关信息集中在标题下方并自然换行；保留分页，避免面板与整页同时出现纵向滚动。 */
.todo-panel-heading{display:flex;align-items:center;justify-content:space-between;padding:18px 22px;border-bottom:1px solid var(--rs-border)}.todo-panel-heading h2{display:flex;align-items:center;gap:9px;font-size:15px;margin:0}.todo-panel-heading h2 svg{color:var(--rs-primary)}.todo-panel-heading>div{display:flex;align-items:center;gap:8px}.todo-total{padding:3px 7px;font-size:var(--rs-font-size-body);color:var(--rs-primary);background:var(--rs-primary-soft);border-radius:4px}.todo-tabs{display:flex;gap:24px;padding:0 22px;border-bottom:1px solid var(--rs-border)}.todo-tabs button{border:0;border-bottom:2px solid transparent;background:none;color:var(--rs-text-secondary);font-size:var(--rs-font-size-body);min-height:46px;padding:10px 2px}.todo-tabs button.selected{color:var(--rs-primary);border-bottom-color:var(--rs-primary);font-weight:600}.todo-filters{margin:8px 16px}.todo-filters>summary{font-size:var(--rs-font-size-body);color:var(--rs-text-secondary)}.todo-content{padding:0 22px 10px}.project-empty-inline{margin:0;padding:20px}.todo-list{list-style:none;padding:0 4px 0 0;margin:0;}.task-row{display:grid;grid-template-columns:30px minmax(0,1fr);align-items:center;column-gap:12px;row-gap:6px;padding:12px 0;border-bottom:1px solid var(--rs-border)}.task-row:last-child{border-bottom:0}.task-kind{width:30px;height:30px;border:1px solid #d0e0ec;border-radius:6px;background:var(--rs-surface-subtle);color:var(--rs-primary);display:grid;place-items:center;flex-shrink:0}.task-copy{flex:1;min-width:0}.task-title{display:block;color:var(--rs-text);font-size:var(--rs-font-size-body);font-weight:500;overflow-wrap:anywhere}.task-title:hover{color:var(--rs-primary);text-decoration:underline}.task-copy small{display:block;font-size:var(--rs-font-size-body);color:var(--rs-text-secondary);margin-top:4px}.task-risk{display:block;font-size:var(--rs-font-size-body);color:var(--rs-danger);margin-top:4px}.task-meta{grid-column:2;display:flex;align-items:center;flex-direction:row;flex-wrap:wrap;gap:6px 12px;font-size:var(--rs-font-size-body);color:var(--rs-text-secondary)}.task-priority{display:inline-block;border-radius:4px;padding:3px 7px;font-size:var(--rs-font-size-body);background:var(--rs-primary-soft);color:var(--rs-primary)}.task-priority.high{color:var(--rs-danger);background:var(--rs-danger-soft)}.task-priority.low{background:var(--rs-surface-subtle);color:var(--rs-text-secondary)}.todo-content .task-read-action{min-height:26px;padding:2px 0;font-size:var(--rs-font-size-body)}.todo-read .task-kind{color:var(--rs-text-secondary);background:var(--rs-surface-subtle)}
@media(max-width:700px){.todo-panel-heading{padding-inline:16px}.todo-tabs{padding-inline:16px}.todo-content{padding-inline:16px}.todo-filters{margin-inline:8px}.task-row{grid-template-columns:26px minmax(0,1fr);column-gap:9px}.task-kind{width:26px;height:26px}.task-title{font-size:var(--rs-font-size-body)}.task-copy small{font-size:var(--rs-font-size-body)}.task-meta{font-size:9px}.task-priority{font-size:9px}.task-meta time{max-width:96px;overflow-wrap:anywhere}}
</style>
