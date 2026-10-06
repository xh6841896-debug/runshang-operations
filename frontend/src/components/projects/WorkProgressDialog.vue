<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ApiError } from "../../api/http";
import { executionApi, stateLabels, type WorkRecord, type WorkState } from "../../api/execution";

/** 本人执行入口只发送进度和结果；终态重开限管理者，并强制填写原因和二次确认。 */
const props = defineProps<{ projectId: string; work: WorkRecord; canManage: boolean }>();
const emit = defineEmits<{ close: []; saved: [] }>();
const terminal = ["COMPLETED", "CANCELLED"].includes(props.work.status);
const status = ref<WorkState>(terminal ? "NOT_STARTED" : props.work.status), progress = ref(terminal ? 0 : props.work.progress);
const result = ref(props.work.result), reason = ref(""), busy = ref(false), error = ref(""), confirmed = ref(false);
const states = computed(() => (Object.keys(stateLabels) as WorkState[]).filter(s => terminal ? s === "NOT_STARTED" : (s !== "CANCELLED" || (props.canManage && props.work.kind === "EXECUTION")) && (s !== "BLOCKED" || ["TASK", "ISSUE"].includes(props.work.kind))));
watch(status, value => { if (value === "COMPLETED") progress.value = 100; else if (value === "NOT_STARTED") progress.value = 0; else if (progress.value === 100) progress.value = 99; });
async function save() {
  if (busy.value || !confirmed.value) return; busy.value = true; error.value = "";
  try { await executionApi.progress(props.projectId, props.work.id, { revision: props.work.revision, status: status.value, progress: progress.value, result: result.value, reason: reason.value }); emit("saved"); }
  catch (cause) { error.value = cause instanceof ApiError ? cause.message : "进度提交失败，请刷新核对后重试。"; }
  finally { busy.value = false; }
}
</script>

<template>
  <el-dialog :model-value="true" :title="terminal ? '重新开启执行记录' : '更新执行进度'" width="min(560px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')">
    <form class="identity-form" :aria-busy="busy" @submit.prevent="save">
      <p>{{ work.name }}</p><p v-if="error" class="identity-error" role="alert">{{ error }}</p>
      <label>执行状态<select v-model="status"><option v-for="s in states" :key="s" :value="s">{{ stateLabels[s] }}</option></select></label>
      <label>进度（%）<input v-model.number="progress" type="number" required min="0" :max="['IN_PROGRESS','BLOCKED'].includes(status) ? 99 : 100" step="1" :readonly="['NOT_STARTED','COMPLETED'].includes(status)" /></label>
      <label>执行结果<textarea v-model="result" :required="status === 'COMPLETED'" maxlength="3000" rows="4" /></label>
      <label>操作原因<textarea v-model="reason" required maxlength="1000" rows="2" /></label>
      <label class="project-check"><input v-model="confirmed" required type="checkbox" />已核对状态、进度及结果</label>
      <div class="identity-actions"><button type="button" class="secondary-action" :disabled="busy" @click="emit('close')">返回</button><button class="primary-action" :disabled="busy || !confirmed">{{ busy ? '提交中…' : '确认更新' }}</button></div>
    </form>
  </el-dialog>
</template>
