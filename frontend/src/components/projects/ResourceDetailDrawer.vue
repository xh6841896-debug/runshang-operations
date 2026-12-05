<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { dateLocale } from "../../locales";
// 语言只作用于日期和操作提示，不改变业务状态值、记录正文或提交数据。

import { computed, ref, watch } from "vue";
import { RouterLink, useRoute } from "vue-router";
import LecturerProfile from "./LecturerProfile.vue";
import { ApiError, apiRequest } from "../../api/http";
import { resourceCategory, resourceLabels, type Resource } from "../../api/resources";
import AppIcon from "../AppIcon.vue";
import ActionMenu from "../ActionMenu.vue";
import PrivateResourceImage from "./PrivateResourceImage.vue";
import VenueSketch from "./VenueSketch.vue";

// 抽屉复用已授权的主档快照；日常维护与企业合并分开授权，附件仍申请短时签名地址。
const props = defineProps<{ resource: Resource; canEdit: boolean; canMerge: boolean; refreshKey?: number }>();
const emit = defineEmits<{ close: []; edit: [resource: Resource]; files: [resource: Resource]; merge: [resource: Resource]; trash: [resource: Resource] }>();
interface ResourceFile { id: string; name: string; category: string; content_type: string; size_bytes: number; uploaded_at: string }
interface ResourceHistory { id: string; projectId: string; projectName: string; internalReview: string; createdAt: string }
const route = useRoute();
const open = ref(true), files = ref<ResourceFile[]>([]), history = ref<ResourceHistory[]>([]);
const filesBusy = ref(false), historyBusy = ref(false), filesError = ref(""), historyError = ref(""), downloadBusy = ref("");
const profile = computed(() => props.resource.profile);
const icon = computed(() => ({ ENTERPRISE: "building", LECTURER: "user", PARTNER: "briefcase", VENUE: "pin" })[props.resource.kind]);
const category = computed(() => resourceCategory(props.resource));
// 详情突出资料维护，合并与删除保留原有授权和确认流程并归入次要菜单。
const introduction = computed(() => props.resource.kind === "ENTERPRISE" ? profile.value.businessStatus || profile.value.industry : props.resource.kind === "VENUE" ? profile.value.facilities.replace(/^布局：[^；]+；/, "") : profile.value.expertise);
const venueLayout = computed(() => profile.value.facilities.match(/^布局：([^；]+)；/)?.[1] || "");
const fields = computed(() => {
  const p = profile.value, r = props.resource;
  // 明确二元组结构，确保模板解构后的标签始终为字符串。
  const items: [string, string][] = [["所在地区", r.region], [r.kind === "ENTERPRISE" ? "行业 / 资源类型" : "资源类型", r.kind === "ENTERPRISE" ? p.industry || p.resourceType : p.resourceType], ["联系人", p.contact], ["联系电话", p.phone], ["地址", p.address]];
  // 表单不再要求信用代码与讲师机构；已有资料仍可查看，企业分类不重复展示行业与类型。
  if (r.kind === "ENTERPRISE") items.push(["统一社会信用代码", r.creditCode || ""]);
  if (r.kind === "LECTURER") items.push(["所属机构", p.organization]);
  if (r.kind === "VENUE") items.push(["容量", p.capacity + " 人"], ["场地布局", venueLayout.value]);
  return items.filter(([, value]) => value?.trim());
});
const status = computed(() => ({ ACTIVE: "启用", DISABLED: "停用", REVIEW: "待复核", MERGED: "已合并" })[props.resource.status] || props.resource.status);
let requestNumber = 0;
function errorMessage(cause: unknown, fallback: string) { return cause instanceof ApiError ? cause.message : fallback; }
async function loadFiles(current = requestNumber) {
  filesBusy.value = true; filesError.value = ""; files.value = [];
  try { const result = await apiRequest<ResourceFile[]>("/resources/" + props.resource.id + "/files"); if (current === requestNumber) files.value = result; }
  catch (cause) { if (current === requestNumber) filesError.value = errorMessage(cause, "资料读取失败。"); }
  finally { if (current === requestNumber) filesBusy.value = false; }
}
async function loadHistory(current = requestNumber) {
  historyBusy.value = true; historyError.value = ""; history.value = [];
  try { const result = await apiRequest<ResourceHistory[]>("/resources/" + props.resource.id + "/history"); if (current === requestNumber) history.value = result; }
  catch (cause) { if (current === requestNumber) historyError.value = errorMessage(cause, "使用记录读取失败。"); }
  finally { if (current === requestNumber) historyBusy.value = false; }
}
async function download(file: ResourceFile) {
  if (downloadBusy.value) return;
  downloadBusy.value = file.id; filesError.value = "";
  try {
    // 下载地址短时有效，只供当前点击使用，不写进页面数据或浏览器持久存储。
    const result = await apiRequest<{ url: string }>("/resources/" + props.resource.id + "/files/" + file.id + "/download", { method: "POST" });
    const link = document.createElement("a"); link.href = result.url; link.rel = "noreferrer"; link.referrerPolicy = "no-referrer"; link.click();
  } catch (cause) { filesError.value = errorMessage(cause, "下载失败，请重试。"); }
  finally { downloadBusy.value = ""; }
}
function formatDate(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString(dateLocale()); }
// 主档切换或附件保存后重读详情，迟到的上一资源响应不能覆盖当前结果。
watch([() => props.resource.id, () => props.refreshKey], () => { ++requestNumber; open.value = true; void loadFiles(); void loadHistory(); }, { immediate: true });
</script>

<template>
  <el-drawer v-model="open" :title="$t($t(resourceLabels[resource.kind]) + $t('详情'))" direction="rtl" size="min(520px, 100vw)" class="resource-detail-drawer" :close-on-click-modal="true" destroy-on-close @closed="emit('close')">
    <!-- 讲师按活动及不可变课件版本组织，其他资源保留现有详情。 -->
    <LecturerProfile v-if="resource.kind === 'LECTURER'" :resource="resource" :can-edit="canEdit" :files="files" :history="history" :return-to="route.fullPath" :files-loading="filesBusy" :history-loading="historyBusy" :files-error="filesError" :history-error="historyError" @files="emit('files', resource)" @retry-files="loadFiles()" @retry-history="loadHistory()" />
    <div v-else class="resource-detail-content">
      <div class="detail-resource-head"><span class="resource-symbol"><AppIcon :name="icon" /></span><span class="resource-label">{{ category }}</span><span class="resource-status" :class="{ disabled: resource.status !== 'ACTIVE' }">{{ $t(status) }}</span></div>
      <h2 class="drawer-resource-title">{{ resource.name }}</h2>
      <p v-if="introduction" class="drawer-introduction">{{ introduction }}</p>
      <PrivateResourceImage v-if="resource.coverId" :root="'/resources/' + resource.id + '/files'" :file-id="resource.coverId" :alt="resource.name" />
      <VenueSketch v-else-if="resource.kind === 'VENUE' && venueLayout" :layout="venueLayout" />
      <dl class="resource-definition-grid"><div v-for="[label, value] in fields" :key="label" :class="{ full: ['地址','统一社会信用代码'].includes(label) }"><dt>{{ $t(label) }}</dt><dd>{{ value }}</dd></div></dl>
      <section v-if="resource.kind === 'VENUE' && profile.logistics" class="drawer-section"><h3>{{ $t("交通与保障") }}</h3><p>{{ profile.logistics }}</p></section>
      <!-- 场地的尺寸与布置独立维护，详情入口同时供只读人员预览和维护人员编辑。 -->
      <section v-if="resource.kind === 'VENUE'" class="drawer-section"><h3>{{ $t("底图与布置方案") }}</h3><p class="drawer-muted">{{ $t("按真实尺寸设计桌椅、桌签和设备，保存为活动可复用的底图与模板。") }}</p><RouterLink class="secondary-action" :to="`/resources/${resource.id}/layout`">{{ $t("编辑共享场地底图") }}</RouterLink></section>
      <section v-if="profile.notes" class="drawer-section"><h3>{{ $t("内部备注") }}</h3><p>{{ profile.notes }}</p></section>
      <section class="drawer-section">
        <div class="drawer-section-heading"><h3>{{ $t("相关资料") }}</h3><button class="identity-link" @click="emit('files', resource)">{{ $t("图片与资料") }}</button></div>
        <p v-if="filesBusy" role="status" class="drawer-muted">{{ $t("正在读取资料…") }}</p>
        <p v-if="filesError" role="alert" class="drawer-error">{{ $t(filesError) }} <button class="identity-link" @click="loadFiles()">{{ $t("重试") }}</button></p>
        <p v-if="!filesBusy && !filesError && !files.length" class="drawer-muted">{{ $t("暂无相关资料") }}</p>
        <ul v-if="files.length" class="resource-attachment-list"><li v-for="file in files" :key="file.id"><AppIcon name="file" :size="20" /><div><strong>{{ file.name }}</strong><small>{{ file.category }} · {{ Math.ceil(file.size_bytes / 1024) }} KB · {{ formatDate(file.uploaded_at) }}</small></div><button class="identity-link" :aria-label="$t('下载') + file.name" :disabled="!!downloadBusy" @click="download(file)">{{ downloadBusy === file.id ? $t("下载中…") : $t("下载") }}</button></li></ul>
      </section>
      <section class="drawer-section">
        <div class="drawer-section-heading"><h3>{{ $t("使用记录") }}</h3><span v-if="!historyBusy && !historyError" class="drawer-muted">{{ history.length }}{{ $t(" 条") }}</span></div>
        <p v-if="historyBusy" role="status" class="drawer-muted">{{ $t("正在读取使用记录…") }}</p>
        <p v-else-if="historyError" role="alert" class="drawer-error">{{ $t(historyError) }} <button class="identity-link" @click="loadHistory()">{{ $t("重试") }}</button></p>
        <p v-else-if="!history.length" class="drawer-muted">{{ $t("暂无可见使用记录") }}</p>
        <ul v-else class="resource-history-list"><li v-for="item in history" :key="item.id"><RouterLink :to="{path:`/resources/${resource.id}/projects/${item.projectId}`,query:{returnTo:route.fullPath}}"><AppIcon name="folder" :size="16" />{{ item.projectName }}</RouterLink><small>{{ formatDate(item.createdAt) }}</small><p v-if="item.internalReview">{{ item.internalReview }}</p></li></ul>
      </section>
    </div>
    <template #footer><div class="resource-drawer-actions"><ActionMenu :label="$t('资源更多操作')" :has-more="canEdit || (canMerge && resource.kind==='ENTERPRISE' && resource.status!=='MERGED')"><template #primary><button v-if="canEdit && resource.status !== 'MERGED'" class="primary-action" @click="emit('edit', resource)">{{ $t("编辑资料") }}</button></template><button v-if="canMerge && resource.kind === 'ENTERPRISE' && resource.status !== 'MERGED'" class="identity-link" @click="emit('merge', resource)">{{ $t("合并企业") }}</button><!-- 回收仅隐藏主档，新业务不可再选用；历史项目快照由各项目自身保存。 --><button v-if="canEdit" class="identity-link" @click="emit('trash', resource)">{{ $t("删除资源") }}</button></ActionMenu></div></template>
  </el-drawer>
</template>

<style scoped>
/* 与设计稿相同的右侧详情层级；正文独立滚动，长名称和联系方式在窄屏自动换行。 */
.resource-detail-content{min-width:0;color:var(--rs-text);font-size:var(--rs-font-size-body)}.detail-resource-head{display:flex;align-items:center;gap:10px}.resource-symbol{display:grid;place-items:center;width:36px;height:36px;background:var(--rs-primary-soft);color:var(--rs-primary);border-radius:7px;flex:none}.resource-label,.resource-status{font-size:var(--rs-font-size-body);background:var(--rs-primary-soft);color:var(--rs-primary);padding:3px 7px;border-radius:4px}.resource-status{margin-left:auto;background:var(--rs-success-soft);color:var(--rs-success)}.resource-status.disabled{background:var(--rs-surface-subtle);color:var(--rs-text-secondary)}.drawer-resource-title{font-size:22px;line-height:1.5;margin:18px 0 8px;overflow-wrap:anywhere}.drawer-introduction{font-size:var(--rs-font-size-body);color:var(--rs-text-secondary);line-height:1.8;white-space:pre-wrap;margin:0 0 20px;overflow-wrap:anywhere}.resource-definition-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px 24px;margin:24px 0}.resource-definition-grid .full{grid-column:1/-1}.resource-definition-grid dt{font-size:var(--rs-font-size-body);color:var(--rs-text-secondary);margin-bottom:6px}.resource-definition-grid dd{margin:0;font-size:var(--rs-font-size-body);line-height:1.7;overflow-wrap:anywhere;white-space:pre-wrap}.drawer-section{margin-top:24px;padding-top:22px;border-top:1px solid var(--rs-border)}.drawer-section h3{font-size:14px;font-weight:600;margin:0}.drawer-section>p{line-height:1.8;white-space:pre-wrap;overflow-wrap:anywhere}.drawer-section-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px}.drawer-muted{font-size:var(--rs-font-size-body);color:var(--rs-text-secondary)}.drawer-error{font-size:var(--rs-font-size-body);color:var(--rs-danger)}.resource-attachment-list,.resource-history-list{list-style:none;padding:0;margin:0}.resource-attachment-list li{display:flex;align-items:center;gap:12px;background:var(--rs-surface-subtle);border:1px solid var(--rs-border);border-radius:6px;padding:12px;margin-top:10px}.resource-attachment-list li>.app-icon{color:var(--rs-primary);flex:none}.resource-attachment-list li>div{min-width:0;flex:1}.resource-attachment-list strong{font-size:var(--rs-font-size-body);font-weight:500;display:block;overflow-wrap:anywhere}.resource-attachment-list small,.resource-history-list small{display:block;font-size:var(--rs-font-size-body);color:var(--rs-text-secondary);margin-top:5px}.resource-history-list li{padding:12px 0;border-bottom:1px solid var(--rs-border)}.resource-history-list li:last-child{border:0}.resource-history-list a{display:flex;align-items:flex-start;gap:8px;overflow-wrap:anywhere;font-size:var(--rs-font-size-body);color:var(--rs-text)}.resource-history-list a:hover{color:var(--rs-primary)}.resource-history-list p{font-size:var(--rs-font-size-body);line-height:1.7;color:var(--rs-text-secondary);white-space:pre-wrap;overflow-wrap:anywhere}.resource-drawer-actions{display:flex;justify-content:flex-end;flex-wrap:wrap;gap:8px}.resource-detail-content :deep(.venue-sketch){max-width:100%;margin-top:16px}
:global(.resource-detail-drawer .el-drawer__header){margin-bottom:0;padding:22px 24px;border-bottom:1px solid var(--rs-border);color:var(--rs-text)}:global(.resource-detail-drawer .el-drawer__body){padding:24px}:global(.resource-detail-drawer .el-drawer__footer){padding:16px 24px;border-top:1px solid var(--rs-border)}
@media(max-width:480px){.resource-definition-grid{gap:18px 16px}.drawer-resource-title{font-size:20px}:global(.resource-detail-drawer .el-drawer__body){padding:20px}:global(.resource-detail-drawer .el-drawer__header){padding:18px 20px}:global(.resource-detail-drawer .el-drawer__footer){padding:14px 20px}}
</style>
