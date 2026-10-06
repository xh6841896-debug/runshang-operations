<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { ApiError } from "../../api/http";
import { projectApi, type ProjectCatalog, type ProjectOptions, type ProjectDetails } from "../../api/projects";
import PageState from "../PageState.vue";
import ProjectDetailsFields from "./ProjectDetailsFields.vue";

/** 单页创建保留类型与模板的主动选择；立项必填资料直接呈现，负责人默认本人。 */
const emit = defineEmits<{ close: [] }>();
const router = useRouter();
const typeId = ref(""), versionId = ref("");
const busy = ref(false), loading = ref(true), error = ref(""), loadError = ref("");
const errorBox = ref<HTMLElement>();
const catalog = ref<ProjectCatalog>({ types: [], versions: [] }), options = ref<ProjectOptions>();
const form = ref<ProjectDetails>({ name: "", departmentId: "", managerId: "", serviceUnit: "", region: "", targetAudience: "", objective: "", startDate: null, endDate: null });
const available = computed(() => catalog.value.versions.filter(version => version.typeId === typeId.value));
const selected = computed(() => available.value.find(version => version.id === versionId.value));
async function load() {
  loading.value = true; loadError.value = "";
  try {
    const [types, directory] = await Promise.all([projectApi.catalog(), projectApi.options()]); catalog.value = types; options.value = directory;
    form.value.departmentId ||= directory.departmentId; form.value.managerId ||= directory.employeeId;
  } catch (cause) { loadError.value = cause instanceof ApiError ? cause.message : "创建资料加载失败，请重试。"; }
  finally { loading.value = false; }
}
function chooseType(id: string) { typeId.value = id; versionId.value = ""; }
async function submit() {
  if (busy.value || !selected.value || !options.value) return;
  busy.value = true; error.value = "";
  try {
    const id = await projectApi.create({ typeId: typeId.value, templateVersionId: versionId.value, details: { ...form.value, startDate: form.value.startDate || null, endDate: form.value.endDate || null }, reason: "创建项目草稿" });
    emit("close"); await router.push({ name: "project-detail", params: { id }, query: { created: "1" } });
  } catch (cause) {
    error.value = cause instanceof ApiError ? cause.message : "请求未完成，请先核对项目列表后再重试。";
    if (cause instanceof ApiError && cause.code === "TEMPLATE_UNAVAILABLE") { versionId.value = ""; await load(); }
    await nextTick(); errorBox.value?.focus();
  } finally { busy.value = false; }
}
onMounted(load);
</script>

<template>
  <el-dialog :model-value="true" title="新建项目" width="min(760px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')">
    <PageState v-if="loading" kind="loading" title="正在准备创建资料" />
    <PageState v-else-if="loadError" kind="error" title="加载失败" :description="loadError"><button class="secondary-action" @click="load">重试</button></PageState>
    <form v-else class="identity-form" :aria-busy="busy" @submit.prevent="submit">
      <p v-if="error" ref="errorBox" role="alert" tabindex="-1" class="identity-error">{{ error }}</p>
      <fieldset class="create-choice-group"><legend>项目类型</legend><div class="project-choices"><button v-for="type in catalog.types" :key="type.id" type="button" class="project-choice" :class="{selected:typeId===type.id}" :aria-pressed="typeId===type.id" @click="chooseType(type.id)">{{ type.name }}</button></div></fieldset>
      <fieldset v-if="typeId" class="create-choice-group"><legend>项目模板</legend><div class="project-choices"><button v-for="version in available" :key="version.id" type="button" class="project-choice" :class="{selected:versionId===version.id}" :aria-pressed="versionId===version.id" @click="versionId=version.id"><strong>{{ version.snapshot.templateName }}</strong><span>{{ version.snapshot.description }}</span></button></div><p v-if="!available.length">此类型暂无可用模板，请联系管理员。</p></fieldset>
      <ProjectDetailsFields v-if="options" v-model="form" :options="options" initiation />
      <div class="project-wizard-actions"><button type="button" class="secondary-action" :disabled="busy" @click="emit('close')">取消</button><button class="primary-action" :disabled="busy || !selected">{{ busy?'创建中…':'创建项目' }}</button></div>
    </form>
  </el-dialog>
</template>
<style scoped>
/* 直接选择替代多步向导，避免重复确认；必填信息始终可见。 */
.create-choice-group{border:0;padding:0;margin:0}.create-choice-group legend{font-weight:600;margin-bottom:10px}.project-choice{min-height:44px}.project-choices{gap:10px}
</style>
