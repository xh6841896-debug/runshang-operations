<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { dateLocale } from "../../locales";
// 语言只作用于日期和操作提示，不改变业务状态值、记录正文或提交数据。

// 现有业务表单使用 Art 容器，字段名称、原生校验及提交权限沿用本组件的处理。
import { useFormFeedback } from "../../composables/useFormFeedback";
import { onMounted, ref } from "vue";
import { templateApi, moduleLabels, type ProjectTemplate, type TemplateVersion } from "../../api/projects";
import PresetSummary from "./PresetSummary.vue";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();

/** 发布前明确版本及影响范围；历史版本仅供核对，不提供覆盖或删除入口。 */
const props = defineProps<{ record: ProjectTemplate; mode: "publish" | "history" }>();
const emit = defineEmits<{ close: []; saved: [] }>();
const busy = ref(false), error = ref(""), confirmed = ref(false);
const versions = ref<TemplateVersion[]>([]), selected = ref("");
async function load() {
  busy.value = true; error.value = "";
  try { versions.value = await templateApi.versions(props.record.id); selected.value = versions.value[0]?.id || ""; }
  catch (cause) { error.value = formFeedback.message(cause, "版本记录加载失败。"); }
  finally { busy.value = false; }
}
async function publish() {
  if (busy.value) return;
  busy.value = true; error.value = "";
  // 常规发布不再收集重复说明，后台仍记录操作者、时间及发布版本。
  try { await templateApi.publish(props.record.id, props.record.revision, ""); emit("saved"); }
  catch (cause) { error.value = formFeedback.message(cause, "发布失败，请重试。"); }
  finally { busy.value = false; }
}
onMounted(() => { if (props.mode === "history") void load(); });
</script>

<template>
  <el-dialog :model-value="true" :title="mode === 'publish' ? $t('发布模板版本') : $t('模板版本记录')" width="min(760px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')">
    <p v-if="error" class="identity-error" role="alert">{{ $t(error) }} <button v-if="mode === 'history'" class="identity-link" @click="load">{{ $t("重试") }}</button></p>
    <ArtForm v-field-errors="formFeedback" v-if="mode === 'publish'" class="identity-form" :aria-busy="busy" @submit.prevent="publish">
      <p>{{ $t("即将发布 ") }}<strong>{{ record.name }} · V{{ record.publishedVersion + 1 }}</strong>。</p>
      <p class="identity-notice">{{ $t("新版本用于新建项目；已有项目保留原版本。") }}</p>
      <div class="project-module-strip"><span v-for="module in record.definition.modules" :key="module">{{ $t(moduleLabels[module]) }}</span><span v-if="!record.definition.modules.length">{{ $t("仅通用项目模块") }}</span></div>
      <PresetSummary :definition="record.definition" />
      <label class="project-check"><input name="confirmed" v-model="confirmed" type="checkbox" required />{{ $t("已核对版本内容及影响范围") }}</label>
      <div class="identity-actions"><button type="button" class="secondary-action" :disabled="busy" @click="emit('close')">{{ $t("取消") }}</button><button class="primary-action" :disabled="busy || !confirmed">{{ busy ? $t("发布中…") : $t("确认发布") }}</button></div>
    </ArtForm>
    <div v-else class="identity-form" :aria-busy="busy">
      <p v-if="busy" role="status">{{ $t("正在读取发布记录…") }}</p>
      <p v-else-if="!error && !versions.length" role="status" class="project-empty-inline">{{ $t("尚未发布版本，请先完成模板草稿。") }}</p>
      <label v-if="versions.length">{{ $t("查看版本") }}<ArtSelect name="selected" v-model="selected"><option v-for="version in versions" :key="version.id" :value="version.id">V{{ version.version }} · {{ version.publishedAt ? new Date(version.publishedAt).toLocaleString(dateLocale()) : '' }}</option></ArtSelect></label>
      <template v-for="version in versions.filter(item => item.id === selected)" :key="version.id"><h3>{{ version.snapshot.templateName }} · V{{ version.version }}</h3><p>{{ version.snapshot.description }}</p><div class="project-module-strip"><span v-for="module in version.snapshot.definition.modules" :key="module">{{ $t(moduleLabels[module]) }}</span></div><PresetSummary :definition="version.snapshot.definition" /></template>
    </div>
  </el-dialog>
</template>
