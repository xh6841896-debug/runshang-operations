<script setup lang="ts">
import { onMounted, ref } from "vue";
import { ApiError } from "../../api/http";
import { templateApi, moduleLabels, type ProjectTemplate, type TemplateVersion } from "../../api/projects";
import PresetSummary from "./PresetSummary.vue";

/** 发布前明确版本及影响范围；历史版本仅供核对，不提供覆盖或删除入口。 */
const props = defineProps<{ record: ProjectTemplate; mode: "publish" | "history" }>();
const emit = defineEmits<{ close: []; saved: [] }>();
const busy = ref(false), error = ref(""), reason = ref(""), confirmed = ref(false);
const versions = ref<TemplateVersion[]>([]), selected = ref("");
async function load() {
  busy.value = true; error.value = "";
  try { versions.value = await templateApi.versions(props.record.id); selected.value = versions.value[0]?.id || ""; }
  catch (cause) { error.value = cause instanceof ApiError ? cause.message : "版本记录加载失败。"; }
  finally { busy.value = false; }
}
async function publish() {
  if (busy.value) return;
  busy.value = true; error.value = "";
  try { await templateApi.publish(props.record.id, props.record.revision, reason.value); emit("saved"); }
  catch (cause) { error.value = cause instanceof ApiError ? cause.message : "发布失败，请重试。"; }
  finally { busy.value = false; }
}
onMounted(() => { if (props.mode === "history") void load(); });
</script>

<template>
  <el-dialog :model-value="true" :title="mode === 'publish' ? '发布模板版本' : '模板版本记录'" width="min(760px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')">
    <p v-if="error" class="identity-error" role="alert">{{ error }} <button v-if="mode === 'history'" class="identity-link" @click="load">重试</button></p>
    <form v-if="mode === 'publish'" class="identity-form" :aria-busy="busy" @submit.prevent="publish">
      <p>即将发布 <strong>{{ record.name }} · V{{ record.publishedVersion + 1 }}</strong>。</p>
      <p class="identity-notice">新版本发布后，新建项目使用此版本；已有项目继续保留原快照。正在填写旧版本的创建表单需要重新选择模板。</p>
      <div class="project-module-strip"><span v-for="module in record.definition.modules" :key="module">{{ moduleLabels[module] }}</span><span v-if="!record.definition.modules.length">仅通用项目模块</span></div>
      <PresetSummary :definition="record.definition" />
      <label>发布说明<textarea v-model="reason" required maxlength="1000" rows="2" /></label>
      <label class="project-check"><input v-model="confirmed" type="checkbox" required />已核对版本内容及影响范围</label>
      <div class="identity-actions"><button type="button" class="secondary-action" :disabled="busy" @click="emit('close')">取消</button><button class="primary-action" :disabled="busy || !confirmed">{{ busy ? '发布中…' : '确认发布' }}</button></div>
    </form>
    <div v-else class="identity-form" :aria-busy="busy">
      <p v-if="busy" role="status">正在读取发布记录…</p>
      <p v-else-if="!error && !versions.length" role="status" class="project-empty-inline">尚未发布版本，请先完成模板草稿。</p>
      <label v-if="versions.length">查看版本<select v-model="selected"><option v-for="version in versions" :key="version.id" :value="version.id">V{{ version.version }} · {{ version.publishedAt ? new Date(version.publishedAt).toLocaleString('zh-CN') : '' }}</option></select></label>
      <template v-for="version in versions.filter(item => item.id === selected)" :key="version.id"><h3>{{ version.snapshot.templateName }} · V{{ version.version }}</h3><p>{{ version.snapshot.description }}</p><div class="project-module-strip"><span v-for="module in version.snapshot.definition.modules" :key="module">{{ moduleLabels[module] }}</span></div><PresetSummary :definition="version.snapshot.definition" /></template>
    </div>
  </el-dialog>
</template>
