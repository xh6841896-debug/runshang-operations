<script setup lang="ts">
import WorkspaceActionPanel from "../components/workspace/WorkspaceActionPanel.vue";
import WorkspacePageHeader from "../components/workspace/WorkspacePageHeader.vue";
import ProjectCollection from "../components/projects/ProjectCollection.vue";
import { useAppearancePreferences } from "../composables/useAppearancePreferences";
import ProjectCreateWizard from "../components/projects/ProjectCreateWizard.vue";
import { computed, onMounted, ref } from "vue";
import { useWorkspacePreferences } from "../composables/useWorkspacePreferences";
import ProjectReportPanel from "../components/projects/ProjectReportPanel.vue";
import WorkspaceTodosPanel from "../components/projects/WorkspaceTodosPanel.vue";
import WorkspaceCalendar from "../components/workspace/WorkspaceCalendar.vue";
import WeatherWidget from "../components/workspace/WeatherWidget.vue";
import AppIcon from "../components/AppIcon.vue";
import PageState from "../components/PageState.vue";
import { workspaceOverview, updateLabel, type WorkspaceOverview } from "../api/workspace";
import { projectIcon } from "../api/project-presentation";
import ProjectStatusBadge from "../components/projects/ProjectStatusBadge.vue";
import ProjectProgress from "../components/projects/ProjectProgress.vue";
import OwnerBadge from "../components/projects/OwnerBadge.vue";
import { useAuthStore } from "../stores/auth";
import { ApiError } from "../api/http";
import "../styles/identity.css";
import "../styles/projects.css";
import "../styles/execution.css";

/** 工作台将授权统计、真实待办和辅助日程组合；组件设置只影响显示，不改变业务数据。 */
const auth=useAuthStore(), data=ref<WorkspaceOverview>(),busy=ref(false),error=ref("");
// 工作台与项目列表复用同一创建流程，入口仍按现有项目管理权限展示。
const creating=ref(false);
const widgets=useWorkspacePreferences(), appearance=useAppearancePreferences();
const linear=computed(()=>appearance.value==='linear');
const now=new Date(),dateLabel=new Intl.DateTimeFormat("zh-CN",{year:"numeric",month:"long",day:"numeric",weekday:"long"}).format(now);
const greeting=computed(()=>now.getHours()<12 ? "上午好" : now.getHours()<18 ? "下午好" : "晚上好");
async function load(){busy.value=true;error.value="";data.value=undefined;try{data.value=await workspaceOverview();}catch(cause){error.value=cause instanceof ApiError ? cause.message : "工作台加载失败。";}finally{busy.value=false;}}
onMounted(()=>{if(auth.can("project:read"))void load();});
</script>
<template>
  <div v-if="linear" class="page-wrap home-workspace">
    <WorkspacePageHeader title="工作台" :subtitle="greeting+'，'+auth.user?.displayName+' · '+dateLabel"><template #actions><WeatherWidget v-if="widgets.weather" /><button v-if="auth.can('project:manage') || auth.can('project:assigned-manage')" class="primary-action" @click="creating=true"><AppIcon name="plus" :size="16" />新建项目</button></template></WorkspacePageHeader>
    <div v-if="auth.can('project:read')" class="home-workspace-columns"><div class="home-workspace-main"><WorkspaceTodosPanel :initial-page-size="5" /><section class="home-projects"><header><h2>近期项目</h2><RouterLink to="/projects" class="identity-link">全部项目<AppIcon name="chevron" :size="14" /></RouterLink></header><PageState v-if="busy" kind="loading" title="正在读取项目" /><PageState v-else-if="error" kind="error" title="未能读取项目" :description="error"><button class="secondary-action" @click="load">重试</button></PageState><p v-else-if="!data?.projects.length" class="dashboard-empty">暂无可查看的项目</p><ProjectCollection v-else :projects="data.projects.slice(0,3)" /></section></div><aside class="home-workspace-aside"><ProjectReportPanel /><WorkspaceCalendar v-if="widgets.calendar" :events="data?.events || []" :busy="busy" :error="error" :partial="data?.calendarPartial" @retry="load" /><section v-if="widgets.updates" class="home-updates"><header><h2>项目动态</h2><button class="identity-link" :disabled="busy" @click="load">刷新</button></header><p v-if="busy" role="status">正在读取动态…</p><p v-else-if="error" class="identity-error" role="alert">{{ error }}</p><p v-else-if="!data?.updates.length" class="dashboard-empty">暂无项目动态</p><ol v-else class="updates-list"><li v-for="item in data.updates.slice(0,5)" :key="item.id"><RouterLink :to="{path:'/projects/'+item.projectId,query:{tab:'audit'}}"><strong>{{ item.actorName || '系统' }}</strong> {{ updateLabel(item.action) }}<small>{{ new Date(item.occurredAt).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}) }} · {{ item.projectName }}</small></RouterLink></li></ol><p v-if="data?.updatesPartial" class="dashboard-scope" role="status">部分动态未能读取 <button class="identity-link" @click="load">重试</button></p></section></aside></div>
    <PageState v-else kind="empty" title="暂无可查看的项目"><RouterLink to="/settings/security" class="secondary-action">账号与密码</RouterLink></PageState>
    <ProjectCreateWizard v-if="creating" @close="creating=false" />
  </div>
  <div v-else class="page-wrap redesigned-dashboard">
    <header class="page-heading dashboard-heading"><div><p class="dashboard-date">{{ dateLabel }}</p><h1>{{ greeting }}，{{ auth.user?.displayName }}。</h1></div><div class="dashboard-heading-actions"><button v-if="auth.can('project:manage') || auth.can('project:assigned-manage')" class="primary-action" @click="creating=true">新建项目</button><WeatherWidget v-if="widgets.weather" /></div></header>
    <template v-if="auth.can('project:read')">
      <ProjectReportPanel />
      <div class="dashboard-grid" :class="{'dashboard-without-aside':!widgets.calendar && !widgets.updates}">
        <div class="dashboard-primary"><WorkspaceActionPanel v-if="auth.can('project:read')" /><WorkspaceTodosPanel :initial-page-size="5" />
          <section class="content-panel recent-projects"><header class="widget-heading"><h2><AppIcon name="folder" :size="17" />近期项目</h2><RouterLink class="identity-link" to="/projects">查看全部 →</RouterLink></header>
            <PageState v-if="busy" kind="loading" title="正在读取项目" compact />
            <PageState v-else-if="error" kind="error" title="未能读取项目" :description="error" compact><button class="secondary-action" @click="load">重试</button></PageState>
            <p v-else-if="!data?.projects.length" class="dashboard-empty">暂无可查看的项目</p>
            <div v-else class="identity-table-scroll"><table class="identity-table"><thead><tr><th>项目</th><th>状态</th><th>完成进度</th><th>负责人</th></tr></thead><tbody><tr v-for="project in data.projects.slice(0,3)" :key="project.id"><td><RouterLink class="project-name-link" :to="'/projects/'+project.id"><span class="recent-project-icon"><AppIcon :name="projectIcon(project)" :size="18" /></span><span><strong>{{ project.name }}</strong><small>{{ project.code }} · {{ project.snapshot.typeName }}</small></span></RouterLink></td><td><ProjectStatusBadge :status="project.status" /></td><td class="recent-progress"><ProjectProgress :value="project.progress" /></td><td><OwnerBadge :name="project.managerName" /></td></tr></tbody></table></div>
          </section>
        </div>
        <aside v-if="widgets.calendar || widgets.updates" class="dashboard-secondary">
          <WorkspaceCalendar v-if="widgets.calendar" :events="data?.events || []" :busy="busy" :error="error" :partial="data?.calendarPartial" @retry="load" />
          <section v-if="widgets.updates" id="project-updates" class="content-panel project-updates"><header class="widget-heading"><h2><AppIcon name="clock" :size="17" />项目动态</h2><button class="identity-link" :disabled="busy" @click="load">刷新</button></header><div class="updates-body"><p v-if="busy" class="dashboard-empty" role="status">正在读取动态…</p><p v-else-if="error" class="identity-error" role="alert">{{ error }}</p><p v-else-if="!data?.updates.length" class="dashboard-empty">暂无项目动态</p><ol v-else class="updates-list"><li v-for="item in data.updates.slice(0,5)" :key="item.id"><RouterLink :to="{path:'/projects/'+item.projectId,query:{tab:'audit'}}"><strong>{{ item.actorName || '系统' }}</strong> {{ updateLabel(item.action) }}<small>{{ new Date(item.occurredAt).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}) }} · {{ item.projectName }}</small></RouterLink></li></ol><p v-if="data?.updatesPartial" class="dashboard-scope" role="status">部分动态未能读取 <button class="identity-link" @click="load">重试</button></p></div></section>
        </aside>
      </div>
    </template>
    <section v-else class="content-panel"><PageState kind="empty" title="暂无可查看的项目"><RouterLink to="/account/security" class="secondary-action">账号与密码</RouterLink></PageState></section>
    <ProjectCreateWizard v-if="creating" @close="creating=false" />
  </div>
</template>
<style scoped>
/* 主业务与辅助栏随可用空间分配宽度；超宽屏并排呈现待办和近期项目，窄屏依阅读顺序堆叠。 */
.dashboard-heading{align-items:center;margin-bottom:26px}.dashboard-date{margin:0 0 9px;color:var(--rs-primary);font-size:11px;font-weight:600;letter-spacing:1px}.dashboard-heading h1{font-size:27px;letter-spacing:-.6px}.dashboard-heading-actions{display:flex;align-items:center;gap:22px;flex-wrap:wrap}.dashboard-grid{display:grid;grid-template-columns:minmax(0,1fr) clamp(320px,24vw,420px);gap:24px;align-items:start}.dashboard-without-aside{grid-template-columns:minmax(0,1fr)}.dashboard-primary,.dashboard-secondary{display:grid;gap:20px;min-width:0}.dashboard-primary :deep(.execution-section){margin:0}.widget-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:18px 22px;border-bottom:1px solid var(--rs-border)}.widget-heading h2{display:flex;align-items:center;gap:9px;font-size:15px;margin:0}.widget-heading h2 svg{color:var(--rs-primary)}.recent-projects .identity-table-scroll{border:0}.recent-projects .identity-table{min-width:620px}.recent-progress{min-width:130px}.project-name-link{display:flex;align-items:center;gap:12px;color:var(--rs-text);text-decoration:none;min-width:200px}.project-name-link strong{font-size:13px;font-weight:500}.project-name-link small{color:var(--rs-text-secondary)}.recent-project-icon{display:grid;place-items:center;flex:0 0 32px;height:32px;border-radius:6px;background:var(--rs-primary-soft);color:var(--rs-primary)}.dashboard-empty{margin:0;padding:24px;color:var(--rs-text-secondary);font-size:13px}.updates-body{padding:22px}.updates-body .dashboard-empty{padding:4px 0}.updates-list{list-style:none;padding:0;margin:0}.updates-list li{position:relative;padding:0 0 20px 18px;border-left:1px solid var(--rs-border)}.updates-list li:last-child{padding-bottom:0;border-left-color:transparent}.updates-list li::before{content:"";position:absolute;left:-3px;top:5px;width:5px;height:5px;border-radius:50%;background:#8cb4d0}.updates-list a{font-size:12px;text-decoration:none;color:var(--rs-text);overflow-wrap:anywhere;line-height:1.7}.updates-list strong{font-weight:500}.updates-list small{display:block;color:var(--rs-text-secondary);font-size:10px;margin-top:6px}.dashboard-scope{font-size:10px;line-height:1.7;color:var(--rs-text-secondary);margin:16px 0 0}
@media(min-width:2200px){.dashboard-grid{grid-template-columns:minmax(0,1fr) clamp(360px,20vw,480px)}.dashboard-without-aside{grid-template-columns:minmax(0,1fr)}.dashboard-primary{grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);align-items:start}}
@media(max-width:1180px){.dashboard-grid{grid-template-columns:minmax(0,1fr)}.dashboard-secondary{grid-template-columns:repeat(2,minmax(0,1fr))}.dashboard-heading-actions{gap:14px}.dashboard-heading h1{font-size:25px}}
@media(max-width:700px){.dashboard-secondary{grid-template-columns:minmax(0,1fr)}.dashboard-heading{align-items:flex-start;gap:20px}.dashboard-heading-actions{width:100%;justify-content:space-between}.dashboard-date{font-size:10px}.dashboard-heading h1{font-size:24px}.widget-heading{padding-inline:18px}.updates-body{padding:20px}}
</style>
