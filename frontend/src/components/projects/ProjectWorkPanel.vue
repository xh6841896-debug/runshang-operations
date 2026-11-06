<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
// 列表新打开时采用当前员工默认条数，分页查询仍由原接口校验权限。
import { useDefaultPageSize } from "../../composables/useUserPreferences";
import { focusedPage } from "../../api/focused-page";
import { useRecordFocus } from "../../composables/useRecordFocus";
import PaginationControl from "../PaginationControl.vue";

import { useTransientMessage } from "../../composables/useTransientMessage";
import AppIcon from "../AppIcon.vue";
import ActionMenu from "../ActionMenu.vue";
import "../../styles/project-module.css";
import OwnerBadge from "./OwnerBadge.vue";
import ProjectProgress from "./ProjectProgress.vue";
import { useRoute } from "vue-router";
import { computed, ref, watch } from "vue";
import { ApiError } from "../../api/http";
import type { PageResult, ProjectDetail } from "../../api/projects";
import { executionApi, kindLabels, priorityLabels, stateLabels, type WorkKind, type WorkRecord } from "../../api/execution";
import PageState from "../PageState.vue";
import IssueFeedbackDialog from "./IssueFeedbackDialog.vue";
import WorkEditorDialog from "./WorkEditorDialog.vue";
import WorkProgressDialog from "./WorkProgressDialog.vue";
import WorkLogDialog from "./WorkLogDialog.vue";

/** 各类执行列表复用统一计划交互，详情和操作权限均以本次服务端返回为准。 */
const props = defineProps<{ project: ProjectDetail; kind: WorkKind; recordId?: string }>();
const emit = defineEmits<{ context: [row: WorkRecord | undefined] }>();
const route = useRoute();
let createPending = route.query.create === "1";
const data = ref<PageResult<WorkRecord>>(), busy = ref(false), error = ref(""), page = ref(0), pageSize = useDefaultPageSize(), notice = useTransientMessage();
const selected = ref<WorkRecord>(), source = ref<WorkRecord>(), dialog = ref<"edit" | "progress" | "logs">(), editorKind = ref<WorkKind>(props.kind);
const completing = ref("");
const reporting=ref(false);
const inProject=computed(()=>route.path.startsWith('/projects/')||route.path.startsWith('/resources/'));
async function reported(){reporting.value=false;notice.value='问题已提交，等待负责人安排处理。';await load();}
const focusId = useRecordFocus(busy);
let focusPending = true;
const managing = computed(() => props.project.canManage && props.project.status === "ACTIVE");
let request = 0;
async function load() {
  const current = ++request; busy.value = true; error.value = ""; data.value = undefined;
  try { const result = await focusedPage(index=>executionApi.work(props.project.id,props.kind,index,pageSize.value),page.value,pageSize.value,props.recordId || (focusPending?focusId():undefined)); if (request === current) {// 详情只保留已授权目标，不能把同页其他任务暴露为可操作行。
      data.value=props.recordId ? {...result.data,items:result.data.items.filter(row=>row.id===props.recordId),total:result.data.items.some(row=>row.id===props.recordId)?1:0} : result.data;
      page.value=props.recordId?0:result.page;focusPending=false;
      emit("context",props.recordId?data.value.items[0]:undefined);
      if(createPending && !props.recordId && managing.value){createPending=false;open("edit");}} }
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
watch(() => [props.project.id, props.kind, props.project.status, props.recordId], () => { page.value = 0; dialog.value = undefined; void load(); }, { immediate: true });
// 换页与调整条数共用加载入口，修改条数时由控件归零页码。
function changePageSize(next: number, size: number) { page.value = next; pageSize.value = size; void load(); }
</script>

<template>
  <section class="execution-section project-module" :aria-busy="busy">
    <header class="project-module-heading"><h2 class="project-module-title"><AppIcon :name="kind === 'TASK' ? 'check-square' : kind === 'ISSUE' ? 'alert' : kind === 'EXECUTION' ? 'list' : 'flag'" :size="20" />{{ $t(kindLabels[kind]) }}</h2><div class="identity-actions"><RouterLink v-if="inProject" class="secondary-action" :to="{path:`/tasks/${project.id}`,query:{kind,returnTo:route.fullPath}}">{{ $t('进入任务中心') }}</RouterLink><button v-if="kind==='ISSUE'&&project.canReportIssue" class="secondary-action" @click="reporting=true">{{ $t('提交问题反馈') }}</button><button v-if="managing && !recordId" class="primary-action" @click="open('edit')">{{ $t("新增") }}{{ $t(kindLabels[kind]) }}</button></div></header>

    <PageState v-if="busy" kind="loading" :title="$t('正在读取执行记录')" />
    <PageState v-else-if="error" kind="error" :title="$t('执行记录加载失败')" :description="$t(error)"><button class="secondary-action" @click="load">{{ $t("重试") }}</button></PageState>
    <PageState v-else-if="data && !data.items.length" kind="empty" :title="$t('暂无{0}记录',[kindLabels[kind]])" />
    <template v-else-if="data">
      <div class="identity-table-scroll"><ArtNativeTable scope="components/projects/ProjectWorkPanel.vue:952" class="identity-table"><thead><tr><th>{{ $t("名称 / 说明") }}</th><th>{{ $t("负责人 / 期限") }}</th><th>{{ $t("状态 / 进度") }}</th><th>{{ $t("操作") }}</th></tr></thead><tbody><tr v-for="row in data.items" :key="row.id" :id="'record-'+row.id" :class="{'focused-record':focusId()===row.id}">
        <td><strong>{{ row.name }}</strong><small v-if="row.reporterName">{{ $t('反馈人') }}：{{row.reporterName}}</small><RouterLink v-if="row.createdTaskId" class="identity-link" :to="{path:`/tasks/${project.id}/${row.createdTaskId}`,query:{kind:'TASK',returnTo:route.fullPath}}">{{ $t('查看处理任务') }}</RouterLink><RouterLink v-if="row.sourceIssueId" class="identity-link" :to="{path:`/tasks/${project.id}/${row.sourceIssueId}`,query:{kind:'ISSUE',returnTo:route.fullPath}}">{{ $t('查看来源问题') }}</RouterLink><small v-if="row.description">{{ row.description }}</small><small v-if="row.executionType">{{ $t("类型：") }}{{ row.executionType }}</small><small v-if="row.location">{{ $t("地点：") }}{{ row.location }}</small><small v-if="row.participants">{{ $t("参与情况：") }}{{ row.participants }}</small><small v-if="row.stageName">{{ $t("阶段：") }}{{ row.stageName }}</small><RouterLink v-if="row.serviceId" class="identity-link" :to="route.path.startsWith('/tasks/') ? { path: route.path, query: { ...route.query, sourceService: row.serviceId } } : { path: `/projects/${project.id}`, query: { tab: 'enterpriseService', service: row.serviceId } }">{{ $t("查看来源企业服务") }}</RouterLink><small v-if="row.executionName">{{ $t("来源事项：") }}{{ row.executionName }}</small><small v-if="row.activityName">{{ $t("关联活动：") }}{{ row.activityName }}</small><small v-if="row.enterpriseName">{{ $t("关联企业：") }}{{ row.enterpriseName }}</small><small v-if="row.materialName">{{ $t("关联材料：") }}{{ row.materialName }}</small><details v-if="row.result"><summary>{{ $t("查看执行结果") }}</summary><p class="execution-text">{{ row.result }}</p></details></td>
        <td><OwnerBadge :name="row.ownerName" /><small v-if="row.collaboratorNames">{{ $t("协作：") }}{{ row.collaboratorNames }}</small><small>{{ row.startDate || $t("未设开始日") }} → {{ row.dueDate || $t("未设截止日") }}</small><small>{{ $t(priorityLabels[row.priority]) }}{{ $t("优先级") }}</small></td>
        <td><span class="module-status" :data-state="row.status">{{ $t(stateLabels[row.status]) }}</span><ProjectProgress :value="row.progress" :label="$t(kindLabels[kind] + $t('进度'))" /><small v-if="row.overdue" class="execution-risk">{{ $t("已逾期") }}</small><small v-else-if="row.dueSoon" class="execution-risk">{{ $t("3天内到期") }}</small></td>
        <td><ActionMenu :label="row.name+$t('的更多操作')"><template #primary><button v-if="row.canExecute && (!['COMPLETED','CANCELLED'].includes(row.status) || managing)" class="identity-link" @click="open('progress', row)">{{ ['COMPLETED','CANCELLED'].includes(row.status) ? $t("重新开启") : $t("更新进度") }}</button><button v-if="kind === 'TASK' && row.canExecute && !['COMPLETED','CANCELLED'].includes(row.status)" class="identity-link" :disabled="!!completing" @click="complete(row)">{{ completing === row.id ? $t("保存中…") : $t("标记完成") }}</button></template><button v-if="managing&&!['COMPLETED','CANCELLED'].includes(row.status)" class="identity-link" @click="open('edit', row)">{{ $t("编辑计划") }}</button><button class="identity-link" @click="open('logs', row)">{{ $t("过程日志") }}</button><button v-if="managing && kind === 'ISSUE' && !row.createdTaskId && !['COMPLETED','CANCELLED'].includes(row.status)" class="identity-link" @click="followup(row)">{{ $t("生成处理任务") }}</button><button v-if="managing && kind === 'EXECUTION'" class="identity-link" @click="followup(row)">{{ $t("生成后续任务") }}</button></ActionMenu></td>
      </tr></tbody></ArtNativeTable></div>
      <PaginationControl v-if="!recordId" :page="page" :page-size="pageSize" :total="data.total" :busy="busy" @change="changePageSize" />
    </template>
    <IssueFeedbackDialog v-if="reporting" :project-id="project.id" @close="reporting=false" @saved="reported" />
    <WorkEditorDialog v-if="dialog === 'edit'" :project="project" :kind="editorKind" :work="selected" :source-execution="source?.kind==='EXECUTION'?source:undefined" :source-issue="source?.kind==='ISSUE'?source:undefined" @close="dialog = undefined" @saved="saved" />
    <WorkProgressDialog v-if="dialog === 'progress' && selected" :project-id="project.id" :work="selected" :can-manage="managing" @close="dialog = undefined" @saved="saved" />
    <WorkLogDialog v-if="dialog === 'logs' && selected" :project-id="project.id" :work="selected" @close="dialog = undefined" />
  </section>
</template>
