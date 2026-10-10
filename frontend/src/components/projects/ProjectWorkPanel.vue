<script setup lang="ts">
import { useTransientMessage } from "../../composables/useTransientMessage";
import AppIcon from "../AppIcon.vue";
import "../../styles/project-module.css";
import OwnerBadge from "./OwnerBadge.vue";
import ProjectProgress from "./ProjectProgress.vue";
import { computed, ref, watch } from "vue";
import { ApiError } from "../../api/http";
import type { PageResult, ProjectDetail } from "../../api/projects";
import { executionApi, kindLabels, priorityLabels, stateLabels, type WorkKind, type WorkRecord } from "../../api/execution";
import PageState from "../PageState.vue";
import WorkEditorDialog from "./WorkEditorDialog.vue";
import WorkProgressDialog from "./WorkProgressDialog.vue";
import WorkLogDialog from "./WorkLogDialog.vue";

/** 各类执行列表复用统一计划交互，详情和操作权限均以本次服务端返回为准。 */
const props = defineProps<{ project: ProjectDetail; kind: WorkKind }>();
const data = ref<PageResult<WorkRecord>>(), busy = ref(false), error = ref(""), page = ref(0), notice = useTransientMessage();
const selected = ref<WorkRecord>(), source = ref<WorkRecord>(), dialog = ref<"edit" | "progress" | "logs">(), editorKind = ref<WorkKind>(props.kind);
const completing = ref("");
const managing = computed(() => props.project.canManage && props.project.status === "ACTIVE");
let request = 0;
async function load() {
  const current = ++request; busy.value = true; error.value = ""; data.value = undefined;
  try { const response = await executionApi.work(props.project.id, props.kind, page.value); if (request === current) data.value = response; }
  catch (cause) { if (request === current) error.value = cause instanceof ApiError ? cause.message : "执行记录读取失败。"; }
  finally { if (request === current) busy.value = false; }
}
function open(mode: "edit" | "progress" | "logs", row?: WorkRecord) { selected.value = row; source.value = undefined; editorKind.value = props.kind; dialog.value = mode; }
function followup(row: WorkRecord) { selected.value = undefined; source.value = row; editorKind.value = "TASK"; dialog.value = "edit"; }
async function saved() { dialog.value = undefined; notice.value = source.value ? "后续任务已生成。" : "执行记录已保存。"; await load(); }
/** 普通任务可直接完成；使用服务端修订号与本人执行权限，不增加重复结果或确认步骤。 */
async function complete(row: WorkRecord) {
  if (completing.value) return; completing.value = row.id; error.value = "";
  try { await executionApi.progress(props.project.id,row.id,{revision:row.revision,status:"COMPLETED",progress:100,result:row.result,reason:""}); notice.value = "任务已完成。"; await load(); }
  catch (cause) { error.value = cause instanceof ApiError ? cause.message : "任务更新失败，请刷新后重试。"; }
  finally { completing.value = ""; }
}
function turn(value: number) { page.value = value; void load(); }
watch(() => [props.project.id, props.kind, props.project.status], () => { page.value = 0; dialog.value = undefined; void load(); }, { immediate: true });
</script>

<template>
  <section class="execution-section project-module" :aria-busy="busy">
    <header class="project-module-heading"><h2 class="project-module-title"><AppIcon :name="kind === 'TASK' ? 'check-square' : kind === 'ISSUE' ? 'alert' : kind === 'EXECUTION' ? 'list' : 'flag'" :size="20" />{{ kindLabels[kind] }}</h2><div class="identity-actions"><button v-if="managing" class="primary-action" @click="open('edit')">新增{{ kindLabels[kind] }}</button></div></header>
    <p v-if="notice" role="status" class="identity-notice">{{ notice }}</p>
    <PageState v-if="busy" kind="loading" title="正在读取执行记录" />
    <PageState v-else-if="error" kind="error" title="执行记录加载失败" :description="error"><button class="secondary-action" @click="load">重试</button></PageState>
    <PageState v-else-if="data && !data.items.length" kind="empty" :title="`暂无${kindLabels[kind]}记录`" />
    <template v-else-if="data">
      <div class="identity-table-scroll"><table class="identity-table"><thead><tr><th>名称 / 说明</th><th>负责人 / 期限</th><th>状态 / 进度</th><th>操作</th></tr></thead><tbody><tr v-for="row in data.items" :key="row.id">
        <td><strong>{{ row.name }}</strong><small v-if="row.description">{{ row.description }}</small><small v-if="row.executionType">类型：{{ row.executionType }}</small><small v-if="row.location">地点：{{ row.location }}</small><small v-if="row.participants">参与情况：{{ row.participants }}</small><small v-if="row.stageName">阶段：{{ row.stageName }}</small><RouterLink v-if="row.serviceId" class="identity-link" :to="{ path: `/projects/${project.id}`, query: { tab: 'enterpriseService', service: row.serviceId } }">查看来源企业服务</RouterLink><small v-if="row.executionName">来源事项：{{ row.executionName }}</small><small v-if="row.activityName">关联活动：{{ row.activityName }}</small><small v-if="row.enterpriseName">关联企业：{{ row.enterpriseName }}</small><small v-if="row.materialName">关联材料：{{ row.materialName }}</small><details v-if="row.result"><summary>查看执行结果</summary><p class="execution-text">{{ row.result }}</p></details></td>
        <td><OwnerBadge :name="row.ownerName" /><small v-if="row.collaboratorNames">协作：{{ row.collaboratorNames }}</small><small>{{ row.startDate || '未设开始日' }} → {{ row.dueDate || '未设截止日' }}</small><small>{{ priorityLabels[row.priority] }}优先级</small></td>
        <td><span class="module-status" :data-state="row.status">{{ stateLabels[row.status] }}</span><ProjectProgress :value="row.progress" :label="kindLabels[kind] + '进度'" /><small v-if="row.overdue" class="execution-risk">已逾期</small><small v-else-if="row.dueSoon" class="execution-risk">3天内到期</small></td>
        <td><div class="identity-row-actions"><button v-if="managing" class="identity-link" @click="open('edit', row)">编辑计划</button><button v-if="row.canExecute && (!['COMPLETED','CANCELLED'].includes(row.status) || managing)" class="identity-link" @click="open('progress', row)">{{ ['COMPLETED','CANCELLED'].includes(row.status) ? '重新开启' : '更新进度' }}</button><button v-if="kind === 'TASK' && row.canExecute && !['COMPLETED','CANCELLED'].includes(row.status)" class="identity-link" :disabled="!!completing" @click="complete(row)">{{ completing === row.id ? '保存中…' : '标记完成' }}</button><button class="identity-link" @click="open('logs', row)">过程日志</button><button v-if="managing && kind === 'EXECUTION'" class="identity-link" @click="followup(row)">生成后续任务</button></div></td>
      </tr></tbody></table></div>
      <div class="identity-actions execution-pagination"><button class="secondary-action" :disabled="page === 0" @click="turn(page - 1)">上一页</button><span>第 {{ page + 1 }} 页 / 共 {{ data.total }} 条</span><button class="secondary-action" :disabled="(page + 1) * 25 >= data.total" @click="turn(page + 1)">下一页</button></div>
    </template>
    <WorkEditorDialog v-if="dialog === 'edit'" :project="project" :kind="editorKind" :work="selected" :source-execution="source" @close="dialog = undefined" @saved="saved" />
    <WorkProgressDialog v-if="dialog === 'progress' && selected" :project-id="project.id" :work="selected" :can-manage="managing" @close="dialog = undefined" @saved="saved" />
    <WorkLogDialog v-if="dialog === 'logs' && selected" :project-id="project.id" :work="selected" @close="dialog = undefined" />
  </section>
</template>
