<script setup lang="ts">
import { onMounted, ref } from "vue";
import { apiRequest, ApiError } from "../../api/http";
import type { ProjectDetail } from "../../api/projects";
import OperationReason from "../OperationReason.vue";

/** 关闭前仍核对风险与确认人，普通关闭无需解释原因；退回或撤回可选简短原因，服务端独立授权。 */
const props = defineProps<{ project: ProjectDetail }>();
const emit = defineEmits<{ changed: [] }>();
type Action = "SUBMIT" | "CONFIRM" | "RETURN" | "WITHDRAW";
interface Overview { risks: { id: string; name: string; kind: string; risk: string }[]; confirmers: { id: string; displayName: string }[]; canConfirm: boolean }
const data = ref<Overview>(), busy = ref(false), error = ref(""), opened = ref(false), action = ref<Action>("SUBMIT"), reason = ref(""), confirmer = ref(""), acknowledged = ref(false);
const labels: Record<Action, string> = { SUBMIT: "提交关闭", CONFIRM: "确认关闭", RETURN: "退回执行", WITHDRAW: "撤回关闭" };
async function load() { busy.value = true; error.value = ""; data.value = undefined; try { data.value = await apiRequest<Overview>(`/projects/${props.project.id}/closure`); } catch (cause) { error.value = cause instanceof ApiError ? cause.message : "关闭检查读取失败。"; } finally { busy.value = false; } }
async function open(value: Action) { action.value = value; reason.value = ""; confirmer.value = ""; acknowledged.value = false; opened.value = true; await load(); }
async function save() {
  if (busy.value || !acknowledged.value || !data.value) return; busy.value = true; error.value = "";
  try { await apiRequest(`/projects/${props.project.id}/closure`, { method: "POST", body: JSON.stringify({ action: action.value, revision: props.project.revision, reason: reason.value, confirmerId: confirmer.value || null, acknowledged: acknowledged.value }) }); opened.value = false; emit("changed"); }
  catch (cause) { error.value = cause instanceof ApiError ? cause.message : "关闭操作失败，请刷新核对。"; }
  finally { busy.value = false; }
}
onMounted(load);
</script>
<template>
  <section v-if="['ACTIVE','PENDING_CLOSE','CLOSED'].includes(project.status)" class="execution-lifecycle" aria-label="项目关闭">
    <p v-if="error && !opened" role="alert" class="identity-error">{{ error }} <button class="identity-link" @click="load">重试</button></p>
    <div class="identity-actions"><button v-if="project.canManage && project.status === 'ACTIVE'" class="secondary-action" :disabled="busy" @click="open('SUBMIT')">检查并提交关闭</button><button v-if="project.canManage && project.status === 'PENDING_CLOSE'" class="secondary-action" :disabled="busy" @click="open('WITHDRAW')">撤回关闭</button><template v-if="data?.canConfirm"><button class="primary-action" :disabled="busy" @click="open('CONFIRM')">检查并确认关闭</button><button class="secondary-action" :disabled="busy" @click="open('RETURN')">退回执行</button></template></div>
    <el-dialog v-if="opened" :model-value="true" :title="labels[action]" width="min(720px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="opened = false"><p v-if="busy" role="status">正在处理关闭检查…</p><p v-if="error" role="alert" class="identity-error">{{ error }}</p><form v-if="data" class="identity-form" @submit.prevent="save"><p>当前共 {{ data.risks.length }} 项风险。关闭后普通业务数据只读。</p><ul><li v-for="risk in data.risks" :key="`${risk.kind}-${risk.id}`">{{ risk.name }}：{{ risk.risk }}</li></ul><p v-if="!data.risks.length">当前检查未发现未完成项。</p><label v-if="action === 'SUBMIT'">关闭确认人<select v-model="confirmer" required><option value="" disabled>请选择项目内符合确认角色的人员</option><option v-for="person in data.confirmers" :key="person.id" :value="person.id">{{ person.displayName }}</option></select></label><OperationReason v-if="['RETURN','WITHDRAW'].includes(action)" v-model="reason" :options="['需要补充资料', '继续处理未完成事项', '确认人调整']" /><label class="project-check"><input v-model="acknowledged" required type="checkbox" />已核对全部风险及本次操作影响</label><button class="primary-action" :disabled="busy || !acknowledged || (action === 'SUBMIT' && !confirmer)">{{ labels[action] }}</button></form></el-dialog>
  </section>
</template>
