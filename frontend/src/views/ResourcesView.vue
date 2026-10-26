<script setup lang="ts">
// 列表新打开时采用当前员工默认条数，分页查询仍由原接口校验权限。
import { useDefaultPageSize } from "../composables/useUserPreferences";
import { useAppearancePreferences } from "../composables/useAppearancePreferences";
import WorkspacePageHeader from "../components/workspace/WorkspacePageHeader.vue";
import { useTransientMessage } from "../composables/useTransientMessage";
// 保存结果使用统一浮层，刷新列表不挤动正文和弹窗布局。
const notice = useTransientMessage();
import { useFormExit } from "../composables/useFormExit";
import { useFormFeedback } from "../composables/useFormFeedback";
import PaginationControl from "../components/PaginationControl.vue";

import { computed, nextTick, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useWorkspaceTrail } from "../composables/useWorkspaceNavigation";
import { useFormDraft } from "../composables/useFormDraft";
import FormDraftNotice from "../components/FormDraftNotice.vue";
import { apiRequest } from "../api/http";
import { resourceApi, resourceLabels, resourceCategory, emptyProfile, type Resource, type ResourceKind } from "../api/resources";
import { useAuthStore } from "../stores/auth";
import PageState from "../components/PageState.vue";
import AppIcon from "../components/AppIcon.vue";
import RecycleActionDialog from "../components/RecycleActionDialog.vue";
import ResourceDetailDrawer from "../components/projects/ResourceDetailDrawer.vue";
import ResourceFields from "../components/projects/ResourceFields.vue";
import ResourceFilesDialog from "../components/projects/ResourceFilesDialog.vue";
import ExcelImportDialog from "../components/projects/ExcelImportDialog.vue";
import EnterpriseMergeDialog from "../components/projects/EnterpriseMergeDialog.vue";
import "../styles/identity.css";
import "../styles/projects.css";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();

/** 共享主档按独立权限协作维护；企业合并与导入仍由管理员操作，服务端保留审计和项目使用范围。 */
const auth = useAuthStore(), admin = computed(() => !!auth.user?.roles.includes("SYSTEM_ADMIN"));
const appearance=useAppearancePreferences(), linear=computed(()=>appearance.value==='linear');
const canEdit = computed(() => auth.can("resource:manage"));
// 搜索跳转仅设置筛选条件，不绕过资源接口授权或改变当前资源资料。
const route = useRoute(), router = useRouter();
const initialKind = () => typeof route.query.kind === "string" && route.query.kind in resourceLabels ? route.query.kind as ResourceKind : "ENTERPRISE";
const kind = ref<ResourceKind>(initialKind()), search = ref(typeof route.query.search === "string" ? route.query.search : ""), page = ref(Math.max(0, Number(route.query.page) || 0)), pageSize = useDefaultPageSize(), total = ref(0), rows = ref<Resource[]>([]), busy = ref(false), error = ref(""), editing = ref(false), id = ref<string>();
const importing = ref(false), attachAfterSave = ref(false);
const fileResource = ref<Resource>(), merging = ref<Resource>();
const form = ref(empty());
const { requestClose, reset: resetDraft } = useFormExit(()=>form.value,()=>{editing.value=false;});
// 删除确认与详情各自保留当前记录；成功后关闭详情并读取真实列表。
const trashResource = ref<Resource>();
const detailResource = ref<Resource>(), detailRefreshKey = ref(0);
useWorkspaceTrail(() => [{ label: "共享资源", to: "/resources" }, { label: resourceLabels[kind.value], to: { path: "/resources", query: { ...route.query, resource: undefined } } }, ...(detailResource.value ? [{ label: detailResource.value.name }] : []), ...(editing.value ? [{ label: id.value ? "编辑资料" : "新建资源" }] : [])]);
// 同一页面重复打开编辑器时先暂停上一份草稿，避免不同资源之间串写。
const draft = useFormDraft({ key: () => id.value ? `resource-edit:${id.value}` : `resource-new:${kind.value}`, value: () => form.value, apply: value => { form.value = value; } });
async function closeResource() { await draft.flush(); if (draft.isSaved()) editing.value = false; else await requestClose(); if (!editing.value) draft.pause(); }
watch(() => route.query.resource, value => { detailResource.value = rows.value.find(item => item.id === value); });
let detailTrigger: HTMLElement | undefined;
// 详情保留列表上下文；退出抽屉后把键盘焦点交还原按钮，避免用户重新寻找位置。
function showDetails(item: Resource, event: Event) { detailResource.value = item; detailTrigger = event.currentTarget as HTMLElement; void router.replace({ query: { ...route.query, resource: item.id } }); }
function closeDetails() { if (route.path === "/resources") void router.replace({ query: { ...route.query, resource: undefined } }); detailResource.value = undefined; void nextTick(() => { if (detailTrigger?.isConnected) detailTrigger.focus(); }); }
function resourceIcon(value: ResourceKind) { return { ENTERPRISE: "building", LECTURER: "user", PARTNER: "briefcase", VENUE: "pin" }[value]; }
function resourceIntroduction(item: Resource) {
  const p = item.profile;
  if (item.kind === "ENTERPRISE") return p.businessStatus || p.industry;
  if (item.kind === "VENUE") return p.facilities.replace(/^布局：[^；]+；/, "") || p.address;
  return p.expertise || p.organization;
}
function resourceMeta(item: Resource) {
  if (item.kind === "VENUE") return item.profile.capacity + " 人";
  if (item.kind === "LECTURER") return item.profile.organization || item.profile.resourceType;
  return resourceCategory(item);
}
function resourceStatus(item: Resource) { return ({ ACTIVE: "启用", DISABLED: "停用", REVIEW: "待复核", MERGED: "已合并" })[item.status] || item.status; }
function empty() { return { kind: kind.value, name: "", region: "", creditCode: "", profile: emptyProfile(), status: "ACTIVE", revision: 0, duplicateReviewed: false, reason: "" }; }
// 分类和搜索可以连续切换；只显示最后一次请求，错误时不残留上一分类的资源。
let requestNumber = 0;
watch(() => [route.query.search, route.query.kind, route.query.page], () => { kind.value = initialKind(); search.value = typeof route.query.search === "string" ? route.query.search : ""; page.value = Math.max(0, Number(route.query.page) || 0); void load(true); });
async function load(fromRoute = false) {
  // 类别、筛选和页码进入地址，跨模块查看后仍能回到原列表和资源详情。
  if (!fromRoute) {
    const query = { kind: kind.value, ...(kind.value === route.query.kind && route.query.resource ? { resource: route.query.resource } : {}), ...(search.value ? { search: search.value } : {}), ...(page.value ? { page: String(page.value) } : {}) };
    if (JSON.stringify(route.query) !== JSON.stringify(query)) { await router.replace({ path: route.path, query }); return; }
  }
  const current = ++requestNumber; busy.value = true; error.value = ""; rows.value = []; total.value = 0;
  try { const result = await resourceApi.list(kind.value, search.value, page.value, pageSize.value); if (current === requestNumber) { rows.value = result.items; total.value = result.total; detailResource.value = result.items.find(item => item.id === route.query.resource) || (detailResource.value?.id === route.query.resource ? detailResource.value : undefined); } }
  catch (cause) { if (current === requestNumber) error.value = formFeedback.message(cause, "资源读取失败。"); }
  finally { if (current === requestNumber) busy.value = false; }
}
async function edit(item?: Resource) { draft.pause(); id.value = item?.id; form.value = item ? { ...item, creditCode: item.creditCode || "", profile: { ...item.profile }, status: item.status === "DISABLED" ? "DISABLED" : "ACTIVE", duplicateReviewed: false, reason: "" } : empty(); attachAfterSave.value=false; resetDraft(); editing.value = true; error.value = ""; await draft.load(); }
async function save() { if (busy.value) return; busy.value = true; error.value = ""; try { const savedId = await apiRequest<string>(`/resources${id.value ? `/${id.value}` : ""}`, { method: id.value ? "PUT" : "POST", body: JSON.stringify({...form.value,reason:form.value.reason.trim()}) }); await draft.clear(); editing.value = false; notice.value = "资源已保存。"; const savedResource = { ...form.value, id: savedId }; await load(); if(attachAfterSave.value) fileResource.value=savedResource; } catch (cause) { error.value = formFeedback.message(cause, "资源保存失败。"); } finally { busy.value = false; } }
function changeKind(value: ResourceKind) { kind.value = value; page.value = 0; void load(); }
onMounted(load);
// 换页与调整条数共用加载入口，修改条数时由控件归零页码。
function changePageSize(next: number, size: number) { page.value = next; pageSize.value = size; void load(); }
</script>
<template>
  <div class="page-wrap identity-page resource-page" :class="{'directory-page':linear}">
    <WorkspacePageHeader v-if="linear" title="共享资源"><template #actions><button v-if="admin && canEdit && kind === 'ENTERPRISE'" class="secondary-action" :disabled="busy" @click="importing=true"><AppIcon name="file" :size="16" />导入企业</button><button v-if="canEdit" class="primary-action" @click="edit()"><AppIcon name="plus" :size="16" />新增{{ resourceLabels[kind] }}</button></template></WorkspacePageHeader>
    <header v-else class="page-heading"><div><h1>共享资源</h1></div><div class="resource-heading-actions"><button v-if="admin && canEdit && kind === 'ENTERPRISE'" class="secondary-action" :disabled="busy" @click="importing = true"><AppIcon name="file" :size="16" />Excel 导入企业</button><button v-if="canEdit" class="primary-action" @click="edit()"><AppIcon name="plus" :size="16" />新增{{ resourceLabels[kind] }}</button></div></header>
    <div class="resource-directory-layout"><nav v-if="linear" class="resource-directory-nav" aria-label="资源分类"><span>资源目录</span><button v-for="(label,value) in resourceLabels" :key="value" :class="{selected:kind===value}" :aria-pressed="kind===value" :disabled="editing" @click="changeKind(value)"><AppIcon :name="resourceIcon(value)" :size="17" /><span>{{ label }}</span></button></nav>
    <section class="identity-panel resource-library">
      <nav v-if="!linear" class="identity-tabs" aria-label="资源分类"><button v-for="(label, value) in resourceLabels" :key="value" :class="{ selected: kind === value }" :aria-pressed="kind === value" :disabled="editing" @click="changeKind(value)">{{ label }}</button></nav>
      <div class="identity-panel-body">
        <form v-field-errors="formFeedback" class="resource-toolbar" @submit.prevent="page = 0; load()">
          <label class="resource-search-field"><span class="resource-visually-hidden">搜索资源</span><AppIcon name="search" :size="16" /><input name="search" v-model="search" type="search" placeholder="搜索名称、地区…" maxlength="160" /></label>
          <button class="secondary-action" :disabled="busy">{{ busy ? '搜索中…' : '搜索' }}</button>
          <button v-if="search" type="button" class="identity-link" :disabled="busy" @click="search = ''; page = 0; load()">清除</button>
          <span v-if="!busy && !error" class="resource-count">{{ total }} 个{{ resourceLabels[kind] }}资源</span>
        </form>
        <PageState v-if="busy" kind="loading" title="正在读取资源" />
        <PageState v-else-if="error" kind="error" title="资源加载失败" :description="error"><button class="secondary-action" @click="load()">重试</button></PageState>
        <PageState v-else-if="!rows.length" kind="empty" title="暂无匹配资源" />
        <div v-else-if="linear" class="resource-records"><article v-for="item in rows" :key="item.id" class="resource-record"><span class="resource-record-icon"><AppIcon :name="resourceIcon(item.kind)" :size="18" /></span><div class="resource-record-copy"><button class="resource-record-name" :aria-label="'查看'+item.name+'详情'" @click="showDetails(item,$event)">{{ item.name }}</button><p>{{ resourceIntroduction(item) || resourceCategory(item) }}</p><span>{{ item.region || '未填地区' }}<i>·</i>{{ resourceMeta(item) || resourceLabels[kind] }}</span></div><div class="resource-record-contact"><span>{{ item.profile.contact || '未填联系人' }}</span><small>{{ item.profile.phone || '未填电话' }}</small></div><span class="resource-status" :class="{disabled:item.status!=='ACTIVE'}">{{ resourceStatus(item) }}</span><button class="resource-record-open" :aria-label="'打开'+item.name+'详情'" @click="showDetails(item,$event)"><AppIcon name="chevron" :size="16" /></button></article></div>
        <div v-else class="resource-grid">
          <article v-for="(item, index) in rows" :key="item.id" class="resource-card">
            <div class="resource-card-top"><span class="resource-symbol" :class="{ purple: index % 2 === 1 }"><AppIcon :name="resourceIcon(item.kind)" /></span><span class="resource-label">{{ resourceCategory(item) }}</span></div>
            <h2>{{ item.name }}</h2><p class="resource-introduction">{{ resourceIntroduction(item) || '—' }}</p>
            <div class="resource-lines"><span><AppIcon name="pin" :size="14" /><span>{{ item.region || '—' }}</span></span><span><AppIcon name="user" :size="14" /><span>{{ item.profile.contact || '—' }}</span></span><span><AppIcon name="folder" :size="14" /><span>{{ resourceMeta(item) || '—' }}</span></span></div>
            <div class="resource-card-footer"><span class="resource-status" :class="{ disabled: item.status !== 'ACTIVE' }">{{ resourceStatus(item) }}</span><button class="identity-link resource-detail-link" :aria-label="'查看' + item.name + '详情'" @click="showDetails(item, $event)">查看详情<AppIcon name="arrow" :size="15" /></button></div>
          </article>
        </div>
        <PaginationControl :page="page" :page-size="pageSize" :total="total" :busy="busy" @change="changePageSize" />
      </div>
    </section></div>
    <RecycleActionDialog v-if="trashResource" kind="RESOURCE" :id="trashResource.id" :name="trashResource.name" :revision="trashResource.revision" @close="trashResource = undefined" @saved="trashResource = undefined; closeDetails(); notice = '资源已移入回收站。'; load()" />
    <ResourceDetailDrawer v-if="detailResource" :resource="detailResource" :can-edit="canEdit" :can-merge="admin && canEdit" :refresh-key="detailRefreshKey" @close="closeDetails" @edit="edit" @files="fileResource = $event" @merge="merging = $event" @trash="trashResource = $event" />
    <ExcelImportDialog v-if="importing && admin && canEdit" kind="ENTERPRISE" @close="importing = false" @saved="load" />
    <EnterpriseMergeDialog v-if="merging" :source="merging" @close="merging = undefined" @saved="merging = undefined; notice = '企业已合并。'; load()" />
    <ResourceFilesDialog v-if="fileResource" :resource-id="fileResource.id" :resource-kind="fileResource.kind" :can-edit="canEdit" @updated="load(); detailRefreshKey++" @close="fileResource = undefined" />
    <!-- 标题区分新建和编辑；默认提交只保存资料，附件作为次级后续操作，均保留原生表单校验。 -->
    <el-dialog :before-close="closeResource" v-if="editing" :model-value="true" :title="`${id ? '编辑' : '新增'}${resourceLabels[kind]}`" width="min(760px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="editing = false"><form v-field-errors="formFeedback" class="identity-form" @submit.prevent="save"><FormDraftNotice :draft="draft" /><p v-if="error" role="alert" class="identity-error">{{ error }}</p><ResourceFields v-model="form" :kind="kind" /><div class="identity-form-actions"><button type="submit" class="primary-action" :disabled="busy" @click="attachAfterSave=false">保存资源</button><button type="submit" class="secondary-action" :disabled="busy" @click="attachAfterSave=true">保存并添加附件</button></div></form></el-dialog>

  </div>
</template>




<style scoped>
/* 复刻设计稿的分类、三列卡片和右下详情入口；主档照片与完整业务资料在右侧抽屉查看。 */
.resource-heading-actions{display:flex;gap:10px;flex-wrap:wrap}.resource-page .identity-tabs{flex-wrap:wrap;overflow:visible}.resource-page .identity-panel-body{padding:0}.resource-toolbar{padding:16px 20px;display:flex;align-items:center;gap:12px;flex-wrap:wrap}.resource-search-field{position:relative;display:block;flex:1;max-width:310px;min-width:180px}.resource-search-field>.app-icon{position:absolute;left:12px;top:12px;color:var(--rs-text-secondary)}.resource-search-field input{width:100%;min-height:40px;padding:9px 12px 9px 37px;font:inherit;font-size:12px;border:1px solid var(--rs-border-strong);border-radius:6px;background:var(--rs-surface);color:var(--rs-text)}.resource-count{margin-left:auto;font-size:11px;color:var(--rs-text-secondary)}.resource-visually-hidden{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap}.resource-page .resource-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px;padding:4px 20px 20px;margin:0}.resource-page .resource-card{display:flex;flex-direction:column;min-width:0;background:var(--rs-surface);border:1px solid var(--rs-border);border-radius:8px;padding:20px;transition:border-color .16s,transform .16s}.resource-card-top{display:flex;align-items:center;justify-content:space-between;gap:12px}.resource-symbol{display:grid;place-items:center;width:32px;height:32px;flex:none;background:var(--rs-primary-soft);color:var(--rs-primary);border-radius:7px}.resource-symbol.purple{background:#f1edf9;color:#7052a5}.resource-label{font-size:10px;color:var(--rs-text-secondary);padding:3px 7px;border-radius:4px;background:var(--rs-surface-subtle);border:1px solid var(--rs-border);overflow-wrap:anywhere}.resource-page .resource-card h2{margin:16px 0 7px;font-size:14px;font-weight:600;line-height:1.6;overflow-wrap:anywhere}.resource-page .resource-card .resource-introduction{font-size:11px;color:var(--rs-text-secondary);line-height:1.8;min-height:20px;margin:0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}.resource-lines{margin-top:17px;border-top:1px solid var(--rs-border);padding-top:14px;display:grid;gap:8px}.resource-lines>span{display:flex;align-items:flex-start;gap:7px;font-size:11px;color:var(--rs-text-secondary);line-height:1.6}.resource-lines .app-icon{flex:none;margin-top:2px}.resource-lines>span>span{overflow-wrap:anywhere}.resource-card-footer{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:auto;padding-top:20px}.resource-status{font-size:10px;color:var(--rs-success)}.resource-status.disabled{color:var(--rs-text-secondary)}.resource-detail-link{display:inline-flex;align-items:center;gap:7px}.resource-page .resource-detail-link{padding:4px 0;min-height:36px;font-size:11px}.resource-page .identity-pagination{margin:0;padding:14px 20px;border-top:1px solid var(--rs-border);justify-content:flex-end}.resource-card:focus-within{border-color:var(--rs-primary)}
@media(max-width:1120px){.resource-page .resource-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:720px){.resource-page .resource-grid{grid-template-columns:1fr;padding:4px 16px 16px}.resource-toolbar{padding:16px;gap:8px}.resource-search-field{min-width:0;max-width:none;flex:1 1 180px}.resource-count{width:100%;margin-left:0}.resource-page .identity-pagination{padding:14px 16px;flex-wrap:wrap;justify-content:space-between}.resource-heading-actions{gap:8px}.resource-page .resource-card{padding:20px}}
</style>
