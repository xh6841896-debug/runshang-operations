<script setup lang="ts">
import { nextTick, reactive, ref } from "vue";
import { templateApi, type ProjectType, type Status } from "../../api/projects";
import { ApiError } from "../../api/http";

/** 类型字典维护含启停确认；停用只影响新建选择，不会删除历史项目。 */
const props = defineProps<{ record?: ProjectType }>();
const emit = defineEmits<{ close: []; saved: [] }>();
const form = reactive({ code: "", name: "", description: "", status: "ACTIVE" as Status, sortOrder: 0, revision: undefined as number | undefined, reason: "" });
if (props.record) Object.assign(form, props.record);
const busy = ref(false), error = ref(""), confirmed = ref(false);
const errorBox = ref<HTMLElement>();
async function save() {
  if (busy.value) return;
  busy.value = true; error.value = "";
  try { await templateApi.saveType(props.record?.id, { code: form.code, name: form.name, description: form.description, status: form.status, sortOrder: form.sortOrder, revision: form.revision, reason: form.reason }); emit("saved"); }
  catch (cause) { error.value = cause instanceof ApiError ? cause.message : "保存失败，请重试。"; await nextTick(); errorBox.value?.focus(); }
  finally { busy.value = false; }
}
</script>

<template>
  <el-dialog :model-value="true" :title="record ? '编辑项目类型' : '新建项目类型'" width="min(620px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')">
    <form class="identity-form" :aria-busy="busy" @submit.prevent="save">
      <p v-if="error" ref="errorBox" role="alert" tabindex="-1" class="identity-error">{{ error }}</p>
      <div class="identity-fields">
        <label>类型名称<input v-model="form.name" required maxlength="100" /></label>
        <label>类型编码<input v-model="form.code" required pattern="[A-Z][A-Z0-9_-]{0,63}" maxlength="64" /><small>以大写字母开头，可含数字、下划线和短横线。</small></label>
        <label>使用状态<select v-model="form.status"><option value="ACTIVE">启用</option><option value="DISABLED">停用</option></select></label>
        <label>排序<input v-model.number="form.sortOrder" type="number" min="0" max="99999" required /></label>
      </div>
      <label>类型说明<textarea v-model="form.description" maxlength="1000" rows="3" /></label>
      <label>操作原因<textarea v-model="form.reason" required maxlength="1000" rows="2" /></label>
      <p class="identity-notice">停用后，该类型及其模板将从新建项目中隐藏；历史项目仍可查看。</p>
      <label class="project-check"><input v-model="confirmed" type="checkbox" required />已核对名称、状态及影响范围</label>
      <div class="identity-actions"><button type="button" class="secondary-action" :disabled="busy" @click="emit('close')">取消</button><button class="primary-action" :disabled="busy || !confirmed">{{ busy ? '保存中…' : '确认保存' }}</button></div>
    </form>
  </el-dialog>
</template>
