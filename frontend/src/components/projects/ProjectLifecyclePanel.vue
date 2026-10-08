<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { ApiError } from "../../api/http";
import type { ProjectDetail } from "../../api/projects";
import OperationReason from "../OperationReason.vue";
import { actionLabels, executionApi, type TransitionAction } from "../../api/execution";

/** 日常立项不填写原因，异常取消、退回和重开使用短原因选项；候选确认人仍须满足实时授权。 */
const props = defineProps<{ project: ProjectDetail }>();
const emit = defineEmits<{ changed: [] }>();
const options = ref<Awaited<ReturnType<typeof executionApi.confirmation>>>(), busy = ref(false), error = ref("");
const action = ref<TransitionAction>(), reason = ref(""), confirmer = ref("");
const reasonOptions = computed(() => action.value === "REOPEN" ? ["补录", "继续执行", "状态修正"] : action.value === "CANCEL" ? ["计划调整", "重复项目", "项目终止"] : ["资料需调整", "确认人需调整", "状态修正"]);
async function load() {
  busy.value = true; error.value = "";
  try { options.value = await executionApi.confirmation(props.project.id); }
  catch (cause) { error.value = cause instanceof ApiError ? cause.message : "立项确认信息读取失败。"; }
  finally { busy.value = false; }
}
function open(value: TransitionAction) { action.value = value; reason.value = ""; confirmer.value = options.value?.confirmers.length === 1 ? options.value.confirmers[0]!.id : ""; error.value = ""; }
async function save() {
  if (!action.value || busy.value) return;
  busy.value = true; error.value = "";
  try { await executionApi.transition(props.project.id, { revision: props.project.revision, action: action.value, reason: reason.value, ...(action.value === "SUBMIT" ? { confirmerId: confirmer.value } : {}) }); action.value = undefined; emit("changed"); }
  catch (cause) { error.value = cause instanceof ApiError ? cause.message : "状态更新失败，请刷新核对后重试。"; }
  finally { busy.value = false; }
}
onMounted(load);
</script>

<template>
  <section class="execution-lifecycle" aria-label="项目状态操作" :aria-busy="busy">
    <p v-if="busy && !options" role="status">正在读取立项确认信息…</p>
    <p v-if="error && !action" class="identity-error" role="alert">{{ error }} <button class="identity-link" @click="load">重试</button></p>
    <div v-if="options" class="identity-actions">
      <template v-if="project.canManage">
        <button v-if="project.status === 'DRAFT'" class="primary-action" @click="open('SUBMIT')">提交立项</button>
        <button v-if="project.status === 'PENDING_CONFIRMATION'" class="secondary-action" @click="open('WITHDRAW')">撤回提交</button>
        <button v-if="['DRAFT','PENDING_CONFIRMATION','ACTIVE'].includes(project.status)" class="secondary-action" @click="open('CANCEL')">取消项目</button>
        <button v-if="['CANCELLED','CLOSED'].includes(project.status)" class="secondary-action" @click="open('REOPEN')">重新开启</button>
      </template>
      <template v-if="options.canConfirm"><button class="primary-action" @click="open('CONFIRM')">确认立项</button><button class="secondary-action" @click="open('RETURN')">退回草稿</button></template>
      <p v-if="project.status === 'PENDING_CONFIRMATION'" class="identity-muted">等待指定负责人确认立项。{{ project.canManage ? '如需调整资料、成员或确认人，请先撤回。' : '' }}</p>
      <p v-if="['CANCELLED','CLOSED','PENDING_CLOSE'].includes(project.status)" class="identity-muted">当前项目执行数据只读。</p>
    </div>
    <el-dialog v-if="action" :model-value="true" :title="actionLabels[action]" width="min(560px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="action = undefined">
      <form class="identity-form" @submit.prevent="save">
        <p v-if="error" class="identity-error" role="alert">{{ error }}</p>
        <template v-if="action === 'SUBMIT'"><p v-if="project.snapshot.templateId && !project.executionInitialized">提交后将生成预设计划。</p><label>指定立项确认人<select v-model="confirmer" required><option value="" disabled>请选择确认人</option><option v-for="person in options?.confirmers" :key="person.id" :value="person.id">{{ person.displayName }}</option></select></label><p v-if="!options?.confirmers.length" class="identity-error">尚无符合确认角色的成员。<RouterLink :to="{path: `/projects/${project.id}`, query: {tab: 'members'}}" class="identity-link" @click="action = undefined">添加确认人</RouterLink></p></template>
        <p v-if="action === 'REOPEN'">重新开启后回到草稿，保留执行历史，必须再次提交并确认立项。</p>
        <p v-if="action === 'CANCEL'">取消后保留历史记录，停止执行数据维护和待办提醒。</p>
        <OperationReason v-if="['REOPEN','CANCEL','RETURN'].includes(action)" v-model="reason" :options="reasonOptions" />
        <div class="identity-actions"><button class="secondary-action" type="button" :disabled="busy" @click="action = undefined">返回</button><button class="primary-action" :disabled="busy || (action === 'SUBMIT' && !confirmer)">{{ busy ? '提交中…' : actionLabels[action] }}</button></div>
      </form>
    </el-dialog>
  </section>
</template>
