<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { dateLocale } from "../../locales";
// 语言只作用于日期和操作提示，不改变业务状态值、记录正文或提交数据。

// 现有业务表单使用 Art 容器，字段名称、原生校验及提交权限沿用本组件的处理。
// 列表新打开时采用当前员工默认条数，分页查询仍由原接口校验权限。
import { useDefaultPageSize } from "../../composables/useUserPreferences";
import { useRecordFocus } from "../../composables/useRecordFocus";
import { projectActivityKey } from "../../composables/useActivitySelection";
import { useTransientMessage } from "../../composables/useTransientMessage";
import { useFormFeedback } from "../../composables/useFormFeedback";
import { computed, inject, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { apiRequest } from "../../api/http";
import { activityApi, activityTypeName, activityDelivery, deliveryModes, activityStates, type Activity } from "../../api/activities";
import type { ProjectDetail } from "../../api/projects";
import PaginationControl from "../PaginationControl.vue";
import AppIcon from "../AppIcon.vue";
import PageState from "../PageState.vue";
import OperationReason from "../OperationReason.vue";
import { activityLocation, activityEditorLocation, workspaceReturn } from "../../composables/useWorkspaceNavigation";
import ProjectMaterialsPanel from "./ProjectMaterialsPanel.vue";
import ActivityEditorDialog from "./ActivityEditorDialog.vue";
import ActivityAgendaPanel from "./ActivityAgendaPanel.vue";
import ActivityDocumentPanel from "./ActivityDocumentPanel.vue";
import ActivityPartnersPanel from "./ActivityPartnersPanel.vue";
import ActivityRegistrationDialog from "./ActivityRegistrationDialog.vue";
import ProjectRosterPanel from "./ProjectRosterPanel.vue";
import ProjectEvaluationPanel from "./ProjectEvaluationPanel.vue";
import "../../styles/project-module.css";

/** 活动列表只负责选场；议程、名单、签到和评价在单场工作区共享真实活动标识。 */
const props = defineProps<{ project: ProjectDetail; standalone?: boolean }>();
const emit = defineEmits<{ context: [activity: Activity | undefined] }>();
const route = useRoute(), router = useRouter();
const formFeedback = useFormFeedback(), notice = useTransientMessage();
const currentActivity = inject(projectActivityKey, ref(""));
const rows = ref<Activity[]>([]), busy = ref(false), error = ref("");
const editing = ref(false), target = ref<Activity>(), copying = ref(false), registration = ref<Activity>();
const stateItem = ref<Activity>(), state = ref("COMPLETED"), reason = ref(""), result = ref("");
const page = ref(Math.max(0,Number(route.query.activityPage)||0)), pageSize = useDefaultPageSize(), search = ref(typeof route.query.activitySearch === "string" ? route.query.activitySearch : "");
// 列表上下文写入地址，返回项目活动列表后恢复筛选位置。
watch([search, page], () => { void router.replace({query:{...route.query,activitySearch:search.value||undefined,activityPage:page.value||undefined}}); });
const focusId = useRecordFocus(busy);
const selected = computed(() => rows.value.find(item => item.id === currentActivity.value));
const canEdit = computed(() => props.project.canManage && props.project.status === "ACTIVE" && props.project.enabledModules.includes("activities"));
const filtered = computed(() => rows.value.filter(item => item.name.toLowerCase().includes(search.value.trim().toLowerCase())));
const visibleRows = computed(() => filtered.value.slice(page.value * pageSize.value, (page.value + 1) * pageSize.value));
watch(selected, value => emit("context", value), { immediate: true });
let createPending = route.query.create === "1";
const sections = computed(() => [
  // 活动方案与议程靠前，归档材料始终位于最后。
  { id: "plan", name: "活动方案", icon: "file" },
  { id: "agenda", name: "议程安排", icon: "list" },
  ...(["roster", "attendance", "evaluation"] as const).filter(id => props.project.enabledModules.includes(id)).map(id => ({ id, name: { roster: "报名与名单", attendance: "现场签到", evaluation: "活动评价" }[id], icon: { roster: "users", attendance: "check-square", evaluation: "sparkle" }[id] })),
  { id: "materials", name: "本场材料", icon: "file" },
]);
// 历史直链未携带场次时，先选场再进入原本请求的分区，不能静默选择第一场。
const section = computed(() => typeof route.query.activityTab === "string" ? route.query.activityTab : "agenda");
const validSection = computed(() => sections.value.some(item => item.id === section.value));
// 所有入口统一使用活动工作页，保留来源项目或模块的返回位置；读写仍使用同一场次及权限。
function chooseActivity(item: Activity, subsection = section.value) { void router.push(activityLocation(route, props.project.id, item.id, subsection)); }
function backToList() { void router.push(props.standalone ? workspaceReturn(route).startsWith('/projects/')?{path:`/activities/${props.project.id}`,query:{returnTo:workspaceReturn(route)}}:workspaceReturn(route) : { query: { ...route.query, tab: "activities", activity: undefined, activityTab: undefined, focus: undefined } }); }
function paginate(next: number, size: number) { page.value = next; pageSize.value = size; }
function editActivity(item?: Activity, copy = false) { target.value = item; copying.value = copy; editing.value = true; }
function changeState(item: Activity) { stateItem.value = item; state.value = item.status === "PLANNED" ? "COMPLETED" : "PLANNED"; reason.value = ""; result.value = item.result; }
function localTime(value: string) { return new Date(value).toLocaleString(dateLocale(), { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }); }
async function load() { busy.value = true; error.value = ""; try { rows.value = await activityApi.list(props.project.id); if (createPending && !currentActivity.value && canEdit.value) { createPending = false; editActivity(); } } catch (cause) { error.value = formFeedback.message(cause, "活动读取失败。"); } finally { busy.value = false; } }
async function savedActivity(id: string) { editing.value = false; notice.value = "活动已保存，可继续安排议程。"; await load(); const saved = rows.value.find(item => item.id === id); if (saved) chooseActivity(saved, "agenda"); }
async function saveState() {
  if (!stateItem.value || busy.value) return;
  busy.value = true; error.value = "";
  try { await apiRequest(`/projects/${props.project.id}/activities/${stateItem.value.id}/state`, { method: "POST", body: JSON.stringify({ status: state.value, revision: stateItem.value.revision, reason: reason.value, result: result.value }) }); stateItem.value = undefined; notice.value = "活动状态已更新。"; await load(); }
  catch (cause) { error.value = formFeedback.message(cause, "活动状态更新失败。"); }
  finally { busy.value = false; }
}
onMounted(load);
</script>

<template>
  <section class="activity-center" :aria-busy="busy">
    <p v-if="error" role="alert" class="identity-error">{{ $t(error) }} <button class="identity-link" @click="load">{{ $t("重试") }}</button></p>
    <PageState v-if="busy" kind="loading" :title="$t('正在读取活动')" />
    <template v-else-if="selected">
      <button class="activity-back identity-link" @click="backToList"><AppIcon name="chevron-left" :size="16" />{{ $t("全部活动") }}</button>
      <header class="activity-workspace-heading">
        <div class="activity-heading-copy"><div class="activity-eyebrow">{{ $t(activityTypeName(selected.kind)) }} · {{ $t(deliveryModes[$t(activityDelivery(selected))]) }}<span class="module-status" :data-state="selected.status">{{ $t(activityStates[selected.status]) }}</span></div><h2>{{ selected.name }}</h2><p>{{ localTime(selected.starts_at) }} — {{ localTime(selected.ends_at) }} <span v-if="selected.region">· {{ selected.region }}</span></p></div>
        <div class="activity-main-actions">
          <RouterLink class="secondary-action" :to="activityEditorLocation(route, project.id, selected.id, 'venue-layout')">{{ $t("编辑本场布置") }}</RouterLink><RouterLink v-if="project.enabledModules.includes('roster')" class="secondary-action" :to="activityEditorLocation(route, project.id, selected.id, 'registration-design')">{{ $t("报名设计") }}</RouterLink>
          <button v-if="project.enabledModules.includes('roster')" class="secondary-action" @click="registration = selected"><AppIcon name="qr" :size="15" />{{ $t("报名码") }}</button>
          <!-- 切换分区时收起旧菜单，避免移动端浮层挡住议程导航。 -->
          <el-popover :key="route.fullPath" placement="bottom-end" trigger="click" :width="190"><template #reference><button class="secondary-action" :aria-label="$t('活动更多操作')"><AppIcon name="more" :size="18" />{{ $t("更多") }}</button></template><div class="activity-menu"><RouterLink :to="activityLocation(route, project.id, selected.id, 'materials')">{{ $t("归档本场材料") }}</RouterLink><button v-if="canEdit && selected.status === 'PLANNED'" @click="editActivity(selected)">{{ $t("编辑活动") }}</button><button v-if="canEdit" @click="editActivity(selected, true)">{{ $t("复制活动计划") }}</button><button v-if="canEdit" @click="changeState(selected)">{{ $t("变更状态") }}</button><button @click="load">{{ $t("刷新活动") }}</button></div></el-popover>
        </div>
      </header>
      <nav class="activity-section-nav" :aria-label="$t('当前活动分区')"><RouterLink v-for="item in sections" :key="item.id" :to="activityLocation(route, project.id, selected.id, item.id)" :class="{selected:section === item.id}" :aria-current="section === item.id ? 'page' : undefined"><AppIcon :name="item.icon" :size="16" />{{ $t(item.name) }}</RouterLink></nav>
      <div class="activity-workspace-content"><PageState v-if="!validSection" kind="forbidden" :title="$t('此项目未启用该活动分区')" /><!-- 议程与本场组织职责同属活动事实，保留既有合作单位维护及快照，不因导航重排丢失入口。 --><ActivityDocumentPanel v-else-if="section === 'plan'" :key="selected.id" :project="project" :activity="selected" kind="PLAN" /><div v-else-if="section === 'agenda'" :key="selected.id"><ActivityAgendaPanel :project="project" :activity="selected" /><ActivityPartnersPanel :project-id="project.id" :activity-id="selected.id" :can-edit="canEdit" /></div><ProjectMaterialsPanel v-else-if="section === 'materials'" :key="`materials-${selected.id}`" :project="project" :activity-id="selected.id" /><ProjectRosterPanel v-else-if="section === 'roster' || section === 'attendance'" :key="`${selected.id}-${section}`" :project="project" :attendance-mode="section === 'attendance'" embedded /><div v-else-if="section === 'evaluation'" :key="selected.id">
        <ProjectEvaluationPanel :project="project" embedded />
        <ActivityDocumentPanel :project="project" :activity="selected" kind="EVALUATION" />
      </div></div>
    </template>
    <template v-else>
      <header class="activity-list-heading"><div><h2>{{ $t("活动中心 ") }}<span>{{ rows.length }}</span></h2><p>{{ $t("选定一场活动，集中处理议程、人员和现场执行。") }}</p></div><button v-if="canEdit" class="primary-action" @click="editActivity()"><AppIcon name="plus" :size="16" />{{ $t("新建活动") }}</button></header>
      <p v-if="currentActivity && !error" class="activity-scope-notice" role="status">{{ $t("原活动不存在或已不可访问，请重新选择场次。") }}</p><p v-else-if="route.query.activityTab" class="activity-scope-notice" role="status">{{ $t("请先选择一场活动，再查看") }}{{ sections.find(item=>item.id===section)?.name || $t("活动内容") }}。</p>
      <div v-if="rows.length" class="activity-list-toolbar"><label><AppIcon name="search" :size="16" /><input v-model="search" :aria-label="$t('搜索活动')" :placeholder="$t('搜索活动名称…')" @input="page=0" /></label><button class="identity-link" @click="load">{{ $t("刷新") }}</button></div>
      <PageState v-if="!rows.length && !error" kind="empty" :title="$t('尚无活动')" :description="$t('新建活动后，在同一工作区安排议程、管理人员和跟踪结果。')" />
      <PageState v-else-if="!filtered.length && !error" kind="empty" :title="$t('没有匹配的活动')" />
      <div v-else class="identity-table-scroll"><ArtNativeTable scope="components/projects/ProjectActivitiesPanel.vue:4605" class="identity-table activity-list"><thead><tr><th>{{ $t("活动") }}</th><th>{{ $t("时间与地区") }}</th><th>{{ $t("状态") }}</th><th class="activity-action-heading">{{ $t("操作") }}</th></tr></thead><tbody><tr v-for="item in visibleRows" :key="item.id" :id="'record-'+item.id" :class="{'focused-record':focusId()===item.id}"><td><button class="activity-name" @click="chooseActivity(item)">{{ item.name }}</button><p>{{ $t(activityTypeName(item.kind)) }} · {{ $t(deliveryModes[$t(activityDelivery(item))]) }} · {{ item.capacity === null ? $t("人数不限") : $t("{0} 人",[item.capacity]) }}</p></td><td>{{ localTime(item.starts_at) }}<p>{{ item.region || $t("未填写地区") }}</p></td><td><span class="module-status" :data-state="item.status">{{ $t(activityStates[item.status]) }}</span></td><td><div class="activity-row-actions"><button v-if="project.enabledModules.includes('roster')" class="identity-link" @click="chooseActivity(item, 'roster')">{{ $t("名单") }}</button><button v-if="project.enabledModules.includes('roster')" class="identity-link" @click="registration=item">{{ $t("报名码") }}</button><button v-if="project.enabledModules.includes('attendance')" class="identity-link" @click="chooseActivity(item, 'attendance')">{{ $t("签到") }}</button><button v-if="canEdit" class="identity-link" @click="editActivity(item,true)">{{ $t("复制") }}</button><button class="secondary-action" @click="chooseActivity(item)">{{ $t("进入活动") }}<AppIcon name="arrow" :size="15" /></button><el-popover placement="bottom-end" trigger="click" :width="190"><template #reference><button class="activity-more" :aria-label="item.name+$t('更多操作')"><AppIcon name="more" :size="18" /></button></template><div class="activity-menu"><RouterLink :to="activityEditorLocation(route, project.id, item.id, 'venue-layout')">{{ $t("编辑本场布置") }}</RouterLink><RouterLink v-if="project.enabledModules.includes('roster')" :to="activityEditorLocation(route, project.id, item.id, 'registration-design')">{{ $t("报名页面设计") }}</RouterLink><button v-if="canEdit && item.status === 'PLANNED'" @click="editActivity(item)">{{ $t("编辑活动") }}</button><button v-if="canEdit" @click="changeState(item)">{{ $t("变更状态") }}</button><RouterLink :to="activityLocation(route, project.id, item.id, 'materials')">{{ $t("归档本场材料") }}</RouterLink></div></el-popover></div></td></tr></tbody></ArtNativeTable></div>
      <PaginationControl v-if="filtered.length" :page="page" :page-size="pageSize" :total="filtered.length" @change="paginate" />
    </template>
    <ActivityRegistrationDialog v-if="registration" :project-id="project.id" :activity="registration" :can-manage="canEdit && registration.status === 'PLANNED'" @close="registration=undefined" />
    <ActivityEditorDialog v-if="editing" :project-id="project.id" :default-region="project.region" :item="target" :copy="copying" @close="editing=false" @saved="savedActivity" />
    <el-dialog v-if="stateItem" :model-value="true" :title="$t('活动状态变更')" width="min(520px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="stateItem=undefined"><ArtForm v-field-errors="formFeedback" class="identity-form" @submit.prevent="saveState"><p v-if="error" class="identity-error" role="alert">{{ $t(error) }}</p><label>{{ $t("目标状态") }}<ArtSelect name="state" v-model="state"><option v-for="(label,value) in activityStates" :key="value" :value="value">{{ $t(label) }}</option></ArtSelect></label><!-- 状态变更自动审计，不重复收集通用备注；重新开启仍保留授权原因。 --><OperationReason v-if="stateItem.status !== 'PLANNED' && state === 'PLANNED'" v-model="reason" :options="['补录资料','更正记录','继续执行']" /><button class="primary-action" :disabled="busy">{{ $t("确认状态变更") }}</button></ArtForm></el-dialog>
  </section>
</template>

<style scoped>
/* 列表和单场工作区互斥展示，不在活动列表下继续叠放议程与重复入口。 */
.activity-center{min-width:0}.activity-list-heading,.activity-workspace-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:20px}.activity-list-heading h2,.activity-workspace-heading h2{font-size:21px;letter-spacing:-.45px;margin:0;line-height:1.5}.activity-list-heading h2 span{font-size:var(--rs-font-size-body);font-weight:500;color:var(--rs-text-secondary);margin-left:8px}.activity-list-heading p,.activity-workspace-heading p{color:var(--rs-text-secondary);font-size:var(--rs-font-size-body);line-height:1.6;margin:6px 0 0}.activity-list-toolbar{display:flex;justify-content:space-between;gap:20px;align-items:center;margin-top:24px;margin-bottom:8px}.activity-list-toolbar label{display:flex;align-items:center;gap:8px;color:var(--rs-text-secondary);max-width:360px;flex:1}.activity-list-toolbar input{width:100%;min-width:0;border:0;background:transparent;padding:7px 0;outline-offset:3px}.activity-list{width:100%}.activity-list th,.activity-list td{padding:15px 12px}.activity-list td:first-child{min-width:160px}.activity-list td p{font-size:var(--rs-font-size-body);line-height:1.5;margin:5px 0 0}.activity-name{border:0;background:transparent;padding:0;color:var(--rs-text);font-weight:600;text-align:left;line-height:1.6;cursor:pointer}.activity-name:hover{color:var(--rs-primary)}.activity-action-heading{text-align:right}.activity-row-actions,.activity-main-actions{display:flex;gap:8px;align-items:center;justify-content:flex-end;white-space:nowrap}.activity-row-actions .secondary-action{display:flex;gap:8px;align-items:center}.activity-more{border:0;border-radius:5px;background:transparent;color:var(--rs-text-secondary);width:28px;height:30px;display:grid;place-items:center;cursor:pointer}.activity-more:hover{background:var(--rs-surface-subtle)}.activity-menu{display:grid;gap:2px}.activity-menu button,.activity-menu a{display:block;text-align:left;padding:9px 10px;border:0;border-radius:5px;background:transparent;font-size:var(--rs-font-size-body);color:var(--rs-text);cursor:pointer;text-decoration:none}.activity-menu button:hover,.activity-menu a:hover{background:var(--rs-surface-subtle)}.activity-back{display:flex;align-items:center;gap:4px;margin-bottom:18px;font-size:var(--rs-font-size-body)}.activity-eyebrow{display:flex;align-items:center;gap:12px;color:var(--rs-text-secondary);font-size:var(--rs-font-size-body);margin-bottom:7px}.activity-heading-copy{min-width:0}.activity-heading-copy h2{overflow-wrap:anywhere}.activity-section-nav{display:flex;gap:24px;overflow-x:auto;white-space:nowrap;border-bottom:1px solid var(--rs-border);margin-top:23px}.activity-section-nav a{display:flex;align-items:center;gap:7px;padding:12px 0;color:var(--rs-text-secondary);font-size:var(--rs-font-size-body);border-bottom:2px solid transparent}.activity-section-nav a.selected{color:var(--rs-text);border-bottom-color:var(--rs-primary);font-weight:600}.activity-workspace-content{padding-top:22px;min-width:0}.activity-workspace-content :deep(.project-module-subsection){margin-top:0;padding-top:0;border-top:0}.activity-scope-notice{font-size:var(--rs-font-size-body);background:var(--rs-surface-subtle);color:var(--rs-text-secondary);padding:12px;border-radius:6px;margin:18px 0}.activity-workspace-content :deep(.project-module-heading){align-items:flex-start}.activity-workspace-content :deep(.project-module-heading>.identity-actions){margin-left:auto}
@media(max-width:700px){.activity-list-heading,.activity-workspace-heading{gap:14px;flex-wrap:wrap}.activity-list-heading h2,.activity-workspace-heading h2{font-size:19px}.activity-main-actions{justify-content:flex-start}.activity-section-nav{gap:20px;margin-top:16px}.activity-row-actions{gap:4px}.activity-list th,.activity-list td{padding:12px 8px}.activity-list-toolbar{margin-top:16px}}
</style>
