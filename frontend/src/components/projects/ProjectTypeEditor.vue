<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
// 表单容器直接换为 ArtForm，原字段校验、提交事件和服务端权限保持在本业务组件。
import CustomMaterialModulesEditor from "./CustomMaterialModulesEditor.vue";
import type { CustomMaterialModule } from "../../api/projects";
import { useFormFeedback } from "../../composables/useFormFeedback";
import { ElDialog } from "element-plus";
import { useFormExit } from "../../composables/useFormExit";
import { nextTick, reactive, ref, watch } from "vue";
import { templateApi, moduleLabels, confirmationLabels, type ProjectType, type ProjectModule, type Status } from "../../api/projects";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();

/** 类型保存即可用于建项目；编码由服务端生成，默认模块变更只影响后续新项目。 */
const props = defineProps<{ record?: ProjectType; embedded?: boolean }>();
const emit = defineEmits<{ close: []; saved: [id: string] }>();
const form = reactive({ code: "", name: "", description: "", status: "ACTIVE" as Status, sortOrder: 0, revision: undefined as number | undefined, customModules: [] as CustomMaterialModule[], modules: [] as ProjectModule[], confirmationRole: "SYSTEM_ADMIN" as keyof typeof confirmationLabels });
if (props.record) Object.assign(form, props.record, { modules: [...(props.record.modules || [])], customModules: (props.record.customModules || []).map(module=>({...module})) });
const { requestClose } = useFormExit(() => form, () => emit("close"));
const busy = ref(false), error = ref("");
const errorBox = ref<HTMLElement>();
// 勾选依赖模块时自动补齐父模块；取消活动或名单同时取消依赖项，服务端仍独立校验。
watch(() => [...form.modules], (current, previous) => {
  if (previous.includes("activities") && !current.includes("activities")) form.modules = current.filter(module => module === "enterpriseService");
  else if (previous.includes("roster") && !current.includes("roster")) form.modules = current.filter(module => module !== "attendance");
  else {
    if (current.some(module => ["lecturers", "roster", "attendance", "evaluation"].includes(module)) && !current.includes("activities")) form.modules.push("activities");
    if (current.includes("attendance") && !current.includes("roster")) form.modules.push("roster");
  }
});
async function save() {
  if (busy.value) return;
  busy.value = true; error.value = "";
  // 回传真实标识供创建流程刷新目录并选中，服务端继续负责角色、权限及版本校验。
  try { const id = await templateApi.saveType(props.record?.id, { ...form, reason: "" }); emit("saved", id); }
  catch (cause) { error.value = formFeedback.message(cause, "保存失败，请重试。"); await nextTick(); if (!Object.keys(formFeedback.errors.value).length) errorBox.value?.focus(); }
  finally { busy.value = false; }
}
</script>

<template>
  <!-- 内嵌模式复用同一表单与权限接口，不产生第二层对话框。 -->
  <component :is="embedded ? 'section' : ElDialog" :before-close="requestClose" append-to-body :model-value="true" :title="record ? $t('编辑项目类型') : $t('新建项目类型')" width="min(620px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')">
    <h3 v-if="embedded">{{ record ? $t("编辑项目类型") : $t("新建项目类型") }}</h3>
    <ArtForm :model="form" v-field-errors="formFeedback" class="identity-form" :aria-busy="busy" @submit.prevent="save">
      <p v-if="error" ref="errorBox" role="alert" tabindex="-1" class="identity-error">{{ $t(error) }}</p>
      <label>{{ $t("类型名称") }}<input name="name" v-model="form.name" required maxlength="100" /></label>
      <fieldset class="execution-collaborators"><legend>{{ $t("默认模块") }}</legend><label v-for="(label, key) in moduleLabels" :key="key" class="project-check"><input name="modules" v-model="form.modules" type="checkbox" :value="key" />{{ $t(label) }}</label></fieldset>
      <CustomMaterialModulesEditor v-model="form.customModules" :disabled="busy" />
      <label>{{ $t("默认确认角色") }}<ArtSelect name="confirmationRole" v-model="form.confirmationRole"><option v-for="(name, key) in confirmationLabels" :key="key" :value="key">{{ $t(name) }}</option></ArtSelect></label>
      <div><div class="identity-fields"><label>{{ $t("使用状态") }}<ArtSelect name="status" v-model="form.status"><option value="ACTIVE">{{ $t("启用") }}</option><option value="DISABLED">{{ $t("停用") }}</option></ArtSelect></label></div></div>
      <p v-if="record && form.status === 'DISABLED'" class="identity-notice">{{ $t("停用后不能用于新建项目，已有项目保持不变。") }}</p>
      <div class="identity-actions"><button type="button" class="secondary-action" :disabled="busy" @click="requestClose">{{ $t("取消") }}</button><button class="primary-action" :disabled="busy">{{ busy ? $t("保存中…") : $t("保存类型") }}</button></div>
    </ArtForm>
  </component>
</template>
