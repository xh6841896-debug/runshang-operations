<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { dateLocale } from "../../locales";
// 语言只作用于日期和操作提示，不改变业务状态值、记录正文或提交数据。

import { computed, defineAsyncComponent, ref, watch } from "vue";
import { RouterLink } from "vue-router";
import { ApiError, apiRequest } from "../../api/http";
import { useAuthStore } from "../../stores/auth";
import { canPreviewDocument } from "../../files/archive-documents";
const PrivateDocumentPreview=defineAsyncComponent(()=>import("../files/PrivateDocumentPreview.vue"));
const preview=ref<{endpoint:string;name:string}>();
import CoursewareUsage from "./CoursewareUsage.vue";
import PrivateResourceImage from "./PrivateResourceImage.vue";

/** 讲师详情围绕资料、活动和固定课件版本组织；项目内容沿用服务端实时可见范围。 */
const props = defineProps<{ resource: any; files: any[]; history: any[]; filesLoading?: boolean; historyLoading?: boolean; filesError?: string; historyError?: string; returnTo?: string }>();
const emit = defineEmits<{ files: []; retryFiles: []; retryHistory: [] }>();
const auth = useAuthStore(), tab = ref("profile"), projectFiles = ref<any[]>([]), busy = ref(false), error = ref("");
const tabs = computed<[string, string][]>(() => auth.can("project:read") ? [["profile", "基本资料"], ["activities", "活动记录"], ["courseware", "课件与文件"]] : [["profile", "基本资料"], ["courseware", "课件与文件"]]);
const summaries = ref<Record<string,any>>({});
const courseware = computed(() => props.files.filter(x => x.category === "课件"));
const activityHistory = computed(() => props.history.filter(x => x.agendaId));
const copied=ref('');
// 电话仅在当前已授权主档内复制或拨号，不另行保存联系人资料。
async function copyPhone(value:string){try{await navigator.clipboard.writeText(value);copied.value='电话已复制。';}catch{copied.value='复制未完成，可选中电话号码复制。';}}
const phoneLink=(value:string)=>'tel:'+value.replace(/[^+0-9*#]/g,'');
const details = computed(() => [["所属机构", props.resource.profile.organization], ["擅长领域", props.resource.profile.expertise], ["助理 / 联系人", props.resource.profile.contact], ["联系人电话", props.resource.profile.phone], ["讲师本人电话", props.resource.profile.lecturerPhone], ["所在地区", props.resource.region], ["地址", props.resource.profile.address], ["内部备注", props.resource.profile.notes]].filter(([, value]) => value));
let requestNumber=0;
watch(() => props.resource.id, () => { ++requestNumber;summaries.value={};preview.value=undefined;busy.value=false; tab.value = "profile"; projectFiles.value = []; error.value = ""; });
watch(tab, async (value) => { if (value !== "courseware" || !auth.can("project:read")) return; await loadProjectFiles(); });
async function loadProjectFiles() {
  const current=++requestNumber;busy.value = true; error.value = "";
  try { const [files, stats] = await Promise.all([apiRequest<any[]>(`/resources/${props.resource.id}/courseware/project-files`),apiRequest<any[]>(`/resources/${props.resource.id}/courseware/summary`)]);if(current!==requestNumber)return;projectFiles.value=files;summaries.value=Object.fromEntries(stats.map(item=>[item.sourceId,item])); }
  catch (e) { if(current===requestNumber)error.value = e instanceof ApiError ? e.message : "项目课件读取失败，请重试。"; }
  finally { if(current===requestNumber)busy.value = false; }
}
// 项目课件与共享课件使用各自的实时授权入口，不复用签名地址或浏览器缓存。
function previewFile(item: {id:string;filename?:string;name?:string;projectId?:string;materialId?:string},projectFile=false){
  preview.value={name:item.filename || item.name || '',endpoint:projectFile?`/projects/${item.projectId}/materials/${item.materialId}/files/${item.id}/content`:`/resources/${props.resource.id}/files/${item.id}/content`};
}
async function download(item: any, projectFile = false) {
  error.value = "";
  try {
    const url = projectFile ? `/projects/${item.projectId}/materials/${item.materialId}/files/${item.id}/download` : `/resources/${props.resource.id}/files/${item.id}/download`;
    const response = await apiRequest<{ url: string }>(url, { method: "POST" });
    const link = document.createElement("a"); link.href = response.url; link.rel = "noreferrer"; link.referrerPolicy = "no-referrer"; link.click();
  } catch (e) { error.value = e instanceof ApiError ? e.message : "下载失败，请重试。"; }
}
function date(value: string) { return new Date(value).toLocaleDateString(dateLocale()); }
function activityState(item: any) { return item.cancelled || item.activityStatus === "CANCELLED" ? "已取消" : item.activityStatus === "COMPLETED" ? "活动已完成" : "计划中"; }
</script>

<template>
  <div class="lecturer-profile">
    <header class="lecturer-summary"><PrivateResourceImage v-if="resource.coverId" :root="`/resources/${resource.id}/files`" :file-id="resource.coverId" :alt="resource.name" /><div><h2>{{ resource.name }}</h2><p>{{ resource.profile.organization }}</p><p>{{resource.profile.expertise}}<template v-if="resource.region"> · {{resource.region}}</template></p></div></header>
    <nav class="lecturer-tabs" :aria-label="$t('讲师详情')"><button v-for="[value, label] in tabs" :key="value" type="button" :class="{ selected: tab === value }" :aria-pressed="tab === value" @click="tab = value">{{ $t(label) }}</button></nav>
    <section v-if="tab === 'profile'">
      <p v-if="copied" role="status">{{copied}}</p><dl><div v-for="[label, value] in details" :key="label"><dt>{{ $t(label) }}</dt><dd><template v-if="label.includes('电话')"><a :href="phoneLink(value)">{{value}}</a> <button type="button" class="identity-link" @click="copyPhone(value)">复制</button></template><template v-else>{{value}}</template></dd></div></dl>

    </section>
    <section v-else-if="tab === 'activities'" :aria-busy="historyLoading">
      <p v-if="historyError" role="alert">{{ $t(historyError) }} <button type="button" class="identity-link" @click="emit('retryHistory')">{{ $t("重试") }}</button></p>
      <p v-else-if="historyLoading" class="muted">{{ $t("正在读取活动记录…") }}</p>
      <p v-else-if="!activityHistory.length" class="muted">{{ $t("暂无可查看的活动记录。") }}</p>
      <ul v-else class="lecturer-list"><li v-for="item in activityHistory" :key="item.id"><RouterLink :to="{ path: `/resources/${resource.id}/activities/${item.projectId}/${item.activityId}`, query: { activityTab: 'agenda', returnTo: returnTo || `/resources?kind=LECTURER&resource=${resource.id}` } }">{{ item.activityName }}</RouterLink><strong>{{ item.agendaName }}</strong><small>{{ item.projectName }} · {{ date(item.startsAt) }}</small><div class="history-state">{{ activityState(item) }}<span v-if="!item.cancelled">{{ item.confirmedAt ? $t("授课已确认") : $t("授课未确认") }}</span></div></li></ul>
    </section>
    <section v-else :aria-busy="filesLoading || busy">
      <div class="courseware-heading"><h3>{{ $t("课件版本") }}</h3><button v-if="auth.can('resource:manage')" type="button" class="identity-link" @click="emit('files')">{{ $t("管理课件与照片") }}</button></div>
      <p v-if="filesError" role="alert">{{ $t(filesError) }} <button type="button" class="identity-link" @click="emit('retryFiles')">{{ $t("重试") }}</button></p>
      <p v-if="error" role="alert">{{ $t(error) }} <button type="button" class="identity-link" @click="loadProjectFiles">{{ $t("重试") }}</button></p>
      <p v-if="filesLoading || busy" class="muted">{{ $t("正在读取课件…") }}</p>
      <p v-if="!filesLoading && !busy && !courseware.length && !projectFiles.length" class="muted">{{ $t("暂无课件，可上传资料或在活动议程中添加。") }}</p>
      <!-- 照片与普通附件统一从文件页管理，避免基本资料出现第二个上传入口。 -->
      <ul class="lecturer-list">
        <li v-for="item in files.filter(x => x.category !== '课件')" :key="item.id"><strong>{{ item.name }}</strong><small>{{ item.category }} · {{ date(item.uploaded_at) }}</small><button v-if="canPreviewDocument(item.filename || item.name)" type="button" class="identity-link" @click="previewFile(item)">{{ $t("预览") }}</button><button type="button" class="identity-link" @click="download(item)">{{ $t("下载") }}</button></li>
        <li v-for="item in courseware" :key="item.id"><div class="courseware-heading"><strong>{{ item.name }}</strong><button v-if="canPreviewDocument(item.filename || item.name)" type="button" class="identity-link" @click="previewFile(item)">{{ $t("预览") }}</button><button type="button" class="identity-link" @click="download(item)">{{ $t("下载") }}</button></div><small>V{{ item.version }} · {{ date(item.uploaded_at) }}{{ $t(" · 共享课件") }}</small><CoursewareUsage v-if="auth.can('project:read')" :lecturer-id="resource.id" :resource-file-id="item.id" :summary="summaries[item.id] || (busy || error ? undefined : {usageCount:0,lastActivityName:'',lastUsedAt:''})" :history="history" :return-to="returnTo" /></li>
        <li v-for="item in projectFiles" :key="item.id"><div class="courseware-heading"><strong>{{ item.filename }}</strong><button v-if="canPreviewDocument(item.filename)" type="button" class="identity-link" @click="previewFile(item,true)">{{ $t("预览") }}</button><button type="button" class="identity-link" @click="download(item, true)">{{ $t("下载") }}</button></div><small>V{{ item.version }} · {{ date(item.uploadedAt) }} · {{ item.projectName }} / {{ item.activityName }}</small><CoursewareUsage :lecturer-id="resource.id" :material-version-id="item.id" :summary="summaries[item.id] || (busy || error ? undefined : {usageCount:0,lastActivityName:'',lastUsedAt:''})" :history="history" :return-to="returnTo" /></li>
      </ul>
    </section>
    <PrivateDocumentPreview v-if="preview" :key="preview.endpoint" :endpoint="preview.endpoint" :name="preview.name" @close="preview=undefined" />
  </div>
</template>

<style scoped>
/* 详情使用既有抽屉宽度与按钮，轻量切换聚焦内容；减少运动模式下不播放过渡。 */
.lecturer-profile { color: var(--rs-text, #202939); }
.lecturer-summary{display:flex;gap:18px;align-items:center}.lecturer-summary>div{min-width:0}.lecturer-summary>:first-child:not(div){flex:none}.lecturer-summary :deep(.private-image){width:88px;height:110px;aspect-ratio:auto;flex:none}.lecturer-summary :deep(img){width:88px;height:110px;object-fit:cover;border-radius:8px}.lecturer-summary p{overflow-wrap:anywhere;line-height:1.7}header h2 { font-size: 1.375rem; margin: 0 0 8px; }
header p, .muted, dt, small { color: var(--rs-text-secondary, #667085); }
header p { margin: 0; font-size: .875rem; }
.lecturer-tabs { display: flex; border-bottom: 1px solid var(--rs-border, #e4e7ec); margin: 22px 0; gap: 20px; }
.lecturer-tabs button { color: inherit; background: none; border: 0; border-bottom: 2px solid transparent; padding: 10px 0; font: inherit; cursor: pointer; transition: color 160ms ease, border-color 160ms ease; }
.lecturer-tabs button.selected { font-weight: 600; border-bottom-color: currentColor; }
button:focus-visible, a:focus-visible { outline: 2px solid var(--rs-primary, #2563eb); outline-offset: 3px; }
dl { margin: 18px 0; }
dl div { display: grid; grid-template-columns: 104px minmax(0, 1fr); gap: 12px; padding: 9px 0; font-size: .875rem; }
dd { margin: 0; overflow-wrap: anywhere; white-space: pre-wrap; }
.lecturer-list { list-style: none; padding: 0; margin: 0; }
.lecturer-list li { padding: 16px 0; border-bottom: 1px solid var(--rs-border, #e4e7ec); }
.lecturer-list strong { display: block; font-size: .875rem; margin: 5px 0; overflow-wrap: anywhere; }
.lecturer-list small { display: block; line-height: 1.6; }
.lecturer-list a { font-weight: 600; color: var(--rs-primary, #2563eb); text-underline-offset: 3px; }
.history-state { display: flex; gap: 16px; font-size: .8125rem; margin-top: 8px; }
.courseware-heading { display: flex; justify-content: space-between; gap: 12px; align-items: center; }
.courseware-heading h3 { font-size: 1rem; margin: 0; }
.courseware-heading button { flex: none; }
[role="alert"] { color: var(--rs-danger, #b42318); }
@media (prefers-reduced-motion: reduce) { .lecturer-tabs button { transition: none; } }
</style>
