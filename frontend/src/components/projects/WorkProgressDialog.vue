<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
// 现有业务表单使用 Art 容器，字段名称、原生校验及提交权限沿用本组件的处理。
import { useFormFeedback } from "../../composables/useFormFeedback";
import { computed, ref, watch } from "vue";
import { executionApi, kindLabels, stateLabels, type WorkRecord, type WorkState } from "../../api/execution";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();

/** 普通进度直接保存，结果直接填写；终态重开及取消仍需确认，服务端继续限制管理权限。 */
const props = defineProps<{ projectId: string; work: WorkRecord; canManage: boolean }>();
const emit = defineEmits<{ close: []; saved: [] }>();
const terminal = ["COMPLETED", "CANCELLED"].includes(props.work.status);
const status = ref<WorkState>(terminal ? "NOT_STARTED" : props.work.status), progress = ref(terminal ? 0 : props.work.progress);
const result = ref(props.work.result), reason = ref(""), busy = ref(false), error = ref(""), confirmed = ref(false);
const needsConfirmation = computed(() => terminal || status.value === "CANCELLED");
const states = computed(() => (Object.keys(stateLabels) as WorkState[]).filter(s => terminal ? s === "NOT_STARTED" : (s !== "CANCELLED" || (props.canManage && ["TASK","EXECUTION","ISSUE"].includes(props.work.kind))) && (s !== "BLOCKED" || ["TASK", "ISSUE"].includes(props.work.kind))));
watch(status, value => { if (value === "COMPLETED") progress.value = 100; else if (value === "NOT_STARTED") progress.value = 0; else if (progress.value === 100) progress.value = 99; });
async function save() {
  if (busy.value || (needsConfirmation.value && !confirmed.value)) return; busy.value = true; error.value = "";
  try { await executionApi.progress(props.projectId, props.work.id, { revision: props.work.revision, status: status.value, progress: progress.value, result: result.value, reason: reason.value }); emit("saved"); }
  catch (cause) { error.value = formFeedback.message(cause, "进度提交失败，请刷新核对后重试。"); }
  finally { busy.value = false; }
}
</script>

<template>
  <el-dialog :model-value="true" :title="terminal ? $t('重新开启执行记录') : $t('更新执行进度')" width="min(560px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')">
    <ArtForm v-field-errors="formFeedback" class="identity-form" :aria-busy="busy" @submit.prevent="save">
      <p>{{ work.name }}</p><p v-if="error" class="identity-error" role="alert">{{ $t(error) }}</p>
      <label>{{ $t("执行状态") }}<ArtSelect name="status" v-model="status"><option v-for="s in states" :key="s" :value="s">{{ $t(stateLabels[s]) }}</option></ArtSelect></label>
      <label>{{ $t("进度（%）") }}<input name="progress" v-model.number="progress" type="number" required min="0" :max="['IN_PROGRESS','BLOCKED'].includes(status) ? 99 : 100" step="1" :readonly="['NOT_STARTED','COMPLETED'].includes(status)" /></label>
      <label>{{ $t("执行结果") }}<textarea name="result" v-model="result" maxlength="3000" rows="3" /></label>

      <p v-if="status==='CANCELLED'" class="identity-muted">{{ $t("取消后保留历史记录；取消的任务不计入完成率。") }}</p>
      <label v-if="needsConfirmation" class="project-check"><input name="confirmed" v-model="confirmed" required type="checkbox" />{{ $t("确认") }}{{ terminal ? $t("重新开启此记录") : $t("取消此")+$t(kindLabels[work.kind]) }}</label>
      <div class="identity-actions"><button type="button" class="secondary-action" :disabled="busy" @click="emit('close')">{{ $t("返回") }}</button><button class="primary-action" :disabled="busy || (needsConfirmation && !confirmed)">{{ busy ? $t("提交中…") : $t("保存进度") }}</button></div>
    </ArtForm>
  </el-dialog>
</template>
