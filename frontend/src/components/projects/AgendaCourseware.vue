<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ApiError, apiRequest } from "../../api/http";

/** 议程已确定项目、活动和讲师；只让用户选择课件，保存结果直接进入同一份项目材料。 */
const props = defineProps<{ projectId: string; activityId: string; agendaId: string; canEdit?: boolean }>();
const emit = defineEmits<{ updated: [] }>();
const opened = ref(false), busy = ref(false), error = ref(""), message = ref("");
const result = ref<any>(), selected = ref(""), file = ref<File>(), fileInput = ref<HTMLInputElement>();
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
async function save(upload: boolean) {
  if (busy.value || !editable.value || (upload ? !file.value : !selected.value)) return;
  busy.value = true; error.value = ""; message.value = "";
  try {
    if (upload) {
      const data = new FormData(); data.append("file", file.value!); data.append("revision", result.value.material.revision);
      await apiRequest(`${root.value}/upload`, { method: "POST", body: data });
      file.value = undefined; if (fileInput.value) fileInput.value.value = "";
    } else {
      await apiRequest(root.value, { method: "POST", body: JSON.stringify({ resourceFileId: selected.value, revision: result.value.material.revision }) });
      selected.value = "";
    }
    message.value = upload ? "课件已上传并归入本场材料。" : "课件版本已关联，项目材料已同步。";
    await load(); emit("updated");
  } catch (e) { error.value = e instanceof ApiError ? e.message : "课件保存失败，请重试。"; }
  finally { busy.value = false; }
}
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
    <summary>课件资料<span v-if="result">{{ result.versions.length }} 个版本</span></summary>
    <div class="courseware-body" :aria-busy="busy">
      <p v-if="error" role="alert" class="courseware-error">{{ error }} <button type="button" class="identity-link" :disabled="busy" @click="load">重试</button></p>
      <p v-if="message" role="status">{{ message }}</p>
      <p v-if="busy && !result" class="muted">正在读取课件…</p>
      <template v-if="result">
        <ul v-if="result.versions.length" class="courseware-versions">
          <li v-for="version in result.versions" :key="version.id">
            <div><strong>{{ version.filename }}</strong><small>V{{ version.version }} · {{ version.sourceResourceFileId || version.sourceMaterialVersionId ? '关联已有课件' : '本场上传' }} · {{ new Date(version.uploadedAt).toLocaleDateString('zh-CN') }}</small></div>
            <button type="button" class="identity-link" @click="download(version)">下载</button>
          </li>
        </ul>
        <p v-else class="muted">尚未添加课件。</p>
        <div v-if="editable" class="courseware-actions">
          <form v-if="result.sharedFiles.length" @submit.prevent="save(false)">
            <label :for="`courseware-${agendaId}`">选择讲师已有课件</label>
            <div class="courseware-select"><select :id="`courseware-${agendaId}`" v-model="selected" :disabled="busy"><option value="">选择课件版本</option><option v-for="item in result.sharedFiles" :key="item.id" :value="item.id">{{ item.name }} · V{{ item.version }} · {{ new Date(item.uploadedAt).toLocaleDateString('zh-CN') }}</option></select><button class="secondary-action" :disabled="busy || !selected">关联课件</button></div>
          </form>
          <form @submit.prevent="save(true)">
            <label :for="`courseware-upload-${agendaId}`">上传本场课件</label>
            <div class="courseware-select"><input :id="`courseware-upload-${agendaId}`" ref="fileInput" type="file" :disabled="busy || !policy?.available" :accept="policy?.extensions?.map((x: string) => `.${x}`).join(',')" @change="file = ($event.target as HTMLInputElement).files?.[0]" /><button class="secondary-action" :disabled="busy || !file || !policy?.available">{{ busy ? '正在保存…' : '上传并关联' }}</button></div>
            <small v-if="!policy?.available" class="muted">文件服务暂不可用，稍后可继续上传。</small>
          </form>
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
