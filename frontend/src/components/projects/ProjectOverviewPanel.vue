<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { dateLocale } from "../../locales";
// 语言只作用于日期和操作提示，不改变业务状态值、记录正文或提交数据。

import { computed } from "vue";
import { useAppearancePreferences } from "../../composables/useAppearancePreferences";
import { projectDateTime } from "../../api/project-presentation";
import { confirmationLabels, moduleLabels, type ProjectDetail } from "../../api/projects";
import AppIcon from "../AppIcon.vue";
import OwnerBadge from "./OwnerBadge.vue";
import ProjectReportPanel from "./ProjectReportPanel.vue";
import ProjectStagesTimeline from "./ProjectStagesTimeline.vue";
import WorkspaceTodosPanel from "./WorkspaceTodosPanel.vue";
import ProjectRiskPanel from "./ProjectRiskPanel.vue";

/** 概览沿用项目冻结配置与实时统计，不把设计稿样例、其他项目待办或虚构阶段带入业务页面。 */
defineProps<{ project: ProjectDetail }>();
const emit = defineEmits<{ edit: [] }>();
// 两套外观均将基本资料放在概览首屏侧栏，避免必须翻过待办、风险和报表才能查看。
const appearance=useAppearancePreferences(), linear=computed(()=>appearance.value==='linear');
</script>
<template>
  <div class="project-overview-stack" :class="{'project-overview-workspace':linear}">
    <div class="project-overview-main">
    <!-- 概览按生命周期安排首屏；草稿不展示无执行意义的空统计。 -->
    <section v-if="project.status === 'DRAFT'" class="project-basic-panel project-start">
      <h2>{{ $t("立项准备") }}</h2><dl><dt>{{ $t("负责人") }}</dt><dd>{{ project.managerName }}</dd><dt>{{ $t("项目周期") }}</dt><dd>{{ projectDateTime(project.startDate) }}{{ $t(" 至 ") }}{{ projectDateTime(project.endDate) }}</dd><dt>{{ $t("项目类型") }}</dt><dd>{{ project.snapshot.typeName }}</dd></dl>
      <button v-if="project.canManage" class="secondary-action" @click="emit('edit')">{{ $t("完善项目资料") }}</button>
      <p>{{ $t("资料核对后，在上方提交立项并指定确认人。") }}</p>
    </section>
    <section v-if="['CLOSED','PENDING_CLOSE'].includes(project.status)" class="project-basic-panel project-start"><h2>{{ project.status === 'CLOSED' ? $t("结项归档") : $t("等待结项确认") }}</h2><RouterLink class="primary-action" :to="{query:{tab:'materials'}}">{{ $t("查看归档材料") }}</RouterLink><RouterLink class="secondary-action" :to="{query:{tab:'audit'}}">{{ $t("查看项目日志") }}</RouterLink></section>
    <WorkspaceTodosPanel v-if="['ACTIVE','PENDING_CONFIRMATION','PENDING_CLOSE'].includes(project.status)" :key="project.id" :project-id="project.id" />
    <section v-if="project.status === 'ACTIVE' && project.executionInitialized" class="project-risk-panel"><ProjectRiskPanel :key="project.id" :project-id="project.id" /></section>
    <section v-if="project.executionInitialized" class="project-progress-panel">
      <ProjectReportPanel :key="project.id" :project-id="project.id" />
      <ProjectStagesTimeline :project-id="project.id" :execution-initialized="project.executionInitialized" />
    </section>
    </div><aside class="project-overview-properties"><section class="project-basic-panel" aria-labelledby="project-basic-title">
      <header class="project-overview-heading"><h2 id="project-basic-title"><AppIcon name="file" :size="17" />{{ $t("基本信息") }}</h2></header>
      <div class="project-basic-body">
        <p class="project-introduction">{{ project.objective || $t("暂无项目介绍") }}</p>
        <dl class="project-definition-grid">
          <div><dt>{{ $t("项目类型") }}</dt><dd>{{ project.snapshot.typeName }}</dd></div>
          <div><dt>{{ $t("负责人") }}</dt><dd><OwnerBadge :name="project.managerName" /></dd></div>
          <div><dt>{{ $t("负责部门") }}</dt><dd>{{ project.departmentName || $t("未填写") }}</dd></div>
          <div><dt>{{ $t("所属区域") }}</dt><dd>{{ project.region || $t("未填写") }}</dd></div>
          <div><dt>{{ $t("委托或服务单位") }}</dt><dd>{{ project.serviceUnit || $t("未填写") }}</dd></div>
          <div><dt>{{ $t("服务对象") }}</dt><dd>{{ project.targetAudience || $t("未填写") }}</dd></div>
          <div class="definition-full"><dt>{{ $t("项目周期") }}</dt><dd>{{ projectDateTime(project.startDate) }}{{ $t(" 至 ") }}{{ projectDateTime(project.endDate) }}</dd></div>
          <div v-if="project.snapshot.templateId"><dt>{{ $t("历史模板") }}</dt><dd>{{ project.snapshot.templateName }} · V{{ project.snapshot.version }}</dd></div>
          <div><dt>{{ $t("默认确认角色") }}</dt><dd>{{ $t(confirmationLabels[project.snapshot.definition.confirmationRole]) }}</dd></div>
          <div><dt>{{ $t("指定立项确认人") }}</dt><dd>{{ project.confirmerName || $t("尚未指定") }}</dd></div>
          <div v-if="project.confirmedAt"><dt>{{ $t("立项确认时间") }}</dt><dd>{{ new Date(project.confirmedAt).toLocaleString(dateLocale()) }}</dd></div>
          <div class="definition-full"><dt>{{ $t("已启用模块") }}</dt><dd class="project-module-tags"><span v-for="module in project.enabledModules" :key="module">{{ $t(moduleLabels[module]) }}</span><span v-if="!project.enabledModules.length">{{ $t("通用项目模块") }}</span></dd></div>
        </dl>
      </div>
    </section></aside>

  </div>
</template>
<style scoped>
/* 业务表面随主题变化，媒体和业务自定义颜色保持原有语义。 */
/* 每个内容区对应设计稿的独立面板，介绍与业务字段直接展开，便于对照和扫描。 */
.project-overview-main{display:grid;gap:20px;min-width:0}.project-overview-properties{min-width:0}
.project-overview-stack{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(300px,1fr);align-items:start;gap:20px;min-width:0}.project-risk-panel{padding:20px;border:1px solid var(--rs-border);border-radius:10px;background:var(--rs-surface)}.project-progress-panel,.project-basic-panel{min-width:0;border:1px solid var(--rs-border);border-radius:10px;background:var(--rs-surface);overflow:hidden}.project-progress-panel :deep(.project-report){border:0;border-radius:0;margin-bottom:0}.project-progress-panel :deep(.project-section-heading){margin:0}.project-overview-heading{display:flex;align-items:center;padding:18px 22px;border-bottom:1px solid var(--rs-border)}.project-overview-heading h2{display:flex;align-items:center;gap:9px;margin:0;font-size:15px}.project-overview-heading h2 svg{color:var(--rs-primary)}.project-basic-body{padding:24px}.project-introduction{margin:0 0 24px;color:var(--rs-text-secondary);font-size:var(--rs-font-size-body);line-height:1.8;white-space:pre-wrap;overflow-wrap:anywhere}.project-definition-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:22px 32px;margin:0}.project-definition-grid>div{min-width:0}.project-definition-grid dt{color:var(--rs-text-secondary);font-size:var(--rs-font-size-body);margin-bottom:6px}.project-definition-grid dd{color:var(--rs-text);font-size:var(--rs-font-size-body);margin:0;line-height:1.7;overflow-wrap:anywhere}.definition-full{grid-column:1/-1}.project-module-tags{display:flex;flex-wrap:wrap;gap:7px}.project-module-tags>span{padding:3px 8px;border:1px solid var(--rs-border);border-radius:4px;background:var(--rs-surface-subtle);font-size:var(--rs-font-size-body)}
@media(max-width:1100px){.project-overview-stack{grid-template-columns:1fr}.project-overview-properties{grid-row:1}}
@media(max-width:700px){.project-overview-stack{gap:16px}.project-overview-heading{padding:16px}.project-basic-body{padding:18px 16px}.project-definition-grid{gap:18px 20px}.project-introduction{margin-bottom:20px}}
@media(max-width:380px){.project-definition-grid{grid-template-columns:1fr}.definition-full{grid-column:auto}}
.project-start{padding:20px}.project-start h2{margin-top:0;font-size:16px}.project-start dl{display:grid;grid-template-columns:auto 1fr;gap:10px}.project-start dd{margin:0}.project-start p{font-size:var(--rs-font-size-body);color:var(--rs-text-secondary)}.project-start a{display:inline-flex;margin:4px 8px 4px 0}
</style>
