<script setup lang="ts">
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
</script>
<template>
  <div class="project-overview-stack">
    <section class="project-progress-panel">
      <ProjectReportPanel :key="project.id" :project-id="project.id" />
      <ProjectStagesTimeline :project-id="project.id" :execution-initialized="project.executionInitialized" />
    </section>
    <section class="project-basic-panel" aria-labelledby="project-basic-title">
      <header class="project-overview-heading"><h2 id="project-basic-title"><AppIcon name="file" :size="17" />基本信息</h2></header>
      <div class="project-basic-body">
        <p class="project-introduction">{{ project.objective || '暂无项目介绍' }}</p>
        <dl class="project-definition-grid">
          <div><dt>项目类型</dt><dd>{{ project.snapshot.typeName }}</dd></div>
          <div><dt>负责人</dt><dd><OwnerBadge :name="project.managerName" /></dd></div>
          <div><dt>负责部门</dt><dd>{{ project.departmentName || '未填写' }}</dd></div>
          <div><dt>所属区域</dt><dd>{{ project.region || '未填写' }}</dd></div>
          <div><dt>委托或服务单位</dt><dd>{{ project.serviceUnit || '未填写' }}</dd></div>
          <div><dt>服务对象</dt><dd>{{ project.targetAudience || '未填写' }}</dd></div>
          <div class="definition-full"><dt>项目周期</dt><dd>{{ projectDateTime(project.startDate) }} 至 {{ projectDateTime(project.endDate) }}</dd></div>
          <div v-if="project.snapshot.templateId"><dt>历史模板</dt><dd>{{ project.snapshot.templateName }} · V{{ project.snapshot.version }}</dd></div>
          <div><dt>默认确认角色</dt><dd>{{ confirmationLabels[project.snapshot.definition.confirmationRole] }}</dd></div>
          <div><dt>指定立项确认人</dt><dd>{{ project.confirmerName || '尚未指定' }}</dd></div>
          <div v-if="project.confirmedAt"><dt>立项确认时间</dt><dd>{{ new Date(project.confirmedAt).toLocaleString('zh-CN') }}</dd></div>
          <div class="definition-full"><dt>已启用模块</dt><dd class="project-module-tags"><span v-for="module in project.enabledModules" :key="module">{{ moduleLabels[module] }}</span><span v-if="!project.enabledModules.length">通用项目模块</span></dd></div>
        </dl>
      </div>
    </section>
    <WorkspaceTodosPanel :key="project.id" :project-id="project.id" />
    <section v-if="project.executionInitialized" class="project-risk-panel"><ProjectRiskPanel :key="project.id" :project-id="project.id" /></section>
  </div>
</template>
<style scoped>
/* 每个内容区对应设计稿的独立面板，介绍与业务字段直接展开，便于对照和扫描。 */
.project-overview-stack{display:grid;gap:20px;min-width:0}.project-risk-panel{padding:20px;border:1px solid var(--rs-border);border-radius:10px;background:white}.project-progress-panel,.project-basic-panel{min-width:0;border:1px solid var(--rs-border);border-radius:10px;background:white;overflow:hidden}.project-progress-panel :deep(.project-report){border:0;border-radius:0;margin-bottom:0}.project-progress-panel :deep(.project-section-heading){margin:0}.project-overview-heading{display:flex;align-items:center;padding:18px 22px;border-bottom:1px solid var(--rs-border)}.project-overview-heading h2{display:flex;align-items:center;gap:9px;margin:0;font-size:15px}.project-overview-heading h2 svg{color:var(--rs-primary)}.project-basic-body{padding:24px}.project-introduction{margin:0 0 24px;color:var(--rs-text-secondary);font-size:13px;line-height:1.8;white-space:pre-wrap;overflow-wrap:anywhere}.project-definition-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:22px 32px;margin:0}.project-definition-grid>div{min-width:0}.project-definition-grid dt{color:var(--rs-text-secondary);font-size:11px;margin-bottom:6px}.project-definition-grid dd{color:var(--rs-text);font-size:13px;margin:0;line-height:1.7;overflow-wrap:anywhere}.definition-full{grid-column:1/-1}.project-module-tags{display:flex;flex-wrap:wrap;gap:7px}.project-module-tags>span{padding:3px 8px;border:1px solid var(--rs-border);border-radius:4px;background:var(--rs-surface-subtle);font-size:11px}
@media(max-width:700px){.project-overview-stack{gap:16px}.project-overview-heading{padding:16px}.project-basic-body{padding:18px 16px}.project-definition-grid{gap:18px 20px}.project-introduction{margin-bottom:20px}}
@media(max-width:380px){.project-definition-grid{grid-template-columns:1fr}.definition-full{grid-column:auto}}
</style>
