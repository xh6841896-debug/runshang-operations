<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import ArtSearchForm from "../components/art/ArtSearchForm.vue";
import PaginationControl from "../components/PaginationControl.vue";
import { useDefaultPageSize } from "../composables/useUserPreferences";
/** 三个业务中心共享筛选与分页交互，筛选写入地址以支持返回列表和直接分享定位。 */
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { ApiError } from "../api/http";
import { workflowApi, type WorkflowKind, type WorkflowPage } from "../api/workflow";
import HistoricalArchiveDialog from "../components/projects/HistoricalArchiveDialog.vue";
import WorkspacePageHeader from "../components/workspace/WorkspacePageHeader.vue";
import WorkflowProjectPicker from "../components/workspace/WorkflowProjectPicker.vue";
import WorkflowTable from "../components/workspace/WorkflowTable.vue";
import "../styles/workflow-centers.css";
const props = defineProps<{ kind: WorkflowKind }>();
const route = useRoute();
const router = useRouter();
const titles = { activities: "活动管理", tasks: "任务中心", materials: "材料中心" };
const title = computed(() => titles[props.kind]);
const creating = ref(false), archiving = ref(false);
const working = ref(false);
const locked = computed(() => loading.value || working.value);
const createLabels = { activities: "新建活动", tasks: "新建任务", materials: "新增材料" };
function createInProject(project: string) { creating.value = false; void router.push({ path: `/${props.kind}/${project}`, query: { create: "1", returnTo: route.fullPath } }); }
function reset() { search.value = ""; state.value = ""; period.value = ""; mine.value = false; apply(); }
const search = ref(""); const state = ref(""); const period = ref(""); const mine = ref(false);
const page = computed(() => Math.max(0, Number(route.query.page) || 0));
// 分页条数跟随个人偏好并写入返回地址，切换条数回到首页，服务器仍负责限额与授权。
const defaultPageSize=useDefaultPageSize();
const pageSize=computed(()=>[10,20,25,50,100].includes(Number(route.query.pageSize))?Number(route.query.pageSize):defaultPageSize.value);
const result = ref<WorkflowPage>(); const revision=ref(0); const loading = ref(false); const error = ref("");
let request = 0;
const states = computed(() => props.kind === "activities"
  ? { PLANNED: "待开展", COMPLETED: "已完成", CANCELLED: "已取消" }
  : props.kind === "tasks" ? { OPEN: "待处理", NOT_STARTED: "未开始", IN_PROGRESS: "进行中", BLOCKED: "受阻", COMPLETED: "已完成" }
  : { OPEN: "待补充或确认", MISSING: "待补材料", UPLOADED: "已上传", PENDING: "待确认", COMPLETED: "已完成", EXEMPT: "已豁免" });
async function load() {
  if (working.value) return;
  const current = ++request; loading.value = true; error.value = "";
  try {
    const next = await workflowApi.list(props.kind, { search: search.value, status: state.value, period: period.value, mine: mine.value, page: page.value, pageSize: pageSize.value });
    if (current === request) {result.value = next;revision.value++;}
  } catch (failure) { if (current === request) error.value = failure instanceof ApiError ? failure.message : "列表加载失败，请重试。"; }
  finally { if (current === request) loading.value = false; }
}
function apply(nextPage = 0, size = pageSize.value) {
  if (working.value) return;
  const query = { ...(search.value ? { search: search.value } : {}), ...(state.value ? { status: state.value } : {}), ...(period.value ? { period: period.value } : {}), ...(mine.value ? { mine: "true" } : {}), ...(nextPage ? { page: String(nextPage) } : {}), ...(size!==defaultPageSize.value?{pageSize:String(size)}:{}) };
  if (JSON.stringify(route.query) === JSON.stringify(query)) void load();
  else void router.replace({ path: route.path, query });
}
// 同类筛选保留上次列表等待响应，避免勾选时先清空整页；仅最新响应触发淡入过渡。
watch(() => [props.kind, route.fullPath], (_value,previous) => {
  if(previous&&previous[0]!==props.kind)result.value=undefined;
  search.value = typeof route.query.search === "string" ? route.query.search : "";
  state.value = typeof route.query.status === "string" ? route.query.status : "";
  period.value = typeof route.query.period === "string" ? route.query.period : "";
  mine.value = route.query.mine === "true"; void load();
}, { immediate: true });
</script>

<template>
  <div class="workflow-center">
    <WorkspacePageHeader :title="$t(title)"><template #actions><!-- 历史归档由目标项目权限复核，不经过新建当前待办流程。 --><button v-if="kind==='materials'" type="button" class="secondary-action" @click="archiving=true">{{ $t("历史批量归档") }}</button><button type="button" class="secondary-action" :disabled="locked" @click="load">{{ $t("刷新") }}</button><button type="button" class="primary-action" :disabled="working" @click="creating = true">{{ $t(createLabels[kind]) }}</button></template></WorkspacePageHeader>
    <!-- 展开条件不清空筛选，所有写入与批量处理仍由原工作流组件负责。 -->
    <section class="content-panel art-list-panel">
    <ArtSearchForm :busy="locked" @search="apply()" @reset="reset">      <label class="workflow-search"><span>{{ $t("关键词") }}</span><input v-model="search" :disabled="working" type="search" maxlength="160" :placeholder="$t('搜索名称或所属项目')" /></label>
      <label><span>{{ $t("状态") }}</span><ArtSelect v-model="state" :disabled="working" @change="apply()"><option value="">{{ $t("全部状态") }}</option><option v-for="(label, value) in states" :key="value" :value="value">{{ $t(label) }}</option></ArtSelect></label>
<template #advanced>      <label><span>{{ $t("时间") }}</span><ArtSelect v-model="period" :disabled="working" @change="apply()"><option value="">{{ $t("全部时间") }}</option><option value="TODAY">{{ $t("今天") }}</option><option value="UPCOMING">{{ props.kind === 'activities' ? $t("即将开展") : $t("七天内到期") }}</option><option v-if="props.kind !== 'activities'" value="OVERDUE">{{ $t("已过截止日期") }}</option></ArtSelect></label>
      <label class="workflow-mine"><input v-model="mine" :disabled="working" type="checkbox" @change="apply()" />{{ props.kind === 'activities' ? $t("我参与的项目") : $t("分配给我") }}</label>
</template></ArtSearchForm>
    <div v-if="error" class="identity-error workflow-error" role="alert">{{ $t(error) }} <button class="identity-link" type="button" @click="load">{{ $t("重试") }}</button></div>
    <section class="workflow-results" :aria-label="$t(title)" :aria-busy="loading">
      <div v-if="loading && result" class="art-filter-progress" aria-hidden="true" />
      <Transition name="art-filter" mode="out-in"><div v-if="loading && !result" key="loading" class="workflow-skeleton" role="status" :aria-label="$t('正在读取列表')"><div v-for="n in 5" :key="n"></div></div>
      <div v-else-if="result" :key="revision" class="art-filter-content">
        <WorkflowTable v-if="result.items.length" :kind="props.kind" :items="result.items" :busy="loading || Boolean(error)" @updated="load" @working="working = $event" />
        <div v-else class="workflow-empty"><p>{{ search || state || period || mine ? $t("没有符合条件的记录") : $t("暂无{0}",[title === '活动管理' ? '活动' : props.kind === 'tasks' ? '任务' : '材料']) }}</p><RouterLink class="identity-link" to="/projects">{{ $t("查看项目") }}</RouterLink></div>
        <PaginationControl class="workflow-pagination" :page="page" :page-size="pageSize" :total="result.total" :busy="locked" @change="apply" />
      </div></Transition>
    </section>
    </section>
    <HistoricalArchiveDialog v-if="archiving" @close="archiving=false;load()" />
    <WorkflowProjectPicker v-if="creating" :kind="kind" @close="creating = false" @selected="createInProject" />
  </div>
</template>
