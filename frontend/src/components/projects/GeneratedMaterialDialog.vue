<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
// 现有业务表单使用 Art 容器，字段名称、原生校验及提交权限沿用本组件的处理。
// 列表新打开时采用当前员工默认条数，分页查询仍由原接口校验权限。
import { useDefaultPageSize } from "../../composables/useUserPreferences";
import { useFormFeedback } from "../../composables/useFormFeedback";
import PaginationControl from "../PaginationControl.vue";
import { onMounted, ref } from "vue";
import { apiRequest } from "../../api/http";
import { materialApi, type MaterialItem } from "../../api/materials";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();
/** 名单与签到表由服务端按当前筛选生成；只提交目标材料，不接触文件对象键或签名地址。 */
const props = defineProps<{ projectId: string; activityId: string; activityName: string; kind: "ROSTER" | "ATTENDANCE"; subjectId?: string; search: string; status: string }>();
const emit = defineEmits<{ close: []; saved: [] }>();
const name = ref(`${props.activityName}·${props.kind === "ROSTER" ? "活动名单" : "签到表"}`.slice(0, 160));
const materialId = ref(""), rows = ref<MaterialItem[]>([]), page = ref(0), pageSize = useDefaultPageSize(), total = ref(0), busy = ref(false), error = ref("");
async function load() {
  busy.value = true; error.value = "";
  try { const data = await materialApi.list(props.projectId, page.value, pageSize.value); rows.value = data.items; total.value = data.total; }
  catch (cause) { error.value = formFeedback.message(cause, "材料清单读取失败。"); }
  finally { busy.value = false; }
}
function changePage(value: number, size: number) { page.value = value; pageSize.value = size; materialId.value = ""; void load(); }
async function archive() {
  if (busy.value) return; busy.value = true; error.value = "";
  try {
    const target = rows.value.find(item => item.id === materialId.value);
    await apiRequest(`/projects/${props.projectId}/generated-materials`, { method: "POST", body: JSON.stringify({ kind: props.kind, activityId: props.activityId, subjectId: props.subjectId || null, search: props.search, status: props.status, name: target?.name || name.value, materialId: target?.id || null, revision: target?.revision ?? null }) });
    emit("saved");
  } catch (cause) { error.value = formFeedback.message(cause, "归档失败，请重试。"); }
  finally { busy.value = false; }
}
onMounted(load);
</script>
<template>
  <el-dialog :model-value="true" :title="$t('归档到项目材料')" width="min(580px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')">
    <ArtForm v-field-errors="formFeedback" class="identity-form" @submit.prevent="archive">
      <p v-if="error" role="alert" class="identity-error">{{ $t(error) }}</p>
      <label>{{ $t("归档到") }}<ArtSelect name="materialId" v-model="materialId" :disabled="busy"><option value="">{{ $t("新增材料") }}</option><option v-for="item in rows.filter(row => !row.supplementary && !['COMPLETED','EXEMPT'].includes(row.status) && !!row.categoryId && (!row.activityId || row.activityId === activityId))" :key="item.id" :value="item.id">{{ item.name }}</option></ArtSelect></label>
      <PaginationControl :page="page" :page-size="pageSize" :total="total" :busy="busy" @change="changePage" />
      <label v-if="!materialId">{{ $t("材料名称") }}<input name="name" v-model="name" required maxlength="160" /></label>
      <button class="primary-action" :disabled="busy">{{ busy ? $t("归档中…") : $t("生成并归档") }}</button>
    </ArtForm>
  </el-dialog>
</template>
