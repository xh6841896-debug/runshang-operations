<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { translateUi } from "../../locales";
// 语言只作用于日期和操作提示，不改变业务状态值、记录正文或提交数据。

import ArtBusinessTable from "../art/ArtBusinessTable.vue";
import { downloadTableExcel } from "../../utils/tableExcel";
import { ElMessage } from "element-plus";
/** 业务中心使用统一表格；批量完成沿用逐项修订号及后端授权，失败不伪装为全部成功。 */
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { useAuthStore } from "../../stores/auth";
import { apiRequest, ApiError } from "../../api/http";
import { workflowDate, workflowLocation, type WorkflowKind, type WorkflowRecord } from "../../api/workflow";
import { useTablePreferences, type TableColumn } from "../../composables/useTablePreferences";
import { useWorkflowDialogs } from "../../composables/useWorkflowDialogs";
import TableDisplayMenu from "./TableDisplayMenu.vue";
import WorkProgressDialog from "../projects/WorkProgressDialog.vue";
import MaterialFilesDialog from "../projects/MaterialFilesDialog.vue";
const props = defineProps<{ kind: WorkflowKind; items: WorkflowRecord[]; busy?: boolean }>();
const emit = defineEmits<{ updated: []; working: [busy: boolean] }>();
const route = useRoute(); const auth = useAuthStore();
const labels: Record<string, string> = { PLANNED: "待开展", COMPLETED: "已完成", CANCELLED: "已取消", NOT_STARTED: "未开始", IN_PROGRESS: "进行中", BLOCKED: "受阻", MISSING: "待补材料", UPLOADED: "已上传", PENDING: "待确认", EXEMPT: "已豁免" };
const columns = computed<TableColumn[]>(() => [
  { id: "name", label: props.kind === "activities" ? "活动名称" : props.kind === "tasks" ? "任务名称" : "材料名称", required: true },
  { id: "project", label: "所属项目" },
  { id: "date", label: props.kind === "activities" ? "活动时间" : "截止日期" },
  { id: "owner", label: props.kind === "activities" ? "地区" : "负责人" },
  { id: "status", label: "状态" },
  ...(props.kind === "tasks" ? [{ id: "progress", label: "进度" }] : []),
]);
const preferences = useTablePreferences(`workflow-${props.kind}`, columns);
const selected = ref<string[]>([]);
const { editing, files, opening, openError, openRecord } = useWorkflowDialogs();
const confirming = ref(false); const working = ref(false); const exporting = ref(false);
const outcomes = ref<{ id: string; name: string; error?: string }[]>([]);
const chosen = computed(() => props.items.filter(row => selected.value.includes(row.id)));
const completable = computed(() => chosen.value.filter(row => row.canExecute && row.revision !== undefined && !["COMPLETED", "CANCELLED"].includes(row.status)));
const locked = computed(() => props.busy || working.value || opening.value);
let alive = true;
onBeforeUnmount(() => { alive = false; });
watch(() => [props.items, auth.user?.id], () => { selected.value = []; confirming.value = false; });
function location(row: WorkflowRecord, tab = "agenda") { return workflowLocation(props.kind, row, tab, route.fullPath); }
function text(row: WorkflowRecord, column: string): string {
  return column === "name" ? row.name : column === "project" ? row.projectName : column === "date" ? workflowDate(props.kind === "activities" ? row.startsAt : row.dueDate) : column === "owner" ? (props.kind === "activities" ? row.region : row.ownerName) || "—" : column === "status" ? translateUi(labels[row.status] || row.status) : `${row.progress || 0}%`;
}
async function exportRows() {
  // Excel 生成期间只禁用导出按钮，避免重复下载，同时不锁住原有业务操作。
  if (exporting.value) return;
  exporting.value = true;
  const rows = chosen.value.length ? chosen.value : props.items;
  const filters = [route.query.search ? `关键词：${route.query.search}` : "", route.query.status ? `状态：${labels[String(route.query.status)] || '待处理'}` : "", route.query.period ? `时间：${({ TODAY: '今天', UPCOMING: '近期', OVERDUE: '已逾期' } as Record<string,string>)[String(route.query.period)] || '指定时间'}` : "", route.query.mine === 'true' ? '仅本人相关' : ''].filter(Boolean).join('；') || '无额外筛选';
  try { await downloadTableExcel({ activities: "活动清单", tasks: "任务清单", materials: "材料清单" }[props.kind], preferences.visible.value.map(column => column.label), rows.map(row => preferences.visible.value.map(column => text(row, column.id))), { filters, range: `${chosen.value.length ? '所选' : '本页'} ${rows.length} 条已授权记录，仅含当前显示列` }); } catch { ElMessage.error(translateUi("Excel 导出未完成，请重试。")); } finally { exporting.value = false; }
}
async function complete() {
  if (!confirming.value || locked.value || !completable.value.length) return;
  const actor = auth.user?.id; const targets = [...completable.value];
  working.value = true; emit("working", true); confirming.value = false; outcomes.value = [];
  try {
    for (const row of targets) {
      // 离开页面或切换账号时停止发起后续写请求；已提交的单项由服务器完整处理并审计。
      if (!alive || !actor || auth.user?.id !== actor) break;
      try {
        await apiRequest(`/projects/${row.projectId}/work/${row.id}/progress`, { method: "POST", body: JSON.stringify({ revision: row.revision, status: "COMPLETED", progress: 100, result: row.result || "", reason: "" }) });
        outcomes.value.push({ id: row.id, name: row.name });
      } catch (failure) {
        outcomes.value.push({ id: row.id, name: row.name, error: failure instanceof ApiError ? failure.message : "处理失败，请刷新后重试。" });
        if (failure instanceof ApiError && failure.status === 401) break;
      }
    }
  } finally { working.value = false; emit("working", false); if (alive) emit("updated"); }
}
function updated() { editing.value = undefined; files.value = undefined; emit("updated"); }
</script>
<template>
  <div class="business-data-view" :data-table-density="preferences.value.density">
    <p v-if="openError" class="identity-error" role="alert">{{ $t(openError) }}</p>
    <header class="business-table-tools">
      <div class="business-selection"><span>{{ chosen.length ? $t("已选 {0} 项",[chosen.length]) : $t("本页 {0} 条",[items.length]) }}</span><button v-if="chosen.length" type="button" class="identity-link" :disabled="locked" @click="selected = []; confirming = false">{{ $t("清空") }}</button></div>
      <div class="business-table-options"><button v-if="kind === 'tasks' && completable.length" type="button" class="secondary-action" :disabled="locked" @click="confirming = true">{{ $t("标记完成 ") }}{{ completable.length }}{{ $t(" 项") }}</button><button type="button" class="secondary-action" :disabled="locked || exporting || !items.length" :aria-busy="exporting" @click="exportRows">{{ exporting ? $t("正在生成 Excel…") : chosen.length ? $t("导出所选") : $t("导出本页") }}</button><TableDisplayMenu :preferences="preferences" :disabled="locked" /></div>
    </header>
    <section v-if="confirming" class="business-batch-confirm" :aria-label="$t('批量完成确认')"><p>{{ $t("将 ") }}{{ completable.length }}{{ $t(" 项任务标记为完成。") }}</p><button type="button" class="primary-action" @click="complete">{{ $t("确认完成") }}</button><button type="button" class="secondary-action" @click="confirming = false">{{ $t("取消") }}</button></section>
    <p v-if="working" class="business-batch-progress" role="status">{{ $t("正在处理 ") }}{{ outcomes.length }} / {{ completable.length }}{{ $t(" 项…") }}</p>
    <section v-if="outcomes.length && !working" class="business-batch-outcomes" role="status"><p>{{ $t("已完成 ") }}{{ outcomes.filter(item => !item.error).length }}{{ $t(" 项") }}<span v-if="outcomes.some(item => item.error)">，{{ outcomes.filter(item => item.error).length }}{{ $t(" 项未完成") }}</span><button type="button" class="identity-link" @click="outcomes = []">{{ $t("收起结果") }}</button></p><ul v-if="outcomes.some(item => item.error)"><li v-for="item in outcomes.filter(item => item.error)" :key="item.id">{{ item.name }}：{{ $t(item.error) }}</li></ul></section>
    <!-- 活动、任务与材料直接复用 Art 基础表格，原批量写入和模块权限保持在当前业务组件。 -->
    <ArtBusinessTable :rows="items" :columns="preferences.visible.value.map(column=>({...column,minWidth:column.id==='name'||column.id==='project'?240:150,fixed:column.id==='name',sortable:column.id==='name'||column.id==='status'}))" :label="{activities:$t('活动列表'),tasks:$t('任务列表'),materials:$t('材料列表')}[kind]" :density="preferences.value.density" :stripe="preferences.value.stripe" :border="preferences.value.border" selection :selected="selected" :disabled="locked" @selection="selected=$event;confirming=false">
     <template #default="{row,column}"><RouterLink v-if="column.id==='name'" class="business-record-name" :to="location(row)">{{row.name}}</RouterLink><span v-else-if="column.id==='status'" class="business-status" :data-status="row.status">{{text(row,column.id)}}</span><span v-else>{{text(row,column.id)}}</span></template>
     <template #actions="{row}"><div class="business-row-actions">
          <template v-if="kind === 'activities'"><RouterLink :to="location(row)">{{ $t("议程") }}</RouterLink><RouterLink v-if="row.enabledModules?.includes('roster')" :to="location(row, 'roster')">{{ $t("名单") }}</RouterLink><RouterLink v-if="row.enabledModules?.includes('attendance')" :to="location(row, 'attendance')">{{ $t("签到") }}</RouterLink></template>
          <button v-else-if="kind === 'tasks' && row.canExecute && !['COMPLETED', 'CANCELLED'].includes(row.status)" type="button" class="identity-link" :disabled="locked" @click="openRecord(row, 'tasks')">{{ $t("更新进度") }}</button>
          <button v-else-if="kind === 'materials'" type="button" class="identity-link" :disabled="locked" @click="openRecord(row, 'materials')">{{ row.canUpload ? $t("补充材料") : $t("查看文件") }}</button>
          <RouterLink v-else :to="location(row)">{{ $t("查看详情") }}</RouterLink>
        </div></template>
    </ArtBusinessTable>
    <WorkProgressDialog v-if="editing" :project-id="editing.projectId" :work="editing" :can-manage="editing.canManage" @close="editing = undefined" @saved="updated" />
    <MaterialFilesDialog v-if="files" :project-id="files.projectId" :item="files" :can-edit="files.canManage && ['DRAFT', 'ACTIVE'].includes(files.projectStatus)" @close="updated" />
  </div>
</template>
