<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import ArtInputSelect from "../art/ArtInputSelect.vue";
import { dateLocale } from "../../locales";
// 语言只作用于日期和操作提示，不改变业务状态值、记录正文或提交数据。

// 现有业务表单使用 Art 容器，字段名称、原生校验及提交权限沿用本组件的处理。
import { useTransientMessage } from "../../composables/useTransientMessage";
// 保存结果使用统一浮层，刷新列表不挤动正文和弹窗布局。
const notice = useTransientMessage();
import { useFormFeedback } from "../../composables/useFormFeedback";
import AppIcon from "../AppIcon.vue";
import ActionMenu from "../ActionMenu.vue";
import PageState from "../PageState.vue";
import "../../styles/project-module.css";
import { computed, onMounted, ref } from "vue";
import { apiRequest, ApiError } from "../../api/http";
import type { ProjectDetail } from "../../api/projects";
import { localDateTime, type Activity, type Agenda } from "../../api/activities";
import { materialStates } from "../../api/materials";
import ResourcePicker from "./ResourcePicker.vue";
import AgendaCourseware from "./AgendaCourseware.vue";
import AgendaBatchEditor from "./AgendaBatchEditor.vue";
const batchEditing=ref(false);


// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();
/** 授课安排独立归档聘请依据；模块关闭时解释选择器不可用的原因，启用仍走项目模块授权。 */
const props = defineProps<{ project: ProjectDetail; activity: Activity }>();
const rows = ref<Agenda[]>([]), busy = ref(false), error = ref(""), editing = ref(false), id = ref<string>();
const canEdit = computed(() => props.project.canManage && props.project.status === "ACTIVE" && props.activity.status === "PLANNED");
const lecturers = computed(() => props.project.enabledModules.includes("lecturers"));
const labels: Record<string, string> = { CHECKIN: "签到", SPEECH: "致辞", POLICY: "政策宣讲", COURSE: "课程", INTERACTION: "互动" };
// 预设代码继续驱动课程功能；自定义类型按原文保存和回显。
const kindText=computed({get:()=>labels[form.value.kind] || form.value.kind,set:(value:string)=>{form.value.kind=Object.entries(labels).find(([,label])=>label===value)?.[0] || value;}});
const kindOptions=computed(()=>[...Object.values(labels),...rows.value.map(row=>labels[row.kind] || row.kind)]);
const cancelling = ref<Agenda>(), cancelReason = ref("");
const conflictWarning = ref(false);
const form = ref(empty()), confirming = ref<Agenda>(), confirmReason = ref("");
const materials = ref<{ id: string; agenda_id: string; name: string; status: string }[]>([]);
const resources = ref<{ subject_kind: string; snapshot: string }[]>([]);
function empty() { return { name: "", kind: "COURSE", sortOrder: 0, startsAt: localDateTime(props.activity.starts_at), endsAt: localDateTime(props.activity.ends_at), lecturerId: null as string | null, description: "", revision: 0, conflictAcknowledged: false, reason: "" }; }
async function load() { busy.value = true; error.value = ""; try { const data = await apiRequest<{ agenda: Agenda[]; materials: typeof materials.value; resources: { subject_kind: string; snapshot: string }[] }>(`/projects/${props.project.id}/activities/${props.activity.id}`); rows.value = data.agenda; resources.value = data.resources; materials.value = data.materials; } catch (cause) { error.value = formFeedback.message(cause, "议程读取失败。"); } finally { busy.value = false; } }
function edit(row?: Agenda) { conflictWarning.value = false; id.value = row?.id; form.value = row ? { name: row.name, kind: row.kind, sortOrder: row.sort_order, startsAt: localDateTime(row.starts_at), endsAt: localDateTime(row.ends_at), lecturerId: row.lecturer_id, description: row.description, revision: row.revision, conflictAcknowledged: false, reason: "" } : empty(); editing.value = true; }
async function save() { if (busy.value) return; busy.value = true; error.value = ""; try { await apiRequest(`/projects/${props.project.id}/activities/${props.activity.id}/agenda${id.value ? `/${id.value}` : ""}`, { method: id.value ? "PUT" : "POST", body: JSON.stringify({ ...form.value, startsAt: new Date(form.value.startsAt).toISOString(), endsAt: new Date(form.value.endsAt).toISOString() }) }); editing.value = false; notice.value = "议程已保存。"; await load(); } catch (cause) { if (cause instanceof ApiError && cause.code === "LECTURER_CONFLICT") conflictWarning.value = true; error.value = formFeedback.message(cause, "议程保存失败。"); } finally { busy.value = false; } }
async function confirm() { if (!confirming.value || busy.value) return; busy.value = true; error.value = ""; try { await apiRequest(`/projects/${props.project.id}/activities/${props.activity.id}/agenda/${confirming.value.id}/confirm`, { method: "POST", body: JSON.stringify({ revision: confirming.value.revision, reason: confirmReason.value }) }); confirming.value = undefined; notice.value = "授课已确认。"; await load(); } catch (cause) { error.value = formFeedback.message(cause, "授课确认失败。"); } finally { busy.value = false; } }
// 取消保留历史并释放讲师排期；审计自动记录操作者，不要求填写日常说明。
async function cancel() {
  if (!cancelling.value || busy.value) return;
  busy.value = true; error.value = "";
  try {
    await apiRequest(`/projects/${props.project.id}/activities/${props.activity.id}/agenda/${cancelling.value.id}/cancel`, { method: "POST", body: JSON.stringify({ revision: cancelling.value.revision, reason: cancelReason.value }) });
    cancelling.value = undefined; await load();
  } catch (cause) { error.value = formFeedback.message(cause, "取消议程失败。"); }
  finally { busy.value = false; }
}
function snapshotText(text: string) { const row = JSON.parse(text) as { name: string; region: string; profile: { contact: string; phone: string; address: string } }; return `${row.name} · ${row.region} · ${row.profile.contact} ${row.profile.phone} ${row.profile.address}`; }
onMounted(load);
</script>
<template><section class="project-module project-module-subsection" :aria-busy="busy"><header class="project-module-heading"><h3 class="project-module-title"><AppIcon name="list" :size="19" />{{ $t("议程安排") }}</h3><div class="identity-actions"><!-- 单条录入提供常用类型与讲师设置，批量编排保留整表排序。 --><button v-if="canEdit" class="secondary-action" @click="edit()">{{ $t("添加议程") }}</button><button v-if="canEdit" class="secondary-action" @click="batchEditing=true">{{ $t("添加 / 批量编辑议程") }}</button></div></header><p v-if="error" role="alert" class="identity-error">{{ $t(error) }}</p><PageState v-if="busy" compact kind="loading" :title="$t('正在读取议程')" /><PageState v-else-if="!rows.length && !error" compact kind="empty" :title="$t('尚未安排议程')" /><ul v-if="rows.length" class="module-record-list agenda-record-list"><li v-for="row in rows" :key="row.id"><div class="agenda-row-title"><span>{{ row.sort_order }}</span><strong>{{ row.name }}</strong><small>{{ labels[row.kind] ? $t(labels[row.kind]) : row.kind }}</small></div><p v-if="row.cancelled">{{ $t("已取消：") }}{{ row.cancellation_reason }}</p><p>{{ new Date(row.starts_at).toLocaleString(dateLocale()) }} — {{ new Date(row.ends_at).toLocaleString(dateLocale()) }}</p><p>{{ row.description }}</p><p v-if="row.lecturer_id">{{ $t("授课") }}{{ row.confirmed_at ? $t("已确认") : $t("待确认") }}{{ $t("；聘请依据继续在材料页维护，课件可在下方直接关联。") }}</p><ul><li v-for="material in materials.filter(m => m.agenda_id === row.id)" :key="material.id">{{ material.name }} · {{ $t($t(materialStates[material.status]) || material.status) }}</li></ul><AgendaCourseware v-if="lecturers && row.kind === 'COURSE' && row.lecturer_id" :project-id="project.id" :activity-id="activity.id" :agenda-id="row.id" :can-edit="canEdit && !row.cancelled" @updated="load" /><ActionMenu v-if="canEdit && !row.cancelled" :label="row.name+$t('的议程操作')"><template #primary><button class="identity-link" @click="edit(row)">{{ $t("编辑议程") }}</button></template><button v-if="lecturers && row.lecturer_id" class="identity-link" @click="confirming = row; confirmReason = ''">{{ $t("登记授课确认") }}</button><button class="identity-link" @click="cancelling = row; cancelReason = ''">{{ $t("取消议程") }}</button></ActionMenu></li></ul><details v-if="resources.length"><summary>{{ $t("本场资源历史快照") }}</summary><p v-for="(resource, index) in resources" :key="index">{{ snapshotText(resource.snapshot) }}</p></details><el-dialog v-if="editing" :model-value="true" :title="$t('维护议程')" width="min(650px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="editing = false"><ArtForm v-field-errors="formFeedback" class="identity-form" @submit.prevent="save"><p v-if="error" role="alert" class="identity-error">{{ $t(error) }}</p><label>{{ $t("名称") }}<input name="name" v-model="form.name" required maxlength="160" /></label><div class="identity-fields"><label>{{ $t("类型") }}<ArtInputSelect preference-key="agendaKind" name="kind" v-model="kindText" :options="kindOptions" required maxlength="100" /></label><label>{{ $t("开始") }}<ArtDatePicker name="startsAt" v-model="form.startsAt" type="datetime-local" required /></label><label>{{ $t("结束") }}<ArtDatePicker name="endsAt" v-model="form.endsAt" type="datetime-local" required /></label></div><p v-if="!lecturers" role="status">{{ $t("当前项目未启用讲师模块，暂不能选择授课讲师。") }}<RouterLink v-if="project.canManage && project.status === 'ACTIVE'" class="identity-link" :to="{path:'/projects/'+project.id,query:{tab:'activities',activity:activity.id,activityTab:'agenda',adjustModules:'1'}}" @click="editing=false">{{ $t("调整项目模块") }}</RouterLink><span v-else>{{ $t("请联系项目负责人启用讲师模块。") }}</span></p><ResourcePicker name="lecturerId" :project-id="project.id" v-if="lecturers" v-model="form.lecturerId" kind="LECTURER" :label="$t('授课讲师 / 机构（可不选）')" /><label v-if="lecturers && conflictWarning" class="project-check"><input name="conflictAcknowledged" v-model="form.conflictAcknowledged" type="checkbox" />{{ $t("已线下核对并接受讲师时段冲突") }}</label><!-- 讲师排期直接展示，通用说明不再重复录入。 --><button class="primary-action" :disabled="busy">{{ $t("保存议程") }}</button></ArtForm></el-dialog><el-dialog v-if="confirming" :model-value="true" :title="$t('登记授课确认')" width="min(500px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="confirming = undefined"><ArtForm v-field-errors="formFeedback" class="identity-form" @submit.prevent="confirm"><p v-if="error" role="alert">{{ $t(error) }}</p><button class="primary-action" :disabled="busy">{{ $t("确认授课安排") }}</button></ArtForm></el-dialog><el-dialog v-if="cancelling" :model-value="true" :title="$t('取消议程')" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="cancelling = undefined"><ArtForm v-field-errors="formFeedback" class="identity-form" @submit.prevent="cancel"><p>{{ $t("释放本议程讲师排期，保留已有文件与评价，停止接收关联问卷。") }}</p><p v-if="error" role="alert">{{ $t(error) }}</p><button class="primary-action" :disabled="busy">{{ $t("确认取消") }}</button></ArtForm></el-dialog><AgendaBatchEditor v-if="batchEditing && canEdit" :project="project" :activity="activity" :rows="rows" @close="batchEditing=false" @saved="batchEditing=false;notice='议程已保存。';load()" /></section></template>



