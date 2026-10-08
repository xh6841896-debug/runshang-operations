<script setup lang="ts">
import { nextTick, reactive, ref, watch } from "vue";
import { templateApi, moduleLabels, confirmationLabels, type ProjectType, type ProjectModule, type Status } from "../../api/projects";
import { ApiError } from "../../api/http";

/** 类型保存即可用于建项目；编码由服务端生成，默认模块变更只影响后续新项目。 */
const props = defineProps<{ record?: ProjectType }>();
const emit = defineEmits<{ close: []; saved: [] }>();
const form = reactive({ code: "", name: "", description: "", status: "ACTIVE" as Status, sortOrder: 0, revision: undefined as number | undefined, modules: [] as ProjectModule[], confirmationRole: "SYSTEM_ADMIN" as keyof typeof confirmationLabels });
if (props.record) Object.assign(form, props.record, { modules: [...(props.record.modules || [])] });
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
  try { await templateApi.saveType(props.record?.id, { ...form, reason: "" }); emit("saved"); }
  catch (cause) { error.value = cause instanceof ApiError ? cause.message : "保存失败，请重试。"; await nextTick(); errorBox.value?.focus(); }
  finally { busy.value = false; }
}
</script>

<template>
  <el-dialog :model-value="true" :title="record ? '编辑项目类型' : '新建项目类型'" width="min(620px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')">
    <form class="identity-form" :aria-busy="busy" @submit.prevent="save">
      <p v-if="error" ref="errorBox" role="alert" tabindex="-1" class="identity-error">{{ error }}</p>
      <label>类型名称<input v-model="form.name" required maxlength="100" /></label>
      <fieldset class="execution-collaborators"><legend>默认模块</legend><label v-for="(label, key) in moduleLabels" :key="key" class="project-check"><input v-model="form.modules" type="checkbox" :value="key" />{{ label }}</label></fieldset>
      <label>立项确认角色<select v-model="form.confirmationRole"><option v-for="(name, key) in confirmationLabels" :key="key" :value="key">{{ name }}</option></select></label>
      <details><summary>其他设置</summary><div class="identity-fields"><label>使用状态<select v-model="form.status"><option value="ACTIVE">启用</option><option value="DISABLED">停用</option></select></label><label>排序<input v-model.number="form.sortOrder" type="number" min="0" max="99999" required /></label></div><label>类型说明（选填）<textarea v-model="form.description" maxlength="1000" rows="2" /></label></details>
      <p v-if="record && form.status === 'DISABLED'" class="identity-notice">停用后不能用于新建项目，已有项目保持不变。</p>
      <div class="identity-actions"><button type="button" class="secondary-action" :disabled="busy" @click="emit('close')">取消</button><button class="primary-action" :disabled="busy">{{ busy ? '保存中…' : '保存类型' }}</button></div>
    </form>
  </el-dialog>
</template>
