<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { dateLocale } from "../locales";
// 语言只作用于日期和操作提示，不改变业务状态值、记录正文或提交数据。

// 列表新打开时采用当前员工默认条数，分页查询仍由原接口校验权限。
import { useDefaultPageSize } from "../composables/useUserPreferences";
import WorkspacePageHeader from "../components/workspace/WorkspacePageHeader.vue";
import AppIcon from "../components/AppIcon.vue";
import { useAppearancePreferences } from "../composables/useAppearancePreferences";
import { computed, onMounted, ref } from "vue";
import { ApiError } from "../api/http";
import { recycleApi, type RecycleItem, type RecycleKind } from "../api/recycle-bin";
import { useAuthStore } from "../stores/auth";
import { useTransientMessage } from "../composables/useTransientMessage";
import PageState from "../components/PageState.vue";
import PaginationControl from "../components/PaginationControl.vue";
import { resourceLabels } from "../api/resources";
import "../styles/identity.css";

// 入口与各模块现有权限一致；页面只展示名称和回收信息，恢复仍由服务端实时复核权限及版本。
const auth = useAuthStore();
const appearance = useAppearancePreferences(), linear = computed(() => appearance.value === "linear");
const tabs = computed(() => [
  { kind: "PROJECT" as RecycleKind, label: "项目", allowed: auth.can("project:read") && (auth.can("project:manage") || auth.can("project:assigned-manage")) },
  { kind: "RESOURCE" as RecycleKind, label: "共享资源", allowed: auth.can("resource:read") && auth.can("resource:manage") },
  { kind: "PROJECT_TYPE" as RecycleKind, label: "项目类型", allowed: auth.user?.roles.includes("SYSTEM_ADMIN") && auth.can("template:manage") },
].filter(tab => tab.allowed));
const kind = ref<RecycleKind>(tabs.value[0]?.kind || "PROJECT"), rows = ref<RecycleItem[]>([]);
const busy = ref(false), restoring = ref(""), error = ref(""), actionError = ref(""), notice = useTransientMessage();
const page = ref(0), pageSize = useDefaultPageSize(), total = ref(0);
const currentCategory = computed(() => tabs.value.find(item => item.kind === kind.value)?.label || "记录");
let requestNumber = 0;
async function load() {
  const current = ++requestNumber; busy.value = true; error.value = "";
  try {
    const result = await recycleApi.list(kind.value, page.value, pageSize.value);
    if (current !== requestNumber) return;
    rows.value = result.items; total.value = result.total;
    if (!rows.value.length && page.value > 0) { page.value--; await load(); }
  } catch (cause) { if (current === requestNumber) error.value = cause instanceof ApiError ? cause.message : "回收站读取失败，请重试。"; }
  finally { if (current === requestNumber) busy.value = false; }
}
function changeKind(value: RecycleKind) { kind.value = value; page.value = 0; actionError.value = ""; void load(); }
function turn(next: number, size: number) { page.value = next; pageSize.value = size; void load(); }
async function restore(item: RecycleItem) {
  if (restoring.value) return;
  restoring.value = item.id; actionError.value = "";
  try { await recycleApi.restore(kind.value, item.id, item.revision); notice.value = `“${item.name}”已恢复。`; await load(); }
  catch (cause) { actionError.value = cause instanceof ApiError ? cause.message : "恢复失败，请重试。"; }
  finally { restoring.value = ""; }
}
function formatTime(value: string) { return new Date(value).toLocaleString(dateLocale(), { hour12: false }); }
onMounted(() => { if (tabs.value.length) void load(); });
</script>
<template>
  <div class="page-wrap identity-page" :class="{'recycle-document':linear}">
    <!-- 文件有独立的回收、批量恢复与永久清空权限，入口明确区分业务主档回收站。 -->
    <!-- 项目等业务记录在本页恢复，文件恢复继续走按文件授权的工作台。 -->
    <RouterLink v-if="auth.can('project:read')||auth.can('resource:read')" class="secondary-action" :to="{path:'/materials',query:{view:'files',recycled:'true'}}">文件回收站（批量恢复／清空）</RouterLink>
    <WorkspacePageHeader v-if="linear" :title="$t('回收站')" :subtitle="$t('已移除的记录保留在这里，需要时可恢复。')"><template #actions><button class="secondary-action" :disabled="busy || !!restoring || !tabs.length" @click="load"><AppIcon name="refresh" :size="16" />{{ $t("刷新") }}</button></template></WorkspacePageHeader>
    <header v-else class="page-heading"><h1>{{ $t("回收站") }}</h1><button class="secondary-action" :disabled="busy || !!restoring || !tabs.length" @click="load">{{ $t("刷新") }}</button></header>

    <p v-if="actionError" role="alert" class="identity-error">{{ $t(actionError) }}</p>
    <PageState v-if="!tabs.length" kind="forbidden" :title="$t('无回收站管理权限')" />
    <section v-else class="identity-panel">
      <nav class="identity-tabs" :aria-label="$t('回收站分类')"><button v-for="item in tabs" :key="item.kind" :class="{ selected: kind === item.kind }" :aria-pressed="kind === item.kind" :disabled="!!restoring" @click="changeKind(item.kind)">{{ item.label }}</button></nav>
      <div class="identity-panel-body">
        <header v-if="linear" class="recycle-list-heading"><div><h2>{{ currentCategory }}</h2><p>{{ $t("恢复后可在原列表中继续查看与管理。") }}</p></div><span>{{ total }}{{ $t(" 条已回收") }}</span></header>
        <PageState v-if="busy" kind="loading" :title="$t('正在读取回收站')" />
        <PageState v-else-if="error" kind="error" :title="$t('回收站读取失败')" :description="$t(error)"><button class="secondary-action" @click="load">{{ $t("重试") }}</button></PageState>
        <PageState v-else-if="!rows.length" kind="empty" :title="$t('回收站为空')" />
        <!-- 恢复直接复用原记录版本与后端权限校验；目录仅改变展示，不增加永久删除动作。 -->
        <ul v-else-if="linear" class="recycle-records" :aria-label="$t('回收记录')"><li v-for="item in rows" :key="item.id"><span class="recycle-record-icon"><AppIcon :name="kind==='PROJECT' ? 'folder' : kind==='RESOURCE' ? 'layers' : 'file'" :size="19" /></span><div class="recycle-record-main"><h3>{{ item.name }}</h3><p v-if="item.code || item.kind">{{ item.code }}<span v-if="item.kind">{{ $t(resourceLabels[item.kind as keyof typeof resourceLabels]) }}</span></p><small>{{ $t("由 ") }}{{ item.deletedBy || $t("系统") }}{{ $t(" 移入回收站") }}</small></div><time class="recycle-record-time" :datetime="item.deletedAt">{{ formatTime(item.deletedAt) }}</time><button class="secondary-action" :disabled="!!restoring" :aria-label="$t('恢复') + item.name" @click="restore(item)"><AppIcon name="refresh" :size="14" />{{ restoring === item.id ? $t("恢复中…") : $t("恢复") }}</button></li></ul>
        <div v-else class="identity-table-scroll"><ArtNativeTable scope="views/RecycleBinView.vue:2699" class="identity-table"><thead><tr><th>{{ $t("名称") }}</th><th>{{ $t("回收时间") }}</th><th>{{ $t("操作人") }}</th><th>{{ $t("操作") }}</th></tr></thead><tbody><tr v-for="item in rows" :key="item.id"><td><strong>{{ item.name }}</strong><small v-if="item.code">{{ item.code }}</small><small v-if="item.kind">{{ $t(resourceLabels[item.kind as keyof typeof resourceLabels]) }}</small></td><td>{{ formatTime(item.deletedAt) }}</td><td>{{ item.deletedBy || '—' }}</td><td><button class="identity-link" :disabled="!!restoring" :aria-label="$t('恢复') + item.name" @click="restore(item)">{{ restoring === item.id ? $t("恢复中…") : $t("恢复") }}</button></td></tr></tbody></ArtNativeTable></div>
        <PaginationControl v-if="!error && total > 0" :page="page" :page-size="pageSize" :total="total" :busy="busy || !!restoring" @change="turn" />
      </div>
    </section>
  </div>
</template>

<style scoped>
/* 回收分类作为目录，记录保留原名、移除来源和恢复操作，窄屏按读取顺序展开。 */
.recycle-document .identity-panel{display:grid;grid-template-columns:168px minmax(0,1fr);gap:32px;background:transparent;overflow:visible}
.recycle-document .identity-tabs{flex-direction:column;gap:4px;padding:0 24px 0 0;border-bottom:0;border-right:1px solid var(--rs-border);overflow:visible}
.recycle-document .identity-tabs button{min-height:40px;border:0;border-radius:4px;padding:10px 12px;font-size:var(--rs-font-size-body);justify-content:flex-start}
.recycle-document .identity-tabs button.selected{background:var(--rs-surface-subtle);color:var(--rs-text)}
.recycle-document .identity-panel-body{padding:0;min-width:0}.recycle-list-heading{display:flex;justify-content:space-between;align-items:flex-start;gap:20px;padding:4px 0 24px;border-bottom:1px solid var(--rs-border)}.recycle-list-heading h2{font-size:16px;font-weight:600;margin:0}.recycle-list-heading p{font-size:var(--rs-font-size-body);color:var(--rs-text-secondary);margin:8px 0 0;line-height:1.7}.recycle-list-heading>span{font-size:var(--rs-font-size-body);color:var(--rs-text-secondary);white-space:nowrap;padding-top:4px}
.recycle-records{list-style:none;margin:0;padding:0}.recycle-records>li{display:grid;grid-template-columns:36px minmax(0,1fr) 150px auto;align-items:center;gap:20px;padding:24px 0;border-bottom:1px solid var(--rs-border)}.recycle-record-icon{display:grid;place-items:center;width:36px;height:36px;border:1px solid var(--rs-border);color:var(--rs-text-secondary);border-radius:6px}.recycle-record-main{min-width:0}.recycle-record-main h3{margin:0;font-size:14px;font-weight:500;overflow-wrap:anywhere}.recycle-record-main p{margin:6px 0;font-size:var(--rs-font-size-body);color:var(--rs-text-secondary);display:flex;gap:12px}.recycle-record-main>small{display:block;font-size:var(--rs-font-size-body);color:var(--rs-text-secondary);margin-top:8px}.recycle-record-time{font-size:var(--rs-font-size-body);color:var(--rs-text-secondary);font-variant-numeric:tabular-nums}
@media(max-width:900px){.recycle-document .identity-panel{grid-template-columns:1fr;gap:24px}.recycle-document .identity-tabs{flex-direction:row;border:0;border-bottom:1px solid var(--rs-border);padding:0 0 16px}.recycle-records>li{grid-template-columns:32px minmax(0,1fr) auto;gap:12px}.recycle-record-time{grid-column:2;grid-row:2}.recycle-records>li>button{grid-column:3;grid-row:1}.recycle-record-icon{width:32px;height:32px}}
@media(max-width:500px){.recycle-list-heading{flex-wrap:wrap;gap:12px}.recycle-list-heading>span{padding:0}.recycle-records>li{padding:20px 0}}
</style>
