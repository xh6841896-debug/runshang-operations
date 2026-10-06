<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { ApiError } from "../api/http";
import { projectApi, moduleLabels, confirmationLabels, type ProjectDetail } from "../api/projects";
import PageState from "../components/PageState.vue";
import PresetSummary from "../components/projects/PresetSummary.vue";
import ProjectMembersPanel from "../components/projects/ProjectMembersPanel.vue";
import ProjectAuditPanel from "../components/projects/ProjectAuditPanel.vue";
import ProjectEditDialog from "../components/projects/ProjectEditDialog.vue";
import ProjectLifecyclePanel from "../components/projects/ProjectLifecyclePanel.vue";
import ProjectWorkPanel from "../components/projects/ProjectWorkPanel.vue";
import ProjectIndicatorsPanel from "../components/projects/ProjectIndicatorsPanel.vue";
import ProjectReportPanel from "../components/projects/ProjectReportPanel.vue";
import ProjectRiskPanel from "../components/projects/ProjectRiskPanel.vue";
import ProjectMaterialsPanel from "../components/projects/ProjectMaterialsPanel.vue";
import ProjectClosurePanel from "../components/projects/ProjectClosurePanel.vue";
import ProjectActivitiesPanel from "../components/projects/ProjectActivitiesPanel.vue";
import ProjectRosterPanel from "../components/projects/ProjectRosterPanel.vue";
import ProjectEnterprisePanel from "../components/projects/ProjectEnterprisePanel.vue";
import ProjectEvaluationPanel from "../components/projects/ProjectEvaluationPanel.vue";
import ProjectResourcesPanel from "../components/projects/ProjectResourcesPanel.vue";
import ProjectCommunicationsPanel from "../components/projects/ProjectCommunicationsPanel.vue";
import ProjectModulesDialog from "../components/projects/ProjectModulesDialog.vue";
import { projectStates } from "../api/execution";
import "../styles/identity.css";
import "../styles/projects.css";
import "../styles/execution.css";

/** 首次立项前核对模板预设，之后展示独立执行记录；专用模块只在快照明确启用后出现。 */
const route = useRoute();
const project = ref<ProjectDetail>(), busy = ref(true), error = ref(""), denied = ref(false), editing = ref(false), notice = ref("");
const common = [{ id: "overview", name: "概览" }, { id: "stages", name: "阶段" }, { id: "tasks", name: "任务" }, { id: "indicators", name: "指标" }, { id: "executions", name: "执行事项" }, { id: "issues", name: "问题" }, { id: "materials", name: "材料" }, { id: "resources", name: "资源快照" }, { id: "communications", name: "沟通" }, { id: "members", name: "成员" }, { id: "audit", name: "日志" }];
const tabs = computed(() => [...common, ...(project.value?.enabledModules || []).map(module => ({ id: module, name: moduleLabels[module] }))]);
const tab = computed(() => String(route.query.tab || "overview"));
// 按工作阶段分组，只展开当前组，保留可分享的原页签地址。
const groups = [{ name: "项目概览", ids: ["overview", "indicators", "stages"] }, { name: "日常执行", ids: ["tasks", "executions", "issues", "enterpriseService"] }, { name: "活动安排", ids: ["activities", "lecturers", "roster", "attendance", "evaluation"] }, { name: "材料归档", ids: ["materials"] }, { name: "项目协作", ids: ["members", "resources", "communications", "audit"] }];
const currentGroup = computed(() => groups.find(group => group.ids.includes(tab.value)) || groups[0]!);
const groupTabs = computed(() => tabs.value.filter(item => currentGroup.value.ids.includes(item.id)));
const allowed = computed(() => tabs.value.some(item => item.id === tab.value));
const modulesOpen = ref(false);
// 切换页签时为当前视口保留高度，避免异步加载的短内容触发浏览器自动收缩并跳到顶部。
const contentPanel = ref<HTMLElement>(), panelMinimum = ref(0);
watch(tab, () => { if(contentPanel.value) panelMinimum.value=Math.max(0,window.innerHeight-contentPanel.value.getBoundingClientRect().top); }, {flush:"pre"});
let requestNumber = 0;
async function load() {
  const current = ++requestNumber; busy.value = true; error.value = ""; denied.value = false; project.value = undefined;
  try { const data = await projectApi.detail(String(route.params.id)); if (current === requestNumber) project.value = data; }
  catch (cause) { if (current === requestNumber) { denied.value = cause instanceof ApiError && [403,404].includes(cause.status); error.value = cause instanceof ApiError ? cause.message : "项目读取失败，请重试。"; } }
  finally { if (current === requestNumber) busy.value = false; }
}
async function changed() { editing.value = false; notice.value = "项目变更已保存。"; await load(); }
watch(() => route.params.id, () => { editing.value = false; notice.value = ""; panelMinimum.value=0; void load(); }, { immediate: true });
</script>

<template>
  <div class="project-page">
    <RouterLink to="/projects" class="project-back">← 返回项目列表</RouterLink>
    <PageState v-if="busy" kind="loading" title="正在读取项目" />
    <PageState v-else-if="error" :kind="denied ? 'forbidden' : 'error'" :title="denied ? '项目不存在或无权访问' : '项目加载失败'" :description="error"><button v-if="!denied" class="secondary-action" @click="load">重试</button></PageState>
    <template v-else-if="project">
      <header class="page-heading"><div><p class="page-eyebrow">{{ project.code }} / {{ project.snapshot.typeName }}</p><h1>{{ project.name }}</h1><p>{{ project.departmentName }} · {{ project.managerName }}</p></div><div class="identity-actions"><span class="project-draft-badge">{{ projectStates[project.status] || project.status }}</span><button v-if="project.canManage && project.status === 'DRAFT'" class="primary-action" @click="editing = true">编辑项目</button><button v-if="project.canManage && ['DRAFT','ACTIVE'].includes(project.status)" class="secondary-action" @click="modulesOpen = true">调整模块</button><button class="secondary-action" @click="load">刷新</button></div></header>
      <p v-if="notice || route.query.created === '1'" role="status" class="identity-notice">{{ notice || '项目已创建。' }}</p>
      <ProjectLifecyclePanel :key="`${project.id}-${project.revision}`" :project="project" @changed="changed" />
      <ProjectClosurePanel :key="`closure-${project.id}-${project.revision}`" :project="project" @changed="changed" />
      <section ref="contentPanel" class="identity-panel" :style="{minHeight: `${panelMinimum}px`}">
        <nav class="project-groups" aria-label="项目工作分组"><template v-for="group in groups" :key="group.name"><RouterLink v-if="tabs.some(t => group.ids.includes(t.id))" :class="{ selected: currentGroup.name === group.name }" :aria-current="currentGroup.name === group.name ? 'page' : undefined" :to="{path: route.path, query: {tab: tabs.find(t => group.ids.includes(t.id))?.id}}">{{ group.name }}</RouterLink></template></nav><nav v-if="groupTabs.length > 1" class="identity-tabs project-subnav" aria-label="项目详情导航"><RouterLink v-for="item in groupTabs" :key="item.id" :to="{ path: route.path, query: { tab: item.id } }" :class="{ selected: tab === item.id }" :aria-current="tab === item.id ? 'page' : undefined">{{ item.name }}</RouterLink></nav>
        <div class="identity-panel-body">
          <PageState v-if="!allowed" kind="forbidden" title="此项目未启用该模块" />
          <template v-else-if="tab === 'overview'"><details><summary>项目资料与立项信息</summary><dl class="project-summary-fields project-overview-fields"><div><dt>项目目标</dt><dd>{{ project.objective || '待补充' }}</dd></div><div><dt>委托或服务单位</dt><dd>{{ project.serviceUnit || '待补充' }}</dd></div><div><dt>服务地区</dt><dd>{{ project.region || '待补充' }}</dd></div><div><dt>服务对象</dt><dd>{{ project.targetAudience || '待补充' }}</dd></div><div><dt>计划周期</dt><dd>{{ project.startDate || '待定' }} 至 {{ project.endDate || '待定' }}</dd></div><div><dt>模板快照</dt><dd>{{ project.snapshot.templateName }} · V{{ project.snapshot.version }}</dd></div><div><dt>立项确认角色</dt><dd>{{ confirmationLabels[project.snapshot.definition.confirmationRole] }}</dd></div><div><dt>指定立项确认人</dt><dd>{{ project.confirmerName || '尚未指定' }}</dd></div><div v-if="project.confirmedAt"><dt>立项确认时间</dt><dd>{{ new Date(project.confirmedAt).toLocaleString('zh-CN') }}</dd></div></dl><h3>启用的可选模块</h3><div class="project-module-strip"><span v-for="module in project.enabledModules" :key="module">{{ moduleLabels[module] }}</span><span v-if="!project.enabledModules.length">仅通用项目模块</span></div></details><ProjectReportPanel :project-id="project.id" /><ProjectRiskPanel v-if="project.executionInitialized" :key="project.id" :project-id="project.id" /></template>
          <ProjectResourcesPanel v-else-if="tab === 'resources'" :key="project.id" :project="project" />
          <ProjectCommunicationsPanel v-else-if="tab === 'communications'" :key="project.id" :project="project" />
          <ProjectMembersPanel v-else-if="tab === 'members'" :project="project" @changed="changed" />
          <ProjectAuditPanel v-else-if="tab === 'audit'" :key="project.id" :project-id="project.id" />
          <ProjectMaterialsPanel v-else-if="tab === 'materials'" :key="project.id" :project="project" />
          <ProjectActivitiesPanel v-else-if="tab === 'activities' || tab === 'lecturers'" :key="`${project.id}-${tab}`" :project="project" :lecturers-only="tab === 'lecturers'" />
          <ProjectRosterPanel v-else-if="tab === 'roster' || tab === 'attendance'" :key="`${project.id}-${tab}`" :project="project" :attendance-mode="tab === 'attendance'" />
          <ProjectEnterprisePanel v-else-if="tab === 'enterpriseService'" :key="project.id" :project="project" />
          <ProjectEvaluationPanel v-else-if="tab === 'evaluation'" :key="project.id" :project="project" />
          <template v-else-if="tab === 'stages' && project.executionInitialized"><ProjectWorkPanel :project="project" kind="STAGE" /><ProjectWorkPanel :project="project" kind="MILESTONE" /></template>
          <ProjectWorkPanel v-else-if="tab === 'tasks' && project.executionInitialized" :project="project" kind="TASK" />
          <ProjectWorkPanel v-else-if="tab === 'executions' && project.executionInitialized" :project="project" kind="EXECUTION" />
          <ProjectWorkPanel v-else-if="tab === 'issues'" :project="project" kind="ISSUE" />
          <ProjectIndicatorsPanel v-else-if="tab === 'indicators' && project.executionInitialized" :key="project.id" :project="project" />
          <template v-else-if="['stages','tasks','indicators','executions','materials'].includes(tab)"><h2>{{ tabs.find(item => item.id === tab)?.name }}</h2><PresetSummary :definition="project.snapshot.definition" :section="tab" /></template>
          <PageState v-else kind="empty" :title="`暂无${tabs.find(item => item.id === tab)?.name}记录`" />
        </div>
      </section>
      <ProjectModulesDialog v-if="modulesOpen" :project="project" @close="modulesOpen = false" @saved="modulesOpen = false; changed()" />
      <ProjectEditDialog v-if="editing" :project="project" @close="editing = false" @saved="changed" />
    </template>
  </div>
</template>
