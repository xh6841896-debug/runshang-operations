<script setup lang="ts">
import { useTransientMessage } from "../../composables/useTransientMessage";
import { onMounted, ref } from "vue";
import { ApiError } from "../../api/http";
import { executionApi, type WorkLog, type WorkRecord } from "../../api/execution";
import type { PageResult } from "../../api/projects";
import PageState from "../PageState.vue";

/** 过程记录按页读取并只允许追加，历史记录不提供编辑或删除入口。 */
const props = defineProps<{ projectId: string; work: WorkRecord }>();
const emit = defineEmits<{ close: [] }>();
const data = ref<PageResult<WorkLog>>(), page = ref(0), busy = ref(false), saving = ref(false), error = ref(""), content = ref(""), notice = useTransientMessage();
async function load() { busy.value = true; error.value = ""; data.value = undefined; try { data.value = await executionApi.logs(props.projectId, props.work.id, page.value); } catch (cause) { error.value = cause instanceof ApiError ? cause.message : "过程日志加载失败。"; } finally { busy.value = false; } }
async function save() {
  if (saving.value) return; saving.value = true; error.value = "";
  try { await executionApi.log(props.projectId, props.work.id, content.value); content.value = ""; notice.value = "过程日志已追加。"; page.value = 0; await load(); }
  catch (cause) { error.value = cause instanceof ApiError ? cause.message : "日志提交失败。"; }
  finally { saving.value = false; }
}
function turn(value: number) { page.value = value; void load(); }
onMounted(load);
</script>

<template>
  <el-dialog :model-value="true" title="过程日志" width="min(680px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!saving" :show-close="!saving" @close="emit('close')">
    <p>{{ work.name }}</p><p v-if="notice" role="status" class="identity-notice">{{ notice }}</p>
    <p v-if="error" role="alert" class="identity-error">{{ error }} <button class="identity-link" @click="load">重新读取</button></p>
    <PageState v-if="busy" kind="loading" title="正在读取过程日志" />
    <template v-else-if="data"><p v-if="!data.items.length" class="project-empty-inline">暂无过程日志。</p><ol v-else class="execution-logs"><li v-for="entry in data.items" :key="entry.id"><p>{{ entry.content }}</p><small>{{ entry.actorName }} · {{ new Date(entry.occurredAt).toLocaleString('zh-CN') }}</small></li></ol><div v-if="data.total > 25" class="identity-actions"><button class="secondary-action" :disabled="page === 0" @click="turn(page - 1)">上一页</button><span>第 {{ page + 1 }} 页 / 共 {{ data.total }} 条</span><button class="secondary-action" :disabled="(page + 1) * 25 >= data.total" @click="turn(page + 1)">下一页</button></div></template>
    <form v-if="work.canExecute && !['COMPLETED','CANCELLED'].includes(work.status)" class="identity-form execution-log-form" @submit.prevent="save"><label>追加过程记录<textarea v-model="content" required maxlength="3000" rows="4" /></label><p class="identity-muted">提交后保留原文；如需更正，请追加说明。</p><button class="primary-action" :disabled="saving || busy">{{ saving ? '提交中…' : '追加日志' }}</button></form>
  </el-dialog>
</template>
