<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { ApiError } from "../api/http";
import { projectApi, type PageResult, type Project, type ProjectCatalog } from "../api/projects";
import { projectStates } from "../api/execution";
import { useAuthStore } from "../stores/auth";
import PageState from "../components/PageState.vue";
import ProjectCreateWizard from "../components/projects/ProjectCreateWizard.vue";
import "../styles/identity.css";
import "../styles/projects.css";

/** 列表由服务端先按范围过滤再分页；前端不缓存全量项目或用隐藏行代替授权。 */
const auth = useAuthStore();
const router = useRouter();
const result = ref<PageResult<Project>>({ items: [], total: 0, page: 0 });
const catalog = ref<ProjectCatalog>({ types: [], versions: [] });
const busy = ref(true), error = ref(""), denied = ref(false), creating = ref(false);
const search = ref(""), typeId = ref(""), page = ref(0);
// 快速重新查询时只接收最新响应，避免旧筛选结果覆盖当前列表。
let requestNumber = 0;
async function load(reset = false) {
  if (reset) page.value = 0;
  const current = ++requestNumber;
  busy.value = true; error.value = ""; denied.value = false;
  try { const [projects, types] = await Promise.all([projectApi.list(search.value, typeId.value, page.value), projectApi.catalog()]); if (current === requestNumber) { result.value = projects; catalog.value = types; } }
  catch (cause) { if (current === requestNumber) { denied.value = cause instanceof ApiError && cause.status === 403; error.value = cause instanceof ApiError ? cause.message : "项目加载失败，请重试。"; } }
  finally { if (current === requestNumber) busy.value = false; }
}
function clearFilters() { search.value = ""; typeId.value = ""; void load(true); }
function turn(delta: number) { page.value += delta; void load(); }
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
  <div class="project-page">
    <header class="page-heading"><div><h1>项目管理</h1></div><button v-if="auth.can('project:manage')" class="primary-action" @click="creating = true">新建项目</button></header>
    <section class="identity-panel"><div class="identity-panel-body">
      <form class="identity-toolbar" @submit.prevent="load(true)"><div class="identity-filters"><label>搜索项目<input v-model="search" placeholder="项目名称或编号" maxlength="160" /></label><label>项目类型<select v-model="typeId"><option value="">全部类型</option><option v-for="type in catalog.types" :key="type.id" :value="type.id">{{ type.name }}</option></select></label><button class="secondary-action" :disabled="busy">{{ busy ? '查询中…' : '查询' }}</button><button v-if="search || typeId" type="button" class="identity-link" :disabled="busy" @click="clearFilters">清除</button></div><span class="identity-muted">共 {{ result.total }} 个项目</span></form>
      <PageState v-if="busy" kind="loading" title="正在读取项目" />
      <PageState v-else-if="error" :kind="denied ? 'forbidden' : 'error'" :title="denied ? '无项目访问权限' : '项目加载失败'" :description="error"><button v-if="!denied" class="secondary-action" @click="load()">重试</button></PageState>
      <PageState v-else-if="!result.items.length" kind="empty" :title="search || typeId ? '没有符合条件的项目' : '暂无可访问项目'"><button v-if="search || typeId" class="secondary-action" @click="clearFilters">清除筛选</button></PageState>
      <div v-else class="identity-table-scroll"><table class="identity-table project-table"><thead><tr><th>项目</th><th>项目类型</th><th>部门 / 负责人</th><th>周期</th><th>状态</th></tr></thead><tbody><tr v-for="project in result.items" :key="project.id" class="project-open-row" @click="openProject($event, project.id)"><td><RouterLink :to="`/projects/${project.id}`" class="identity-link"><strong>{{ project.name }}</strong></RouterLink><small>{{ project.code }} · {{ project.region || '未设地区' }}</small></td><td>{{ project.snapshot.typeName }}<small v-if="project.snapshot.templateId">{{ project.snapshot.templateName }} · V{{ project.snapshot.version }}</small></td><td>{{ project.departmentName }}<small>{{ project.managerName }}</small></td><td>{{ project.startDate || '待定' }}<small>至 {{ project.endDate || '待定' }}</small></td><td><span class="project-draft-badge">{{ projectStates[project.status] || project.status }}</span></td></tr></tbody></table></div>
      <nav v-if="!busy && !error && result.total > 0" class="identity-pagination" aria-label="项目分页"><button class="secondary-action" :disabled="page === 0" @click="turn(-1)">上一页</button><span>第 {{ page + 1 }} 页</span><button class="secondary-action" :disabled="(page + 1) * 25 >= result.total" @click="turn(1)">下一页</button></nav>
    </div></section>
    <ProjectCreateWizard v-if="creating" @close="creating = false" />
  </div>
</template>
