<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import ArtInputSelect from "../art/ArtInputSelect.vue";
// 现有业务表单使用 Art 容器，字段名称、原生校验及提交权限沿用本组件的处理。
import SpreadsheetLayoutButton from "./SpreadsheetLayoutButton.vue";
import { useRecordFocus } from "../../composables/useRecordFocus";
import { useFormExit } from "../../composables/useFormExit";
import { useTransientMessage } from "../../composables/useTransientMessage";
// 保存结果使用统一浮层，刷新列表不挤动正文和弹窗布局。
const notice = useTransientMessage();
import { useFormFeedback } from "../../composables/useFormFeedback";
import AppIcon from "../AppIcon.vue";
import ActionMenu from "../ActionMenu.vue";
import "../../styles/project-module.css";
import PageState from "../PageState.vue";
// 日常保存不再要求填写操作原因，操作者、时间和前后值仍由服务端审计。
import { computed, onMounted, ref } from "vue";
import { apiRequest, downloadArchive } from "../../api/http";
import type { ProjectDetail } from "../../api/projects";
import ResourcePicker from "./ResourcePicker.vue";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();
/** 服务记录可脱离活动存在，多家企业各自保存快照，后续任务通过来源服务关联。 */
const props = defineProps<{ project: ProjectDetail; recordId?: string; readOnly?: boolean }>();
interface Service { id: string; name: string; service_type: string; enterprises: string[]; experts: string[]; contact: string; situation: string; problem: string; objective: string; diagnosis: string; advice: string; feedback: string; result: string; status: string; revision: number }
const rows = ref<Service[]>([]), busy = ref(false), error = ref(""), editing = ref(false), target = ref<string>(), enterprise = ref<string | null>(null), expert = ref<string | null>(null), taskSource = ref<Service>(), taskReason = ref("");
const states: Record<string, string> = { PLANNED: "计划中", EXECUTED: "已执行", FOLLOWING: "跟踪中", CLOSED: "已闭环" };
const fields = { contact: "联系人", situation: "企业现状", problem: "问题", objective: "辅导目标", diagnosis: "现场诊断", advice: "建议与后续安排", feedback: "企业反馈", result: "完成结果" };
const form = ref(empty());
// 结项风险落到具体服务记录，诊断和跟踪字段直接展示，避免折叠录入。
const focusId = useRecordFocus(busy);
const {requestClose,reset} = useFormExit(()=>form.value,()=>{editing.value=false;});
const fieldGroups = [{name:"需求与目标",keys:["situation","problem"] as const},{name:"诊断与后续跟踪",keys:["diagnosis","advice","feedback","result"] as const}];
// 项目详情的服务摘要也禁止生成后续任务，维护统一进入执行工作区；接口授权仍由服务端复核。
const canEdit = computed(() => !props.readOnly && props.project.canManage && props.project.status === "ACTIVE");
function empty() { return { name: "", serviceType: "", enterpriseIds: [] as string[], expertIds: [] as string[], contact: "", situation: "", problem: "", objective: "", diagnosis: "", advice: "", feedback: "", result: "", status: "PLANNED", revision: 0, reason: "" }; }
async function load() { busy.value = true; error.value = ""; try { const items = await apiRequest<Service[]>(`/projects/${props.project.id}/enterprise-services`); rows.value = props.recordId ? items.filter(item=>item.id===props.recordId) : items; } catch (cause) { error.value = formFeedback.message(cause, "企业服务读取失败。"); } finally { busy.value = false; } }
function edit(item?: Service) { target.value = item?.id; form.value = item ? { name: item.name, serviceType: item.service_type, enterpriseIds: [...item.enterprises], expertIds: [...item.experts], contact: item.contact, situation: item.situation, problem: item.problem, objective: item.objective, diagnosis: item.diagnosis, advice: item.advice, feedback: item.feedback, result: item.result, status: item.status, revision: item.revision, reason: "" } : empty(); enterprise.value = null; expert.value = null; reset(); editing.value = true; }
async function save() { if (busy.value) return; busy.value = true; error.value = ""; try { await apiRequest(`/projects/${props.project.id}/enterprise-services${target.value ? `/${target.value}` : ""}`, { method: target.value ? "PUT" : "POST", body: JSON.stringify(form.value) }); editing.value = false; notice.value = "企业服务已保存。"; await load(); } catch (cause) { error.value = formFeedback.message(cause, "企业服务保存失败。"); } finally { busy.value = false; } }
async function task() { if (!taskSource.value || busy.value) return; busy.value = true; error.value = ""; try { await apiRequest(`/projects/${props.project.id}/enterprise-services/${taskSource.value.id}/task`, { method: "POST", body: JSON.stringify({ revision: taskSource.value.revision, reason: taskReason.value }) }); taskSource.value = undefined; notice.value = "任务已生成。"; await load(); } catch (cause) { error.value = formFeedback.message(cause, "生成任务失败。"); } finally { busy.value = false; } }
/** 导出沿用服务端项目及专用模块授权，覆盖当前项目服务记录。 */
async function exportRows() { busy.value = true; error.value = ""; try { await downloadArchive(`/projects/${props.project.id}/export?kind=SERVICES`, "企业服务.xlsx"); } catch (cause) { error.value = formFeedback.message(cause, "导出失败。"); } finally { busy.value = false; } }
onMounted(load);
</script>
<template><section class="project-module" :aria-busy="busy"><header class="project-module-heading"><h2 class="project-module-title"><AppIcon name="building" :size="20" />{{ $t("企业服务与辅导") }}</h2><ActionMenu :label="$t('企业服务更多操作')"><template #primary><button v-if="canEdit && !recordId" class="primary-action" @click="edit()">{{ $t("新建服务记录") }}</button></template><SpreadsheetLayoutButton kind="SERVICES" /><button class="identity-link" :disabled="busy" @click="exportRows">{{ $t("导出服务记录") }}</button><button class="identity-link" :disabled="busy" @click="load">{{ $t("刷新") }}</button></ActionMenu></header><p v-if="error" role="alert" class="identity-error">{{ $t(error) }}</p><PageState v-if="busy" kind="loading" :title="$t('正在读取企业服务')" /><PageState v-else-if="!rows.length && !error" kind="empty" :title="$t('暂无企业服务记录')" /><article v-for="item in rows" :key="item.id" :id="'record-'+item.id" :class="{'focused-record':focusId()===item.id}" class="project-preset-row"><h3>{{ item.name }}<span class="module-status" :data-state="item.status">{{ $t(states[item.status]) }}</span></h3><p>{{ item.service_type }} · {{ item.enterprises.length }}{{ $t(" 家企业") }}</p><dl class="project-summary-fields"><div v-for="(label, key) in fields" :key="key"><dt>{{ $t(label) }}</dt><dd>{{ item[key] || $t("未填写") }}</dd></div></dl><div v-if="canEdit" class="identity-actions"><button class="identity-link" @click="edit(item)">{{ $t("维护服务记录") }}</button><button class="identity-link" @click="taskSource = item; taskReason = ''">{{ $t("生成后续任务") }}</button></div></article><el-dialog :before-close="requestClose" v-if="editing" :model-value="true" :title="$t('维护企业服务')" width="min(760px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="editing = false"><ArtForm v-field-errors="formFeedback" class="identity-form" @submit.prevent="save"><p v-if="error" role="alert" class="identity-error">{{ $t(error) }}</p><label>{{ $t("记录名称") }}<input name="name" v-model="form.name" required maxlength="160" /></label><label>{{ $t("服务类型") }}<ArtInputSelect preference-key="serviceType" name="serviceType" v-model="form.serviceType" :options="['上门辅导','政策咨询','业务培训','问题协调',...rows.map(row=>row.service_type)]" required maxlength="100" /></label><ResourcePicker :project-id="project.id" v-model="enterprise" kind="ENTERPRISE" :label="$t('目标企业')" /><button type="button" class="secondary-action" :disabled="!enterprise" @click="enterprise && !form.enterpriseIds.includes(enterprise) && form.enterpriseIds.push(enterprise); enterprise = null">{{ $t("加入目标企业") }}</button><p>{{ $t("已关联 ") }}{{ form.enterpriseIds.length }}{{ $t(" 家企业") }}</p><ResourcePicker :project-id="project.id" v-model="expert" kind="LECTURER" :label="$t('参与专家')" /><button type="button" class="secondary-action" :disabled="!expert" @click="expert && !form.expertIds.includes(expert) && form.expertIds.push(expert); expert = null">{{ $t("加入参与专家") }}</button><p>{{ $t("已关联 ") }}{{ form.expertIds.length }}{{ $t(" 位专家 / 机构") }}</p><section v-for="group in fieldGroups" :key="group.name"><h3>{{ group.name }}</h3><label v-for="key in group.keys" :key="key">{{ $t(fields[key]) }}<textarea :name="key" v-model="form[key]" maxlength="3000" /></label></section><label>{{ $t("状态") }}<ArtSelect name="status" v-model="form.status"><option v-for="(label, key) in states" :key="key" :value="key">{{ $t(label) }}</option></ArtSelect></label><button class="primary-action" :disabled="busy">{{ $t("保存服务记录") }}</button></ArtForm></el-dialog><el-dialog v-if="taskSource" :model-value="true" :title="$t('生成后续任务')" width="min(520px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="taskSource = undefined"><ArtForm v-field-errors="formFeedback" class="identity-form" @submit.prevent="task"><p>{{ $t("来源：") }}{{ taskSource.name }}</p><p v-if="error" role="alert">{{ $t(error) }}</p><button class="primary-action" :disabled="busy">{{ $t("确认生成") }}</button></ArtForm></el-dialog></section></template>

