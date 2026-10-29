<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { dateLocale } from "../../locales";
// 语言只作用于日期和操作提示，不改变业务状态值、记录正文或提交数据。

// 现有业务表单使用 Art 容器，字段名称、原生校验及提交权限沿用本组件的处理。
// 列表新打开时采用当前员工默认条数，分页查询仍由原接口校验权限。
import { useDefaultPageSize } from "../../composables/useUserPreferences";
import { useFormFeedback } from "../../composables/useFormFeedback";
import PaginationControl from "../PaginationControl.vue";

import { useTransientMessage } from "../../composables/useTransientMessage";
import { onMounted, ref } from "vue";
import { executionApi, type WorkLog, type WorkRecord } from "../../api/execution";
import type { PageResult } from "../../api/projects";
import PageState from "../PageState.vue";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();

/** 过程记录按页读取并只允许追加，历史记录不提供编辑或删除入口。 */
const props = defineProps<{ projectId: string; work: WorkRecord }>();
const emit = defineEmits<{ close: [] }>();
const data = ref<PageResult<WorkLog>>(), page = ref(0), pageSize = useDefaultPageSize(), busy = ref(false), saving = ref(false), error = ref(""), content = ref(""), notice = useTransientMessage();
async function load() { busy.value = true; error.value = ""; data.value = undefined; try { data.value = await executionApi.logs(props.projectId, props.work.id, page.value, pageSize.value); } catch (cause) { error.value = formFeedback.message(cause, "过程日志加载失败。"); } finally { busy.value = false; } }
async function save() {
  if (saving.value) return; saving.value = true; error.value = "";
  try { await executionApi.log(props.projectId, props.work.id, content.value); content.value = ""; notice.value = "过程日志已追加。"; page.value = 0; await load(); }
  catch (cause) { error.value = formFeedback.message(cause, "日志提交失败。"); }
  finally { saving.value = false; }
}
onMounted(load);
// 换页与调整条数共用加载入口，修改条数时由控件归零页码。
function changePageSize(next: number, size: number) { page.value = next; pageSize.value = size; void load(); }
</script>

<template>
  <el-dialog :model-value="true" :title="$t('过程日志')" width="min(680px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!saving" :show-close="!saving" @close="emit('close')">
    <p>{{ work.name }}</p>
    <p v-if="error" role="alert" class="identity-error">{{ $t(error) }} <button class="identity-link" @click="load">{{ $t("重新读取") }}</button></p>
    <PageState v-if="busy" kind="loading" :title="$t('正在读取过程日志')" />
    <template v-else-if="data"><p v-if="!data.items.length" class="project-empty-inline">{{ $t("暂无过程日志。") }}</p><ol v-else class="execution-logs"><li v-for="entry in data.items" :key="entry.id"><p>{{ entry.content }}</p><small>{{ entry.actorName }} · {{ new Date(entry.occurredAt).toLocaleString(dateLocale()) }}</small></li></ol><PaginationControl :page="page" :page-size="pageSize" :total="data.total" :busy="busy" @change="changePageSize" /></template>
    <ArtForm v-field-errors="formFeedback" v-if="work.canExecute && !['COMPLETED','CANCELLED'].includes(work.status)" class="identity-form execution-log-form" @submit.prevent="save"><label>{{ $t("追加过程记录") }}<textarea name="content" v-model="content" required maxlength="3000" rows="4" /></label><p class="identity-muted">{{ $t("提交后保留原文；如需更正，请追加说明。") }}</p><button class="primary-action" :disabled="saving || busy">{{ saving ? $t("提交中…") : $t("追加日志") }}</button></ArtForm>
  </el-dialog>
</template>
