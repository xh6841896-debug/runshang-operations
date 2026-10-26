<script setup lang="ts">
/** 业务中心使用统一表格；批量完成沿用逐项修订号及后端授权，失败不伪装为全部成功。 */
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { useAuthStore } from "../../stores/auth";
import { apiRequest, ApiError } from "../../api/http";
import { workflowDate, workflowLocation, type WorkflowKind, type WorkflowRecord } from "../../api/workflow";
import { useTablePreferences, type TableColumn } from "../../composables/useTablePreferences";
import { downloadTableCsv } from "../../utils/tableExport";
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
const confirming = ref(false); const working = ref(false);
const outcomes = ref<{ id: string; name: string; error?: string }[]>([]);
const chosen = computed(() => props.items.filter(row => selected.value.includes(row.id)));
const completable = computed(() => chosen.value.filter(row => row.canExecute && row.revision !== undefined && !["COMPLETED", "CANCELLED"].includes(row.status)));
const allSelected = computed(() => props.items.length > 0 && chosen.value.length === props.items.length);
const locked = computed(() => props.busy || working.value || opening.value);
let alive = true;
onBeforeUnmount(() => { alive = false; });
watch(() => [props.items, auth.user?.id], () => { selected.value = []; confirming.value = false; });
function toggleAll(checked: boolean) { selected.value = checked ? props.items.map(row => row.id) : []; confirming.value = false; }
function location(row: WorkflowRecord, tab = "agenda") { return workflowLocation(props.kind, row, tab, route.fullPath); }
function text(row: WorkflowRecord, column: string): string {
  return column === "name" ? row.name : column === "project" ? row.projectName : column === "date" ? workflowDate(props.kind === "activities" ? row.startsAt : row.dueDate) : column === "owner" ? (props.kind === "activities" ? row.region : row.ownerName) || "—" : column === "status" ? labels[row.status] || row.status : `${row.progress || 0}%`;
}
function exportRows() {
  const rows = chosen.value.length ? chosen.value : props.items;
  const filters = [route.query.search ? `关键词：${route.query.search}` : "", route.query.status ? `状态：${labels[String(route.query.status)] || '待处理'}` : "", route.query.period ? `时间：${({ TODAY: '今天', UPCOMING: '近期', OVERDUE: '已逾期' } as Record<string,string>)[String(route.query.period)] || '指定时间'}` : "", route.query.mine === 'true' ? '仅本人相关' : ''].filter(Boolean).join('；') || '无额外筛选';
  downloadTableCsv({ activities: "活动清单", tasks: "任务清单", materials: "材料清单" }[props.kind], preferences.visible.value.map(column => column.label), rows.map(row => preferences.visible.value.map(column => text(row, column.id))), { filters, range: `${chosen.value.length ? '所选' : '本页'} ${rows.length} 条已授权记录，仅含当前显示列` });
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
    <p v-if="openError" class="identity-error" role="alert">{{ openError }}</p>
    <header class="business-table-tools">
      <div class="business-selection"><input type="checkbox" aria-label="选择本页全部记录" :checked="allSelected" :indeterminate="chosen.length > 0 && !allSelected" :disabled="locked || !items.length" @change="toggleAll(($event.target as HTMLInputElement).checked)" /><span>{{ chosen.length ? `已选 ${chosen.length} 项` : `本页 ${items.length} 条` }}</span><button v-if="chosen.length" type="button" class="identity-link" :disabled="locked" @click="selected = []; confirming = false">清空</button></div>
      <div class="business-table-options"><button v-if="kind === 'tasks' && completable.length" type="button" class="secondary-action" :disabled="locked" @click="confirming = true">标记完成 {{ completable.length }} 项</button><button type="button" class="secondary-action" :disabled="locked || !items.length" @click="exportRows">{{ chosen.length ? '导出所选' : '导出本页' }}</button><TableDisplayMenu :preferences="preferences" :disabled="locked" /></div>
    </header>
    <section v-if="confirming" class="business-batch-confirm" aria-label="批量完成确认"><p>将 {{ completable.length }} 项任务标记为完成。</p><button type="button" class="primary-action" @click="complete">确认完成</button><button type="button" class="secondary-action" @click="confirming = false">取消</button></section>
    <p v-if="working" class="business-batch-progress" role="status">正在处理 {{ outcomes.length }} / {{ completable.length }} 项…</p>
    <section v-if="outcomes.length && !working" class="business-batch-outcomes" role="status"><p>已完成 {{ outcomes.filter(item => !item.error).length }} 项<span v-if="outcomes.some(item => item.error)">，{{ outcomes.filter(item => item.error).length }} 项未完成</span><button type="button" class="identity-link" @click="outcomes = []">收起结果</button></p><ul v-if="outcomes.some(item => item.error)"><li v-for="item in outcomes.filter(item => item.error)" :key="item.id">{{ item.name }}：{{ item.error }}</li></ul></section>
    <div class="business-table-scroll"><table class="business-table"><caption class="workflow-visually-hidden">{{ { activities: '活动列表', tasks: '任务列表', materials: '材料列表' }[kind] }}</caption>
      <thead><tr><th scope="col" class="business-check-cell"><span class="workflow-visually-hidden">选择</span></th><th v-for="column in preferences.visible.value" :key="column.id" scope="col">{{ column.label }}</th><th scope="col" class="business-action-cell">操作</th></tr></thead>
      <tbody><tr v-for="row in items" :key="row.id" :class="{ 'is-selected': selected.includes(row.id) }">
        <td class="business-check-cell"><input v-model="selected" type="checkbox" :value="row.id" :aria-label="`选择${row.name}`" :disabled="locked" @change="confirming = false" /></td>
        <td v-for="column in preferences.visible.value" :key="column.id" :data-label="column.label" :class="`business-column-${column.id}`">
          <RouterLink v-if="column.id === 'name'" class="business-record-name" :to="location(row)">{{ row.name }}</RouterLink>
          <span v-else-if="column.id === 'status'" class="business-status" :data-status="row.status">{{ text(row, column.id) }}</span>
          <span v-else>{{ text(row, column.id) }}</span>
        </td>
        <td class="business-action-cell"><div class="business-row-actions">
          <template v-if="kind === 'activities'"><RouterLink :to="location(row)">议程</RouterLink><RouterLink v-if="row.enabledModules?.includes('roster')" :to="location(row, 'roster')">名单</RouterLink><RouterLink v-if="row.enabledModules?.includes('attendance')" :to="location(row, 'attendance')">签到</RouterLink></template>
          <button v-else-if="kind === 'tasks' && row.canExecute && !['COMPLETED', 'CANCELLED'].includes(row.status)" type="button" class="identity-link" :disabled="locked" @click="openRecord(row, 'tasks')">更新进度</button>
          <button v-else-if="kind === 'materials'" type="button" class="identity-link" :disabled="locked" @click="openRecord(row, 'materials')">{{ row.canUpload ? '补充材料' : '查看文件' }}</button>
          <RouterLink v-else :to="location(row)">查看详情</RouterLink>
        </div></td>
      </tr></tbody>
    </table></div>
    <WorkProgressDialog v-if="editing" :project-id="editing.projectId" :work="editing" :can-manage="editing.canManage" @close="editing = undefined" @saved="updated" />
    <MaterialFilesDialog v-if="files" :project-id="files.projectId" :item="files" :can-edit="files.canManage && ['DRAFT', 'ACTIVE'].includes(files.projectStatus)" @close="updated" />
  </div>
</template>
