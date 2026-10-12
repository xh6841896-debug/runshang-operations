<script setup lang="ts">
import { useFormFeedback } from "../../composables/useFormFeedback";
import { nextTick, reactive, ref } from "vue";
import { emptyDefinition, moduleLabels, confirmationLabels, templateApi, type ProjectModule, type ProjectTemplate, type ProjectType, type Status } from "../../api/projects";
import TemplatePlanEditor from "./TemplatePlanEditor.vue";
import TemplateRequirementsEditor from "./TemplateRequirementsEditor.vue";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();

/** 完整草稿保留在弹窗内；保存不会发布，版本冲突时保留用户输入以便核对。 */
const props = defineProps<{ record?: ProjectTemplate; types: ProjectType[] }>();
const emit = defineEmits<{ close: []; saved: [] }>();
const form = reactive({ typeId: "", code: "", name: "", description: "", status: "ACTIVE" as Status, definition: emptyDefinition(), revision: undefined as number | undefined, reason: "" });
if (props.record) Object.assign(form, JSON.parse(JSON.stringify(props.record)));
const busy = ref(false), confirmed = ref(false), error = ref("");
const errorBox = ref<HTMLElement>();
function toggle(module: ProjectModule, checked: boolean) {
  const modules = new Set(form.definition.modules);
  if (checked) {
    modules.add(module);
    if (!["activities", "enterpriseService"].includes(module)) modules.add("activities");
    if (module === "attendance") modules.add("roster");
  } else {
    modules.delete(module);
    if (module === "activities") for (const child of ["lecturers", "roster", "attendance", "evaluation"] as const) modules.delete(child);
    if (module === "roster") modules.delete("attendance");
  }
  form.definition.modules = [...modules]; confirmed.value = false;
}
async function save() {
  if (busy.value) return;
  busy.value = true; error.value = "";
  try {
    await templateApi.save(props.record?.id, { typeId: form.typeId, code: form.code, name: form.name, description: form.description, status: form.status, definition: form.definition, revision: form.revision, reason: form.reason });
    emit("saved");
  } catch (cause) { error.value = formFeedback.message(cause, "保存失败，请检查连接后重试。"); await nextTick(); if (!Object.keys(formFeedback.errors.value).length) errorBox.value?.focus(); }
  finally { busy.value = false; }
}
</script>

<template>
  <el-dialog :model-value="true" :title="record ? '编辑模板草稿' : '新建模板草稿'" width="min(880px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')">
    <form v-field-errors="formFeedback" class="identity-form" :aria-busy="busy" @submit.prevent="save">
      <p v-if="error" ref="errorBox" role="alert" tabindex="-1" class="identity-error">{{ error }}</p>

      <div class="identity-fields">
        <label>所属项目类型<select name="typeId" v-model="form.typeId" required :disabled="!!record"><option value="">请选择类型</option><option v-for="type in types" :key="type.id" :value="type.id">{{ type.name }}{{ type.status === 'DISABLED' ? '（已停用）' : '' }}</option></select></label>
        <label>模板名称<input name="name" v-model="form.name" required maxlength="100" /></label>
        <label>模板编码<input name="code" v-model="form.code" required pattern="[A-Z][A-Z0-9_-]{0,63}" maxlength="64" /><small>大写字母开头，可含数字、下划线和短横线。</small></label>
        <label>模板使用状态<select name="status" v-model="form.status"><option value="ACTIVE">启用</option><option value="DISABLED">停用</option></select><small>停用立即阻止新建使用，历史项目仍可查看。</small></label>
      </div>
      <label>模板说明<textarea name="description" v-model="form.description" maxlength="1000" rows="2" /></label>
      <fieldset class="project-inline-checks"><legend>可选业务模块</legend><label v-for="(label, key) in moduleLabels" :key="key" class="project-check"><input :checked="form.definition.modules.includes(key)" type="checkbox" @change="toggle(key, ($event.target as HTMLInputElement).checked)" />{{ label }}</label></fieldset>

      <label>默认确认角色<select name="definition.confirmationRole" v-model="form.definition.confirmationRole"><option v-for="(label, role) in confirmationLabels" :key="role" :value="role">{{ label }}</option></select></label>
      <TemplatePlanEditor v-model="form.definition" />
      <TemplateRequirementsEditor v-model="form.definition" />
      <label>操作原因（选填）<textarea name="reason" v-model="form.reason" maxlength="1000" rows="2" /></label>
      <label class="project-check"><input name="confirmed" v-model="confirmed" type="checkbox" required />已核对模板预设及使用状态</label>
      <div class="identity-actions"><button type="button" class="secondary-action" :disabled="busy" @click="emit('close')">取消</button><button class="primary-action" :disabled="busy || !confirmed">{{ busy ? '保存中…' : '保存模板草稿' }}</button></div>
    </form>
  </el-dialog>
</template>
