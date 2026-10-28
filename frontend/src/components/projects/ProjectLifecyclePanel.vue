<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
// 现有业务表单使用 Art 容器，字段名称、原生校验及提交权限沿用本组件的处理。
import { useFormExit } from "../../composables/useFormExit";
import { useFormFeedback } from "../../composables/useFormFeedback";
import { computed, onMounted, ref } from "vue";
import { projectApi, type ProjectDetail, type ProjectDetails, type ProjectOptions } from "../../api/projects";
import ProjectDetailsFields from "./ProjectDetailsFields.vue";
import OperationReason from "../OperationReason.vue";
import { actionLabels, executionApi, type TransitionAction } from "../../api/execution";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();

/** 日常立项不填写原因，异常取消、退回和重开使用短原因选项；候选确认人仍须满足实时授权。 */
const props = defineProps<{ project: ProjectDetail; compact?: boolean }>();
const emit = defineEmits<{ changed: [] }>();
// 立项弹窗直接核对基本资料；仅有改动时先保存草稿并取得最新修订号，再提交原立项接口。
const directory=ref<ProjectOptions>();
// 兼容历史仅日期记录，避免 datetime-local 显示为空。
const localTime = (value: string | null) => value ? value.length === 10 ? `${value}T00:00` : value.slice(0,16) : null;
const details=ref<ProjectDetails>({name:props.project.name,departmentId:props.project.departmentId,managerId:props.project.managerId,serviceUnit:props.project.serviceUnit,region:props.project.region,targetAudience:props.project.targetAudience,objective:props.project.objective,startDate:localTime(props.project.startDate),endDate:localTime(props.project.endDate)});
let detailsBaseline=JSON.stringify(details.value);
const options = ref<Awaited<ReturnType<typeof executionApi.confirmation>>>(), busy = ref(false), error = ref("");
const action = ref<TransitionAction>(), reason = ref(""), confirmer = ref("");
const addingConfirmer = ref(false), candidate = ref(""), membershipChanged = ref(false), revision = ref<number | undefined>(props.project.revision);
const eligible = computed(() => options.value?.eligibleEmployees?.filter(employee => !options.value?.confirmers.some(member => member.id === employee.id)) || []);
// 同一人兼具管理和确认身份时只显示一次；确认人退回与管理者撤回仍走各自的服务端权限和审计。
const returnAction = computed<TransitionAction | undefined>(() => props.project.status === "PENDING_CONFIRMATION" ? options.value?.canConfirm ? "RETURN" : props.project.canManage ? "WITHDRAW" : undefined : undefined);
const reasonOptions = computed(() => action.value === "REOPEN" ? ["补录", "继续执行", "状态修正"] : action.value === "CANCEL" ? ["计划调整", "重复项目", "项目终止"] : ["资料需调整", "确认人需调整", "状态修正"]);
async function load() {
  busy.value = true; error.value = "";
  try {
    if (membershipChanged.value) revision.value = (await projectApi.detail(props.project.id)).revision;
    options.value = await executionApi.confirmation(props.project.id);
    if (candidate.value && options.value.confirmers.some(person => person.id === candidate.value)) { confirmer.value = candidate.value; candidate.value = ""; addingConfirmer.value = false; }
  }
  catch (cause) { error.value = formFeedback.message(cause, "立项确认信息读取失败。"); }
  finally { busy.value = false; }
}
const { reset: resetExit, requestClose } = useFormExit(() => ({details:details.value,reason:reason.value,confirmer:confirmer.value}), close);
async function open(value: TransitionAction) { action.value=value; reason.value="";confirmer.value=options.value?.confirmers.length===1?options.value.confirmers[0]!.id:"";error.value="";resetExit();if(value==="SUBMIT"){busy.value=true;try{directory.value=await projectApi.options(props.project.id);}catch(cause){error.value=formFeedback.message(cause,"项目资料读取失败，请重新打开立项窗口。");}finally{busy.value=false;}} }
function close() { if (busy.value) return; action.value = undefined; addingConfirmer.value = false; if (membershipChanged.value) emit("changed"); }
// 同一弹窗内完成选人、授权和选择；获取新修订号后继续立项，避免父页面重载中断流程。
async function addConfirmer() {
  if (!candidate.value || busy.value || revision.value === undefined) return;
  busy.value = true; error.value = "";
  const employeeId = candidate.value;
  try {
    await executionApi.confirmer(props.project.id, employeeId, revision.value);
    membershipChanged.value = true; revision.value = undefined;
    const project = await projectApi.detail(props.project.id); revision.value = project.revision;
    options.value = await executionApi.confirmation(props.project.id);
    confirmer.value = employeeId; candidate.value = ""; addingConfirmer.value = false;
  } catch (cause) { error.value = formFeedback.message(cause, "确认人添加失败，请刷新确认信息后重试。"); }
  finally { busy.value = false; }
}
async function save() {
  if (!action.value || busy.value || revision.value === undefined) return;
  busy.value = true; error.value = "";
  try {
    if(action.value==="SUBMIT" && JSON.stringify(details.value)!==detailsBaseline){await projectApi.update(props.project.id,{...details.value,startDate:details.value.startDate||null,endDate:details.value.endDate||null},revision.value,"");membershipChanged.value=true;revision.value=undefined;revision.value=(await projectApi.detail(props.project.id)).revision;detailsBaseline=JSON.stringify(details.value);}
    await executionApi.transition(props.project.id, { revision: revision.value, action: action.value, reason: reason.value, ...(action.value === "SUBMIT" ? { confirmerId: confirmer.value } : {}) }); action.value = undefined; emit("changed"); }
  catch (cause) { error.value = formFeedback.message(cause, "状态更新失败，请刷新核对后重试。"); }
  finally { busy.value = false; }
}
// 两套外观的详情均将低频动作收进项目菜单，仍复用这里的权限判断与原有表单。
defineExpose({ open, returnAction, busy });
onMounted(load);
</script>

<template>
  <!-- 无管理操作的执行成员不渲染空面板，避免详情摘要与导航间出现多重空隙。 -->
  <section v-if="project.canManage || project.status === 'PENDING_CONFIRMATION' || options?.canConfirm || error" class="execution-lifecycle" :aria-label="$t('项目状态操作')" :aria-busy="busy">
    <p v-if="busy && !options" role="status">{{ $t("正在读取立项确认信息…") }}</p>
    <p v-if="error && !action" class="identity-error" role="alert">{{ $t(error) }} <button class="identity-link" @click="load">{{ $t("重试") }}</button></p>
    <div v-if="options" class="identity-actions">
      <template v-if="project.canManage">
        <button v-if="project.status === 'DRAFT'" class="primary-action" @click="open('SUBMIT')">{{ $t("提交立项") }}</button>
        <button v-if="!compact && ['DRAFT','PENDING_CONFIRMATION','ACTIVE'].includes(project.status)" class="secondary-action" @click="open('CANCEL')">{{ $t("取消项目") }}</button>
        <button v-if="!compact && ['CANCELLED','CLOSED'].includes(project.status)" class="secondary-action" @click="open('REOPEN')">{{ $t("重新开启") }}</button>
      </template>
      <button v-if="options.canConfirm" class="primary-action" @click="open('CONFIRM')">{{ $t("确认立项") }}</button>
      <button v-if="!compact && returnAction" class="secondary-action" @click="open(returnAction)">{{ $t("退回草稿") }}</button>
      <p v-if="!compact && project.status === 'PENDING_CONFIRMATION'" class="identity-muted">{{ $t("等待指定负责人确认立项。") }}{{ project.canManage ? $t("如需调整资料、成员或确认人，请先退回草稿。") : '' }}</p>
      <p v-if="!compact && ['CANCELLED','CLOSED','PENDING_CLOSE'].includes(project.status)" class="identity-muted">{{ $t("当前项目执行数据只读。") }}</p>
    </div>
    <el-dialog v-if="action" :model-value="true" :title="actionLabels[action]" width="min(560px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" :before-close="requestClose">
      <ArtForm :model="details" v-field-errors="formFeedback" class="identity-form" @submit.prevent="save">
        <p v-if="error" class="identity-error" role="alert">{{ $t(error) }} <button v-if="membershipChanged" type="button" class="identity-link" :disabled="busy" @click="load">{{ $t("刷新确认信息") }}</button></p>
        <template v-if="action === 'SUBMIT'">
          <ProjectDetailsFields v-if="directory" v-model="details" :options="directory" initiation />
          <p v-if="project.snapshot.templateId && !project.executionInitialized">{{ $t("提交后将生成预设计划。") }}</p>
          <label>{{ $t("指定立项确认人") }}<ArtSelect name="confirmerId" v-model="confirmer" required :disabled="busy"><option value="" disabled>{{ $t("请选择确认人") }}</option><option v-for="person in options?.confirmers" :key="person.id" :value="person.id">{{ person.displayName }}</option></ArtSelect></label>
          <button v-if="!addingConfirmer" type="button" class="identity-link" :disabled="busy" @click="addingConfirmer = true">{{ $t("添加确认人") }}</button>
          <fieldset v-if="addingConfirmer" class="confirmation-picker" :disabled="busy"><legend>{{ $t("添加确认人") }}</legend><label>{{ $t("选择员工") }}<ArtSelect name="candidate" v-model="candidate"><option value="">{{ $t("请选择员工") }}</option><option v-for="employee in eligible" :key="employee.id" :value="employee.id">{{ employee.displayName }} · {{ employee.departmentName }}</option></ArtSelect></label><p v-if="!eligible.length" class="identity-muted">{{ $t("暂无其他可添加的在职员工。") }}</p><div class="identity-actions"><button type="button" class="secondary-action" :disabled="busy" @click="addingConfirmer = false">{{ $t("取消添加") }}</button><button type="button" class="primary-action" :disabled="busy || !candidate" @click="addConfirmer">{{ busy ? $t("添加中…") : $t("添加并选中") }}</button></div></fieldset>
        </template>
        <p v-if="action === 'REOPEN'">{{ $t("重新开启后回到草稿，保留执行历史，必须再次提交并确认立项。") }}</p>
        <p v-if="action === 'CANCEL'">{{ $t("取消后保留历史记录，停止执行数据维护和待办提醒。") }}</p>
        <OperationReason v-if="['REOPEN','CANCEL','RETURN'].includes(action)" v-model="reason" :options="reasonOptions" />
        <div class="identity-form-actions"><button class="secondary-action" type="button" :disabled="busy" @click="requestClose">{{ $t("返回") }}</button><button class="primary-action" :disabled="busy || revision === undefined || (action === 'SUBMIT' && (!confirmer || !directory))">{{ busy ? $t("提交中…") : actionLabels[action] }}</button></div>
      </ArtForm>
    </el-dialog>
  </section>
</template>

<style scoped>
/* 添加确认人作为当前立项表单的一部分，避免嵌套弹窗和页面跳转丢失选择。 */
.confirmation-picker{min-width:0;border:1px solid var(--rs-border);border-radius:8px;padding:16px;margin:0;display:grid;gap:14px}.confirmation-picker legend{padding:0 6px;font-weight:600}
</style>
