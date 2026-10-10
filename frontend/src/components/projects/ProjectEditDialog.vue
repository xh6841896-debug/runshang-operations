<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { ApiError } from "../../api/http";
import { projectApi, type ProjectDetail, type ProjectDetails, type ProjectOptions } from "../../api/projects";
import ProjectDetailsFields from "./ProjectDetailsFields.vue";

/** 基本资料直接保存；仅负责人变更需确认，修订号与服务端授权继续防止覆盖和越权。 */
const props = defineProps<{ project: ProjectDetail }>();
const emit = defineEmits<{ close: []; saved: [] }>();
const p = props.project;
const form = ref<ProjectDetails>({ name: p.name, departmentId: p.departmentId, managerId: p.managerId, serviceUnit: p.serviceUnit, region: p.region, targetAudience: p.targetAudience, objective: p.objective, startDate: p.startDate?.length === 10 ? p.startDate + "T00:00" : p.startDate?.slice(0, 16) || null, endDate: p.endDate?.length === 10 ? p.endDate + "T00:00" : p.endDate?.slice(0, 16) || null });
const options = ref<ProjectOptions>(), busy = ref(false), error = ref(""), reason = ref(""), confirmed = ref(false);
const transferring = computed(() => form.value.managerId !== p.managerId);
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
      <template v-if="options"><ProjectDetailsFields v-model="form" :options="options" editing /><label v-if="transferring" class="project-check"><input v-model="confirmed" type="checkbox" required />确认转交项目负责人</label><div class="identity-actions"><button type="button" class="secondary-action" :disabled="busy" @click="emit('close')">取消</button><button class="primary-action" :disabled="busy || (transferring && !confirmed)">{{ busy ? '保存中…' : '保存项目' }}</button></div></template>
    </form>
  </el-dialog>
</template>
