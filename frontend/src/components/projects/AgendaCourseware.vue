<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { dateLocale } from "../../locales";
// 语言只作用于日期和操作提示，不改变业务状态值、记录正文或提交数据。

// 现有业务表单使用 Art 容器，字段名称、原生校验及提交权限沿用本组件的处理。
import { computed, ref, watch } from "vue";
import UploadQueue from "../files/UploadQueue.vue";
import type { UploadAction } from "../../files/upload";
import { ApiError, apiRequest, uploadFile } from "../../api/http";

/** 议程已确定项目、活动和讲师；只让用户选择课件，保存结果直接进入同一份项目材料。 */
const props = defineProps<{ projectId: string; activityId: string; agendaId: string; canEdit?: boolean }>();
const emit = defineEmits<{ updated: [] }>();
const opened = ref(false), busy = ref(false), error = ref(""), message = ref("");
const result = ref<any>(), selected = ref("");
const root = computed(() => `/projects/${props.projectId}/activities/${props.activityId}/agenda/${props.agendaId}/courseware`);
const editable = computed(() => props.canEdit && result.value?.canLink);
const policy = ref<any>();
async function load() {
  busy.value = true; error.value = "";
  try { [result.value, policy.value] = await Promise.all([apiRequest(root.value), apiRequest("/resource-files/policy")]); }
  catch (e) { error.value = e instanceof ApiError ? e.message : "课件读取失败，请重试。"; }
  finally { busy.value = false; }
}
watch(opened, (value) => { if (value && !result.value) void load(); });
watch(() => props.agendaId, () => { result.value = undefined; if (opened.value) void load(); });
async function save() {
  if (busy.value || !editable.value || !selected.value) return;
  busy.value = true; error.value = ""; message.value = "";
  try { await apiRequest(root.value, {method:"POST",body:JSON.stringify({resourceFileId:selected.value,revision:result.value.material.revision})}); selected.value=""; message.value="课件版本已关联，授课仍需单独确认。"; await load(); emit("updated"); }
  catch (e) { error.value=e instanceof ApiError ? e.message : "课件关联失败。"; }
  finally { busy.value=false; }
}
const upload: UploadAction = async (row, progress, signal) => {
  await load(); if (!editable.value) throw new Error("当前议程不可上传课件。");
  const body=new FormData();body.append("file",row.file);body.append("revision",result.value.material.revision);
  const id=await uploadFile(`${root.value}/upload`,body,progress,signal);
  await load();emit("updated");return id;
};
async function download(version: any) {
  error.value = "";
  try {
    const response = await apiRequest<{ url: string }>(`/projects/${props.projectId}/materials/${result.value.material.id}/files/${version.id}/download`, { method: "POST" });
    const link = document.createElement("a"); link.href = response.url; link.rel = "noreferrer"; link.referrerPolicy = "no-referrer"; link.click();
  } catch (e) { error.value = e instanceof ApiError ? e.message : "下载失败，请重试。"; }
}
</script>

<template>
  <details class="agenda-courseware" :open="opened" @toggle="opened = ($event.target as HTMLDetailsElement).open">
    <summary>{{ $t("课件资料") }}<span v-if="result">{{ result.versions.length }}{{ $t(" 个版本") }}</span></summary>
    <div class="courseware-body" :aria-busy="busy">
      <p v-if="error" role="alert" class="courseware-error">{{ $t(error) }} <button type="button" class="identity-link" :disabled="busy" @click="load">{{ $t("重试") }}</button></p>
      <p v-if="message" role="status">{{ $t(message) }}</p>
      <p v-if="busy && !result" class="muted">{{ $t("正在读取课件…") }}</p>
      <template v-if="result"><p v-if="result.lecturerId"><RouterLink class="identity-link" :to="{path:'/resources',query:{kind:'LECTURER',resource:result.lecturerId}}">{{ $t("返回讲师资料") }}</RouterLink>{{ $t(" · 课件关联不代表授课已确认") }}</p>
        <ul v-if="result.versions.length" class="courseware-versions">
          <li v-for="version in result.versions" :key="version.id">
            <div><strong>{{ version.filename }}</strong><small>V{{ version.version }} · {{ version.sourceResourceFileId || version.sourceMaterialVersionId ? $t("关联已有课件") : $t("本场上传") }} · {{ new Date(version.uploadedAt).toLocaleDateString(dateLocale()) }}</small></div>
            <button type="button" class="identity-link" @click="download(version)">{{ $t("下载") }}</button>
          </li>
        </ul>
        <p v-else class="muted">{{ $t("尚未添加课件。") }}</p>
        <div v-if="editable" class="courseware-actions">
          <ArtForm v-if="result.sharedFiles.length" @submit.prevent="save">
            <label :for="`courseware-${agendaId}`">{{ $t("选择讲师已有课件") }}</label>
            <div class="courseware-select"><ArtSelect :id="`courseware-${agendaId}`" v-model="selected" :disabled="busy"><option value="">{{ $t("选择课件版本") }}</option><option v-for="item in result.sharedFiles" :key="item.id" :value="item.id">{{ item.name }} · V{{ item.version }} · {{ new Date(item.uploadedAt).toLocaleDateString(dateLocale()) }}</option></ArtSelect><button class="secondary-action" :disabled="busy || !selected">{{ $t("关联课件") }}</button></div>
          </ArtForm>
          <UploadQueue :policy="policy" :upload="upload"><template #metadata><small>{{ $t("归入当前议程材料，关联不可变文件版本；不会确认授课。") }}</small></template></UploadQueue>
        </div>
      </template>
    </div>
  </details>
</template>

<style scoped>
/* 课件在当前议程内展开；窄屏改为单列，保持按钮与错误提示完整可见。 */
.agenda-courseware { margin: 14px 0; border-top: 1px solid var(--rs-border, #e4e7ec); }
summary { display: flex; align-items: center; justify-content: space-between; gap: 12px; cursor: pointer; padding: 12px 0; font-weight: 600; }
summary span, .muted, small { color: var(--rs-text-secondary, #667085); font-size: .8125rem; }
.courseware-body { padding: 0 0 12px; }
.courseware-versions { list-style: none; padding: 0; margin: 0; }
.courseware-versions li { display: flex; justify-content: space-between; gap: 12px; padding: 10px 0; }
.courseware-versions li div { min-width: 0; }
.courseware-versions strong { font-size: .875rem; overflow-wrap: anywhere; }
.courseware-versions small { display: block; margin-top: 4px; }
.courseware-actions { display: grid; gap: 16px; margin-top: 12px; }
.courseware-actions label { display: block; margin-bottom: 6px; font-size: .875rem; }
.courseware-select { display: flex; gap: 8px; align-items: center; }
.courseware-select select, .courseware-select input { min-width: 0; flex: 1; width: 100%; }
.courseware-select select { padding: 8px 10px; border: 1px solid var(--rs-border, #d0d5dd); border-radius: 6px; background: var(--rs-surface, white); color: inherit; }
.courseware-select button { flex: none; }
.courseware-error { color: var(--rs-danger, #b42318); }
@media (max-width: 560px) { .courseware-select { flex-direction: column; align-items: stretch; } }
</style>
