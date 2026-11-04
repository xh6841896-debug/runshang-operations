<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import type { Project } from "../../api/projects";
import { projectDateTime, projectIcon } from "../../api/project-presentation";
import AppIcon from "../AppIcon.vue";
import OwnerBadge from "./OwnerBadge.vue";
import ProjectProgress from "./ProjectProgress.vue";
import ProjectStatusBadge from "./ProjectStatusBadge.vue";
/** 工作台和项目库复用完整可访问的记录行，所有数据来自父级已授权分页，不在前端虚构汇总。 */
defineProps<{ projects: Project[] }>();
</script>
<template>
  <ul class="project-collection" :aria-label="$t('项目列表')">
    <li v-for="project in projects" :key="project.id"><RouterLink class="project-collection-row" :to="'/projects/'+project.id">
      <span class="collection-project-icon"><AppIcon :name="projectIcon(project)" :size="18" /></span>
      <span class="collection-project-copy"><strong>{{ project.name }}</strong><span>{{ project.code }}<i>·</i>{{ project.snapshot.typeName }}<template v-if="project.region"><i>·</i>{{ project.region }}</template></span></span>
      <span class="collection-project-state"><ProjectStatusBadge :status="project.status" /><ProjectProgress :value="project.progress" /></span>
      <span class="collection-project-owner"><OwnerBadge :name="project.managerName" /><small>{{ project.endDate ? projectDateTime(project.endDate)+$t(" 截止") : $t("未设截止日期") }}</small></span>
      <AppIcon name="chevron" class="collection-project-arrow" :size="16" />
    </RouterLink></li>
  </ul>
</template>
<style scoped>
/* 业务表面随主题变化，媒体和业务自定义颜色保持原有语义。 */
/* 名称与业务元信息归为一组；窄屏在同一记录内换行，无需横向拖动七列表格。 */
.project-collection{list-style:none;padding:0;margin:0}.project-collection li{border-bottom:1px solid var(--rs-border)}.project-collection li:last-child{border-bottom:0}.project-collection-row{display:grid;grid-template-columns:32px minmax(0,1fr) 150px 160px 16px;align-items:center;gap:16px;padding:20px 12px;border-radius:5px;color:var(--rs-text)}.project-collection-row:hover{background:var(--rs-surface-subtle)}.collection-project-icon{display:grid;place-items:center;width:32px;height:32px;border:1px solid var(--rs-border);border-radius:6px;color:var(--rs-text-secondary);background:var(--rs-surface)}.collection-project-copy{min-width:0;display:grid;gap:5px}.collection-project-copy strong{font-size:14px;font-weight:550;overflow-wrap:anywhere}.collection-project-copy>span{font-size:var(--rs-font-size-body);color:var(--rs-text-secondary);overflow-wrap:anywhere}.collection-project-copy i{font-style:normal;margin:0 7px}.collection-project-state{display:grid;gap:10px;justify-items:start}.collection-project-state :deep(.project-progress){min-width:110px;max-width:145px}.collection-project-owner{display:grid;gap:7px}.collection-project-owner small{font-size:var(--rs-font-size-body);color:var(--rs-text-secondary)}.collection-project-arrow{color:var(--rs-text-faint)}@media(max-width:1100px){.project-collection-row{grid-template-columns:32px minmax(0,1fr) 120px 16px}.collection-project-owner{display:none}}@media(max-width:600px){.project-collection-row{grid-template-columns:24px minmax(0,1fr) 16px;padding:16px 0;gap:12px}.collection-project-icon{width:24px;height:24px;border:0;background:transparent}.collection-project-state{grid-column:2;grid-row:2;display:flex;align-items:center;gap:14px}.collection-project-arrow{grid-column:3;grid-row:1}.collection-project-copy strong{font-size:var(--rs-font-size-body)}.collection-project-copy>span{font-size:var(--rs-font-size-body)}}
</style>
