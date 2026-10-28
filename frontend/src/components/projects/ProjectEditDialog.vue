<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
// 现有业务表单使用 Art 容器，字段名称、原生校验及提交权限沿用本组件的处理。
import { useFormExit } from "../../composables/useFormExit";
import { useFormFeedback } from "../../composables/useFormFeedback";
import { computed, onMounted, ref } from "vue";
import { projectApi, type ProjectDetail, type ProjectDetails, type ProjectOptions } from "../../api/projects";
import ProjectDetailsFields from "./ProjectDetailsFields.vue";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();

/** 基本资料直接保存；仅负责人变更需确认，修订号与服务端授权继续防止覆盖和越权。 */
const props = defineProps<{ project: ProjectDetail }>();
const emit = defineEmits<{ close: []; saved: [] }>();
const p = props.project;
const form = ref<ProjectDetails>({ name: p.name, departmentId: p.departmentId, managerId: p.managerId, serviceUnit: p.serviceUnit, region: p.region, targetAudience: p.targetAudience, objective: p.objective, startDate: p.startDate?.length === 10 ? p.startDate + "T00:00" : p.startDate?.slice(0, 16) || null, endDate: p.endDate?.length === 10 ? p.endDate + "T00:00" : p.endDate?.slice(0, 16) || null });
const options = ref<ProjectOptions>(), busy = ref(false), error = ref(""), reason = ref(""), confirmed = ref(false);
const transferring = computed(() => form.value.managerId !== p.managerId);
async function load() { error.value = ""; busy.value = true; try { options.value = await projectApi.options(p.id); } catch (cause) { error.value = formFeedback.message(cause, "负责人目录加载失败。"); } finally { busy.value = false; } }
const { requestClose } = useFormExit(() => form.value, () => emit("close"));
async function save() {
  if (busy.value) return;
  error.value = ""; busy.value = true;
  try { await projectApi.update(p.id, { ...form.value, startDate: form.value.startDate || null, endDate: form.value.endDate || null }, p.revision, reason.value); emit("saved"); }
  catch (cause) { error.value = formFeedback.message(cause, "保存失败，请核对后重试。"); }
  finally { busy.value = false; }
}
onMounted(load);
</script>

<template>
  <el-dialog :before-close="requestClose" :model-value="true" :title="$t('编辑项目草稿')" width="min(760px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')">
    <ArtForm :model="form" v-field-errors="formFeedback" class="identity-form" :aria-busy="busy" @submit.prevent="save">
      <p v-if="error" class="identity-error" role="alert">{{ $t(error) }} <button v-if="!options" type="button" class="identity-link" @click="load">{{ $t("重试") }}</button></p>
      <p v-if="!options && busy" role="status">{{ $t("正在读取负责人目录…") }}</p>
      <template v-if="options"><ProjectDetailsFields v-model="form" :options="options" editing /><label v-if="transferring" class="project-check"><input name="confirmed" v-model="confirmed" type="checkbox" required />{{ $t("确认转交项目负责人") }}</label><div class="identity-actions"><button type="button" class="secondary-action" :disabled="busy" @click="requestClose">{{ $t("取消") }}</button><button class="primary-action" :disabled="busy || (transferring && !confirmed)">{{ busy ? $t("保存中…") : $t("保存项目") }}</button></div></template>
    </ArtForm>
  </el-dialog>
</template>
