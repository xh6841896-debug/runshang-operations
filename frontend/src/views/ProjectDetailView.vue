<script setup lang="ts">
import { useAppearancePreferences } from "../composables/useAppearancePreferences";
import { projectActivityKey } from "../composables/useActivitySelection";
import { useTransientMessage } from "../composables/useTransientMessage";
import { projectDateTime } from "../api/project-presentation";
import { computed, nextTick, provide, ref, watch } from "vue";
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
import ProjectActivitiesPanel from "../components/projects/ProjectActivitiesPanel.vue";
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
const tabs = computed(() => [...common, ...(project.value?.enabledModules || []).filter(module => !activityModules.includes(module)).map(module => ({ id: module, name: moduleLabels[module] })), ...(project.value?.enabledModules.some(module => activityModules.includes(module)) ? [{ id: "activities", name: "活动中心" }] : [])]);
// 页面间共享活动范围，前进后退与复制链接仍能恢复同一场活动。
const activityContext = computed({get: () => typeof route.query.activity === "string" ? route.query.activity : "", set: value => { if (value !== route.query.activity) void router.replace({query:{...route.query,activity:value || undefined}}); }});
provide(projectActivityKey, activityContext);
const tab = computed(() => String(route.query.tab || "overview"));
// 保留历史名单、签到、评价和讲师直链；有活动标识则进入原场次，没有则明确要求选场。
watch([() => route.query.tab, () => project.value], ([value]) => {
  if (project.value?.enabledModules.some(module => module === value) && ["lecturers", "roster", "attendance", "evaluation"].includes(String(value))) void router.replace({ query: { ...route.query, tab: "activities", activityTab: value === "lecturers" ? "agenda" : value } });
}, { immediate: true });
// 顶部两级导航仅呈现当前组模块；组由原有tab地址推导，直链和浏览器前进后退保持一致。
const groups = [{ name: "项目概览", ids: ["overview", "indicators", "stages"] }, { name: "日常执行", ids: ["tasks", "executions", "issues", "enterpriseService"] }, { name: "活动安排", ids: ["activities"] }, { name: "材料归档", ids: ["materials"] }, { name: "项目协作", ids: ["members", "resources", "communications", "audit"] }];
const visibleGroups = computed(() => groups.map(group => ({...group, tabs: group.ids.flatMap(id => tabs.value.filter(item => item.id === id))})).filter(group => group.tabs.length));
const activeGroup = computed(() => visibleGroups.value.find(group => group.tabs.some(item => item.id === tab.value)) || visibleGroups.value[0]);
const groupStrip = ref<HTMLElement>(), moduleStrip = ref<HTMLElement>(), linearStrip = ref<HTMLElement>();
function selectGroup(name: string) {
  if (name === activeGroup.value?.name) return;
  const first = visibleGroups.value.find(group => group.name === name)?.tabs[0];
  if (first) void router.push({ path: route.path, query: { ...route.query, tab: first.id, focus:undefined } });
}
// 只滚动导航条自身的横向位置，不移动页面；手机直链打开靠后的分组也能看见当前项。
function revealSelected(strip?: HTMLElement) {
  const selected = strip?.querySelector<HTMLElement>(".selected");
  if (!strip || !selected || strip.scrollWidth <= strip.clientWidth) return;
  const container = strip.getBoundingClientRect(), item = selected.getBoundingClientRect();
  strip.scrollTo({ left: strip.scrollLeft + item.left - container.left - (strip.clientWidth - item.width) / 2, behavior: "smooth" });
}
watch([activeGroup, tab], async () => { await nextTick(); revealSelected(groupStrip.value); revealSelected(moduleStrip.value); revealSelected(linearStrip.value); }, { flush: "post" });
const tabIcons: Record<string,string> = {overview:"home",indicators:"chart",stages:"flag",tasks:"check-square",executions:"list",issues:"message",enterpriseService:"building",activities:"calendar",lecturers:"user",roster:"users",attendance:"check-square",evaluation:"sparkle",materials:"file",members:"users",resources:"layers",communications:"message",audit:"clock"};
const allowed = computed(() => tabs.value.some(item => item.id === tab.value));
// 项目只在取消后提供回收入口，成功后返回项目列表，旧详情地址由服务端拒绝。
const trashing = ref(false);
const modulesOpen = ref(false);
const closurePanel = ref<InstanceType<typeof ProjectClosurePanel>>();
const lifecyclePanel = ref<InstanceType<typeof ProjectLifecyclePanel>>();
async function returnToClosure() { await router.replace({query:{tab:"overview"}}); closurePanel.value?.review(); }
// 页签先淡出再进入，并为当前视口保留高度；不缓存旧业务面板，避免状态或授权结果串页。
const contentPanel = ref<HTMLElement>(), panelMinimum = ref(0);
watch(tab, () => { if(contentPanel.value) panelMinimum.value=Math.max(0,window.innerHeight-contentPanel.value.getBoundingClientRect().top); }, {flush:"pre"});
// 长页面从常驻导航切换后，将新模块平滑移到导航下方，避免留在旧列表深处看到空白。
function revealModule() {
  const top = contentPanel.value?.getBoundingClientRect().top;
  if (top !== undefined && top < 64) window.scrollTo({ top: window.scrollY + top - 64, behavior: "smooth" });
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
    <PageState v-if="busy" kind="loading" title="正在读取项目" />
    <PageState v-else-if="error" :kind="denied ? 'forbidden' : 'error'" :title="denied ? '项目不存在或无权访问' : '项目加载失败'" :description="error"><button v-if="!denied" class="secondary-action" @click="load">重试</button></PageState>
    <template v-else-if="project">
      <RecycleActionDialog v-if="trashing" kind="PROJECT" :id="project.id" :name="project.name" :revision="project.revision" @close="trashing = false" @saved="trashing = false; notice = '项目已移入回收站。'; router.push('/projects')" />
      <header class="project-detail-summary">
        <div class="detail-summary-top"><RouterLink to="/projects" class="project-back">← 返回项目列表</RouterLink><ProjectStatusBadge :status="project.status" /></div>
        <!-- 项目名称和全部操作共用标题行，元信息单独紧凑排列。 -->
        <div class="detail-title-row"><div><h1>{{ project.name }}</h1><p class="detail-code">{{ project.code }} · {{ project.snapshot.typeName }}</p></div><div class="identity-actions project-summary-actions"><button v-if="route.query.returnToClosure" class="secondary-action" @click="returnToClosure">返回结项检查</button><ProjectLifecyclePanel ref="lifecyclePanel" :key="`${project.id}-${project.revision}`" :project="project" :compact="linear" @changed="changed" /><ProjectClosurePanel ref="closurePanel" :key="`closure-${project.id}-${project.revision}`" :project="project" :compact="linear" @changed="changed" /><el-popover v-if="linear" placement="bottom-end" trigger="click" :width="200"><template #reference><button class="secondary-action project-overflow" aria-label="项目更多操作"><AppIcon name="more" :size="18" /></button></template><div class="project-action-menu"><button v-if="project.canManage && project.status === 'DRAFT'" @click="editing=true">编辑项目</button><button v-if="project.canManage && ['DRAFT','ACTIVE'].includes(project.status)" @click="modulesOpen=true">调整模块</button><button v-if="lifecyclePanel?.returnAction" :disabled="lifecyclePanel.busy" @click="lifecyclePanel.open(lifecyclePanel.returnAction)">退回草稿</button><button v-if="closurePanel?.returnAction" :disabled="closurePanel.busy" @click="closurePanel.open(closurePanel.returnAction)">退回执行</button><button v-if="project.canManage && ['CANCELLED','CLOSED'].includes(project.status)" :disabled="lifecyclePanel?.busy" @click="lifecyclePanel?.open('REOPEN')">重新开启</button><button @click="load">刷新项目</button><button v-if="project.canManage && ['DRAFT','PENDING_CONFIRMATION','ACTIVE'].includes(project.status)" class="project-danger-action" :disabled="lifecyclePanel?.busy" @click="lifecyclePanel?.open('CANCEL')">取消项目</button><button v-if="project.canManage && project.status === 'CANCELLED'" class="project-danger-action" @click="trashing=true">删除项目</button></div></el-popover><template v-else><button v-if="project.canManage && project.status === 'DRAFT'" class="secondary-action" @click="editing = true">编辑项目</button><button v-if="project.canManage && ['DRAFT','ACTIVE'].includes(project.status)" class="secondary-action" @click="modulesOpen = true">调整模块</button><button v-if="project.canManage && project.status === 'CANCELLED'" class="secondary-action" @click="trashing = true">删除项目</button><button class="secondary-action" @click="load">刷新</button></template></div></div>
        <div class="detail-meta"><span><AppIcon name="user" :size="15" />负责人 {{ project.managerName }}</span><span><AppIcon name="building" :size="15" />{{ project.departmentName }}</span><span><AppIcon name="pin" :size="15" />{{ project.region || '未填写区域' }}</span><span><AppIcon name="calendar" :size="15" />{{ projectDateTime(project.startDate) }} 至 {{ projectDateTime(project.endDate) }}</span></div>
      </header>


      <section ref="contentPanel" class="project-detail-layout" :style="{minHeight: String(panelMinimum)+'px'}">
        <!-- 分组与模块入口常驻页头下方，长业务内容不再把末尾模块推到页面底部。 -->
        <!-- 简约外观使用独立的紧凑模块侧栏；项目导航和活动内导航分别服务项目与单场范围。 -->
        <nav v-if="linear" ref="linearStrip" class="project-section-rail" aria-label="项目分区"><div v-for="group in visibleGroups" :key="group.name" class="project-rail-group"><span>{{ group.name }}</span><RouterLink v-for="item in group.tabs" :key="item.id" :to="{path:route.path,query:{...route.query,tab:item.id,focus:undefined}}" :class="{selected:tab===item.id}" :aria-current="tab===item.id ? 'page' : undefined"><AppIcon :name="tabIcons[item.id] || 'folder'" :size="16" />{{ item.name }}</RouterLink></div></nav>
        <nav v-else class="project-groups" aria-label="项目工作分组">
          <div ref="groupStrip" class="project-group-strip" aria-label="项目分组">
            <button v-for="group in visibleGroups" :key="group.name" type="button" :class="{selected:activeGroup?.name===group.name}" :aria-pressed="activeGroup?.name===group.name" @click="selectGroup(group.name)">{{ group.name }}</button>
          </div>
          <div v-if="(activeGroup?.tabs.length || 0) > 1" ref="moduleStrip" class="project-module-strip" :aria-label="activeGroup?.name + '模块'">
            <RouterLink v-for="item in activeGroup?.tabs || []" :key="item.id" :to="{path:route.path,query:{...route.query,tab:item.id,focus:undefined}}" :class="{selected:tab===item.id}" :aria-current="tab===item.id ? 'page' : undefined"><AppIcon :name="tabIcons[item.id] || 'folder'" :size="16" />{{ item.name }}</RouterLink>
          </div>
        </nav>
        <div class="project-detail-content"><RouterLink v-if="tab==='materials' && route.query.fromActivity && activityContext" class="activity-material-back identity-link" :to="{query:{...route.query,tab:'activities',fromActivity:undefined,focus:undefined}}"><AppIcon name="chevron-left" :size="16" />返回本场活动</RouterLink><Transition name="project-tab" mode="out-in" @after-enter="revealModule"><div :key="`${tab}-${route.query.focus || ''}`" class="project-tab-surface" :class="{'project-detail-module':tab!=='overview'}">
          <PageState v-if="!allowed" kind="forbidden" title="此项目未启用该模块" />
          <ProjectOverviewPanel v-else-if="tab === 'overview'" :key="project.id" :project="project" @edit="editing = true" />
          <ProjectResourcesPanel v-else-if="tab === 'resources'" :key="project.id" :project="project" />
          <ProjectCommunicationsPanel v-else-if="tab === 'communications'" :key="project.id" :project="project" />
          <ProjectMembersPanel v-else-if="tab === 'members'" :project="project" @changed="changed" />
          <ProjectAuditPanel v-else-if="tab === 'audit'" :key="project.id" :project-id="project.id" />
          <ProjectMaterialsPanel v-else-if="tab === 'materials'" :key="project.id" :project="project" />
          <ProjectActivitiesPanel v-else-if="tab === 'activities'" :key="project.id" :project="project" />
          <ProjectEnterprisePanel v-else-if="tab === 'enterpriseService'" :key="project.id" :project="project" />
          <!-- 里程碑停止作为独立执行页面展示，历史记录保留；阶段继续使用原有授权接口。 -->
          <ProjectWorkPanel v-else-if="tab === 'stages' && project.executionInitialized" :project="project" kind="STAGE" />
          <ProjectWorkPanel v-else-if="tab === 'tasks' && project.executionInitialized" :project="project" kind="TASK" />
          <ProjectWorkPanel v-else-if="tab === 'executions' && project.executionInitialized" :project="project" kind="EXECUTION" />
          <ProjectWorkPanel v-else-if="tab === 'issues'" :project="project" kind="ISSUE" />
          <ProjectIndicatorsPanel v-else-if="tab === 'indicators' && project.executionInitialized" :key="project.id" :project="project" />
          <template v-else-if="['stages','tasks','indicators','executions','materials'].includes(tab)"><h2>{{ tabs.find(item => item.id === tab)?.name }}</h2><PresetSummary :definition="project.snapshot.definition" :section="tab" :show-milestones="false" /></template>
          <PageState v-else kind="empty" :title="`暂无${tabs.find(item => item.id === tab)?.name}记录`" />
        </div></Transition></div>
      </section>
      <ProjectModulesDialog v-if="modulesOpen" :project="project" @close="modulesOpen = false" @saved="modulesOpen = false; changed()" />
      <ProjectEditDialog v-if="editing" :project="project" @close="editing = false" @saved="changed" />
    </template>
  </div>
</template>

<style scoped>
/* 白色项目摘要沿用现有布局；两级导航固定在64像素工作空间页头下方，长内容使用页面自身滚动。 */
.project-detail-summary{padding:24px;background:white;border:1px solid var(--rs-border);border-radius:10px}.detail-summary-top{display:flex;align-items:center;justify-content:space-between;gap:12px}.project-detail-summary h1{font-size:26px;line-height:1.5;margin:18px 0 7px;letter-spacing:-.5px}.detail-code{font-size:12px;color:var(--rs-text-secondary);margin:0 0 20px}.detail-summary-bottom{display:flex;align-items:center;justify-content:space-between;gap:18px;flex-wrap:wrap}.detail-meta{display:flex;flex-wrap:wrap;gap:12px 22px;color:var(--rs-text-secondary);font-size:12px}.detail-meta>span{display:flex;align-items:center;gap:7px;overflow-wrap:anywhere}.detail-meta svg{color:var(--rs-primary);flex-shrink:0}/* 两排入口替代纵向菜单，当前组与当前模块分别标记，切换保留现有淡出和入场反馈。 */
.project-detail-layout{display:block;min-width:0}
.project-detail-layout .project-groups{position:sticky;top:64px;z-index:3;display:block;padding:0;margin:0 0 20px;border:1px solid var(--rs-border);border-radius:10px;background:white;box-shadow:0 5px 16px #172b4206;overflow:hidden}
/* 常驻导航保持单行并横向滚动，覆盖全局材料标签的换行规则，避免手机短屏被入口占满。 */
.project-group-strip,.project-module-strip{display:flex;flex-wrap:nowrap;align-items:center;gap:8px;min-width:0;overflow-x:auto;scrollbar-width:thin;overscroll-behavior-x:contain}
.project-group-strip{padding:9px 12px;border-bottom:1px solid var(--rs-border);background:var(--rs-surface-subtle)}
.project-group-strip button{flex:none;min-height:38px;padding:7px 16px;border:0;border-radius:6px;background:transparent;color:var(--rs-text-secondary);font-size:13px;white-space:nowrap;transition:background-color .18s,color .18s}
.project-group-strip button:hover{background:var(--rs-primary-soft);color:var(--rs-primary)}
.project-group-strip button.selected{background:var(--rs-primary);color:white;font-weight:600}
.project-module-strip{padding:8px 12px}
.project-detail-layout .project-module-strip a{display:flex;align-items:center;gap:8px;flex:none;min-height:36px;margin:0;padding:7px 12px;border-radius:6px;color:var(--rs-text-secondary);font-size:12px;white-space:nowrap}
.project-detail-layout .project-module-strip a.selected{background:var(--rs-primary-soft);color:var(--rs-primary);font-weight:600}
.project-detail-layout .project-module-strip a:hover{background:var(--rs-primary-soft);color:var(--rs-primary)}
.project-detail-content{min-width:0}
.project-detail-module{background:white;border:1px solid var(--rs-border);border-radius:10px;padding:24px}
/* 详情页统一由网格间距控制，空操作组件不再额外占位。 */
.project-page > .execution-lifecycle{margin:0}
@media(max-width:700px){
  .project-detail-summary{padding:18px 16px}.project-detail-summary h1{font-size:23px}.detail-meta{gap:12px 16px}
  .project-detail-layout .project-groups{margin-bottom:16px;border-radius:8px}
  .project-group-strip,.project-module-strip{gap:4px;padding:7px 8px}
  .project-group-strip button{min-height:36px;padding:7px 12px;font-size:12px}
  .project-detail-layout .project-module-strip a{min-height:36px;padding:7px 10px}
  .project-detail-module{padding:16px}.detail-summary-bottom .identity-actions{gap:8px}
}
/* 状态与资料操作共享摘要操作栏，不再生成两条独立的生命周期面板。 */
.detail-title-row{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap}.detail-title-row>div:first-child{min-width:0;flex:1}.detail-title-row h1{margin-top:12px}.detail-title-row .detail-code{margin-bottom:12px}.project-summary-actions{gap:8px;justify-content:flex-end;flex-wrap:wrap;max-width:100%}
.project-summary-actions :deep(.execution-lifecycle){display:contents}
.project-summary-actions :deep(.execution-lifecycle>.identity-actions){display:contents}
.project-summary-actions :deep(.identity-muted),.project-summary-actions :deep(.identity-error){flex-basis:100%;margin:0;font-size:12px}
.project-summary-actions :deep(.closure-review){flex-basis:100%;font-size:12px}

/* 简约外观使用平面页头与单层模块侧栏，经典外观继续使用原摘要与横向分组。 */
.project-linear .project-detail-summary{background:transparent;border:0;border-radius:0;padding:0 0 22px;border-bottom:1px solid var(--rs-border)}.project-linear .project-detail-summary h1{font-size:23px;line-height:1.5;margin:12px 0 4px;letter-spacing:-.6px}.project-linear .detail-code{font-size:11px;margin-bottom:12px}.project-linear .detail-meta{gap:10px 20px;font-size:11px}.project-linear .detail-meta svg{color:var(--rs-text-secondary)}.project-linear .project-detail-layout{display:grid;grid-template-columns:156px minmax(0,1fr);gap:30px;padding-top:22px}.project-linear .project-detail-module{padding:0;border:0;background:transparent;border-radius:0}.project-section-rail{align-self:start;position:sticky;top:82px;display:grid;gap:17px}.project-rail-group{display:grid;gap:3px}.project-rail-group>span{font-size:10px;color:var(--rs-text-muted,var(--rs-text-secondary));padding:0 9px 5px}.project-rail-group>a{display:flex;align-items:center;gap:8px;color:var(--rs-text-secondary);font-size:12px;padding:8px 9px;border-radius:5px;white-space:nowrap}.project-rail-group>a:hover{background:var(--rs-surface-subtle);color:var(--rs-text)}.project-rail-group>a.selected{background:var(--rs-primary-soft);color:var(--rs-text);font-weight:600}.project-overflow{display:grid;place-items:center;width:31px;padding:0}.project-action-menu{display:grid;gap:2px}.project-action-menu button{background:transparent;border:0;color:var(--rs-text);font-size:12px;text-align:left;padding:9px 10px;border-radius:5px;cursor:pointer}.project-action-menu button:hover{background:var(--rs-surface-subtle)}.project-action-menu .project-danger-action{color:var(--rs-danger,#c43838)}.activity-material-back{display:flex;align-items:center;gap:4px;font-size:12px;margin-bottom:18px}.project-linear .project-summary-actions{gap:7px}
@media(max-width:900px){.project-linear .project-detail-layout{grid-template-columns:132px minmax(0,1fr);gap:20px}.project-rail-group>a{padding:8px 6px}}
@media(max-width:700px){.project-linear .project-detail-layout{display:block;padding-top:0}.project-linear .project-detail-summary{padding-bottom:18px}.project-section-rail{position:sticky;top:64px;z-index:3;display:flex;overflow-x:auto;background:var(--rs-surface);border-bottom:1px solid var(--rs-border);padding:8px 0;margin:0 0 20px;gap:6px}.project-rail-group{display:contents}.project-rail-group>span{display:none}.project-rail-group>a{padding:8px 9px;flex-shrink:0;font-size:11px}.project-linear .project-detail-summary h1{font-size:20px}.project-linear .project-summary-actions{justify-content:flex-start}.project-linear .detail-title-row{gap:10px}}

</style>
