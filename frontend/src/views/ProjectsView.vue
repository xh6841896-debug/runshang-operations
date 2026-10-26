<script setup lang="ts">
// 列表新打开时采用当前员工默认条数，分页查询仍由原接口校验权限。
import { useDefaultPageSize } from "../composables/useUserPreferences";
import { computed, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { ApiError } from "../api/http";
import { projectApi, type PageResult, type Project, type ProjectCatalog } from "../api/projects";
import { projectIcon, projectDateTime } from "../api/project-presentation";
import { useAppearancePreferences } from "../composables/useAppearancePreferences";
import WorkspacePageHeader from "../components/workspace/WorkspacePageHeader.vue";
import ProjectCollection from "../components/projects/ProjectCollection.vue";
import { useAuthStore } from "../stores/auth";
import AppIcon from "../components/AppIcon.vue";
import PageState from "../components/PageState.vue";
import PaginationControl from "../components/PaginationControl.vue";
import ProjectCreateWizard from "../components/projects/ProjectCreateWizard.vue";
import ProjectStatusBadge from "../components/projects/ProjectStatusBadge.vue";
import ProjectProgress from "../components/projects/ProjectProgress.vue";
import OwnerBadge from "../components/projects/OwnerBadge.vue";
import "../styles/identity.css";
import "../styles/projects.css";

/** 列表和卡片使用同一服务端授权分页结果；切换排列不改变项目范围或真实任务进度。 */
const auth = useAuthStore(), appearance=useAppearancePreferences();
const linear=computed(()=>appearance.value==='linear');
const router = useRouter(), route = useRoute();
const result = ref<PageResult<Project>>({ items: [], total: 0, page: 0 });
const catalog = ref<ProjectCatalog>({ types: [], versions: [] });
const busy = ref(true), error = ref(""), denied = ref(false), creating = ref(false), view = ref<"list" | "grid">("list");
// 全局搜索通过路由传入筛选词，后续查询仍由服务端按员工权限分页。
const pageSize = useDefaultPageSize();
const search = ref(typeof route.query.search === "string" ? route.query.search : ""), typeId = ref(""), page = ref(0);
watch(() => route.query.search, value => { search.value = typeof value === "string" ? value : ""; void load(true); });
// 快速重新查询时只接收最新响应，避免旧筛选结果覆盖当前列表。
let requestNumber = 0;
async function load(reset = false) {
  if (reset) page.value = 0;
  const current = ++requestNumber;
  busy.value = true; error.value = ""; denied.value = false;
  try {
    const [projects, types] = await Promise.all([projectApi.list(search.value, typeId.value, page.value, pageSize.value), projectApi.catalog()]);
    if (current === requestNumber) { result.value = projects; catalog.value = types; }
  } catch (cause) {
    if (current === requestNumber) { denied.value = cause instanceof ApiError && cause.status === 403; error.value = cause instanceof ApiError ? cause.message : "项目加载失败，请重试。"; }
  } finally { if (current === requestNumber) busy.value = false; }
}
function clearFilters() { search.value = ""; typeId.value = ""; void load(true); }
// 页容量改变从第一页重新读取，服务端授权分页与列表/卡片共用同一结果。
function turn(nextPage: number, nextSize: number) { page.value = nextPage; pageSize.value = nextSize; void load(); }
/** 整行提供详情入口；原生名称链接保留键盘、新标签页行为，选中文字和行内操作不触发跳转。 */
function openProject(event: MouseEvent, id: string) {
  if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  if (event.target instanceof Element && event.target.closest("a, button, input, select, textarea, label, [role='button']")) return;
  if (window.getSelection()?.toString()) return;
  void router.push({ name: "project-detail", params: { id } });
}
onMounted(() => load());
</script>

<template>
  <div class="project-page" :class="{'collection-page':linear}">
    <WorkspacePageHeader v-if="linear" title="项目管理"><template #actions><button v-if="auth.can('project:manage') || auth.can('project:assigned-manage')" class="primary-action" @click="creating=true"><AppIcon name="plus" :size="16" />新建项目</button></template></WorkspacePageHeader>
    <header v-else class="page-heading"><h1>项目管理</h1><button v-if="(auth.can('project:manage') || auth.can('project:assigned-manage'))" class="primary-action project-create-action" @click="creating = true"><AppIcon name="plus" :size="16" />新建项目</button></header>
    <section class="identity-panel">
      <div class="identity-panel-body">
        <form class="identity-toolbar project-list-toolbar" @submit.prevent="load(true)">
          <div class="identity-filters">
            <label class="project-search">搜索项目<span><AppIcon name="search" :size="16" /><input v-model="search" placeholder="项目名称或编号" maxlength="160" /></span></label>
            <label>项目类型<select v-model="typeId"><option value="">全部类型</option><option v-for="type in catalog.types" :key="type.id" :value="type.id">{{ type.name }}</option></select></label>
            <button class="secondary-action" :disabled="busy">{{ busy ? '查询中…' : '查询' }}</button>
            <button v-if="search || typeId" type="button" class="identity-link" :disabled="busy" @click="clearFilters">清除</button>
          </div>
          <div class="project-toolbar-end"><span class="identity-muted">{{ result.total }} 个项目</span><div class="project-view-group" role="group" aria-label="项目视图"><button type="button" aria-label="列表视图" :aria-pressed="view === 'list'" :class="{ active: view === 'list' }" @click="view = 'list'"><AppIcon name="list" :size="16" /></button><button type="button" aria-label="卡片视图" :aria-pressed="view === 'grid'" :class="{ active: view === 'grid' }" @click="view = 'grid'"><AppIcon name="grid" :size="16" /></button></div></div>
        </form>
        <PageState v-if="busy" kind="loading" title="正在读取项目" />
        <PageState v-else-if="error" :kind="denied ? 'forbidden' : 'error'" :title="denied ? '无项目访问权限' : '项目加载失败'" :description="error"><button v-if="!denied" class="secondary-action" @click="load()">重试</button></PageState>
        <PageState v-else-if="!result.items.length" kind="empty" :title="search || typeId ? '没有符合条件的项目' : '暂无可访问项目'"><button v-if="search || typeId" class="secondary-action" @click="clearFilters">清除筛选</button></PageState>
        <ProjectCollection v-else-if="linear && view === 'list'" :projects="result.items" />
        <div v-else-if="view === 'list'" class="identity-table-scroll" tabindex="0" role="region" aria-label="项目管理列表，可横向滚动">
          <table class="identity-table project-table redesigned-project-table">
            <caption class="visually-hidden">项目管理列表</caption>
            <colgroup><col style="width:28%" /><col style="width:8%" /><col style="width:14%" /><col style="width:13%" /><col style="width:12%" /><col style="width:15%" /><col style="width:10%" /></colgroup>
            <thead><tr><th scope="col"><span class="project-name-heading">项目名称</span></th><th scope="col">状态</th><th scope="col"><span class="project-region-heading">所属区域</span></th><th scope="col"><span class="project-owner-heading">负责人</span></th><th scope="col">完成进度</th><th scope="col">截止日期</th><th scope="col">项目类型</th></tr></thead>
            <tbody><tr v-for="project in result.items" :key="project.id" class="project-open-row" @click="openProject($event, project.id)">
              <td><div class="project-name-cell"><span class="project-symbol"><AppIcon :name="projectIcon(project)" :size="17" /></span><div class="project-name-copy"><RouterLink :to="'/projects/' + project.id" class="project-name-link" :title="project.name"><strong>{{ project.name }}</strong></RouterLink><small>{{ project.code }}</small></div></div></td>
              <td><ProjectStatusBadge :status="project.status" /></td>
              <td><span class="project-region"><AppIcon name="pin" :size="14" /><span>{{ project.region || '未设地区' }}</span></span></td>
              <td><div class="project-owner-cell"><OwnerBadge :name="project.managerName" /><small class="project-department">{{ project.departmentName }}</small></div></td>
              <td><ProjectProgress :value="project.progress" /></td>
              <td class="project-date-cell">{{ projectDateTime(project.endDate) }}</td>
              <td class="project-type-cell">{{ project.snapshot.typeName }}<small v-if="project.snapshot.templateId">{{ project.snapshot.templateName }} · V{{ project.snapshot.version }}</small></td>
            </tr></tbody>
          </table>
        </div>
        <div v-else class="project-card-grid">
          <article v-for="project in result.items" :key="project.id" class="project-preview-card">
            <div class="project-card-top"><span class="project-symbol"><AppIcon :name="projectIcon(project)" :size="18" /></span><ProjectStatusBadge :status="project.status" /></div>
            <h2><RouterLink :to="'/projects/' + project.id">{{ project.name }}</RouterLink></h2>
            <p class="project-card-code">{{ project.code }}</p><p class="project-region"><AppIcon name="pin" :size="14" />{{ project.region || '未设地区' }}</p>
            <div class="project-card-progress"><ProjectProgress :value="project.progress" /></div>
            <div class="project-card-footer"><OwnerBadge :name="project.managerName" /><span>{{ project.endDate ? projectDateTime(project.endDate) + ' 截止' : '截止日期待定' }}</span></div>
          </article>
        </div>
        <PaginationControl aria-label="项目分页" v-if="!error && result.total > 0" :page="page" :page-size="pageSize" :total="result.total" :busy="busy" @change="turn" />
      </div>
    </section>
    <ProjectCreateWizard v-if="creating" @close="creating = false" />
  </div>
</template>

<style scoped>
/* 图标、颜色状态与头像延续设计稿的扫描层级；列表和卡片在窄屏均保留完整数据。 */
.project-create-action,.project-toolbar-end,.project-card-top,.project-card-footer{display:flex;align-items:center;gap:10px}.project-list-toolbar{gap:16px}.project-toolbar-end{margin-left:auto;white-space:nowrap}.project-search>span{position:relative;display:block}.project-search .app-icon{position:absolute;left:11px;top:12px;color:var(--rs-text-secondary)}.project-search input{padding-left:35px}.project-view-group{display:flex;gap:3px;padding:3px;border:1px solid var(--rs-border);border-radius:6px;background:var(--rs-surface-subtle)}.project-view-group button{width:32px;height:32px;display:grid;place-items:center;background:transparent;border:0;border-radius:4px;color:var(--rs-text-secondary)}.project-view-group button.active{background:#fff;color:var(--rs-primary);box-shadow:0 1px 3px #172b4210}.redesigned-project-table{min-width:1160px;table-layout:fixed}.project-name-cell{display:flex;align-items:center;gap:11px}.project-symbol{width:34px;height:34px;display:grid;place-items:center;flex:none;color:var(--rs-primary);background:var(--rs-primary-soft);border-radius:7px}.project-name-cell strong{display:block;max-width:260px;overflow-wrap:anywhere;font-size:12px;font-weight:500}.project-region{display:flex;align-items:center;gap:6px;font-size:11px;color:var(--rs-text-secondary)}.project-card-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px;padding:20px 0}.project-preview-card{padding:20px;border:1px solid var(--rs-border);border-radius:8px;background:#fff;min-width:0;transition:border-color .18s ease,transform .18s ease}.project-preview-card:hover{border-color:#a5c7e3;transform:translateY(-1px)}.project-card-top,.project-card-footer{justify-content:space-between}.project-preview-card h2{font-size:14px;margin:16px 0 7px;line-height:1.6;overflow-wrap:anywhere}.project-preview-card h2 a{color:var(--rs-text)}.project-preview-card h2 a:hover{color:var(--rs-primary)}.project-card-code{font-size:11px;color:var(--rs-text-secondary);margin:0 0 8px}.project-card-progress{margin-top:22px}.project-card-progress :deep(.project-progress-track){flex:1}.project-card-footer{margin-top:20px;font-size:10px;color:var(--rs-text-secondary)}.visually-hidden{position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
@media(max-width:1190px){.project-card-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:760px){.project-card-grid{grid-template-columns:1fr;padding:16px 0;gap:14px}.project-toolbar-end{width:100%;justify-content:space-between}.project-list-toolbar .identity-filters{width:100%}.project-search{flex:1;min-width:180px}}

/* 复合列统一主副两行，图标和头像对整组居中；名称链接不复用表格操作按钮的高度与内缩。 */
.project-name-cell{min-width:0}.project-name-copy{display:grid;gap:2px;min-width:0}.project-name-link{display:flex;align-items:center;min-height:24px;color:var(--rs-primary);text-decoration:none}.project-name-link:hover{text-decoration:underline}.redesigned-project-table .project-name-copy>small,.redesigned-project-table .project-department{margin:0;line-height:18px;font-size:11px;color:var(--rs-text-secondary)}
.project-owner-cell{display:grid;grid-template-columns:25px minmax(0,1fr);min-width:112px;column-gap:8px;row-gap:2px;align-items:center}.project-owner-cell :deep(.owner-badge){display:contents;white-space:normal}.project-owner-cell :deep(.owner-avatar){grid-column:1;grid-row:1 / span 2;align-self:center}.project-owner-cell :deep(.owner-badge>span:last-child){grid-column:2;display:flex;align-items:center;min-height:24px;font-size:12px;line-height:1.65;overflow-wrap:anywhere}.project-department{grid-column:2}
/* 日期保留完整的年月日和时分；类型留出常用名称宽度，窄屏通过列表区域横向滚动。 */
.project-date-cell{white-space:nowrap}.project-type-cell{min-width:120px}
/* 表头与正文的文字起点对齐，图标使用固定槽位；长名称至多两行，完整名称由链接标题保留。 */
.project-name-heading{display:block;margin-left:45px}.project-region-heading{display:block;margin-left:20px}.project-owner-heading{display:block;margin-left:33px}
.redesigned-project-table .project-name-cell strong{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;max-width:none;line-height:24px}
.redesigned-project-table .project-region{line-height:20px}.redesigned-project-table .project-region .app-icon{flex:none}.redesigned-project-table .project-region>span{word-break:keep-all;overflow-wrap:normal}
.redesigned-project-table .project-type-cell{min-width:0;overflow-wrap:anywhere}.redesigned-project-table .project-name-link{min-width:0}
</style>
