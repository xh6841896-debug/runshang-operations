<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { useWorkspaceTrail, workspaceReturn, workspaceSection } from "../composables/useWorkspaceNavigation";
import "../styles/project-workflow.css";
import { useAppearancePreferences } from "../composables/useAppearancePreferences";
import { projectActivityKey } from "../composables/useActivitySelection";
import { useTransientMessage } from "../composables/useTransientMessage";
import { projectDateTime } from "../api/project-presentation";
import { computed, provide, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { ApiError } from "../api/http";
import { projectApi, moduleLabels, type ProjectDetail } from "../api/projects";
import PageState from "../components/PageState.vue";
import PresetSummary from "../components/projects/PresetSummary.vue";
import ProjectMembersPanel from "../components/projects/ProjectMembersPanel.vue";
import ProjectAuditPanel from "../components/projects/ProjectAuditPanel.vue";
import ProjectEditDialog from "../components/projects/ProjectEditDialog.vue";
import ProjectLifecyclePanel from "../components/projects/ProjectLifecyclePanel.vue";
import ProjectWorkPanel from "../components/projects/ProjectWorkPanel.vue";
import ProjectIndicatorsPanel from "../components/projects/ProjectIndicatorsPanel.vue";
import ProjectOverviewPanel from "../components/projects/ProjectOverviewPanel.vue";
import ProjectMaterialsPanel from "../components/projects/ProjectMaterialsPanel.vue";
import ProjectClosurePanel from "../components/projects/ProjectClosurePanel.vue";
import ProjectActivitySummary from "../components/projects/ProjectActivitySummary.vue";
import ProjectEnterprisePanel from "../components/projects/ProjectEnterprisePanel.vue";
import ProjectResourcesPanel from "../components/projects/ProjectResourcesPanel.vue";
import ProjectCommunicationsPanel from "../components/projects/ProjectCommunicationsPanel.vue";
import ProjectModulesDialog from "../components/projects/ProjectModulesDialog.vue";
import RecycleActionDialog from "../components/RecycleActionDialog.vue";
import AppIcon from "../components/AppIcon.vue";
import ProjectStatusBadge from "../components/projects/ProjectStatusBadge.vue";
import "../styles/identity.css";
import "../styles/projects.css";
import "../styles/execution.css";

/** 项目按自身冻结配置展示；成员直接进入业务模块，草稿须正式立项后开始执行。 */
const route = useRoute(), router = useRouter();
const appearance = useAppearancePreferences();
const linear = computed(() => appearance.value === "linear");
const project = ref<ProjectDetail>(), busy = ref(true), error = ref(""), denied = ref(false), editing = ref(false), notice = useTransientMessage();
const common = [{ id: "overview", name: "概览" }, { id: "stages", name: "阶段" }, { id: "tasks", name: "任务" }, { id: "indicators", name: "指标" }, { id: "executions", name: "执行记录" }, { id: "issues", name: "问题" }, { id: "materials", name: "材料" }, { id: "resources", name: "资源快照" }, { id: "communications", name: "沟通" }, { id: "members", name: "成员" }, { id: "audit", name: "日志" }];
// 活动子模块属于选定场次；项目导航只提供一个活动入口，原模块授权仍决定单场分区。
const activityModules = ["activities", "lecturers", "roster", "attendance", "evaluation"];
const customModule = computed(()=>project.value?.customModules?.find(module=>`custom:${module.id}`===tab.value));
const tabs = computed(() => [...common, ...(project.value?.customModules || []).map(module=>({id:`custom:${module.id}`,name:module.name})), ...(project.value?.enabledModules || []).filter(module => !activityModules.includes(module)).map(module => ({ id: module, name: moduleLabels[module] })), ...(project.value?.enabledModules.some(module => activityModules.includes(module)) ? [{ id: "activities", name: "活动" }] : [])]);
// 页面间共享活动范围，前进后退与复制链接仍能恢复同一场活动。
const activityContext = computed({get: () => typeof route.query.activity === "string" ? route.query.activity : "", set: value => { if (value !== route.query.activity) void router.replace({query:{...route.query,activity:value || undefined}}); }});
provide(projectActivityKey, activityContext);
const tab = computed(() => String(route.query.tab || "overview"));
// 保留历史名单、签到、评价和讲师直链；有活动标识则进入原场次，没有则明确要求选场。
watch([() => route.query.tab, () => project.value], ([value]) => {
  if (project.value?.enabledModules.some(module => module === value) && ["lecturers", "roster", "attendance", "evaluation"].includes(String(value))) {
    // 缺少场次的旧链接先进入该项目完整选场页，保留目标分区和结项返回上下文。
    const activityTab = value === "lecturers" ? "agenda" : String(value);
    if (route.query.activity) void router.replace({query:{...route.query,tab:"activities",activityTab}});
    else {
      const returnTo = router.resolve({path:route.path,query:{...route.query,tab:"activities",activityTab:undefined}}).fullPath;
      void router.replace({path:`/activities/${project.value.id}`,query:{activityTab,returnTo}});
    }
  }
}, { immediate: true });
// 兼容已有项目内活动直链，统一进入活动工作页；返回目标移除活动标识以免再次跳转。
watch([()=>project.value?.id,()=>route.query.activity,()=>route.query.tab],()=>{
 if(!project.value||route.query.tab!=='activities'||typeof route.query.activity!=='string'||!route.query.activity)return;
 const query={...route.query,activity:undefined,activityTab:undefined,focus:undefined};
 const returnTo=router.resolve({path:route.path,query}).fullPath;
 void router.replace({path:`/activities/${project.value.id}/${route.query.activity}`,query:{activityTab:String(route.query.activityTab||'agenda'),returnTo}});
},{immediate:true});
// 常用入口保持固定顺序；其余功能只收起入口，不改变 tab 地址、模块门禁或原面板。
useWorkspaceTrail(() => {
  const root = { label: workspaceSection(route) === "resources" ? "共享资源" : "项目管理", to: workspaceReturn(route) };
  if (!project.value) return [root, { label: "项目详情" }];
  const parent = { label: project.value.name, to: { path: route.path, query: { ...route.query, tab: "overview", activity: undefined } } };
  const label = tabs.value.find(item => item.id === tab.value)?.name || "项目概览";
  return [root, parent, { label }];
});
// 单层导航优先露出材料；低频项目管理放入更多，不再叠加第二层页签。
const primaryIds = ["overview", "materials", "activities", "tasks", "issues"];
const primaryTabs = computed(() => [...primaryIds.flatMap(id => tabs.value.filter(item => item.id === id)),...tabs.value.filter(item=>item.id.startsWith("custom:"))]);
const moreTabs=computed(()=>tabs.value.filter(item=>!primaryTabs.value.some(primary=>primary.id===item.id)));
function sectionLink(id: string) { return { path: route.path, query: { ...route.query, tab: id, focus: undefined } }; }
// 待办、风险和历史链接继续可用，直接进入对应任务记录，而不在项目页打开另一套编辑器。
watch([()=>project.value?.id,()=>route.query.focus,()=>route.query.create,tab],()=>{
 const kind=({tasks:'TASK',executions:'EXECUTION',issues:'ISSUE'} as Record<string,string>)[tab.value];
 if(!project.value)return;
 if(tab.value==='enterpriseService'&&route.query.focus){void router.replace({path:`/tasks/${project.value.id}`,query:{mode:'enterpriseService',service:String(route.query.focus),returnTo:router.resolve(sectionLink(tab.value)).fullPath}});return;}
 if(!kind||(!route.query.focus&&route.query.create!=='1'))return;
 const returnTo=router.resolve(sectionLink(tab.value)).fullPath;
 void router.replace({path:`/tasks/${project.value.id}${route.query.focus?'/'+route.query.focus:''}`,query:{kind,returnTo,...(route.query.create==='1'?{create:'1'}:{})}});
},{immediate:true});
const tabIcons: Record<string,string> = {overview:"home",indicators:"chart",stages:"flag",tasks:"check-square",executions:"list",issues:"message",enterpriseService:"building",activities:"calendar",lecturers:"user",roster:"users",attendance:"check-square",evaluation:"sparkle",materials:"file",members:"users",resources:"layers",communications:"message",audit:"clock"};
// 身份和状态直接解释当前操作边界，避免用户把加入项目误认为取得管理权限。
const roleNames:Record<string,string>={OWNER:'项目负责人',CO_MANAGER:'协管人员',AUTHORIZED_MANAGER:'授权管理者',MEMBER:'项目成员',VIEWER:'项目查看者'};
const roleLabel=computed(()=>roleNames[project.value?.currentRole||'']||(project.value?.canManage?'授权管理者':'项目查看者'));
const statusHint=computed(()=>project.value?.status==='ACTIVE'?(project.value.canManage?'可安排工作、维护项目资料与成员':'可查看授权资料，处理本人工作；任务进度不代表项目已结项'):({DRAFT:'准备项目资料，立项确认后开始执行',PENDING_CONFIRMATION:'立项确认中，撤回提交后可修改资料',PENDING_CLOSE:'结项确认中，撤回结项后可修改执行内容',CLOSED:'项目已结项，授权补充归档保留原有版本',CANCELLED:'项目已取消，执行内容只读'}[project.value?.status||'']||''));
const allowed = computed(() => tabs.value.some(item => item.id === tab.value));
// 项目只在取消后提供回收入口，成功后返回项目列表，旧详情地址由服务端拒绝。
const trashing = ref(false);
const modulesOpen = ref(false);
// 议程中的启用入口只打开原有模块表单，不会隐式修改项目授权配置。
watch([() => route.query.adjustModules, () => project.value], ([requested, detail]) => {
  if (requested === "1" && detail?.canManage && ["DRAFT", "ACTIVE"].includes(detail.status)) { modulesOpen.value = true; void router.replace({query:{...route.query,adjustModules:undefined}}); }
});
const closurePanel = ref<InstanceType<typeof ProjectClosurePanel>>();
const lifecyclePanel = ref<InstanceType<typeof ProjectLifecyclePanel>>();
async function returnToClosure() { await router.replace({query:{...route.query,tab:"overview",returnToClosure:undefined}}); closurePanel.value?.review(); }
// 页签先淡出再进入，并为当前视口保留高度；不缓存旧业务面板，避免状态或授权结果串页。
const contentPanel = ref<HTMLElement>(), panelMinimum = ref(0);
watch(tab, () => { if(contentPanel.value) panelMinimum.value=Math.max(0,window.innerHeight-contentPanel.value.getBoundingClientRect().top); }, {flush:"pre"});
// 切换后把新模块标题置于常驻导航下；短屏下标题落在视口底部也要定位，减少运动时直接完成。
function revealModule() {
  const container = contentPanel.value;
  const target = container?.querySelector('.project-tab-surface');
  if (!target) return;
  const top = target.getBoundingClientRect().top;
  const boundary = 64 + (container?.querySelector('.project-feature-nav')?.getBoundingClientRect().height || 0) + 8;
  if (top < boundary || top > window.innerHeight - 80) {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off';
    window.scrollTo({ top: window.scrollY + top - boundary, behavior: reduced ? 'auto' : 'smooth' });
  }
}

let requestNumber = 0;
async function load() {
  const current = ++requestNumber; busy.value = true; error.value = ""; denied.value = false; project.value = undefined;
  try { const data = await projectApi.detail(String(route.params.id)); if (current === requestNumber) project.value = data; }
  catch (cause) { if (current === requestNumber) { denied.value = cause instanceof ApiError && [403,404].includes(cause.status); error.value = cause instanceof ApiError ? cause.message : "项目读取失败，请重试。"; } }
  finally { if (current === requestNumber) busy.value = false; }
}
async function changed() { editing.value = false; notice.value = "项目变更已保存。"; await load(); }
watch(() => route.params.id, () => { trashing.value = false; editing.value = false; notice.value = route.query.created === "1" ? "项目已创建。" : ""; panelMinimum.value=0; void load(); }, { immediate: true });
</script>

<template>
  <div class="project-page" :class="{'project-linear':linear}">
    <PageState v-if="busy" kind="loading" :title="$t('正在读取项目')" />
    <PageState v-else-if="error" :kind="denied ? 'forbidden' : 'error'" :title="denied ? $t('项目不存在或无权访问') : $t('项目加载失败')" :description="$t(error)"><button v-if="!denied" class="secondary-action" @click="load">{{ $t("重试") }}</button></PageState>
    <template v-else-if="project">
      <RecycleActionDialog v-if="trashing" kind="PROJECT" :id="project.id" :name="project.name" :revision="project.revision" @close="trashing = false" @saved="trashing = false; notice = '项目已移入回收站。'; router.push(workspaceSection(route) === 'resources' ? workspaceReturn(route) : '/projects')" />
      <header class="project-detail-summary">
        <div class="detail-summary-top"><RouterLink :to="workspaceReturn(route)" class="project-back">{{ workspaceSection(route) === "resources" ? $t("← 返回共享资源") : $t("← 返回项目列表") }}</RouterLink><ProjectStatusBadge :status="project.status" /></div>
        <!-- 两套外观共用标题操作与生命周期菜单，避免切换后取消、退回和结项入口移位。 -->
        <div class="detail-title-row"><div><h1>{{ project.name }}</h1><p class="detail-code">{{ project.code }} · {{ project.snapshot.typeName }}</p></div><div class="identity-actions project-summary-actions"><button v-if="route.query.returnToClosure" class="secondary-action" @click="returnToClosure">{{ $t("返回结项检查") }}</button><ProjectLifecyclePanel ref="lifecyclePanel" :key="`${project.id}-${project.revision}`" :project="project" :compact="true" @changed="changed" /><ProjectClosurePanel ref="closurePanel" :key="`closure-${project.id}-${project.revision}`" :project="project" :compact="true" @changed="changed" /><el-popover placement="bottom-end" trigger="click" :width="200"><template #reference><button class="secondary-action project-overflow" :aria-label="$t('项目更多操作')"><AppIcon name="more" :size="18" /></button></template><div class="project-action-menu"><button v-if="project.canManage && ['DRAFT','ACTIVE'].includes(project.status)" @click="editing=true">{{ $t("编辑项目") }}</button><button v-if="project.canManage && ['DRAFT','ACTIVE'].includes(project.status)" @click="modulesOpen=true">{{ $t("调整模块") }}</button><button v-if="lifecyclePanel?.returnAction" :disabled="lifecyclePanel.busy" @click="lifecyclePanel.open(lifecyclePanel.returnAction)">{{ $t("退回草稿") }}</button><button v-if="closurePanel?.returnAction" :disabled="closurePanel.busy" @click="closurePanel.open(closurePanel.returnAction)">{{ $t("退回执行") }}</button><button v-if="project.canManage && ['CANCELLED','CLOSED'].includes(project.status)" :disabled="lifecyclePanel?.busy" @click="lifecyclePanel?.open('REOPEN')">{{ $t("重新开启") }}</button><button @click="load">{{ $t("刷新项目") }}</button><button v-if="project.canManage && ['DRAFT','PENDING_CONFIRMATION','ACTIVE'].includes(project.status)" class="project-danger-action" :disabled="lifecyclePanel?.busy" @click="lifecyclePanel?.open('CANCEL')">{{ $t("取消项目") }}</button><button v-if="project.canManage && project.status === 'CANCELLED'" class="project-danger-action" @click="trashing=true">{{ $t("删除项目") }}</button></div></el-popover></div></div>
        <div class="detail-meta"><span><AppIcon name="user" :size="15" />{{ $t("负责人 ") }}{{ project.managerName }}</span><span><AppIcon name="building" :size="15" />{{ project.departmentName }}</span><span><AppIcon name="pin" :size="15" />{{ project.region || $t("未填写区域") }}</span><span><AppIcon name="calendar" :size="15" />{{ projectDateTime(project.startDate) }}{{ $t(" 至 ") }}{{ projectDateTime(project.endDate) }}</span></div>
        <div class="project-role-hint"><span>{{ $t("你在本项目的身份") }}：{{ $t(roleLabel) }}</span><span>{{ $t(statusHint) }}</span></div>
      </header>


      <section ref="contentPanel" class="project-detail-layout" :style="{minHeight: String(panelMinimum)+'px'}">
        <!-- 材料与概览位于同一常驻导航，长页无需回到最底部找资料。 -->
        <nav class="project-feature-nav" :aria-label="$t('项目分区')"><RouterLink v-for="item in primaryTabs" :key="item.id" :to="sectionLink(item.id)" :class="{selected:tab===item.id}" :aria-current="tab===item.id ? 'page' : undefined">{{ $t(item.name) }}</RouterLink><el-popover placement="bottom-start" trigger="click" :width="220"><template #reference><button class="project-feature-more" :class="{selected:moreTabs.some(item=>item.id===tab)}"><AppIcon name="more" :size="16" />{{ $t(moreTabs.find(item=>item.id===tab)?.name || '更多') }}</button></template><div class="project-feature-menu"><RouterLink v-for="item in moreTabs" :key="item.id" :to="sectionLink(item.id)" :class="{selected:tab===item.id}"><AppIcon :name="tabIcons[item.id]||'folder'" :size="16" />{{ $t(item.name) }}</RouterLink></div></el-popover></nav>
        <!-- 模块切换立即呈现新内容，沿用定位和授权逻辑，减少先退场再请求造成的空白。 -->
        <div class="project-detail-content"><RouterLink v-if="tab==='materials' && route.query.fromActivity && activityContext" class="activity-material-back identity-link" :to="{query:{...route.query,tab:'activities',fromActivity:undefined,focus:undefined}}"><AppIcon name="chevron-left" :size="16" />{{ $t("返回本场活动") }}</RouterLink><Transition name="project-tab" @after-enter="revealModule"><div :key="`${tab}-${route.query.focus || ''}`" class="project-tab-surface" :class="{'project-detail-module':tab!=='overview'}">
          <PageState v-if="!allowed" kind="forbidden" :title="$t('此项目未启用该模块')" />
          <ProjectOverviewPanel v-else-if="tab === 'overview'" :key="project.id" :project="project" @edit="editing = true" />
          <ProjectResourcesPanel v-else-if="tab === 'resources'" :key="project.id" :project="project" />
          <ProjectCommunicationsPanel v-else-if="tab === 'communications'" :key="project.id" :project="project" />
          <ProjectMembersPanel v-else-if="tab === 'members'" :project="project" @changed="changed" @edit="editing=true" />
          <ProjectAuditPanel v-else-if="tab === 'audit'" :key="project.id" :project-id="project.id" />
          <section v-else-if="customModule"><h2>{{ customModule.name }}</h2><p>{{ customModule.description }}</p><ProjectMaterialsPanel :key="customModule.id" :project="project" :custom-module-id="customModule.id" :module-name="customModule.name" /></section>
          <ProjectMaterialsPanel v-else-if="tab === 'materials'" :key="project.id" :project="project" />
          <ProjectActivitySummary v-else-if="tab === 'activities'" :key="project.id" :project="project" />
          <section v-else-if="tab === 'enterpriseService'"><div class="identity-actions"><RouterLink class="secondary-action" :to="{path:`/tasks/${project.id}`,query:{mode:'enterpriseService',returnTo:route.fullPath}}">{{ $t('进入任务中心管理企业服务') }}</RouterLink></div><ProjectEnterprisePanel :key="project.id" :project="project" /></section>
          <!-- 里程碑停止作为独立执行页面展示，历史记录保留；阶段继续使用原有授权接口。 -->
          <ProjectWorkPanel v-else-if="tab === 'stages' && project.executionInitialized" :project="project" kind="STAGE" />
          <ProjectWorkPanel v-else-if="tab === 'tasks' && project.executionInitialized" :project="project" kind="TASK" />
          <ProjectWorkPanel v-else-if="tab === 'executions' && project.executionInitialized" :project="project" kind="EXECUTION" />
          <ProjectWorkPanel v-else-if="tab === 'issues'" :project="project" kind="ISSUE" />
          <ProjectIndicatorsPanel v-else-if="tab === 'indicators' && project.executionInitialized" :key="project.id" :project="project" />
          <template v-else-if="['stages','tasks','indicators','executions','materials'].includes(tab)"><h2>{{ tabs.find(item => item.id === tab)?.name }}</h2><PresetSummary :definition="project.snapshot.definition" :section="tab" :show-milestones="false" /></template>
          <PageState v-else kind="empty" :title="$t('暂无{0}记录',[tabs.find(item => item.id === tab)?.name])" />
        </div></Transition></div>
      </section>
      <ProjectModulesDialog v-if="modulesOpen" :project="project" @close="modulesOpen = false" @saved="modulesOpen = false; changed()" />
      <ProjectEditDialog v-if="editing" :project="project" @close="editing = false" @saved="changed" />
    </template>
  </div>
</template>

<style scoped>
/* 业务表面随主题变化，媒体和业务自定义颜色保持原有语义。 */
/* 压缩项目摘要与留白；单层导航常驻，项目资料和管理入口首屏可见。 */
.project-detail-summary{padding:18px 22px;background:var(--rs-surface);border:1px solid var(--rs-border);border-radius:10px}.detail-summary-top{display:flex;align-items:center;justify-content:space-between;gap:12px}.project-detail-summary h1{font-size:22px;line-height:1.5;margin:10px 0 4px;letter-spacing:-.5px}.detail-code{font-size:var(--rs-font-size-body);color:var(--rs-text-secondary);margin:0 0 10px}.detail-summary-bottom{display:flex;align-items:center;justify-content:space-between;gap:18px;flex-wrap:wrap}.detail-meta{display:flex;flex-wrap:wrap;gap:12px 22px;color:var(--rs-text-secondary);font-size:var(--rs-font-size-body)}.detail-meta>span{display:flex;align-items:center;gap:7px;overflow-wrap:anywhere}.detail-meta svg{color:var(--rs-primary);flex-shrink:0}
.project-detail-layout{display:block;min-width:0}
/* 同一行按需换行，手机保留完整入口且不产生页面横向溢出。 */
.project-feature-nav{position:sticky;top:64px;z-index:3;display:flex;align-items:center;flex-wrap:wrap;gap:0 8px;min-width:0;margin:0 0 16px;border-bottom:1px solid var(--rs-border);background:var(--rs-surface)}
.project-feature-nav>a,.project-feature-more{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:46px;padding:10px 12px;border:0;border-bottom:2px solid transparent;border-radius:0;background:transparent;color:var(--rs-text-secondary);font-size:14px;white-space:nowrap}
.project-feature-more-wrap{display:inline-flex}
.project-feature-nav>a:hover,.project-feature-more:hover{color:var(--rs-text);background:var(--rs-surface-subtle)}
.project-feature-nav>.selected,.project-feature-more.selected{border-bottom-color:var(--rs-primary);color:var(--rs-text);font-weight:600}
.project-feature-more>.app-icon{flex:none;transform:rotate(90deg)}
.project-feature-more[aria-expanded='true']>.app-icon{transform:rotate(-90deg)}
/* 更多菜单保持分组和当前位置；Teleported 内容使用自身类名，不依赖页面后代选择器。 */
.project-feature-menu{display:grid;gap:12px;max-height:min(460px,calc(100dvh - 160px));overflow-y:auto;overscroll-behavior:contain;color:var(--rs-text)}
.project-feature-menu section{display:grid;gap:2px}
.project-feature-menu h2{margin:0;padding:4px 10px;font-size:var(--rs-font-size-body);font-weight:400;color:var(--rs-text-secondary)}
.project-feature-menu a{display:flex;align-items:center;gap:9px;min-height:36px;padding:8px 10px;border-radius:5px;font-size:14px}
.project-feature-menu a>span{flex:1}
.project-feature-menu a:hover,.project-feature-menu a.selected{background:var(--rs-surface-subtle);color:var(--rs-text)}
.project-feature-menu a.selected{font-weight:600}
.project-feature-menu a:focus-visible,.project-feature-more:focus-visible{outline:2px solid var(--rs-primary);outline-offset:-2px}
.project-detail-content{min-width:0}
.project-detail-module{background:var(--rs-surface);border:1px solid var(--rs-border);border-radius:10px;padding:24px}
/* 详情页统一由网格间距控制，空操作组件不再额外占位。 */
.project-page > .execution-lifecycle{margin:0}
@media(max-width:700px){
  .project-detail-summary{padding:18px 16px}.project-detail-summary h1{font-size:23px}.detail-meta{gap:12px 16px}
  .project-feature-nav{gap:0 2px;margin-bottom:18px}
  .project-feature-nav>a,.project-feature-more{min-height:44px;padding:10px 9px;font-size:var(--rs-font-size-body)}
  .project-detail-module{padding:16px}.detail-summary-bottom .identity-actions{gap:8px}
}
.project-role-hint{display:flex;gap:8px 18px;flex-wrap:wrap;margin-top:12px;font-size:var(--rs-font-size-body);line-height:1.7;color:var(--rs-text-secondary)}.project-role-hint>span:first-child{color:var(--rs-primary)}
/* 状态与资料操作共享摘要操作栏，不再生成两条独立的生命周期面板。 */
.detail-title-row{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap}.detail-title-row>div:first-child{min-width:0;flex:1}.detail-title-row h1{margin-top:12px}.detail-title-row .detail-code{margin-bottom:12px}.project-summary-actions{gap:8px;justify-content:flex-end;flex-wrap:wrap;max-width:100%}
.project-summary-actions :deep(.execution-lifecycle){display:contents}
.project-summary-actions :deep(.execution-lifecycle>.identity-actions){display:contents}
.project-summary-actions :deep(.identity-muted),.project-summary-actions :deep(.identity-error){flex-basis:100%;margin:0;font-size:var(--rs-font-size-body)}
.project-summary-actions :deep(.closure-review){flex-basis:100%;font-size:var(--rs-font-size-body)}

/* 外观只影响摘要表面和操作密度，常用导航及更多功能始终保持相同位置与操作。 */
.project-linear .project-detail-summary{background:transparent;border:0;border-radius:0;padding:0 0 16px;border-bottom:1px solid var(--rs-border)}.project-linear .project-detail-summary h1{font-size:23px;line-height:1.5;margin:12px 0 4px;letter-spacing:-.6px}.project-linear .detail-code{font-size:var(--rs-font-size-body);margin-bottom:12px}.project-linear .detail-meta{gap:10px 20px;font-size:var(--rs-font-size-body)}.project-linear .detail-meta svg{color:var(--rs-text-secondary)}.project-linear .project-detail-layout{display:block}.project-linear .project-detail-module{padding:0;border:0;background:transparent;border-radius:0}.project-overflow{display:grid;place-items:center;width:31px;padding:0}.project-action-menu{display:grid;gap:2px}.project-action-menu button{background:transparent;border:0;color:var(--rs-text);font-size:var(--rs-font-size-body);text-align:left;padding:9px 10px;border-radius:5px;cursor:pointer}.project-action-menu button:hover{background:var(--rs-surface-subtle)}.project-action-menu .project-danger-action{color:var(--rs-danger,#c43838)}.activity-material-back{display:flex;align-items:center;gap:4px;font-size:var(--rs-font-size-body);margin-bottom:18px}.project-linear .project-summary-actions{gap:7px}
@media(max-width:700px){.project-linear .project-detail-summary{padding-bottom:18px}.project-linear .project-detail-summary h1{font-size:20px}.project-linear .project-summary-actions{justify-content:flex-start}.project-linear .detail-title-row{gap:10px}}

</style>
