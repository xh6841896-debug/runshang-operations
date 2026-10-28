<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { ref } from "vue";
import { ApiError } from "../api/http";
import { recycleApi, type RecycleKind } from "../api/recycle-bin";

// 三类记录共用一次明确确认；移入成功后交由所属页面更新列表，不在客户端伪造删除结果。
const props = defineProps<{ kind: RecycleKind; id: string; name: string; revision: number }>();
const emit = defineEmits<{ close: []; saved: [] }>();
const busy = ref(false), error = ref("");
async function trash() {
  if (busy.value) return;
  busy.value = true; error.value = "";
  try { await recycleApi.trash(props.kind, props.id, props.revision); emit("saved"); }
  catch (cause) { error.value = cause instanceof ApiError ? cause.message : "移入回收站失败，请重试。"; }
  finally { busy.value = false; }
}
</script>
<template>
  <el-dialog :model-value="true" append-to-body :title="$t('移入回收站')" width="min(460px, calc(100vw - 24px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')">
    <p>{{ $t("将“") }}{{ name }}{{ $t("”移入回收站？") }}</p><p class="identity-muted">{{ $t("移入后可在回收站恢复。") }}</p>
    <p v-if="error" class="identity-error" role="alert">{{ $t(error) }}</p>
    <template #footer><div class="identity-actions"><button class="secondary-action" :disabled="busy" @click="emit('close')">{{ $t("取消") }}</button><button class="primary-action" :disabled="busy" @click="trash">{{ busy ? $t("正在移入…") : $t("确认移入") }}</button></div></template>
  </el-dialog>
</template>
