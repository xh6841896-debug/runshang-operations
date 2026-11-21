<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { dateLocale } from "../../locales";
// 语言只作用于日期和操作提示，不改变业务状态值、记录正文或提交数据。

// 现有业务表单使用 Art 容器，字段名称、原生校验及提交权限沿用本组件的处理。
import SpreadsheetLayoutButton from "./SpreadsheetLayoutButton.vue";
// 列表新打开时采用当前员工默认条数，分页查询仍由原接口校验权限。
import { useDefaultPageSize } from "../../composables/useUserPreferences";
import { useFormExit } from "../../composables/useFormExit";
import { useActivitySelection } from "../../composables/useActivitySelection";
import { useFormFeedback } from "../../composables/useFormFeedback";
import PaginationControl from "../PaginationControl.vue";
import { requestPage } from "../../api/pagination";
import { useTransientMessage } from "../../composables/useTransientMessage";
import { computed, onMounted, onBeforeUnmount, ref } from "vue";
import { apiRequest, ApiError, downloadArchive } from "../../api/http";
import { activityApi, activityDelivery, rosterStates, attendanceStates, type Activity } from "../../api/activities";
import type { ProjectDetail, PageResult } from "../../api/projects";
import type { Answers, RegistrationField } from "../../api/registration-pages";
import ResourcePicker from "./ResourcePicker.vue";
import ExcelImportDialog from "./ExcelImportDialog.vue";
import OnlineParticipationPanel from "./OnlineParticipationPanel.vue";
import AttendanceCheckInDialog from "./AttendanceCheckInDialog.vue";
import WechatBindingDialog from "./WechatBindingDialog.vue";
import GeneratedMaterialDialog from "./GeneratedMaterialDialog.vue";
import OperationReason from "../OperationReason.vue";
import AppIcon from "../AppIcon.vue";
import ActionMenu from "../ActionMenu.vue";
import PageState from "../PageState.vue";
import "../../styles/project-module.css";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();
/** 当前活动名单单独分页；批量签到只使用用户勾选的标识，换页或切换活动清空选择。 */
const props = defineProps<{ project: ProjectDetail; attendanceMode?: boolean; embedded?: boolean }>();
interface Person { id: string; name: string; phone: string; enterprise_id: string | null; enterprise_name: string; position: string; source: string; status: string; revision: number; registrationData?: { version: number; fields: RegistrationField[]; enterprise: Answers; person: Answers } }
interface Node { id: string; name: string; occurs_at: string }
const archiving = ref(false), archiveNotice = useTransientMessage(), duplicateWarning = ref(false);
const importing = ref(false), checkinOpen = ref(false), bindingPerson = ref<Person>();
// 资料弹窗按报名快照标注字段名称，后续删除或改名的字段仍可读取历史值。
const registrationPerson = ref<Person>();
const registrationAnswers = computed(() => { const data = registrationPerson.value?.registrationData; return data?.fields?.filter(f => f.id.startsWith("custom_")).map(f => ({ label: `${f.scope === "ENTERPRISE" ? "企业" : "参会人"} · ${f.label}`, value: (f.scope === "ENTERPRISE" ? data.enterprise : data.person)?.[f.id] })) || []; });
function answerText(value: unknown) { return Array.isArray(value) ? value.join("、") : String(value || "未填写"); }
// 节点记录和名单使用相同筛选及分页，切换节点后重新读取，防止误把上一节点状态当作当前状态。
const attendanceRecords = ref<Record<string, { status: string; reason: string; updated_at: string }>>({});
const activities = ref<Activity[]>([]), activity = ref(""), rows = ref<Person[]>([]), page = ref(0), pageSize = useDefaultPageSize(), total = ref(0), search = ref(""), filter = ref(""), busy = ref(false), error = ref("");
const nodes = ref<Node[]>([]), counts = ref<{ node_id: string; status: string; total: number }[]>([]), node = ref(""), checked = ref<string[]>([]), markStatus = ref("PRESENT"), markReason = ref(""), confirmed = ref(false), marking = ref(false);
const editing = ref(false), target = ref<string>(), form = ref(empty()), changing = ref<Person>(), nextState = ref("FORMAL"), reason = ref(""), nodeOpen = ref(false), nodeName = ref(""), nodeTime = ref("");
// 名单编辑关闭时仅对真正改变的输入提示，避免误关丢失手工录入。
const {requestClose,reset:resetFormExit}=useFormExit(()=>form.value,()=>{editing.value=false;});
const canEdit = computed(() => props.project.canManage && props.project.status === "ACTIVE" && activities.value.find(a => a.id === activity.value)?.status === "PLANNED");
// 已完成活动也能归档历史报表，项目结项后则保持材料只读。
const canArchive = computed(() => props.project.canManage && props.project.status === "ACTIVE" && !!activity.value);
const correcting = computed(() => checked.value.some(id => !!attendanceRecords.value[id]));
const root = computed(() => `/projects/${props.project.id}/activities/${activity.value}`);
function empty() { return { name: "", phone: "", enterpriseId: null as string | null, enterpriseName: "", position: "", source: "", revision: 0, duplicateAcknowledged: false, reason: "" }; }
// 每次查询先撤下旧范围的数据，只有最新请求可以发布完整的名单与签到结果。
// 表格、导出、归档和轮询只读取已提交的条件，输入中的条件由查询按钮应用。
const applied = ref({ search: "", status: "" }), refreshError = ref("");
function applyFilters() {
  applied.value = { search: search.value, status: filter.value };
  page.value = 0;
  void load();
}
let loadSequence = 0;
async function load() {
  refreshError.value = "";
  const sequence = ++loadSequence, requestRoot = root.value;
  rows.value = []; total.value = 0; checked.value = []; attendanceRecords.value = {}; counts.value = [];
  if (!activity.value) return;
  busy.value = true; error.value = "";
  const query = new URLSearchParams({ ...applied.value, page: String(page.value) });
  try {
    const data = await requestPage<Person>(`${requestRoot}/roster?${query}`, page.value, pageSize.value);
    if (disposed || sequence !== loadSequence) return;
    if (props.attendanceMode) {
      const attendance = await apiRequest<{ nodes: Node[]; counts: typeof counts.value }>(`${requestRoot}/attendance`);
      if (disposed || sequence !== loadSequence) return;
      const selectedNode = attendance.nodes.some(item => item.id === node.value) ? node.value : attendance.nodes[0]?.id || "";
      const records = selectedNode ? await attendancePage(requestRoot, selectedNode, query) : [];
      if (disposed || sequence !== loadSequence) return;
      nodes.value = attendance.nodes; counts.value = attendance.counts; node.value = selectedNode;
      attendanceRecords.value = Object.fromEntries(records.map(record => [record.roster_id, record]));
    }
    rows.value = data.items; total.value = data.total;
  } catch (cause) {
    if (!disposed && sequence === loadSequence) error.value = formFeedback.message(cause, "名单读取失败。");
  } finally { if (!disposed && sequence === loadSequence) busy.value = false; }
}
const selectInitialActivity = useActivitySelection(activity, changedActivity);
async function initialize() { busy.value = true; try { activities.value = await activityApi.list(props.project.id); selectInitialActivity(activities.value); await load(); } catch (cause) { error.value = formFeedback.message(cause, "活动读取失败。"); } finally { busy.value = false; } }
function edit(item?: Person) { duplicateWarning.value = false; target.value = item?.id; form.value = item ? { name: item.name, phone: item.phone, enterpriseId: item.enterprise_id, enterpriseName: item.enterprise_name, position: item.position, source: item.source, revision: item.revision, duplicateAcknowledged: false, reason: "" } : empty(); resetFormExit(); editing.value = true; }
async function send(path: string, value: unknown, method = "POST") { if (busy.value) return; busy.value = true; error.value = ""; try { await apiRequest(root.value + path, { method, body: JSON.stringify(value) }); editing.value = false; changing.value = undefined; nodeOpen.value = false; marking.value = false; archiveNotice.value = "已保存。"; await load(); } catch (cause) { if (cause instanceof ApiError && cause.code === "ROSTER_DUPLICATE") duplicateWarning.value = true; error.value = formFeedback.message(cause, "保存失败，请核对后重试。"); } finally { busy.value = false; } }
async function exportRows() { busy.value = true; error.value = ""; try { await downloadArchive(`/projects/${props.project.id}/export?${new URLSearchParams({ kind: props.attendanceMode ? "ATTENDANCE" : "ROSTER", activityId: activity.value, ...applied.value, ...(node.value ? { subjectId: node.value } : {}) })}`, props.attendanceMode ? "签到表.xlsx" : "活动名单.xlsx"); } catch (cause) { error.value = formFeedback.message(cause, "导出失败。"); } finally { busy.value = false; } }
function changedActivity() { archiving.value = false; archiveNotice.value = ""; editing.value = false; changing.value = undefined; bindingPerson.value = undefined; importing.value = false; checkinOpen.value = false; marking.value = false; nodeOpen.value = false; page.value = 0; node.value = ""; nodes.value = []; counts.value = []; void load(); }
// 后台签到仅在页面可见、无编辑弹窗且筛选不变时每五秒刷新；不会清空勾选或覆盖输入。
let refreshing = false, disposed = false;
// 稀疏签到明细跟随名单显示页读取相同的服务端页，保留尚未登记人员的位置。
async function attendancePage(requestRoot: string, selectedNode: string, filters: URLSearchParams) {
  const first = Math.floor(page.value * pageSize.value / 25), last = Math.floor(((page.value + 1) * pageSize.value - 1) / 25);
  const records = await Promise.all(Array.from({ length: last - first + 1 }, (_, index) => {
    const query = new URLSearchParams(filters); query.set("page", String(first + index));
    return apiRequest<{ roster_id: string; status: string; reason: string; updated_at: string }[]>(`${requestRoot}/attendance/${selectedNode}/records?${query}`);
  }));
  return records.flat();
}
function paginate(next: number, size: number) { page.value = next; pageSize.value = size; void load(); }
function refreshScope() { return JSON.stringify([activity.value, node.value, page.value, pageSize.value, applied.value]); }
async function refreshAttendance() {
  if (!props.attendanceMode || !activity.value || !node.value || document.visibilityState !== "visible" || busy.value || refreshing || editing.value || changing.value || marking.value || nodeOpen.value || importing.value || checkinOpen.value || bindingPerson.value || archiving.value) return;
  const scope = refreshScope(), requestRoot = root.value, requestNode = node.value;
  refreshing = true;
  try {
    const [summary, records] = await Promise.all([
      apiRequest<{ nodes: Node[]; counts: typeof counts.value }>(`${requestRoot}/attendance`),
      attendancePage(requestRoot, requestNode, new URLSearchParams({ ...applied.value })),
    ]);
    if (disposed || scope !== refreshScope() || busy.value) return;
    refreshError.value = "";
    counts.value = summary.counts; attendanceRecords.value = Object.fromEntries(records.map(record => [record.roster_id, record]));
  } catch (cause) { if (!disposed && scope === refreshScope() && !busy.value) refreshError.value = formFeedback.message(cause, "签到刷新失败"); }
  finally { refreshing = false; }
}
let refreshTimer: ReturnType<typeof setInterval> | undefined;
onMounted(() => { void initialize(); if (props.attendanceMode) refreshTimer = setInterval(() => { void refreshAttendance(); }, 5000); });
onBeforeUnmount(() => { disposed = true; if (refreshTimer) clearInterval(refreshTimer); });
</script>
<template>
  <section class="project-module" :aria-busy="busy">
    <!-- 单场工作区隐藏重复标题和选场器；名单与签到共用筛选布局；导出、归档和人工登记仍严格使用当前活动、节点及勾选范围。 -->
    <header class="project-module-heading">
      <h2 v-if="!embedded" class="project-module-title"><AppIcon :name="attendanceMode ? 'check-square' : 'users'" :size="20" />{{ attendanceMode ? $t("线下签到") : $t("活动名单") }}</h2>
      <div class="identity-actions">
        <button v-if="canEdit && !embedded" class="secondary-action" :disabled="busy || (attendanceMode && !node)" @click="importing = true">{{ $t("Excel 导入") }}</button>
        <SpreadsheetLayoutButton :kind="attendanceMode ? 'ATTENDANCE' : 'ROSTER'" /><button v-if="!embedded" class="secondary-action" :disabled="busy || !activity || (attendanceMode && !node)" @click="exportRows"><AppIcon name="file" :size="15" />{{ $t("导出当前筛选") }}</button>
        <button v-if="canArchive && !embedded" class="secondary-action" :disabled="busy || (attendanceMode && !node)" @click="archiving = true">{{ $t("归档到项目材料") }}</button>
        <button v-if="canEdit && !attendanceMode" class="primary-action" @click="edit()"><AppIcon name="plus" :size="15" />{{ $t("录入人员") }}</button>
        <button v-if="canEdit && attendanceMode" class="primary-action" @click="nodeOpen = true; nodeName = ''; nodeTime = ''; reason = ''">{{ $t("添加签到节点") }}</button>
        <!-- 单场工作区将批量工具收进菜单，让人员录入与签到节点成为明确的主要操作。 -->
        <el-popover v-if="embedded" placement="bottom-end" trigger="click" :width="190"><template #reference><button class="secondary-action" :aria-label="$t('名单与签到更多工具')"><AppIcon name="more" :size="16" />{{ $t("更多工具") }}</button></template><div class="roster-tool-menu"><button v-if="canEdit" :disabled="busy || (attendanceMode && !node)" @click="importing=true">{{ $t("Excel 导入") }}</button><button :disabled="busy || !activity || (attendanceMode && !node)" @click="exportRows">{{ $t("导出当前筛选") }}</button><button v-if="canArchive" :disabled="busy || (attendanceMode && !node)" @click="archiving=true">{{ $t("归档到项目材料") }}</button></div></el-popover>
      </div>
    </header>
    <ArtForm v-field-errors="formFeedback" class="identity-filters project-module-filters" @submit.prevent="applyFilters">
      <label v-if="!embedded">{{ $t("活动") }}<ArtSelect name="activity" v-model="activity" :disabled="busy" @change="changedActivity"><option value="" disabled>{{ $t("请选择活动") }}</option><option v-for="item in activities" :key="item.id" :value="item.id">{{ item.name }}</option></ArtSelect></label>
      <label class="module-search">{{ $t("姓名 / 手机号") }}<input name="search" v-model="search" maxlength="100" :placeholder="$t('输入姓名或手机号')" /></label>
      <label>{{ $t("名单状态") }}<ArtSelect name="filter" v-model="filter"><option value="">{{ $t("全部") }}</option><option v-for="(label, key) in rosterStates" :key="key" :value="key">{{ $t(label) }}</option></ArtSelect></label>
      <button class="secondary-action" :disabled="busy || !activity"><AppIcon name="search" :size="15" />{{ $t("查询") }}</button>
    </ArtForm>

    <p v-if="error || refreshError" role="alert" class="identity-error">{{ $t(error || refreshError) }}</p>
    <template v-if="attendanceMode && activity">
      <div class="module-node-toolbar">
        <label>{{ $t("签到节点") }}<ArtSelect name="node" v-model="node" :disabled="busy" @change="load"><option value="" disabled>{{ $t("请选择节点") }}</option><option v-for="item in nodes" :key="item.id" :value="item.id">{{ item.name }}</option></ArtSelect></label>
        <button v-if="node" class="secondary-action" :disabled="busy" @click="checkinOpen = true">{{ $t("签到码") }}</button>
        <button v-if="canEdit" class="primary-action" :disabled="busy || !node || !checked.length" @click="marking = true; markReason = ''; confirmed = false">{{ $t("登记选中 ") }}{{ checked.length }}{{ $t(" 人") }}</button>
      </div>
      <div v-if="node && counts.some(entry => entry.node_id === node)" class="module-attendance-summary" :aria-label="$t('当前签到节点统计')"><strong>{{ $t("正式名单") }}</strong><span v-for="entry in counts.filter(c => c.node_id === node)" :key="entry.status">{{ $t(attendanceStates[entry.status]) }}<b>{{ entry.total }}</b>{{ $t("人") }}</span></div>
    </template>
    <PageState v-if="busy" kind="loading" :title="$t('正在读取名单')" />
    <PageState v-else-if="!activity && !error" kind="empty" :title="$t('暂无活动场次')" :description="$t('请先在活动模块创建场次。')" />
    <PageState v-else-if="activity && !rows.length && !error" kind="empty" :title="$t('当前筛选下暂无人员')" />
    <div v-else-if="rows.length" class="identity-table-scroll"><ArtNativeTable scope="components/projects/ProjectRosterPanel.vue:4572" class="identity-table"><thead><tr><th v-if="attendanceMode">{{ $t("选择") }}</th><th>{{ $t("姓名 / 联系方式") }}</th><th>{{ $t("企业 / 职务") }}</th><th>{{ $t("来源 / 状态") }}</th><th v-if="attendanceMode">{{ $t("当前节点记录") }}</th><th v-if="!attendanceMode">{{ $t("操作") }}</th></tr></thead><tbody><tr v-for="person in rows" :key="person.id">
      <td v-if="attendanceMode"><input name="checked" v-model="checked" class="module-person-select" type="checkbox" :value="person.id" :aria-label="$t('选择') + person.name" :disabled="!canEdit || person.status !== 'FORMAL'" /></td>
      <td><strong>{{ person.name }}</strong><p>{{ person.phone || $t("未填写手机号") }}</p></td>
      <td>{{ person.enterprise_name || $t("未填写企业") }}<p v-if="person.position">{{ person.position }}</p><button v-if="person.registrationData?.fields?.some(f => f.id.startsWith('custom_'))" class="identity-link" @click="registrationPerson = person">{{ $t("报名资料") }}</button></td>
      <td><span class="module-status" :data-state="person.status">{{ $t(rosterStates[person.status]) }}</span><p v-if="person.source">{{ person.source }}</p></td>
      <td v-if="attendanceMode"><span class="module-status" :data-state="attendanceRecords[person.id]?.status">{{ $t(attendanceRecords[person.id] ? $t(attendanceStates[attendanceRecords[person.id]!.status]) : $t("未登记")) }}</span><template v-if="attendanceRecords[person.id]"><p v-if="attendanceRecords[person.id]!.reason">{{ attendanceRecords[person.id]!.reason }}</p><small>{{ new Date(attendanceRecords[person.id]!.updated_at).toLocaleString(dateLocale()) }}</small></template></td>
      <td v-if="!attendanceMode"><ActionMenu v-if="canEdit" :label="person.name+$t('的名单操作')" :has-more="['PENDING','FORMAL'].includes(person.status)"><template #primary><button class="identity-link" @click="changing = person; nextState = person.status === 'FORMAL' ? 'CANCELLED' : 'FORMAL'; reason = ''">{{ $t("核验 / 变更") }}</button></template><button v-if="person.status === 'PENDING'" class="identity-link" @click="edit(person)">{{ $t("编辑") }}</button><button v-if="['PENDING', 'FORMAL'].includes(person.status)" class="identity-link" @click="bindingPerson = person">{{ $t("微信绑定") }}</button></ActionMenu><span v-else class="identity-muted">{{ $t("只读") }}</span></td>
    </tr></tbody></ArtNativeTable></div>
    <PaginationControl :aria-label="attendanceMode ? $t('签到名单分页') : $t('活动名单分页')" v-if="activity" :page="page" :page-size="pageSize" :total="total" :busy="busy" @change="paginate" />
<GeneratedMaterialDialog v-if="archiving" :project-id="project.id" :activity-id="activity" :activity-name="activities.find(item => item.id === activity)?.name || $t('活动')" :kind="attendanceMode ? 'ATTENDANCE' : 'ROSTER'" :subject-id="attendanceMode ? node : undefined" :search="applied.search" :status="applied.status" @close="archiving = false" @saved="archiving = false; archiveNotice = '已归档到项目材料。'" />
<AttendanceCheckInDialog v-if="checkinOpen && nodes.find(item => item.id === node)" :project-id="project.id" :activity-id="activity" :node="nodes.find(item => item.id === node)!" :can-manage="canEdit" @close="checkinOpen = false" />
<WechatBindingDialog v-if="bindingPerson" :project-id="project.id" :activity-id="activity" :person="bindingPerson" @close="bindingPerson = undefined" />
<el-dialog v-if="registrationPerson" :model-value="true" :title="$t('报名补充资料')" width="min(560px, calc(100vw - 32px))" @close="registrationPerson = undefined"><p>{{ registrationPerson.name }}{{ $t(" · 报名页面 V") }}{{ registrationPerson.registrationData?.version }}</p><dl class="registration-answer-list"><template v-for="(item, index) in registrationAnswers" :key="index"><dt>{{ $t(item.label) }}</dt><dd>{{ answerText(item.value) }}</dd></template></dl></el-dialog>
<ExcelImportDialog v-if="importing" :project-id="project.id" :activity-id="activity" :kind="attendanceMode ? 'ATTENDANCE' : 'ROSTER'" :subject-id="attendanceMode ? node : undefined" @close="importing = false" @saved="load" />
<OnlineParticipationPanel v-if="attendanceMode && activity && ['ONLINE','HYBRID'].includes(activityDelivery(activities.find(a => a.id === activity)))" :key="activity" :project-id="project.id" :activity-id="activity" :can-edit="canEdit" />
<el-dialog :before-close="requestClose" v-if="editing" :model-value="true" :title="$t('维护活动名单')" width="min(650px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="editing = false"><ArtForm v-field-errors="formFeedback" class="identity-form" @submit.prevent="send(`/roster${target ? `/${target}` : ''}`, form, target ? 'PUT' : 'POST')"><p v-if="error" role="alert" class="identity-error">{{ $t(error) }}</p><label>{{ $t("姓名") }}<input name="name" v-model="form.name" required maxlength="100" /></label><label>{{ $t("手机号") }}<input name="phone" v-model="form.phone" maxlength="40" /></label><ResourcePicker :selected-label="form.enterpriseName" name="enterpriseId" :project-id="project.id" v-model="form.enterpriseId" @selected="item=>{if(item)form.enterpriseName=item.name}" kind="ENTERPRISE" :label="$t('关联企业库')" /><label v-if="!form.enterpriseId">{{ $t("企业名称（未关联时填写）") }}<input name="enterpriseName" v-model="form.enterpriseName" maxlength="160" /></label><!-- 职务是名单业务字段，精简布局仍保留可编辑及回传能力。 --><label>{{ $t("职务") }}<input name="position" v-model="form.position" maxlength="100" /></label><label>{{ $t("来源") }}<input name="source" v-model="form.source" maxlength="100" :placeholder="$t('商务局、商会、企业推荐、内部邀请等')" /></label><label v-if="duplicateWarning" class="project-check"><input name="duplicateAcknowledged" v-model="form.duplicateAcknowledged" type="checkbox" />{{ $t("已核对当前活动重复手机号并确认保留") }}</label><button class="primary-action" :disabled="busy">{{ $t("保存为待核验名单") }}</button></ArtForm></el-dialog>
<el-dialog v-if="changing" :model-value="true" :title="$t('核验或变更名单')" width="min(500px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="changing = undefined"><ArtForm v-field-errors="formFeedback" class="identity-form" @submit.prevent="send(`/roster/${changing.id}/state`, { status: nextState, revision: changing.revision, result: '', reason })"><p v-if="error" role="alert" class="identity-error">{{ $t(error) }}</p><p>{{ changing.name }}{{ $t(" · 当前") }}{{ $t(rosterStates[changing.status]) }}</p><label>{{ $t("目标状态") }}<ArtSelect name="status" v-model="nextState"><option v-for="(label, key) in rosterStates" :key="key" :value="key">{{ $t(label) }}</option></ArtSelect></label><button class="primary-action" :disabled="busy">{{ $t("确认变更") }}</button></ArtForm></el-dialog>
<el-dialog v-if="nodeOpen" :model-value="true" :title="$t('添加签到节点')" width="min(500px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="nodeOpen = false"><ArtForm v-field-errors="formFeedback" class="identity-form" @submit.prevent="send('/attendance', { name: nodeName, occursAt: new Date(nodeTime).toISOString(), reason })"><p v-if="error" role="alert">{{ $t(error) }}</p><label>{{ $t("节点名称") }}<input name="name" v-model="nodeName" required maxlength="100" :placeholder="$t('入场、下午签到或签退')" /></label><label>{{ $t("节点时间") }}<ArtDatePicker name="occursAt" v-model="nodeTime" type="datetime-local" required /></label><button class="primary-action" :disabled="busy">{{ $t("保存节点") }}</button></ArtForm></el-dialog>
<el-dialog v-if="marking" :model-value="true" :title="$t('确认人工签到范围')" width="min(550px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="marking = false"><ArtForm v-field-errors="formFeedback" class="identity-form" @submit.prevent="send(`/attendance/${node}`, { rosterIds: checked, status: markStatus, reason: markReason, confirmed })"><p v-if="error" role="alert" class="identity-error">{{ $t(error) }}</p><p>{{ nodes.find(item => item.id === node)?.name }} · {{ checked.length }}{{ $t(" 人：") }}{{ rows.filter(person => checked.includes(person.id)).map(person => person.name).join('、') }}</p><label>{{ $t("签到状态") }}<ArtSelect name="status" v-model="markStatus"><option v-for="(label, key) in attendanceStates" :key="key" :value="key">{{ $t(label) }}</option></ArtSelect></label><OperationReason v-if="correcting" v-model="markReason" :options="['更正签到状态', '补录签到', '核对后调整']" /><label class="project-check"><input name="confirmed" v-model="confirmed" required type="checkbox" />{{ $t("已核实人员及节点范围，确认人工登记") }}</label><button class="primary-action" :disabled="busy || !confirmed">{{ $t("确认登记") }}</button></ArtForm></el-dialog></section></template>



<style scoped>
/* 资料仅在已授权名单中展示，长文本换行，避免覆盖其他字段或误当作页面内容执行。 */
.registration-answer-list { display:grid; gap:8px; }.registration-answer-list dt { color:var(--rs-text-secondary); font-size:var(--rs-font-size-body); margin-top:12px; }.registration-answer-list dd { margin:0; white-space:pre-wrap; overflow-wrap:anywhere; line-height:1.8; }
/* 批量工具保持原活动与节点授权，仅调整菜单中的呈现顺序。 */
.roster-tool-menu{display:grid;gap:2px}.roster-tool-menu button{background:transparent;border:0;color:var(--rs-text);font-size:var(--rs-font-size-body);text-align:left;padding:9px 10px;border-radius:5px;cursor:pointer}.roster-tool-menu button:hover{background:var(--rs-surface-subtle)}.roster-tool-menu button:disabled{opacity:.45;cursor:not-allowed}
</style>
