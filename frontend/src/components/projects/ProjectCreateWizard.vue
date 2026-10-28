<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
// 表单容器直接换为 ArtForm，原字段校验、提交事件和服务端权限保持在本业务组件。
import { useFormDraft } from "../../composables/useFormDraft";
import FormDraftNotice from "../FormDraftNotice.vue";
import { useFormExit } from "../../composables/useFormExit";
import { useFormFeedback } from "../../composables/useFormFeedback";
import { computed, nextTick, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { ApiError } from "../../api/http";
import { projectApi, moduleLabels, type ProjectCatalog, type ProjectOptions, type ProjectDetails } from "../../api/projects";
import { useAuthStore } from "../../stores/auth";
import ProjectTypeEditor from "./ProjectTypeEditor.vue";
import TemplatesView from "../../views/TemplatesView.vue";
import PageState from "../PageState.vue";
import ProjectDetailsFields from "./ProjectDetailsFields.vue";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();

/** 名称和类型即可创建；组织与负责人默认本人，业务资料直接填写，不依赖模板发布。 */
const emit = defineEmits<{ close: [] }>();
const router = useRouter(), auth = useAuthStore();
// 类型维护必须同时具备管理员角色及类型权限，前端入口不替代服务端鉴权。
const canManageTypes = computed(() => auth.user?.roles.includes("SYSTEM_ADMIN") && auth.can("template:manage"));
const addingType = ref(false), managingTypes = ref(false), refreshingTypes = ref(false), typeError = ref(""), typeNotice = ref("");
const typeEditing=ref(false);
let pendingTypeId = "";
// 只更新类型目录，不重新挂载创建表单；刷新失败可重试，已填资料始终保留。
async function refreshTypes(savedId?: string) {
  if (savedId) pendingTypeId = savedId;
  refreshingTypes.value = true; typeError.value = "";
  try {
    catalog.value = await projectApi.catalog();
    const target = pendingTypeId || typeId.value;
    typeId.value = catalog.value.types.some(type => type.id === target) ? target : "";
    typeNotice.value = pendingTypeId ? (typeId.value ? "类型已保存并选中。" : "类型已保存，但未启用，请选择可用类型。") : "";
    pendingTypeId = "";
  } catch { typeError.value = "类型列表更新失败，请重试。"; }
  finally { refreshingTypes.value = false; }
}
function typeSaved(id: string) { addingType.value = false; void refreshTypes(id); }
const typeId = ref("");
// 使用建项目目录已有的默认模块数据，不读取管理员目录或扩大权限。
const selectedType = computed(() => catalog.value.types.find(type => type.id === typeId.value));
// 空编号由数据库按业务年份原子分配，预览占位不冒充已经占用的正式编号。
const busy = ref(false), loading = ref(true), error = ref(""), loadError = ref("");
const errorBox = ref<HTMLElement>();
const catalog = ref<ProjectCatalog>({ types: [], versions: [] }), options = ref<ProjectOptions>();
const form = ref<ProjectDetails>({ name: "", departmentId: "", managerId: "", serviceUnit: "", region: "", targetAudience: "", objective: "", startDate: null, endDate: null });
const { requestClose, reset: resetDraft } = useFormExit(() => ({form:form.value,typeId:typeId.value}), () => emit("close"));
// 类型目录校验后再恢复草稿，已停用类型不直接用于正式创建。
const draft = useFormDraft({ key: () => "project-create", value: () => ({ form: form.value, typeId: typeId.value }),
  apply: value => { form.value = value.form; typeId.value = catalog.value.types.some(type => type.id === value.typeId) ? value.typeId : ""; } });
async function closeForm() { await draft.flush(); if (draft.isSaved()) emit("close"); else await requestClose(); }
async function load() {
  loading.value = true; loadError.value = "";
  try {
    const [types, directory] = await Promise.all([projectApi.catalog(), projectApi.options()]); catalog.value = types; options.value = directory;
    form.value.departmentId ||= directory.departmentId; form.value.managerId ||= directory.employeeId; resetDraft();
    await draft.load();
  } catch (cause) { loadError.value = formFeedback.message(cause, "创建资料加载失败，请重试。"); }
  finally { loading.value = false; }
}
function chooseType(id: string) { typeId.value = id; }
async function submit() {
  if (busy.value || refreshingTypes.value || typeError.value || !typeId.value || !options.value) return;
  busy.value = true; error.value = "";
  try {
    const id = await projectApi.create({ typeId: typeId.value, details: { ...form.value, startDate: form.value.startDate || null, endDate: form.value.endDate || null } });
    await draft.clear();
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
  <el-dialog :before-close="closeForm" :model-value="true" :title="addingType ? $t('新建项目类型') : managingTypes ? $t('管理项目类型') : $t('新建项目')" width="min(760px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy && !addingType && !managingTypes" :show-close="!busy && !addingType && !managingTypes" @close="emit('close')">
    <PageState v-if="loading" kind="loading" :title="$t('正在准备创建资料')" />
    <PageState v-else-if="loadError" kind="error" :title="$t('加载失败')" :description="$t(loadError)"><button class="secondary-action" @click="load">{{ $t("重试") }}</button></PageState>
    <ArtForm :model="form" v-show="!addingType && !managingTypes" v-field-errors="formFeedback" v-else class="identity-form" :aria-busy="busy" @submit.prevent="submit">
      <p v-if="error" ref="errorBox" role="alert" tabindex="-1" class="identity-error">{{ $t(error) }}</p>
      <FormDraftNotice :draft="draft" />
      <fieldset class="create-choice-group" :disabled="busy || refreshingTypes"><legend>{{ $t("项目类型") }}</legend>
        <div v-if="canManageTypes" class="type-actions"><button type="button" class="identity-link" @click="addingType=true">{{ $t("新建类型") }}</button><button type="button" class="identity-link" @click="managingTypes=true">{{ $t("管理类型") }}</button></div><div class="project-choices"><button v-for="type in catalog.types" :key="type.id" type="button" class="project-choice" :class="{selected:typeId===type.id}" :aria-pressed="typeId===type.id" @click="chooseType(type.id)">{{ type.name }}</button></div></fieldset>
      <p v-if="selectedType?.modules" class="identity-muted">{{ $t("默认启用：") }}{{ $t(selectedType.modules.length ? selectedType.modules.map(module=>$t(moduleLabels[module])).join("、") : $t("通用项目模块")) }}</p>
      <p v-if="refreshingTypes" role="status">{{ $t("正在更新类型…") }}</p>
      <p v-if="typeNotice" role="status">{{ typeNotice }}</p>
      <p v-if="typeError" role="alert" class="identity-error">{{ $t(typeError) }} <button type="button" class="identity-link" @click="refreshTypes()">{{ $t("重试加载类型") }}</button></p>
      <PageState v-if="!catalog.types.length" kind="empty" :title="$t('暂无可用项目类型')" :description="canManageTypes ? $t('请先新建类型。') : $t('请联系管理员配置项目类型。')" />
      <ProjectDetailsFields v-if="options" v-model="form" :options="options" />
      <div class="project-wizard-actions"><button type="button" class="secondary-action" :disabled="busy" @click="closeForm">{{ $t("取消") }}</button><button class="primary-action" :disabled="busy || refreshingTypes || !!typeError || !typeId || !form.name.trim()">{{ busy?$t("创建中…"):$t("创建项目") }}</button></div>
    </ArtForm>
    <ProjectTypeEditor v-if="canManageTypes && addingType" embedded @close="addingType=false" @saved="typeSaved" />
    <template v-if="canManageTypes && managingTypes"><TemplatesView embedded @editing-change="value=>typeEditing=value" @changed="refreshTypes()" /><div v-if="!typeEditing" class="identity-actions"><button type="button" class="secondary-action" @click="managingTypes=false">{{ $t("返回新建项目") }}</button></div></template>
  </el-dialog>
</template>
<style scoped>
/* 直接选择替代多步向导，避免重复确认；必填信息始终可见。 */
.create-choice-group{border:0;padding:0;margin:0}.create-choice-group legend{font-weight:600;margin-bottom:10px}.project-choice{min-height:44px}.project-choices{gap:10px}
.type-actions{display:flex;gap:20px;margin-bottom:12px}.create-choice-group:disabled{opacity:.65}
</style>
