<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
// 现有业务表单使用 Art 容器，字段名称、原生校验及提交权限沿用本组件的处理。
import { useFormFeedback } from "../../composables/useFormFeedback";
import { useRouter } from "vue-router";
import { workTab, type Risk } from "../../api/execution";
import { computed, onMounted, ref } from "vue";
import { apiRequest } from "../../api/http";
import type { ProjectDetail } from "../../api/projects";
import OperationReason from "../OperationReason.vue";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();

/** 提交时一次核对风险；指定确认人的审批仍独立授权，确认按钮不再叠加重复核对弹窗。 */
const props = defineProps<{ project: ProjectDetail; compact?: boolean }>();
const router = useRouter();
const emit = defineEmits<{ changed: [] }>();
type Action = "SUBMIT" | "CONFIRM" | "RETURN" | "WITHDRAW";
interface Overview { risks: { id: string; name: string; kind: Risk["kind"]; risk: string }[]; confirmers: { id: string; displayName: string }[]; canConfirm: boolean }
const data = ref<Overview>(), busy = ref(false), error = ref(""), opened = ref(false), action = ref<Action>("SUBMIT"), reason = ref(""), confirmer = ref(""), acknowledged = ref(false);
const labels: Record<Action, string> = { SUBMIT: "提交结项", CONFIRM: "确认结项", RETURN: "退回执行", WITHDRAW: "退回执行" };
const canConfirm = computed(() => props.project.status === "PENDING_CLOSE" && !!data.value?.canConfirm);
// 同一人兼具管理和审批权限时只显示一个返回执行入口，后端仍按原有动作分别校验权限并记录审计。
const returnAction = computed<Action | undefined>(() => props.project.status === "PENDING_CLOSE" ? canConfirm.value ? "RETURN" : props.project.canManage ? "WITHDRAW" : undefined : undefined);
async function load() { busy.value = true; error.value = ""; data.value = undefined; try { data.value = await apiRequest<Overview>(`/projects/${props.project.id}/closure`); } catch (cause) { error.value = formFeedback.message(cause, "结项检查读取失败。"); } finally { busy.value = false; } }
async function open(value: Action) { action.value = value; reason.value = ""; confirmer.value = ""; acknowledged.value = false; opened.value = true; await load(); }
async function confirmClosure() {
  if (busy.value || !canConfirm.value) return;
  // 待关闭页已直接列出完整风险，点击明确的确认按钮即表示批准；不跳过服务端的指定确认人和版本校验。
  action.value = "CONFIRM"; reason.value = ""; confirmer.value = ""; acknowledged.value = true;
  await save();
}
async function save() {
  if (busy.value || !acknowledged.value || !data.value) return; busy.value = true; error.value = "";
  try { await apiRequest(`/projects/${props.project.id}/closure`, { method: "POST", body: JSON.stringify({ action: action.value, revision: props.project.revision, reason: reason.value, confirmerId: confirmer.value || null, acknowledged: acknowledged.value }) }); opened.value = false;
    // 仅审批成功后庆祝，提交申请、退回、请求失败或重新读取已结项项目都不会触发。
    if(action.value === "CONFIRM") window.dispatchEvent(new Event("runshang:project-closed"));
    emit("changed"); }
  catch (cause) { error.value = formFeedback.message(cause, "结项操作失败，请刷新核对。"); }
  finally { busy.value = false; }
}
// 风险入口携带具体记录，返回检查时重新读取服务端结果，不沿用旧风险数量。
function handleRisk(risk: Overview["risks"][number]) { opened.value=false; void router.push({query:{tab:workTab(risk.kind),focus:risk.id,returnToClosure:"1",...(risk.kind==="ACTIVITY"?{activity:risk.id}:{}),...(risk.kind==="ENTERPRISE_SERVICE"?{service:risk.id}:{})}}); }
// 两套外观的详情菜单均复用本组件的审批权限与动作，不创建第二套状态流转。
defineExpose({ open, returnAction, busy, review: () => open(props.project.status === "PENDING_CLOSE" ? "CONFIRM" : "SUBMIT") });
onMounted(load);
</script>
<template>
  <!-- 普通执行成员没有关闭入口时不保留空容器，审批人仍能查看完整风险和操作。 -->
  <section v-if="(project.canManage && project.status === 'ACTIVE') || canConfirm || returnAction || (error && ['ACTIVE','PENDING_CLOSE','CLOSED'].includes(project.status))" class="execution-lifecycle" :aria-label="$t('项目结项')">
    <p v-if="error && !opened" role="alert" class="identity-error">{{ $t(error) }} <button class="identity-link" @click="load">{{ $t("重试") }}</button></p>
    <details v-if="!compact && canConfirm && data" class="closure-review"><summary>{{ $t("查看结项风险（") }}{{ data.risks.length }}）</summary><p>{{ $t("结项检查：") }}{{ data.risks.length ? $t("{0} 项未完成",[data.risks.length]) : $t("无未完成项") }}</p><ul v-if="data.risks.length"><li v-for="risk in data.risks" :key="`${risk.kind}-${risk.id}`">{{ risk.name }}：{{ risk.risk }} <button type="button" class="identity-link" @click="handleRisk(risk)">{{ $t("去处理") }}</button></li></ul><p class="identity-muted">{{ $t("确认结项后普通业务数据只读。") }}</p></details>
    <div class="identity-actions"><button v-if="project.canManage && project.status === 'ACTIVE'"  :class="compact ? 'primary-action' : 'secondary-action'" :disabled="busy" @click="open('SUBMIT')">{{ $t("检查并提交结项") }}</button><button v-if="canConfirm" class="primary-action" :disabled="busy" @click="compact ? open('CONFIRM') : confirmClosure()">{{ $t("确认结项") }}</button><button v-if="!compact && returnAction" class="secondary-action" :disabled="busy" @click="open(returnAction)">{{ $t("退回执行") }}</button></div>
    <el-dialog v-if="opened" :model-value="true" :title="$t(labels[action])" width="min(720px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="opened = false"><p v-if="busy" role="status">{{ $t("正在处理结项检查…") }}</p><p v-if="error" role="alert" class="identity-error">{{ $t(error) }}</p><ArtForm v-field-errors="formFeedback" v-if="data" class="identity-form" @submit.prevent="save"><p>{{ $t("当前共 ") }}{{ data.risks.length }}{{ $t(" 项风险。结项后普通业务数据只读。") }}</p><ul><li v-for="risk in data.risks" :key="`${risk.kind}-${risk.id}`">{{ risk.name }}：{{ risk.risk }} <button type="button" class="identity-link" @click="handleRisk(risk)">{{ $t("去处理") }}</button></li></ul><p v-if="!data.risks.length">{{ $t("当前检查未发现未完成项。") }}</p><label v-if="action === 'SUBMIT'">{{ $t("结项确认人") }}<ArtSelect name="confirmerId" v-model="confirmer" required><option value="" disabled>{{ $t("请选择项目确认人") }}</option><option v-for="person in data.confirmers" :key="person.id" :value="person.id">{{ person.displayName }}</option></ArtSelect></label><OperationReason v-if="['RETURN','WITHDRAW'].includes(action)" v-model="reason" :options="['需要补充资料', '继续处理未完成事项', '确认人调整']" /><label class="project-check"><input name="acknowledged" v-model="acknowledged" required type="checkbox" />{{ $t("已核对全部风险及本次操作影响") }}</label><button class="primary-action" :disabled="busy || !acknowledged || (action === 'SUBMIT' && !confirmer)">{{ $t(labels[action]) }}</button></ArtForm></el-dialog>
  </section>
</template>
