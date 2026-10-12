<script setup lang="ts">
import { useTransientMessage } from "../composables/useTransientMessage";
// 保存结果使用统一浮层，刷新列表不挤动正文和弹窗布局。
const notice = useTransientMessage();
import { useFormFeedback } from "../composables/useFormFeedback";
import PaginationControl from "../components/PaginationControl.vue";

import { computed, nextTick, onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { apiRequest } from "../api/http";
import { resourceApi, resourceLabels, resourceCategory, emptyProfile, type Resource, type ResourceKind } from "../api/resources";
import { useAuthStore } from "../stores/auth";
import PageState from "../components/PageState.vue";
import AppIcon from "../components/AppIcon.vue";
import RecycleActionDialog from "../components/RecycleActionDialog.vue";
import ResourceDetailDrawer from "../components/projects/ResourceDetailDrawer.vue";
import VenueSketch from "../components/projects/VenueSketch.vue";
import RegionPicker from "../components/RegionPicker.vue";
import ResourceFilesDialog from "../components/projects/ResourceFilesDialog.vue";
import ExcelImportDialog from "../components/projects/ExcelImportDialog.vue";
import EnterpriseMergeDialog from "../components/projects/EnterpriseMergeDialog.vue";
import "../styles/identity.css";
import "../styles/projects.css";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();

/** 共享主档按独立权限协作维护；企业合并与导入仍由管理员操作，服务端保留审计和项目使用范围。 */
const auth = useAuthStore(), admin = computed(() => !!auth.user?.roles.includes("SYSTEM_ADMIN"));
const canEdit = computed(() => auth.can("resource:manage"));
// 搜索跳转仅设置筛选条件，不绕过资源接口授权或改变当前资源资料。
const route = useRoute();
const initialKind = () => typeof route.query.kind === "string" && route.query.kind in resourceLabels ? route.query.kind as ResourceKind : "ENTERPRISE";
const kind = ref<ResourceKind>(initialKind()), search = ref(typeof route.query.search === "string" ? route.query.search : ""), page = ref(0), pageSize = ref(10), total = ref(0), rows = ref<Resource[]>([]), busy = ref(false), error = ref(""), editing = ref(false), id = ref<string>();
const importing = ref(false), attachAfterSave = ref(false);
const layouts = ["课桌式", "剧院式", "围桌式"];
const layout = computed({get:()=>form.value.profile.facilities.match(/^布局：([^；]+)；/)?.[1] || "",set:(value:string)=>{form.value.profile.facilities=`布局：${value}；${form.value.profile.facilities.replace(/^布局：[^；]+；/, "")}`;}});
// 布局使用原有说明字段的明确前缀，编辑设施说明时不要求用户重复输入布局。
const facilities = computed({get:()=>form.value.profile.facilities.replace(/^布局：[^；]+；/, ""),set:(value:string)=>{form.value.profile.facilities=layout.value?`布局：${layout.value}；${value}`:value;}});
const fileResource = ref<Resource>(), merging = ref<Resource>();
const form = ref(empty());
// 企业只编辑一个行业分类；旧类型作为回退值显示，未修改时不回写或清空隐藏的历史资料。
const enterpriseCategory = computed({ get: () => form.value.profile.industry || form.value.profile.resourceType, set: (value: string) => { form.value.profile.industry = value; } });
// 删除确认与详情各自保留当前记录；成功后关闭详情并读取真实列表。
const trashResource = ref<Resource>();
const detailResource = ref<Resource>(), detailRefreshKey = ref(0);
let detailTrigger: HTMLElement | undefined;
// 详情保留列表上下文；退出抽屉后把键盘焦点交还原按钮，避免用户重新寻找位置。
function showDetails(item: Resource, event: Event) { detailResource.value = item; detailTrigger = event.currentTarget as HTMLElement; }
function closeDetails() { detailResource.value = undefined; void nextTick(() => { if (detailTrigger?.isConnected) detailTrigger.focus(); }); }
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
watch(() => [route.query.search, route.query.kind], () => { kind.value = initialKind(); search.value = typeof route.query.search === "string" ? route.query.search : ""; page.value = 0; void load(); });
async function load() {
  const current = ++requestNumber; busy.value = true; error.value = ""; rows.value = []; total.value = 0;
  try { const result = await resourceApi.list(kind.value, search.value, page.value, pageSize.value); if (current === requestNumber) { rows.value = result.items; total.value = result.total; if (detailResource.value) detailResource.value = result.items.find(item => item.id === detailResource.value?.id) || detailResource.value; } }
  catch (cause) { if (current === requestNumber) error.value = formFeedback.message(cause, "资源读取失败。"); }
  finally { if (current === requestNumber) busy.value = false; }
}
function edit(item?: Resource) { id.value = item?.id; form.value = item ? { ...item, creditCode: item.creditCode || "", profile: { ...item.profile }, status: item.status === "DISABLED" ? "DISABLED" : "ACTIVE", duplicateReviewed: false, reason: "" } : empty(); attachAfterSave.value=false; editing.value = true; error.value = ""; }
async function save() { if (busy.value) return; busy.value = true; error.value = ""; try { const savedId = await apiRequest<string>(`/resources${id.value ? `/${id.value}` : ""}`, { method: id.value ? "PUT" : "POST", body: JSON.stringify({...form.value,reason:form.value.reason.trim()}) }); editing.value = false; notice.value = "资源已保存。"; const savedResource = { ...form.value, id: savedId }; await load(); if(attachAfterSave.value) fileResource.value=savedResource; } catch (cause) { error.value = formFeedback.message(cause, "资源保存失败。"); } finally { busy.value = false; } }
function changeKind(value: ResourceKind) { kind.value = value; page.value = 0; void load(); }
onMounted(load);
// 换页与调整条数共用加载入口，修改条数时由控件归零页码。
function changePageSize(next: number, size: number) { page.value = next; pageSize.value = size; void load(); }
</script>
<template>
  <div class="page-wrap identity-page resource-page">
    <header class="page-heading"><div><h1>共享资源</h1></div><div class="resource-heading-actions"><button v-if="admin && canEdit && kind === 'ENTERPRISE'" class="secondary-action" :disabled="busy" @click="importing = true"><AppIcon name="file" :size="16" />Excel 导入企业</button><button v-if="canEdit" class="primary-action" @click="edit()"><AppIcon name="plus" :size="16" />新增{{ resourceLabels[kind] }}</button></div></header>
    <section class="identity-panel resource-library">
      <nav class="identity-tabs" aria-label="资源分类"><button v-for="(label, value) in resourceLabels" :key="value" :class="{ selected: kind === value }" :aria-pressed="kind === value" :disabled="editing" @click="changeKind(value)">{{ label }}</button></nav>
      <div class="identity-panel-body">
        <form v-field-errors="formFeedback" class="resource-toolbar" @submit.prevent="page = 0; load()">
          <label class="resource-search-field"><span class="resource-visually-hidden">搜索资源</span><AppIcon name="search" :size="16" /><input name="search" v-model="search" type="search" placeholder="搜索名称、地区…" maxlength="160" /></label>
          <button class="secondary-action" :disabled="busy">{{ busy ? '搜索中…' : '搜索' }}</button>
          <button v-if="search" type="button" class="identity-link" :disabled="busy" @click="search = ''; page = 0; load()">清除</button>
          <span v-if="!busy && !error" class="resource-count">{{ total }} 个{{ resourceLabels[kind] }}资源</span>
        </form>
        <PageState v-if="busy" kind="loading" title="正在读取资源" />
        <PageState v-else-if="error" kind="error" title="资源加载失败" :description="error"><button class="secondary-action" @click="load">重试</button></PageState>
        <PageState v-else-if="!rows.length" kind="empty" title="暂无匹配资源" />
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
    </section>
    <RecycleActionDialog v-if="trashResource" kind="RESOURCE" :id="trashResource.id" :name="trashResource.name" :revision="trashResource.revision" @close="trashResource = undefined" @saved="trashResource = undefined; closeDetails(); notice = '资源已移入回收站。'; load()" />
    <ResourceDetailDrawer v-if="detailResource" :resource="detailResource" :can-edit="canEdit" :can-merge="admin && canEdit" :refresh-key="detailRefreshKey" @close="closeDetails" @edit="edit" @files="fileResource = $event" @merge="merging = $event" @trash="trashResource = $event" />
    <ExcelImportDialog v-if="importing && admin && canEdit" kind="ENTERPRISE" @close="importing = false" @saved="load" />
    <EnterpriseMergeDialog v-if="merging" :source="merging" @close="merging = undefined" @saved="merging = undefined; notice = '企业已合并。'; load()" />
    <ResourceFilesDialog v-if="fileResource" :resource-id="fileResource.id" :resource-kind="fileResource.kind" :can-edit="canEdit" @updated="load(); detailRefreshKey++" @close="fileResource = undefined" />
    <!-- 场地只展示自身可填写的分组，取消没有场地字段的业务介绍折叠栏。 -->
    <el-dialog v-if="editing" :model-value="true" :title="`维护${resourceLabels[kind]}`" width="min(760px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="editing = false"><form v-field-errors="formFeedback" class="identity-form" @submit.prevent="save"><p v-if="error" role="alert" class="identity-error">{{ error }}</p><div class="identity-fields"><label>名称<input name="name" v-model="form.name" required maxlength="160" /></label><label>地区<RegionPicker name="region" v-model="form.region" /></label><fieldset v-if="kind === 'LECTURER'"><legend>讲师类型 *</legend><div class="resource-type-options"><label v-for="type in ['个人','机构']" :key="type"><input name="profile.resourceType" v-model="form.profile.resourceType" type="radio" :value="type" required />{{ type }}</label></div></fieldset><label v-else-if="kind === 'ENTERPRISE'">行业 / 资源类型<input name="profile.industry" v-model="enterpriseCategory" maxlength="100" /></label><label v-else>资源类型<input name="profile.resourceType" v-model="form.profile.resourceType" :required="kind === 'VENUE'" maxlength="30" :placeholder="kind === 'VENUE' ? '例如：培训教室、会议室' : ''" /></label><label>联系人<input name="profile.contact" v-model="form.profile.contact" maxlength="100" /></label><label>联系电话<input name="profile.phone" v-model="form.profile.phone" maxlength="40" /></label><label>地址<input name="profile.address" v-model="form.profile.address" :required="kind === 'VENUE'" maxlength="500" /></label><label v-if="kind === 'VENUE'">容量<input name="profile.capacity" v-model.number="form.profile.capacity" type="number" min="0" max="100000" /></label></div><details v-if="kind !== 'VENUE'" class="resource-extra"><summary>业务介绍与补充信息（选填）</summary><label v-if="kind === 'ENTERPRISE'">经营及外贸状态<textarea name="profile.businessStatus" v-model="form.profile.businessStatus" maxlength="1000" /></label><label v-if="['LECTURER','PARTNER'].includes(kind)">擅长领域 / 服务能力<textarea name="profile.expertise" v-model="form.profile.expertise" maxlength="1000" /></label></details><template v-if="kind === 'VENUE'"><fieldset class="full-width"><legend>场地布局</legend><div class="layout-options"><button v-for="option in layouts" :key="option" type="button" :class="{selected:layout===option}" :aria-pressed="layout===option" @click="layout=option"><VenueSketch :layout="option" /><strong>{{ option }}</strong></button></div></fieldset><details class="resource-extra"><summary>设施与交通保障（选填）</summary><label>设施及适用活动<textarea name="profile.facilities" v-model="facilities" :maxlength="1000 - (layout ? layout.length + 4 : 0)" /></label><label>交通、停车、餐饮保障<textarea name="profile.logistics" v-model="form.profile.logistics" maxlength="1000" /></label></details></template><details class="resource-extra"><summary>备注与资源状态</summary><label>内部备注<textarea name="profile.notes" v-model="form.profile.notes" maxlength="2000" /></label><label>状态<select name="status" v-model="form.status"><option value="ACTIVE">启用</option><option value="DISABLED">停用</option></select></label></details><label v-if="kind === 'ENTERPRISE'" class="project-check"><input name="duplicateReviewed" v-model="form.duplicateReviewed" type="checkbox" />已核对相似名称和地区，确认保留此企业</label><div class="identity-form-actions"><button class="secondary-action" :disabled="busy" @click="attachAfterSave=true">保存并添加图片 / 资料</button><button class="primary-action" :disabled="busy" @click="attachAfterSave=false">保存资源</button></div></form></el-dialog>

  </div>
</template>




<style scoped>
/* 复刻设计稿的分类、三列卡片和右下详情入口；主档照片与完整业务资料在右侧抽屉查看。 */
.resource-heading-actions{display:flex;gap:10px;flex-wrap:wrap}.resource-page .identity-tabs{flex-wrap:wrap;overflow:visible}.resource-page .identity-panel-body{padding:0}.resource-toolbar{padding:16px 20px;display:flex;align-items:center;gap:12px;flex-wrap:wrap}.resource-search-field{position:relative;display:block;flex:1;max-width:310px;min-width:180px}.resource-search-field>.app-icon{position:absolute;left:12px;top:12px;color:var(--rs-text-secondary)}.resource-search-field input{width:100%;min-height:40px;padding:9px 12px 9px 37px;font:inherit;font-size:12px;border:1px solid var(--rs-border-strong);border-radius:6px;background:var(--rs-surface);color:var(--rs-text)}.resource-count{margin-left:auto;font-size:11px;color:var(--rs-text-secondary)}.resource-visually-hidden{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap}.resource-page .resource-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px;padding:4px 20px 20px;margin:0}.resource-page .resource-card{display:flex;flex-direction:column;min-width:0;background:var(--rs-surface);border:1px solid var(--rs-border);border-radius:8px;padding:20px;transition:border-color .16s,transform .16s}.resource-card-top{display:flex;align-items:center;justify-content:space-between;gap:12px}.resource-symbol{display:grid;place-items:center;width:32px;height:32px;flex:none;background:var(--rs-primary-soft);color:var(--rs-primary);border-radius:7px}.resource-symbol.purple{background:#f1edf9;color:#7052a5}.resource-label{font-size:10px;color:var(--rs-text-secondary);padding:3px 7px;border-radius:4px;background:var(--rs-surface-subtle);border:1px solid var(--rs-border);overflow-wrap:anywhere}.resource-page .resource-card h2{margin:16px 0 7px;font-size:14px;font-weight:600;line-height:1.6;overflow-wrap:anywhere}.resource-page .resource-card .resource-introduction{font-size:11px;color:var(--rs-text-secondary);line-height:1.8;min-height:20px;margin:0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}.resource-lines{margin-top:17px;border-top:1px solid var(--rs-border);padding-top:14px;display:grid;gap:8px}.resource-lines>span{display:flex;align-items:flex-start;gap:7px;font-size:11px;color:var(--rs-text-secondary);line-height:1.6}.resource-lines .app-icon{flex:none;margin-top:2px}.resource-lines>span>span{overflow-wrap:anywhere}.resource-card-footer{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:auto;padding-top:20px}.resource-status{font-size:10px;color:var(--rs-success)}.resource-status.disabled{color:var(--rs-text-secondary)}.resource-detail-link{display:inline-flex;align-items:center;gap:7px}.resource-page .resource-detail-link{padding:4px 0;min-height:36px;font-size:11px}.resource-page .identity-pagination{margin:0;padding:14px 20px;border-top:1px solid var(--rs-border);justify-content:flex-end}.resource-card:focus-within{border-color:var(--rs-primary)}
/* 继续使用正式的资源表单、场地可视布局和附件能力，新增抽屉只改变查看路径。 */
.layout-options{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.layout-options button{border:2px solid var(--rs-border);border-radius:10px;background:white;padding:12px}.layout-options button.selected{border-color:var(--rs-primary);background:var(--rs-primary-soft)}.resource-type-options{display:flex;gap:16px}.identity-form .resource-type-options label{display:flex;align-items:center;gap:6px}.identity-form .resource-type-options input{width:16px;min-height:16px}.resource-extra{padding:10px 0;border-top:1px solid var(--rs-border)}.resource-extra summary{cursor:pointer;font-size:13px;color:var(--rs-text-secondary)}.resource-extra[open]{display:grid;gap:12px}.resource-extra label{margin-top:12px}
@media(max-width:1120px){.resource-page .resource-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:720px){.resource-page .resource-grid{grid-template-columns:1fr;padding:4px 16px 16px}.resource-toolbar{padding:16px;gap:8px}.resource-search-field{min-width:0;max-width:none;flex:1 1 180px}.resource-count{width:100%;margin-left:0}.resource-page .identity-pagination{padding:14px 16px;flex-wrap:wrap;justify-content:space-between}.resource-heading-actions{gap:8px}.resource-page .resource-card{padding:20px}}
@media(max-width:500px){.layout-options{grid-template-columns:1fr}}
</style>
