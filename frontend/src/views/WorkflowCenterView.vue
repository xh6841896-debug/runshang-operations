<script setup lang="ts">
/** 三个业务中心共享筛选与分页交互，筛选写入地址以支持返回列表和直接分享定位。 */
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { ApiError } from "../api/http";
import { workflowApi, type WorkflowKind, type WorkflowPage } from "../api/workflow";
import WorkspacePageHeader from "../components/workspace/WorkspacePageHeader.vue";
import WorkflowProjectPicker from "../components/workspace/WorkflowProjectPicker.vue";
import WorkflowTable from "../components/workspace/WorkflowTable.vue";
import "../styles/workflow-centers.css";
const props = defineProps<{ kind: WorkflowKind }>();
const route = useRoute();
const router = useRouter();
const titles = { activities: "活动管理", tasks: "任务中心", materials: "材料中心" };
const title = computed(() => titles[props.kind]);
const creating = ref(false);
const working = ref(false);
const locked = computed(() => loading.value || working.value);
const createLabels = { activities: "新建活动", tasks: "新建任务", materials: "新增材料" };
function createInProject(project: string) { creating.value = false; void router.push({ path: `/${props.kind}/${project}`, query: { create: "1", returnTo: route.fullPath } }); }
function reset() { search.value = ""; state.value = ""; period.value = ""; mine.value = false; apply(); }
const search = ref(""); const state = ref(""); const period = ref(""); const mine = ref(false);
const page = computed(() => Math.max(0, Number(route.query.page) || 0));
const result = ref<WorkflowPage>(); const loading = ref(false); const error = ref("");
let request = 0;
const states = computed(() => props.kind === "activities"
  ? { PLANNED: "待开展", COMPLETED: "已完成", CANCELLED: "已取消" }
  : props.kind === "tasks" ? { OPEN: "待处理", NOT_STARTED: "未开始", IN_PROGRESS: "进行中", BLOCKED: "受阻", COMPLETED: "已完成" }
  : { OPEN: "待补充或确认", MISSING: "待补材料", UPLOADED: "已上传", PENDING: "待确认", COMPLETED: "已完成", EXEMPT: "已豁免" });
async function load() {
  if (working.value) return;
  const current = ++request; loading.value = true; error.value = "";
  try {
    const next = await workflowApi.list(props.kind, { search: search.value, status: state.value, period: period.value, mine: mine.value, page: page.value, pageSize: 25 });
    if (current === request) result.value = next;
  } catch (failure) { if (current === request) error.value = failure instanceof ApiError ? failure.message : "列表加载失败，请重试。"; }
  finally { if (current === request) loading.value = false; }
}
function apply(nextPage = 0) {
  if (working.value) return;
  const query = { ...(search.value ? { search: search.value } : {}), ...(state.value ? { status: state.value } : {}), ...(period.value ? { period: period.value } : {}), ...(mine.value ? { mine: "true" } : {}), ...(nextPage ? { page: String(nextPage) } : {}) };
  if (JSON.stringify(route.query) === JSON.stringify(query)) void load();
  else void router.replace({ path: route.path, query });
}
watch(() => [props.kind, route.fullPath], () => {
  search.value = typeof route.query.search === "string" ? route.query.search : "";
  state.value = typeof route.query.status === "string" ? route.query.status : "";
  period.value = typeof route.query.period === "string" ? route.query.period : "";
  mine.value = route.query.mine === "true"; result.value = undefined; void load();
}, { immediate: true });
</script>

<template>
  <div class="workflow-center">
    <WorkspacePageHeader :title="title"><template #actions><button type="button" class="secondary-action" :disabled="locked" @click="load">刷新</button><button type="button" class="primary-action" :disabled="working" @click="creating = true">{{ createLabels[kind] }}</button></template></WorkspacePageHeader>
    <form class="workflow-filters" role="search" @submit.prevent="apply()">
      <label class="workflow-search"><span class="workflow-visually-hidden">搜索名称或项目</span><input v-model="search" :disabled="working" type="search" maxlength="160" placeholder="搜索名称或所属项目" /></label>
      <label><span class="workflow-visually-hidden">状态</span><select v-model="state" :disabled="working" @change="apply()"><option value="">全部状态</option><option v-for="(label, value) in states" :key="value" :value="value">{{ label }}</option></select></label>
      <label><span class="workflow-visually-hidden">时间</span><select v-model="period" :disabled="working" @change="apply()"><option value="">全部时间</option><option value="TODAY">今天</option><option value="UPCOMING">{{ props.kind === 'activities' ? '即将开展' : '七天内到期' }}</option><option v-if="props.kind !== 'activities'" value="OVERDUE">已过截止日期</option></select></label>
      <label class="workflow-mine"><input v-model="mine" :disabled="working" type="checkbox" @change="apply()" />{{ props.kind === 'activities' ? '我参与的项目' : '分配给我' }}</label>
      <button type="submit" class="primary-action" :disabled="locked">搜索</button>
      <button v-if="search || state || period || mine" type="button" class="identity-link" :disabled="working" @click="reset">重置</button>
    </form>
    <div v-if="error" class="identity-error workflow-error" role="alert">{{ error }} <button class="identity-link" type="button" @click="load">重试</button></div>
    <section class="content-panel workflow-results" :aria-label="title" :aria-busy="loading">
      <div v-if="loading && !result" class="workflow-skeleton" role="status" aria-label="正在读取列表"><div v-for="n in 5" :key="n"></div></div>
      <template v-else-if="result">
        <WorkflowTable v-if="result.items.length" :kind="props.kind" :items="result.items" :busy="loading || Boolean(error)" @updated="load" @working="working = $event" />
        <div v-else class="workflow-empty"><p>{{ search || state || period || mine ? '没有符合条件的记录' : `暂无${title === '活动管理' ? '活动' : props.kind === 'tasks' ? '任务' : '材料'}` }}</p><RouterLink class="identity-link" to="/projects">查看项目</RouterLink></div>
        <footer class="workflow-pagination"><span>共 {{ result.total }} 条</span><div><button type="button" class="secondary-action" :disabled="locked || page === 0" @click="apply(page - 1)">上一页</button><span>第 {{ page + 1 }} 页</span><button type="button" class="secondary-action" :disabled="locked || (page + 1) * 25 >= result.total" @click="apply(page + 1)">下一页</button></div></footer>
      </template>
    </section>
    <WorkflowProjectPicker v-if="creating" :kind="kind" @close="creating = false" @selected="createInProject" />
  </div>
</template>
