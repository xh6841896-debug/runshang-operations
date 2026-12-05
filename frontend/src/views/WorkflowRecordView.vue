<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
/** 独立模块工作区复用原业务组件；项目仅作为数据上下文，不接管侧栏和页面层级。 */
import { computed, provide, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { apiRequest, ApiError } from "../api/http";
import type { WorkflowKind } from "../api/workflow";
import { projectActivityKey } from "../composables/useActivitySelection";
import type { ProjectDetail } from "../api/projects";
import type { WorkKind } from "../api/execution";
import { sectionLabels, useWorkspaceTrail, workspaceReturn, workspaceSection } from "../composables/useWorkspaceNavigation";
import ProjectActivitiesPanel from "../components/projects/ProjectActivitiesPanel.vue";
import ProjectWorkPanel from "../components/projects/ProjectWorkPanel.vue";
import ProjectMaterialsPanel from "../components/projects/ProjectMaterialsPanel.vue";
import ProjectEnterprisePanel from "../components/projects/ProjectEnterprisePanel.vue";
const props = defineProps<{ kind: WorkflowKind }>(); const route = useRoute();
// 企业服务同属执行协作，项目仅提供摘要；工作区保留模块门禁和原维护组件。
const serviceMode=computed(()=>props.kind==='tasks'&&route.query.mode==='enterpriseService');
const project = ref<ProjectDetail>(); const record = ref<any>(); const loading = ref(true); const error = ref("");
const section = computed(() => workspaceSection(route)); const back = computed(() => workspaceReturn(route));
const backLabel=computed(()=>/\/projects\//.test(back.value)?'项目':sectionLabels[section.value]);
const selected = computed({ get: () => String(route.params.activity || ""), set: () => {} });
provide(projectActivityKey, selected);
// 活动深链的面包屑与栏目名称保持一致。
const tabNames: Record<string, string> = { plan: "活动方案", agenda: "议程安排", roster: "报名与名单", attendance: "现场签到", evaluation: "活动评价", materials: "本场材料" };
const title = computed(() => record.value?.name || (serviceMode.value ? '企业服务' : props.kind === "activities" ? "活动安排" : props.kind === "tasks" ? route.params.record ? "任务详情" : "项目任务" : route.params.record ? "材料详情" : "项目材料"));
useWorkspaceTrail(() => {
  const root = { label: backLabel.value || "活动管理", to: back.value };
  if (!project.value) return [root, { label: "正在读取" }];
  if (!route.params.record && !route.params.activity) return [root, { label: project.value.name }];
  if (props.kind !== "activities") return [root, { label: title.value }];
  return [root, { label: title.value, to: { path: route.path, query: { ...route.query, activityTab: "agenda" } } }, { label: tabNames[String(route.query.activityTab || "agenda")] || "活动内容" }];
});
let request = 0;
watch(() => [route.params.project, route.params.record, route.params.activity].join("/"), async () => {
  const current = ++request; loading.value = true; error.value = ""; project.value = undefined; record.value = undefined;
  try { const result = await apiRequest<ProjectDetail>(`/projects/${route.params.project}`); if (current === request) project.value = result; }
  catch (failure) { if (current === request) error.value = failure instanceof ApiError ? failure.message : "读取失败，请返回列表后重试。"; }
  finally { if (current === request) loading.value = false; }
}, { immediate: true });
</script>
<template>
  <div class="module-record-workspace">
    <header class="module-context-heading">
      <RouterLink class="module-back-link" :to="back">{{ $t("返回") }}{{ $t(backLabel) }}</RouterLink>
      <p v-if="project" class="module-project-context">{{ $t("所属项目 ") }}<span>{{ project.name }}</span></p>
    </header>
    <div v-if="loading" class="workflow-skeleton" role="status" :aria-label="$t('正在读取详情')"><div v-for="n in 3" :key="n"></div></div>
    <p v-else-if="error" class="identity-error" role="alert">{{ $t(error) }}</p>
    <template v-else-if="project">
      <ProjectActivitiesPanel v-if="kind === 'activities' && project.enabledModules.includes('activities')" :project="project" standalone @context="record = $event" />
      <p v-else-if="kind === 'activities'" class="identity-error" role="alert">{{ $t("此项目未启用活动管理。") }}</p>
      <template v-else>
        <header class="module-record-heading"><h1>{{ $t(title) }}</h1></header>
        <template v-if="serviceMode"><ProjectEnterprisePanel v-if="project.enabledModules.includes('enterpriseService')" :project="project" :record-id="String(route.query.service||'')" /><p v-else class="identity-error" role="alert">{{ $t('此项目未启用企业服务。') }}</p></template>
        <ProjectWorkPanel v-else-if="kind === 'tasks'" :project="project" :record-id="String(route.params.record || '')" :kind="(['TASK', 'ISSUE', 'EXECUTION'].includes(String(route.query.kind)) ? String(route.query.kind) : 'TASK') as WorkKind" @context="record = $event" />
        <ProjectMaterialsPanel v-else :project="project" :record-id="String(route.params.record || '')" @context="record = $event" />
        <section v-if="kind === 'tasks' && route.query.sourceService && project.enabledModules.includes('enterpriseService')" class="module-source-section" :aria-label="$t('来源企业服务')">
          <RouterLink class="identity-link" :to="{ path: route.path, query: { ...route.query, sourceService: undefined } }">{{ $t("收起来源服务") }}</RouterLink>
          <ProjectEnterprisePanel :key="String(route.query.sourceService)" :project="project" :record-id="String(route.query.sourceService)" />
        </section>
      </template>
    </template>
  </div>
</template>
