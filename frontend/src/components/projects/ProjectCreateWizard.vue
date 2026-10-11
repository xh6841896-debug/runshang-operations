<script setup lang="ts">
import { useFormFeedback } from "../../composables/useFormFeedback";
import { nextTick, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { ApiError } from "../../api/http";
import { projectApi, type ProjectCatalog, type ProjectOptions, type ProjectDetails } from "../../api/projects";
import PageState from "../PageState.vue";
import ProjectDetailsFields from "./ProjectDetailsFields.vue";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();

/** 名称和类型即可创建；组织与负责人默认本人，业务资料直接填写，不依赖模板发布。 */
const emit = defineEmits<{ close: [] }>();
const router = useRouter();
const typeId = ref(""), code = ref("");
// 空编号由数据库按业务年份原子分配，预览占位不冒充已经占用的正式编号。
const codeExample = "RS-" + new Date().toLocaleDateString("en", { timeZone: "Asia/Shanghai", year: "numeric" }) + "-001";
const busy = ref(false), loading = ref(true), error = ref(""), loadError = ref("");
const errorBox = ref<HTMLElement>();
const catalog = ref<ProjectCatalog>({ types: [], versions: [] }), options = ref<ProjectOptions>();
const form = ref<ProjectDetails>({ name: "", departmentId: "", managerId: "", serviceUnit: "", region: "", targetAudience: "", objective: "", startDate: null, endDate: null });
async function load() {
  loading.value = true; loadError.value = "";
  try {
    const [types, directory] = await Promise.all([projectApi.catalog(), projectApi.options()]); catalog.value = types; options.value = directory;
    form.value.departmentId ||= directory.departmentId; form.value.managerId ||= directory.employeeId;
  } catch (cause) { loadError.value = formFeedback.message(cause, "创建资料加载失败，请重试。"); }
  finally { loading.value = false; }
}
function chooseType(id: string) { typeId.value = id; }
async function submit() {
  if (busy.value || !typeId.value || !options.value) return;
  busy.value = true; error.value = "";
  try {
    const id = await projectApi.create({ code: code.value.trim(), typeId: typeId.value, details: { ...form.value, startDate: form.value.startDate || null, endDate: form.value.endDate || null } });
    emit("close"); await router.push({ name: "project-detail", params: { id }, query: { created: "1" } });
  } catch (cause) {
    error.value = formFeedback.message(cause, "请求未完成，请先核对项目列表后再重试。");
    if (cause instanceof ApiError && cause.code === "PROJECT_TYPE_UNAVAILABLE") { typeId.value = ""; await load(); }
    await nextTick(); if (error.value && !Object.keys(formFeedback.errors.value).length) errorBox.value?.focus();
  } finally { busy.value = false; }
}
onMounted(load);
</script>

<template>
  <el-dialog :model-value="true" title="新建项目" width="min(760px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')">
    <PageState v-if="loading" kind="loading" title="正在准备创建资料" />
    <PageState v-else-if="loadError" kind="error" title="加载失败" :description="loadError"><button class="secondary-action" @click="load">重试</button></PageState>
    <form v-field-errors="formFeedback" v-else class="identity-form" :aria-busy="busy" @submit.prevent="submit">
      <p v-if="error" ref="errorBox" role="alert" tabindex="-1" class="identity-error">{{ error }}</p>
      <fieldset class="create-choice-group"><legend>项目类型</legend><div class="project-choices"><button v-for="type in catalog.types" :key="type.id" type="button" class="project-choice" :class="{selected:typeId===type.id}" :aria-pressed="typeId===type.id" @click="chooseType(type.id)">{{ type.name }}</button></div></fieldset>
      <PageState v-if="!catalog.types.length" kind="empty" title="暂无可用项目类型" />
      <label for="new-project-code">项目编号<input name="code" id="new-project-code" aria-describedby="project-number-hint" v-model="code" maxlength="64" pattern="[A-Za-z0-9][A-Za-z0-9_-]{0,63}" :placeholder="codeExample + '（留空自动生成）'" /></label><small id="project-number-hint">留空自动生成，或填写自定义编号。</small>
      <ProjectDetailsFields v-if="options" v-model="form" :options="options" />
      <div class="project-wizard-actions"><button type="button" class="secondary-action" :disabled="busy" @click="emit('close')">取消</button><button class="primary-action" :disabled="busy || !typeId || !form.name.trim()">{{ busy?'创建中…':'创建项目' }}</button></div>
    </form>
  </el-dialog>
</template>
<style scoped>
/* 直接选择替代多步向导，避免重复确认；必填信息始终可见。 */
.create-choice-group{border:0;padding:0;margin:0}.create-choice-group legend{font-weight:600;margin-bottom:10px}.project-choice{min-height:44px}.project-choices{gap:10px}
</style>
