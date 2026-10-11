<script setup lang="ts">
import { useFormFeedback } from "../../composables/useFormFeedback";
import { computed, ref, watch } from "vue";
import { executionApi, stateLabels, type WorkRecord, type WorkState } from "../../api/execution";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();

/** 普通进度直接保存，备注选填；终态重开及取消仍需确认，服务端继续限制管理权限。 */
const props = defineProps<{ projectId: string; work: WorkRecord; canManage: boolean }>();
const emit = defineEmits<{ close: []; saved: [] }>();
const terminal = ["COMPLETED", "CANCELLED"].includes(props.work.status);
const status = ref<WorkState>(terminal ? "NOT_STARTED" : props.work.status), progress = ref(terminal ? 0 : props.work.progress);
const result = ref(props.work.result), reason = ref(""), busy = ref(false), error = ref(""), confirmed = ref(false);
const needsConfirmation = computed(() => terminal || status.value === "CANCELLED");
const states = computed(() => (Object.keys(stateLabels) as WorkState[]).filter(s => terminal ? s === "NOT_STARTED" : (s !== "CANCELLED" || (props.canManage && props.work.kind === "EXECUTION")) && (s !== "BLOCKED" || ["TASK", "ISSUE"].includes(props.work.kind))));
watch(status, value => { if (value === "COMPLETED") progress.value = 100; else if (value === "NOT_STARTED") progress.value = 0; else if (progress.value === 100) progress.value = 99; });
async function save() {
  if (busy.value || (needsConfirmation.value && !confirmed.value)) return; busy.value = true; error.value = "";
  try { await executionApi.progress(props.projectId, props.work.id, { revision: props.work.revision, status: status.value, progress: progress.value, result: result.value, reason: reason.value }); emit("saved"); }
  catch (cause) { error.value = formFeedback.message(cause, "进度提交失败，请刷新核对后重试。"); }
  finally { busy.value = false; }
}
</script>

<template>
  <el-dialog :model-value="true" :title="terminal ? '重新开启执行记录' : '更新执行进度'" width="min(560px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')">
    <form v-field-errors="formFeedback" class="identity-form" :aria-busy="busy" @submit.prevent="save">
      <p>{{ work.name }}</p><p v-if="error" class="identity-error" role="alert">{{ error }}</p>
      <label>执行状态<select name="status" v-model="status"><option v-for="s in states" :key="s" :value="s">{{ stateLabels[s] }}</option></select></label>
      <label>进度（%）<input name="progress" v-model.number="progress" type="number" required min="0" :max="['IN_PROGRESS','BLOCKED'].includes(status) ? 99 : 100" step="1" :readonly="['NOT_STARTED','COMPLETED'].includes(status)" /></label>
      <details><summary>执行备注（选填）</summary><label>执行结果<textarea name="result" v-model="result" maxlength="3000" rows="3" /></label></details>
      <label v-if="terminal">重新开启原因<select name="reason" v-model="reason"><option value="">请选择（选填）</option><option>继续推进</option><option>补充遗漏工作</option><option>更正完成状态</option></select></label>
      <label v-if="needsConfirmation" class="project-check"><input name="confirmed" v-model="confirmed" required type="checkbox" />确认{{ terminal ? '重新开启此记录' : '取消此事项' }}</label>
      <div class="identity-actions"><button type="button" class="secondary-action" :disabled="busy" @click="emit('close')">返回</button><button class="primary-action" :disabled="busy || (needsConfirmation && !confirmed)">{{ busy ? '提交中…' : '保存进度' }}</button></div>
    </form>
  </el-dialog>
</template>
