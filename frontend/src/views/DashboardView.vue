<!-- 工作台围绕项目推进、个人待办和日程组织，保留真实授权数据与卡片布局偏好。 -->
<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { VueDraggable } from 'vue-draggable-plus';
import { useDashboardLayout, type DashboardWidget } from '../composables/useDashboardLayout';
import { useArtPreferences } from '../composables/useArtPreferences';
import { useWorkspacePreferences } from '../composables/useWorkspacePreferences';
import WorkspacePageHeader from '../components/workspace/WorkspacePageHeader.vue';
import WorkspaceTodosPanel from '../components/projects/WorkspaceTodosPanel.vue';
import WorkspaceCalendar from '../components/workspace/WorkspaceCalendar.vue';
import WeatherWidget from '../components/workspace/WeatherWidget.vue';
import ProjectCreateWizard from '../components/projects/ProjectCreateWizard.vue';
import ProjectStatusBadge from '../components/projects/ProjectStatusBadge.vue';
import ProjectProgress from '../components/projects/ProjectProgress.vue';
import AppIcon from '../components/AppIcon.vue';
import PageState from '../components/PageState.vue';
import { workspaceProjects, workspaceCalendar, workspaceUpdates, updateLabel, type WorkspaceProjects, type WorkspaceSection, type CalendarEntry, type ProjectUpdate } from '../api/workspace';
import { useAuthStore } from '../stores/auth';
import { ApiError } from '../api/http';
import { dateLocale } from '../locales';
import '../styles/identity.css';
import '../styles/projects.css';
import '../styles/execution.css';

const auth=useAuthStore(),widgets=useWorkspacePreferences(),art=useArtPreferences();
const data=ref<WorkspaceProjects>(),busy=ref(false),error=ref(''),creating=ref(false),arranging=ref(false);
const calendar=ref<WorkspaceSection<CalendarEntry>>(),calendarBusy=ref(false),calendarError=ref('');
const updates=ref<WorkspaceSection<ProjectUpdate>>(),updatesBusy=ref(false),updatesError=ref('');
const {layout,reset:resetLayout}=useDashboardLayout();
const widgetLabels:Record<DashboardWidget,string>={projects:'项目进展',todos:'我的待办',calendar:'日程日历',updates:'项目动态'};
type Column='main'|'aside';
const columnNames:Column[]=['main','aside'];
function enabled(id:DashboardWidget){return id==='calendar'||id==='updates'?widgets.value[id]:true;}
function displayed(column:Column){return layout[column].filter(enabled);}
function place(column:Column,ids:DashboardWidget[]){layout[column]=[...ids,...layout[column].filter(id=>!enabled(id))];}
function moveWidget(id:DashboardWidget,column:Column,direction:-1|1|'other'){
 if(direction==='other'){layout[column]=layout[column].filter(value=>value!==id);layout[column==='main'?'aside':'main'].unshift(id);return;}
 const visible=displayed(column),from=visible.indexOf(id),to=from+direction;
 if(to<0||to>=visible.length)return;visible.splice(from,1);visible.splice(to,0,id);place(column,visible);
}
// 仅在既有最近 25 个授权项目中优先展示未结束项目，不把样本数量冒充全公司状态统计。
const recentProjects=computed(()=>[...(data.value?.projects||[])].sort((a,b)=>Number(['CLOSED','CANCELLED'].includes(a.status))-Number(['CLOSED','CANCELLED'].includes(b.status))||b.updatedAt.localeCompare(a.updatedAt)).slice(0,5));
const now=new Date(),dateLabel=computed(()=>new Intl.DateTimeFormat(dateLocale(),{year:'numeric',month:'long',day:'numeric',weekday:'long'}).format(now));
const greeting=computed(()=>now.getHours()<12?'上午好':now.getHours()<18?'下午好':'晚上好');
let request=0;
async function load(){const current=++request;busy.value=true;error.value='';data.value=undefined;try{const result=await workspaceProjects();if(current===request)data.value=result;}catch(cause){if(current===request)error.value=cause instanceof ApiError?cause.message:'工作台加载失败。';}finally{if(current===request)busy.value=false;}}
// 按面板读取数据；关掉面板或切换账号时，旧请求的结果不能覆盖当前视图。
let calendarRequest=0,updatesRequest=0;
async function loadCalendar(){
 const current=++calendarRequest,projects=data.value?.projects;
 calendar.value=undefined;calendarError.value='';calendarBusy.value=false;
 if(!projects||!widgets.value.calendar)return;
 calendarBusy.value=true;
 try{const result=await workspaceCalendar(projects);if(current===calendarRequest)calendar.value=result;}
 catch(cause){if(current===calendarRequest)calendarError.value=cause instanceof ApiError?cause.message:'日程读取失败。';}
 finally{if(current===calendarRequest)calendarBusy.value=false;}
}
async function loadUpdates(){
 const current=++updatesRequest,projects=data.value?.projects;
 updates.value=undefined;updatesError.value='';updatesBusy.value=false;
 if(!projects||!widgets.value.updates)return;
 updatesBusy.value=true;
 try{const result=await workspaceUpdates(projects);if(current===updatesRequest)updates.value=result;}
 catch(cause){if(current===updatesRequest)updatesError.value=cause instanceof ApiError?cause.message:'动态读取失败。';}
 finally{if(current===updatesRequest)updatesBusy.value=false;}
}
watch([data,()=>widgets.value.calendar],()=>void loadCalendar());
watch([data,()=>widgets.value.updates],()=>void loadUpdates());
watch([()=>auth.user?.id,()=>auth.can('project:read')],([,allowed])=>{
 if(allowed)void load();
 else{request++;data.value=undefined;}
},{immediate:true});
onBeforeUnmount(()=>{request++;calendarRequest++;updatesRequest++;});
</script>
<template>
 <div class="page-wrap redesigned-dashboard">
  <WorkspacePageHeader :title="$t('工作台')" :eyebrow="$t('项目运营 · 你的工作空间')" :subtitle="$t(greeting)+(art.locale==='en'?', ':'，')+auth.user?.displayName+' · '+dateLabel">
   <template #actions><WeatherWidget v-if="widgets.weather" /><button v-if="auth.can('project:read')" type="button" class="secondary-action" :aria-pressed="arranging" @click="arranging=!arranging"><AppIcon name="grid" :size="16" />{{$t(arranging?'完成布局':'调整布局')}}</button><button v-if="arranging" type="button" class="identity-link" @click="resetLayout">{{$t('恢复默认布局')}}</button><button v-if="auth.can('project:manage')||auth.can('project:assigned-manage')" class="primary-action" @click="creating=true"><AppIcon name="plus" :size="16" />{{$t('新建项目')}}</button></template>
  </WorkspacePageHeader>
  <template v-if="auth.can('project:read')">
   <p v-if="arranging" class="dashboard-layout-hint" role="status">{{$t('拖动卡片手柄可调整顺序或移动到另一列；也可使用上移、下移和换列按钮。布局自动保存到当前账号。')}}</p>
   <div class="dashboard-board" :class="{'is-arranging':arranging}">
    <VueDraggable v-for="column in columnNames" :key="column" :model-value="displayed(column)" :disabled="!arranging" group="dashboard-widgets" handle=".dashboard-drag-handle" :animation="art.motion?150:0" :delay="120" :delay-on-touch-only="true" ghost-class="dashboard-drag-ghost" class="dashboard-column" :aria-label="$t(column==='main'?'工作台主列':'工作台辅助列')" @update:model-value="place(column,$event)">
     <article v-for="id in displayed(column)" :key="id" class="dashboard-tile" :data-widget="id">
      <header v-if="arranging" class="dashboard-tile-tools"><button type="button" class="dashboard-drag-handle" :aria-label="$t('拖动')+$t(widgetLabels[id])"><AppIcon name="menu" :size="16" />{{$t(widgetLabels[id])}}</button><div><button type="button" :disabled="displayed(column).indexOf(id)===0" :aria-label="$t('上移')+$t(widgetLabels[id])" @click="moveWidget(id,column,-1)">↑</button><button type="button" :disabled="displayed(column).indexOf(id)===displayed(column).length-1" :aria-label="$t('下移')+$t(widgetLabels[id])" @click="moveWidget(id,column,1)">↓</button><button type="button" :aria-label="$t('换列')+$t(widgetLabels[id])" @click="moveWidget(id,column,'other')">⇄</button></div></header>
      <section v-if="id==='projects'" class="content-panel dashboard-projects">
       <header class="widget-heading"><h2><AppIcon name="folder" :size="18" />{{$t('项目进展')}}</h2><RouterLink to="/projects" class="identity-link">{{$t('项目列表')}}<span v-if="data"> · {{data.total}}</span></RouterLink></header>
       <PageState v-if="busy" kind="loading" :title="$t('正在读取项目')" compact /><PageState v-else-if="error" kind="error" :title="$t('读取失败')" :description="$t(error)" compact><button class="secondary-action" @click="load">{{$t('重试')}}</button></PageState>
       <PageState v-else-if="!recentProjects.length" kind="empty" :title="$t('暂无可查看的项目')" compact />
       <div v-else class="dashboard-project-list"><RouterLink v-for="project in recentProjects" :key="project.id" :to="'/projects/'+project.id" class="dashboard-project-row"><span class="dashboard-project-copy"><strong>{{project.name}}</strong><small>{{project.code}} · {{project.managerName||$t('未分配')}}</small></span><span class="dashboard-project-status"><ProjectStatusBadge :status="project.status" /><ProjectProgress :value="project.progress" /></span></RouterLink></div>
       <footer class="dashboard-project-scope">{{$t('最近更新的授权项目，优先显示未结束项目')}}</footer>
      </section>
      <WorkspaceTodosPanel v-else-if="id==='todos'" :initial-page-size="5" />
      <WorkspaceCalendar v-else-if="id==='calendar'" :events="calendar?.items||[]" :busy="busy||calendarBusy" :error="$t(error||calendarError)" :partial="calendar?.partial" @retry="error?load():loadCalendar()" />
      <section v-else-if="id==='updates'" class="content-panel project-updates"><header class="widget-heading"><h2>{{$t('项目动态')}}</h2><button class="identity-link" :disabled="busy||updatesBusy" @click="error?load():loadUpdates()">{{$t('刷新')}}</button></header><div class="updates-body"><p v-if="busy||updatesBusy" role="status">{{$t('正在读取动态…')}}</p><p v-else-if="error||updatesError" role="alert">{{$t(error||updatesError)}}</p><p v-else-if="!updates?.items.length">{{$t('暂无项目动态')}}</p><ol v-else class="updates-list"><li v-for="item in updates.items.slice(0,5)" :key="item.id"><RouterLink :to="{path:'/projects/'+item.projectId,query:{tab:'audit'}}"><strong>{{item.actorName||$t('系统')}}</strong> {{$t(updateLabel(item.action))}}<small>{{item.projectName}}</small></RouterLink></li></ol><p v-if="updates?.partial" role="status">{{$t('部分动态未能读取，请重试。')}}</p></div></section>
     </article>
    </VueDraggable>
   </div>
  </template>
  <PageState v-else kind="empty" :title="$t('暂无可查看的项目')"><RouterLink to="/account/profile?tab=security" class="secondary-action">{{$t('账号与密码')}}</RouterLink></PageState>
  <ProjectCreateWizard v-if="creating" @close="creating=false" />
 </div>
</template>
<style scoped>
/* 两列独立排列，项目卡片提供实际推进入口；一个待办面板承担筛选与处理，不再重复堆叠统计卡。 */
.dashboard-board{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(320px,1fr);gap:20px;align-items:start}.dashboard-column{display:flex;flex-direction:column;gap:20px;min-width:0;min-height:80px}.dashboard-tile{min-width:0}.dashboard-tile :deep(.execution-section){margin:0}.dashboard-layout-hint{margin:0 0 16px;color:var(--rs-text-secondary);font-size:var(--rs-font-size-body);line-height:1.7}.is-arranging .dashboard-column{padding:8px;border:1px dashed var(--rs-border-strong);border-radius:12px}.dashboard-tile-tools{display:flex;align-items:center;justify-content:space-between;padding:6px 8px;background:var(--rs-primary-soft);border-radius:8px;margin-bottom:8px;gap:8px}.dashboard-tile-tools button{border:0;background:transparent;color:var(--rs-primary);min-height:32px;padding:4px 8px;display:inline-flex;align-items:center;gap:6px;font-size:var(--rs-font-size-body);border-radius:4px;cursor:pointer}.dashboard-tile-tools button:disabled{opacity:.35;cursor:default}.dashboard-drag-handle{cursor:grab!important;touch-action:none}.dashboard-tile-tools>div{display:flex}.dashboard-drag-ghost{opacity:.35;outline:2px dashed var(--rs-primary)}.widget-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:20px;border-bottom:1px solid var(--rs-border)}.widget-heading h2{display:flex;align-items:center;gap:9px;font-size:16px;font-weight:500;margin:0}.widget-heading h2 svg{color:var(--rs-primary)}.dashboard-project-row{display:flex;align-items:center;gap:16px;padding:18px 20px;border-bottom:1px solid var(--rs-border);transition:background .2s}.dashboard-project-row:hover{background:var(--rs-surface-subtle)}.dashboard-project-copy{flex:1;min-width:0}.dashboard-project-copy strong{display:block;font-size:14px;font-weight:500;overflow-wrap:anywhere}.dashboard-project-copy small{display:block;margin-top:8px;font-size:var(--rs-font-size-body);color:var(--rs-text-secondary);overflow-wrap:anywhere}.dashboard-project-status{display:grid;gap:10px;justify-items:end;flex-shrink:0}.dashboard-project-scope{padding:12px 20px;font-size:var(--rs-font-size-body);color:var(--rs-text-secondary)}.updates-body{padding:20px}.updates-list{list-style:none;padding:0;margin:0}.updates-list li{padding:0 0 20px 18px;border-left:1px solid var(--rs-border)}.updates-list a{font-size:var(--rs-font-size-body);overflow-wrap:anywhere;line-height:1.7}.updates-list small{display:block;color:var(--rs-text-secondary);font-size:var(--rs-font-size-body);margin-top:6px}
@media(max-width:1100px){.dashboard-board{grid-template-columns:minmax(0,1fr) minmax(290px,.85fr)}}
@media(max-width:760px){.dashboard-board{grid-template-columns:minmax(0,1fr)}.dashboard-project-row{padding:16px;gap:12px}.dashboard-project-status :deep(.project-progress){min-width:90px}.dashboard-project-status :deep(.project-progress-track){width:60px}}
</style>
