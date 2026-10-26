<script setup lang="ts">
/** 项目列表使用相同列设置与导出规则，详情链接保留原列表的搜索、类型和页码。 */
import { useRoute } from "vue-router";
import { useTablePreferences } from "../../composables/useTablePreferences";
import { downloadTableCsv } from "../../utils/tableExport";
import TableDisplayMenu from "../workspace/TableDisplayMenu.vue";
import ProjectStatusBadge from "./ProjectStatusBadge.vue";
import ProjectProgress from "./ProjectProgress.vue";
const props = defineProps<{ projects: any[] }>();
const emit = defineEmits<{ open: [event: MouseEvent, id: string] }>();
const route = useRoute();
const preferences = useTablePreferences("projects", [
  { id: "name", label: "项目名称", required: true }, { id: "status", label: "状态" }, { id: "region", label: "所属区域" },
  { id: "owner", label: "负责人" }, { id: "progress", label: "完成进度" }, { id: "date", label: "截止日期" }, { id: "type", label: "项目类型" },
]);
const statuses: Record<string, string> = { DRAFT: "草稿", PENDING_CONFIRMATION: "待立项确认", ACTIVE: "执行中", PENDING_CLOSE: "待结项确认", CLOSED: "已结项", CANCELLED: "已取消" };
function text(row: any, column: string) {
  return String(column === "name" ? row.name : column === "status" ? statuses[row.status] || row.status : column === "region" ? row.region || "—" : column === "owner" ? row.managerName || "未分配" : column === "progress" ? typeof row.progress === "number" ? `${Math.max(0, Math.min(100, row.progress))}%` : "暂无任务" : column === "date" ? row.endDate?.slice(0, 10) || "未设日期" : row.snapshot?.typeName || row.typeName || "—");
}
function exportRows() {
  const filters = [route.query.search ? `关键词：${route.query.search}` : "", route.query.type ? `项目类型：${props.projects[0]?.snapshot?.typeName || '指定类型'}` : ""].filter(Boolean).join('；') || '无额外筛选';
  downloadTableCsv("项目清单", preferences.visible.value.map(column => column.label), props.projects.map(row => preferences.visible.value.map(column => text(row, column.id))), { filters, range: `本页 ${props.projects.length} 个已授权项目，仅含当前显示列` });
}
</script>
<template>
  <div class="business-data-view" :data-table-density="preferences.value.density">
    <header class="business-table-tools"><span class="business-page-count">本页 {{ projects.length }} 个项目</span><div class="business-table-options"><button type="button" class="secondary-action" @click="exportRows">导出本页</button><TableDisplayMenu :preferences="preferences" /></div></header>
    <div class="business-table-scroll"><table class="business-table business-project-table"><caption class="workflow-visually-hidden">项目管理列表</caption>
      <thead><tr><th v-for="column in preferences.visible.value" :key="column.id" scope="col">{{ column.label }}</th></tr></thead>
      <tbody><tr v-for="row in projects" :key="row.id" @click="emit('open', $event, row.id)"><td v-for="column in preferences.visible.value" :key="column.id" :data-label="column.label" :class="`business-column-${column.id}`">
        <template v-if="column.id === 'name'"><RouterLink class="business-record-name" :to="{ path: `/projects/${row.id}`, query: { returnTo: route.fullPath } }">{{ row.name }}</RouterLink><small class="business-record-code">{{ row.code }}</small></template>
        <ProjectStatusBadge v-else-if="column.id === 'status'" :status="row.status" />
        <ProjectProgress v-else-if="column.id === 'progress'" :value="row.progress" />
        <span v-else>{{ text(row, column.id) }}</span>
      </td></tr></tbody>
    </table></div>
  </div>
</template>
