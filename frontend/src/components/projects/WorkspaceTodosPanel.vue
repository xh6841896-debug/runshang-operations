<script setup lang="ts">
import { onMounted, reactive, ref } from "vue";
import { ApiError, apiRequest } from "../../api/http";
import { projectApi, type Project } from "../../api/projects";
import { executionApi, stateLabels, priorityLabels, riskLabels, workTab, type Workspace, type Todo } from "../../api/execution";
import PageState from "../PageState.vue";

/** 站内待办以服务端实时范围为准；筛选不改变汇总口径，已处理或撤权记录不保留提醒副本。 */
const data = ref<Workspace>(), busy = ref(false), error = ref("");
const filters = reactive({ status: "", priority: "", deadline: "", projectId: "", page: 0 });
const search = ref(""), projects = ref<Project[]>([]), projectBusy = ref(false), projectError = ref(""), projectTotal = ref(0);
let request = 0;
async function load() {
  const current = ++request; busy.value = true; error.value = ""; data.value = undefined;
  try { const response = await executionApi.workspace(filters); if (request === current) data.value = response; }
  catch (cause) { if (request === current) error.value = cause instanceof ApiError ? cause.message : "工作台待办读取失败。"; }
  finally { if (request === current) busy.value = false; }
}
async function findProjects() {
  if (projectBusy.value) return; projectBusy.value = true; projectError.value = "";
  try { const response = await projectApi.list(search.value, "", 0); projects.value = response.items; projectTotal.value = response.total; }
  catch (cause) { projects.value = []; projectError.value = cause instanceof ApiError ? cause.message : "项目搜索失败。"; }
  finally { projectBusy.value = false; }
}
async function mark(item: Todo) { if (busy.value) return; busy.value = true; error.value = ""; try { await apiRequest("/projects/notices", { method: "POST", body: JSON.stringify({ ...filters, projectId: filters.projectId || null, itemId: item.id, kind: item.kind, read: !item.read }) }); await load(); } catch (cause) { error.value = cause instanceof ApiError ? cause.message : "阅读状态更新失败。"; } finally { busy.value = false; } }
function apply() { filters.page = 0; void load(); }
function turn(value: number) { filters.page = value; void load(); }
onMounted(() => { void load(); void findProjects(); });
</script>

<template>
  <section class="content-panel execution-section">
    <header class="identity-toolbar"><div><h2>我的待办</h2></div><button class="secondary-action" :disabled="busy" @click="load">刷新</button></header>
    <details class="todo-filters"><summary>筛选待办</summary>
    <form class="identity-form execution-filters" @submit.prevent="findProjects"><label>查找项目<input v-model="search" placeholder="项目名称或编号" maxlength="160" /></label><button class="secondary-action" :disabled="projectBusy">{{ projectBusy ? '搜索中…' : '搜索项目' }}</button></form>
    <p v-if="projectError" class="identity-error" role="alert">{{ projectError }}</p><p v-if="projectTotal > 25" class="identity-muted">匹配 {{ projectTotal }} 个项目，显示前25个，请缩小搜索范围。</p>
    <form class="identity-form execution-filters" @submit.prevent="apply"><label>项目范围<select v-model="filters.projectId"><option value="">全部项目</option><option v-if="filters.projectId && !projects.some(p => p.id === filters.projectId)" :value="filters.projectId">已选择的项目</option><option v-for="p in projects" :key="p.id" :value="p.id">{{ p.name }}</option></select></label><label>状态<select v-model="filters.status"><option value="">全部未完成状态</option><option value="NOT_STARTED">未开始</option><option value="IN_PROGRESS">进行中</option><option value="BLOCKED">已阻塞</option></select></label><label>期限<select v-model="filters.deadline"><option value="">全部期限</option><option value="OVERDUE">已逾期</option><option value="DUE_SOON">3天内到期</option><option value="UNDATED">未设截止日期</option></select></label><label>优先级<select v-model="filters.priority"><option value="">全部优先级</option><option v-for="(name, key) in priorityLabels" :key="key" :value="key">{{ name }}</option></select></label><button class="primary-action" :disabled="busy">应用筛选</button></form>
    </details>
    <div class="todo-content">
    <PageState v-if="busy" kind="loading" title="正在读取待办" />
    <PageState v-else-if="error" kind="error" title="工作台加载失败" :description="error"><button class="secondary-action" @click="load">重试</button></PageState>
    <template v-else-if="data"><p v-if="!data.todos.items.length" class="project-empty-inline">暂无待办</p><div v-else class="identity-table-scroll"><table class="identity-table"><thead><tr><th>待办 / 项目</th><th>期限 / 状态</th><th>提醒</th><th>操作</th></tr></thead><tbody><tr v-for="item in data.todos.items" :key="`${item.kind}-${item.id}`"><td><strong>{{ item.name }}</strong><small>{{ item.projectName }}</small></td><td>{{ item.dueDate || '未设截止日期' }}<small>{{ stateLabels[item.status] }} · {{ priorityLabels[item.priority] }}优先级</small></td><td><span :class="{ 'execution-risk': item.risk !== 'TODO' }">{{ riskLabels[item.risk] }}</span><small>{{ item.read ? '已读' : '未读' }}</small></td><td><div class="identity-row-actions"><RouterLink class="identity-link" :to="{ path: `/projects/${item.projectId}`, query: { tab: workTab(item.kind) } }">进入处理</RouterLink><button class="identity-link" @click="mark(item)">{{ item.read ? '标为未读' : '标为已读' }}</button></div></td></tr></tbody></table></div><div v-if="data.todos.total > 25" class="identity-actions execution-pagination"><button class="secondary-action" :disabled="filters.page === 0" @click="turn(filters.page - 1)">上一页</button><span>第 {{ filters.page + 1 }} 页 / 共 {{ data.todos.total }} 项</span><button class="secondary-action" :disabled="(filters.page + 1) * 25 >= data.todos.total" @click="turn(filters.page + 1)">下一页</button></div></template>
    </div>
  </section>
</template>


<style scoped>
/* 待办正文与页头保持同一内边距；表格单元格保留原生布局，操作由内部容器排列。 */
.todo-filters{margin:16px 24px}.todo-content{padding:0 24px 24px}.project-empty-inline{margin:0;padding:20px 24px}.identity-toolbar h2{font-size:18px}
@media(max-width:720px){.todo-filters{margin-inline:16px}.todo-content{padding:0 16px 16px}}
</style>
