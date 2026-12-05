<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
// 表单容器直接换为 ArtForm，原字段校验、提交事件和服务端权限保持在本业务组件。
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
import { onBeforeRouteUpdate, useRoute, useRouter } from "vue-router";
import { useWorkspaceTrail } from "../composables/useWorkspaceNavigation";
import { useFormDraft } from "../composables/useFormDraft";
import FormDraftNotice from "../components/FormDraftNotice.vue";
import { apiRequest } from "../api/http";
import { resourceApi, resourceLabels, resourceCategory, partnerTypes, emptyProfile, type Resource, type ResourceKind } from "../api/resources";
import { useAuthStore } from "../stores/auth";
import PageState from "../components/PageState.vue";
import AppIcon from "../components/AppIcon.vue";
import RecycleActionDialog from "../components/RecycleActionDialog.vue";
import ResourceDetailDrawer from "../components/projects/ResourceDetailDrawer.vue";
import ResourceFields from "../components/projects/ResourceFields.vue";
import ResourceFilesDialog from "../components/projects/ResourceFilesDialog.vue";
import ExcelImportDialog from "../components/projects/ExcelImportDialog.vue";
import EnterpriseMergeDialog from "../components/projects/EnterpriseMergeDialog.vue";
import ResourceTable from "../components/projects/ResourceTable.vue";
import LecturerAvatar from "../components/projects/LecturerAvatar.vue";
import ViewModeSwitch from "../components/ViewModeSwitch.vue";
import ArtInputSelect from "../components/art/ArtInputSelect.vue";
import "../styles/identity.css";
import "../styles/projects.css";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();

/** 共享主档按独立权限协作维护；企业合并和共享资源导入仍由管理员操作，服务端保留审计和项目使用范围。 */
const auth = useAuthStore(), admin = computed(() => !!auth.user?.roles.includes("SYSTEM_ADMIN"));
const appearance=useAppearancePreferences(), linear=computed(()=>appearance.value==='linear');
const canEdit = computed(() => auth.can("resource:manage"));
// 搜索跳转仅设置筛选条件，不绕过资源接口授权或改变当前资源资料。
const route = useRoute(), router = useRouter();
const initialKind = () => typeof route.query.kind === "string" && route.query.kind in resourceLabels ? route.query.kind as ResourceKind : "ENTERPRISE";
const kind = ref<ResourceKind>(initialKind()), search = ref(typeof route.query.search === "string" ? route.query.search : ""), page = ref(Math.max(0, Number(route.query.page) || 0)), pageSize = useDefaultPageSize(), total = ref(0), rows = ref<Resource[]>([]), busy = ref(false), error = ref(""), editing = ref(false), id = ref<string>();
// 排列偏好只保存员工、资源类型及展示方式，不保存联系人或筛选结果。
const view=ref<'list'|'grid'>('list');
watch([kind,()=>auth.user?.id],()=>{view.value=kind.value==='VENUE'?'grid':'list';try{const saved=localStorage.getItem(`runshang.resource-view:${auth.user?.id}:${kind.value}`);if(saved==='list'||saved==='grid')view.value=saved;}catch{/* 存储受限不阻断本次切换。 */}},{immediate:true});
watch(view,value=>{if(auth.user?.id)try{localStorage.setItem(`runshang.resource-view:${auth.user.id}:${kind.value}`,value);}catch{/* 不保存业务资料。 */}});
const filtersOpen=ref(false);
const region=ref(String(route.query.region||'')),category=ref(String(route.query.category||'')),state=ref(String(route.query.status||''));
const filterCount=computed(()=>[region.value,category.value,state.value].filter(Boolean).length);
const categoryOptions=computed(()=>[...new Set([...(kind.value==='LECTURER'?['个人','机构']:kind.value==='VENUE'?['培训教室','会议室','报告厅','活动场地']:kind.value==='PARTNER'?partnerTypes:['制造业','商贸流通','物流运输','信息技术','专业服务']),...rows.value.map(resourceCategory)])]);
function clearFilters(){search.value='';region.value='';category.value='';state.value='';page.value=0;void load();}
// 切换目录时，批次始终绑定本次打开的共享资源类别。
const importKind = computed(() => kind.value === "PARTNER" ? undefined : kind.value);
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
// 分类统一从侧边栏切换后，先走原草稿保存/关闭流程，避免企业编辑器留在讲师目录里继续提交。
onBeforeRouteUpdate(async(to,from)=>{
  if(String(to.query.kind||'ENTERPRISE')===String(from.query.kind||'ENTERPRISE')||!editing.value)return true;
  if(busy.value)return false;
  await closeResource();return !editing.value;
});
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
  return resourceCategory(item);
}
// 照片服务返回最新主档，原位更新已打开的详情和行，避免重建触发按钮导致焦点丢失。
function refreshPhoto(saved: Resource) {
  rows.value = rows.value.map(item => item.id === saved.id ? saved : item);
  if (detailResource.value?.id === saved.id) detailResource.value = saved;
  if (fileResource.value?.id === saved.id) fileResource.value = saved;
  detailRefreshKey.value++;
}
function refreshFiles() {
  detailRefreshKey.value++;
  void load();
}
function resourceStatus(item: Resource) { return ({ ACTIVE: "启用", DISABLED: "停用", REVIEW: "待复核", MERGED: "已合并" })[item.status] || item.status; }
function empty() { return { kind: kind.value, name: "", region: "", creditCode: "", profile: emptyProfile(), status: "ACTIVE", revision: 0, duplicateReviewed: false, reason: "" }; }
// 分类和搜索可以连续切换；只显示最后一次请求，错误时不残留上一分类的资源。
let requestNumber = 0;
// 仅监听实际筛选值；详情 query 改变时不能清空并重建列表，否则会丢失焦点并重复读取附件。
watch([() => route.query.search, () => route.query.kind, () => route.query.page,()=>route.query.region,()=>route.query.category,()=>route.query.status], () => {
  // 路由过渡期间旧页面仍可能挂载，不能用新模块的查询条件重置资源筛选。
  if (route.name !== "resources") return;
  kind.value = initialKind();region.value=String(route.query.region||'');category.value=String(route.query.category||'');state.value=String(route.query.status||''); search.value = typeof route.query.search === "string" ? route.query.search : ""; page.value = Math.max(0, Number(route.query.page) || 0); void load(true);
});
async function load(fromRoute = false) {
  // 保存或查询的异步回调可能晚于导航完成，不允许旧页面改写新页面地址。
  if (route.name !== "resources") return;
  // 类别、筛选和页码进入地址，跨模块查看后仍能回到原列表和资源详情。
  if (!fromRoute) {
    const query = { kind: kind.value, ...(region.value?{region:region.value}:{}),...(category.value?{category:category.value}:{}),...(state.value?{status:state.value}:{}), ...(kind.value === route.query.kind && route.query.resource ? { resource: route.query.resource } : {}), ...(search.value ? { search: search.value } : {}), ...(page.value ? { page: String(page.value) } : {}) };
    if (JSON.stringify(route.query) !== JSON.stringify(query)) { await router.replace({ path: "/resources", query }); return; }
  }
  const current = ++requestNumber; busy.value = true; error.value = ""; rows.value = []; total.value = 0;
  try {
    const result = await resourceApi.list(kind.value, search.value, page.value, pageSize.value,{region:region.value,category:category.value,status:state.value});
    if (current === requestNumber) {
      rows.value = result.items; total.value = result.total;
      detailResource.value = result.items.find(item => item.id === route.query.resource) || (detailResource.value?.id === route.query.resource ? detailResource.value : undefined);
      // 附件上传可能改变缺省头像，照片设置冲突后也需要重新取到当前修订号。
      if (fileResource.value) fileResource.value = result.items.find(item => item.id === fileResource.value?.id) ?? fileResource.value;
    }
  }
  catch (cause) { if (current === requestNumber) error.value = formFeedback.message(cause, "资源读取失败。"); }
  finally { if (current === requestNumber) busy.value = false; }
}
async function edit(item?: Resource) { draft.pause(); id.value = item?.id; form.value = item ? { ...item, creditCode: item.creditCode || "", profile: { ...item.profile }, status: item.status === "DISABLED" ? "DISABLED" : "ACTIVE", duplicateReviewed: false, reason: "" } : empty(); attachAfterSave.value=false; resetDraft(); editing.value = true; error.value = ""; await draft.load(); }
async function save() { if (busy.value) return; busy.value = true; error.value = ""; try { const savedId = await apiRequest<string>(`/resources${id.value ? `/${id.value}` : ""}`, { method: id.value ? "PUT" : "POST", body: JSON.stringify({...form.value,reason:form.value.reason.trim()}) }); await draft.clear(); editing.value = false; notice.value = "资源已保存。"; const savedResource = { ...form.value, id: savedId }; await load(); if(attachAfterSave.value) fileResource.value=savedResource; } catch (cause) { error.value = formFeedback.message(cause, "资源保存失败。"); } finally { busy.value = false; } }
// 分类由侧边栏唯一导航，正文只呈现当前资源目录。
const resourcePageTitle=computed(()=>({ENTERPRISE:"企业资源",LECTURER:"讲师资源",PARTNER:"合作单位",VENUE:"共享场地"})[kind.value]);
// 首次打开直接按地址读取，不为默认企业分类额外导航，避免与紧接着的跨页操作竞争。
onMounted(() => load(true));
// 换页与调整条数共用加载入口，修改条数时由控件归零页码。
function changePageSize(next: number, size: number) { page.value = next; pageSize.value = size; void load(); }
</script>
<template>
  <div class="page-wrap identity-page resource-page" :class="{'directory-page':linear}">
    <WorkspacePageHeader v-if="linear" :title="$t(resourcePageTitle)"><template #actions><button v-if="admin && canEdit && importKind" class="secondary-action" :disabled="busy" @click="importing=true"><AppIcon name="file" :size="16" />{{ $t("导入") }}{{ $t(resourceLabels[kind]) }}</button><button v-if="canEdit" class="primary-action" @click="edit()"><AppIcon name="plus" :size="16" />{{ $t("新增") }}{{ $t(resourceLabels[kind]) }}</button></template></WorkspacePageHeader>
    <header v-else class="page-heading"><div><h1>{{ $t(resourcePageTitle) }}</h1></div><div class="resource-heading-actions"><button v-if="admin && canEdit && importKind" class="secondary-action" :disabled="busy" @click="importing = true"><AppIcon name="file" :size="16" />{{ $t("Excel 导入") }}{{ $t(resourceLabels[kind]) }}</button><button v-if="canEdit" class="primary-action" @click="edit()"><AppIcon name="plus" :size="16" />{{ $t("新增") }}{{ $t(resourceLabels[kind]) }}</button></div></header>
    <div class="resource-directory-layout">
    <section class="identity-panel resource-library">

      <div class="identity-panel-body">
        <!-- 一个搜索入口覆盖名称、地区、机构和联系人；精确筛选按需展开，避免工具栏挤压。 -->
        <ArtForm class="resource-toolbar" @submit.prevent="page = 0; load()">
          <label class="resource-search-field art-input-group"><span class="resource-visually-hidden">{{ $t("搜索资源") }}</span><AppIcon name="search" :size="16" /><input name="search" v-model="search" type="search" :placeholder="$t('搜索名称、地区、机构、领域或联系人')" maxlength="160" /></label>
          <button class="secondary-action" :disabled="busy">{{ busy ? $t("搜索中…") : $t("搜索") }}</button>
          <button type="button" class="secondary-action resource-filter-toggle" :aria-expanded="filtersOpen" aria-controls="resource-filters" @click="filtersOpen=!filtersOpen">{{ $t('筛选') }}<span v-if="filterCount">{{filterCount}}</span></button>
          <button v-if="search||filterCount" type="button" class="identity-link" :disabled="busy" @click="clearFilters">{{ $t("清除") }}</button>
          <div class="resource-toolbar-end"><span v-if="!busy && !error" class="resource-count">{{ total }}{{ $t(" 条资源") }}</span><ViewModeSwitch v-model="view" :label="$t('资源排列')" /></div>
        </ArtForm>
        <ArtForm v-if="filtersOpen" id="resource-filters" class="resource-filters" @submit.prevent="page=0;load()">
          <label class="resource-filter">{{ $t('地区') }}<input v-model="region" name="region" maxlength="100" :placeholder="$t('全部地区')" /></label>
          <label class="resource-filter">{{ $t('分类') }}<ArtInputSelect v-model="category" :options="categoryOptions" :placeholder="$t('全部分类')" maxlength="100" /></label>
          <label class="resource-filter">{{ $t('状态') }}<ArtSelect v-model="state"><option value="">{{ $t('全部状态') }}</option><option value="ACTIVE">{{ $t('启用') }}</option><option v-if="canEdit" value="DISABLED">{{ $t('停用') }}</option><option v-if="canEdit&&kind==='ENTERPRISE'" value="REVIEW">{{ $t('待复核') }}</option></ArtSelect></label>
          <button class="secondary-action" :disabled="busy">{{ $t('应用筛选') }}</button>
        </ArtForm>
        <PageState v-if="busy" kind="loading" :title="$t('正在读取资源')" />
        <PageState v-else-if="error" kind="error" :title="$t('资源加载失败')" :description="$t(error)"><button class="secondary-action" @click="load()">{{ $t("重试") }}</button></PageState>
        <PageState v-else-if="!rows.length" kind="empty" :title="$t('暂无匹配资源')" />
        <ResourceTable v-else-if="view==='list'" :rows="rows" :kind="kind" @open="showDetails" />
        <div v-else class="resource-grid">
          <article v-for="(item, index) in rows" :key="item.id" class="resource-card" :class="{'lecturer-card':item.kind==='LECTURER'}">
            <template v-if="item.kind==='LECTURER'">
              <div class="resource-card-top lecturer-card-head">
                <LecturerAvatar :resource="item" />
                <div><h2>{{ item.name }}</h2><p>{{ [item.profile.organization, resourceCategory(item)].filter(Boolean).join(' · ') }}</p></div>
              </div>
              <p class="resource-introduction">{{ item.profile.expertise?.trim() || $t('暂无擅长领域介绍') }}</p>
              <div v-if="item.region || item.profile.contact" class="resource-lines">
                <span v-if="item.region"><AppIcon name="pin" :size="14" /><span>{{ item.region }}</span></span>
                <span v-if="item.profile.contact"><AppIcon name="user" :size="14" /><span>{{ item.profile.contact }}</span></span>
              </div>
            </template>
            <template v-else>
              <div class="resource-card-top"><span class="resource-symbol" :class="{ purple: index % 2 === 1 }"><AppIcon :name="resourceIcon(item.kind)" /></span><span class="resource-label">{{ resourceCategory(item) }}</span></div>
              <h2>{{ item.name }}</h2><p class="resource-introduction">{{ resourceIntroduction(item) || '—' }}</p>
              <div class="resource-lines"><span><AppIcon name="pin" :size="14" /><span>{{ item.region || '—' }}</span></span><span><AppIcon name="user" :size="14" /><span>{{ item.profile.contact || '—' }}</span></span><span><AppIcon name="folder" :size="14" /><span>{{ resourceMeta(item) || '—' }}</span></span></div>
            </template>
            <div class="resource-card-footer"><span class="resource-status" :class="{ disabled: item.status !== 'ACTIVE' }">{{ $t(resourceStatus(item)) }}</span><button class="identity-link resource-detail-link" :aria-label="$t('查看') + item.name + $t('详情')" @click="showDetails(item, $event)">{{ $t("查看详情") }}<AppIcon name="arrow" :size="15" /></button></div>
          </article>
        </div>
        <PaginationControl :page="page" :page-size="pageSize" :total="total" :busy="busy" @change="changePageSize" />
      </div>
    </section></div>
    <RecycleActionDialog v-if="trashResource" kind="RESOURCE" :id="trashResource.id" :name="trashResource.name" :revision="trashResource.revision" @close="trashResource = undefined" @saved="trashResource = undefined; closeDetails(); notice = '资源已移入回收站。'; load()" />
    <ResourceDetailDrawer v-if="detailResource" :resource="detailResource" :can-edit="canEdit" :can-merge="admin && canEdit" :refresh-key="detailRefreshKey" @close="closeDetails" @edit="edit" @files="fileResource = $event" @merge="merging = $event" @trash="trashResource = $event" />
    <ExcelImportDialog v-if="importing && admin && canEdit && importKind" :key="importKind" :kind="importKind" @close="importing = false" @saved="load" />
    <EnterpriseMergeDialog v-if="merging" :source="merging" @close="merging = undefined" @saved="merging = undefined; notice = '企业已合并。'; load()" />
    <ResourceFilesDialog v-if="fileResource" :resource-id="fileResource.id" :resource-kind="fileResource.kind" :resource-name="fileResource.name" :resource-revision="fileResource.revision" :cover-id="fileResource.coverId" :can-edit="canEdit" :can-read-files="auth.can('resource:file:read')" @updated="refreshFiles" @photo-updated="refreshPhoto" @close="fileResource = undefined" />
    <!-- 编辑状态仅保留取消和保存；新建后仍可继续添加附件，避免在阅读与编辑状态混入重复操作。 -->
    <el-dialog :before-close="closeResource" v-if="editing" :model-value="true" :title="$t(`${id ? $t('编辑') : $t('新增')}${$t(resourceLabels[kind])}`)" width="min(760px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="editing = false"><ArtForm v-field-errors="formFeedback" class="identity-form" @submit.prevent="save"><FormDraftNotice :draft="draft" /><p v-if="error" role="alert" class="identity-error">{{ $t(error) }}</p><ResourceFields v-model="form" :kind="kind" /><div class="identity-form-actions"><button type="button" class="secondary-action" :disabled="busy" @click="closeResource">{{ $t("取消") }}</button><button type="submit" class="primary-action" :disabled="busy" @click="attachAfterSave=false">{{ $t("保存资料") }}</button><button v-if="!id" type="submit" class="secondary-action" :disabled="busy" @click="attachAfterSave=true">{{ $t("保存并添加附件") }}</button></div></ArtForm></el-dialog>

  </div>
</template>




<style scoped>
/* 讲师卡片把身份和头像放在首行，机构与类别同组，地区和联系人仅在有值时显示。 */
.lecturer-card .lecturer-card-head{--lecturer-avatar-size:52px;justify-content:flex-start;margin-bottom:12px}
.lecturer-card-head>div:last-child{min-width:0;flex:1}
.resource-page .lecturer-card .lecturer-card-head h2{margin:0;font-size:15px}
.lecturer-card-head p{margin:3px 0 0;font-size:var(--rs-font-size-body);color:var(--rs-text-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lecturer-card .resource-lines{margin-top:12px;padding-top:10px}
.lecturer-card .resource-card-footer{padding-top:12px}
/* 复刻设计稿的分类、三列卡片和右下详情入口；主档照片与完整业务资料在右侧抽屉查看。 */
.resource-heading-actions{display:flex;gap:10px;flex-wrap:wrap}.resource-page .identity-tabs{flex-wrap:wrap;overflow:visible}.resource-page .identity-panel-body{padding:0}.resource-toolbar{padding:20px;display:flex;align-items:center;gap:10px;flex-wrap:wrap}.resource-search-field{position:relative;display:block;flex:1;min-width:180px;max-width:560px}.resource-search-field>.app-icon{position:absolute;left:12px;top:12px;color:var(--rs-text-secondary)}.resource-search-field input{box-sizing:border-box;width:100%;height:40px;padding:9px 12px 9px 37px;font:inherit;border:1px solid var(--rs-border-strong);border-radius:6px;background:var(--rs-surface);color:var(--rs-text)}.resource-toolbar-end{display:flex;align-items:center;gap:16px;margin-left:auto}.resource-count{font-size:var(--rs-font-size-body);color:var(--rs-text-secondary);white-space:nowrap}.resource-filter-toggle{display:flex;align-items:center;gap:6px}.resource-filters{display:flex;align-items:flex-end;gap:12px;flex-wrap:wrap;padding:0 20px 20px;border-bottom:1px solid var(--rs-border)}.resource-filter{display:grid;gap:7px;flex:1;min-width:140px;max-width:260px;font-size:var(--rs-font-size-body)}.resource-filter>input{height:40px;box-sizing:border-box;padding:8px 12px;border:1px solid var(--rs-border-strong);border-radius:6px;font:inherit;color:var(--rs-text);background:var(--rs-surface)}.resource-visually-hidden{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap}.resource-page .resource-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px;padding:4px 20px 20px;margin:0}.resource-page .resource-card{display:flex;flex-direction:column;min-width:0;background:var(--rs-surface);border:1px solid var(--rs-border);border-radius:8px;padding:20px;transition:border-color .16s,transform .16s}.resource-card-top{display:flex;align-items:center;justify-content:space-between;gap:12px}.resource-symbol{display:grid;place-items:center;width:32px;height:32px;flex:none;background:var(--rs-primary-soft);color:var(--rs-primary);border-radius:7px}.resource-symbol.purple{background:var(--rs-surface-subtle);color:#7052a5}.resource-label{font-size:var(--rs-font-size-body);color:var(--rs-text-secondary);padding:3px 7px;border-radius:4px;background:var(--rs-surface-subtle);border:1px solid var(--rs-border);overflow-wrap:anywhere}.resource-page .resource-card h2{margin:16px 0 7px;font-size:14px;font-weight:600;line-height:1.6;overflow-wrap:anywhere}.resource-page .resource-card .resource-introduction{font-size:var(--rs-font-size-body);color:var(--rs-text-secondary);line-height:1.8;min-height:20px;margin:0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}.resource-lines{margin-top:17px;border-top:1px solid var(--rs-border);padding-top:14px;display:grid;gap:8px}.resource-lines>span{display:flex;align-items:flex-start;gap:7px;font-size:var(--rs-font-size-body);color:var(--rs-text-secondary);line-height:1.6}.resource-lines .app-icon{flex:none;margin-top:2px}.resource-lines>span>span{overflow-wrap:anywhere}.resource-card-footer{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:auto;padding-top:20px}.resource-status{font-size:var(--rs-font-size-body);color:var(--rs-success)}.resource-status.disabled{color:var(--rs-text-secondary)}.resource-detail-link{display:inline-flex;align-items:center;gap:7px}.resource-page .resource-detail-link{padding:4px 0;min-height:36px;font-size:var(--rs-font-size-body)}.resource-page .identity-pagination{margin:0;padding:14px 20px;border-top:1px solid var(--rs-border);justify-content:flex-end}.resource-card:focus-within{border-color:var(--rs-primary)}
@media(max-width:1120px){.resource-page .resource-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:720px){.resource-toolbar{padding:16px;gap:8px}.resource-search-field{flex:1 1 100%;max-width:none;min-width:0}.resource-toolbar-end{gap:10px}.resource-count{font-size:var(--rs-font-size-body)}.resource-filters{padding:0 16px 16px;gap:10px}.resource-filter{min-width:100%;max-width:none}.resource-page .resource-grid{grid-template-columns:1fr;padding:4px 16px 16px}.resource-page .identity-pagination{padding:14px 16px;flex-wrap:wrap;justify-content:space-between}.resource-heading-actions{gap:8px}.resource-page .resource-card{padding:20px}}
</style>
