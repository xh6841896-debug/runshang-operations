<script setup lang="ts">
import { onMounted, ref } from "vue";
import { ApiError } from "../../api/http";
import { projectApi, type ProjectDetail, type ProjectDetails, type ProjectOptions } from "../../api/projects";
import ProjectDetailsFields from "./ProjectDetailsFields.vue";

/** 编辑提交修订号及原因；禁止编辑项目编号、模板来源或状态，防止绕过专用流程。 */
const props = defineProps<{ project: ProjectDetail }>();
const emit = defineEmits<{ close: []; saved: [] }>();
const p = props.project;
const form = ref<ProjectDetails>({ name: p.name, departmentId: p.departmentId, managerId: p.managerId, serviceUnit: p.serviceUnit, region: p.region, targetAudience: p.targetAudience, objective: p.objective, startDate: p.startDate, endDate: p.endDate });
const options = ref<ProjectOptions>(), busy = ref(false), error = ref(""), reason = ref(""), confirmed = ref(false);
async function load() { error.value = ""; busy.value = true; try { options.value = await projectApi.options(p.id); } catch (cause) { error.value = cause instanceof ApiError ? cause.message : "负责人目录加载失败。"; } finally { busy.value = false; } }
async function save() {
  if (busy.value) return;
  error.value = ""; busy.value = true;
  try { await projectApi.update(p.id, { ...form.value, startDate: form.value.startDate || null, endDate: form.value.endDate || null }, p.revision, reason.value); emit("saved"); }
  catch (cause) { error.value = cause instanceof ApiError ? cause.message : "保存失败，请核对后重试。"; }
  finally { busy.value = false; }
}
onMounted(load);
</script>

<template>
  <el-dialog :model-value="true" title="编辑项目草稿" width="min(760px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')">
    <form class="identity-form" :aria-busy="busy" @submit.prevent="save">
      <p v-if="error" class="identity-error" role="alert">{{ error }} <button v-if="!options" type="button" class="identity-link" @click="load">重试</button></p>
      <p v-if="!options && busy" role="status">正在读取负责人目录…</p>
      <template v-if="options"><ProjectDetailsFields v-model="form" :options="options" editing /><label>变更原因<textarea v-model="reason" required maxlength="1000" rows="2" /></label><label class="project-check"><input v-model="confirmed" type="checkbox" required />已核对项目信息和负责人变更</label><div class="identity-actions"><button type="button" class="secondary-action" :disabled="busy" @click="emit('close')">取消</button><button class="primary-action" :disabled="busy || !confirmed">{{ busy ? '保存中…' : '确认保存' }}</button></div></template>
    </form>
  </el-dialog>
</template>
