<script setup lang="ts">
import { useTransientMessage } from "../../composables/useTransientMessage";
// 保存结果使用统一浮层，刷新列表不挤动正文和弹窗布局。
const notice = useTransientMessage();
import { useFormFeedback } from "../../composables/useFormFeedback";
import PaginationControl from "../PaginationControl.vue";
import AppIcon from "../AppIcon.vue";
import "../../styles/project-module.css";
import { computed, onMounted, ref } from "vue";
import { apiRequest } from "../../api/http";
import { activityApi, activityTypeName, activityDelivery, deliveryModes, activityStates, type Activity } from "../../api/activities";
import type { ProjectDetail } from "../../api/projects";
import ActivityEditorDialog from "./ActivityEditorDialog.vue";
import ActivityAgendaPanel from "./ActivityAgendaPanel.vue";
import PageState from "../PageState.vue";
import OperationReason from "../OperationReason.vue";
import ActivityRegistrationDialog from "./ActivityRegistrationDialog.vue";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();
/** 活动状态与项目状态共同限制编辑，关闭或取消后页面仍可读取历史资料。 */
const props = defineProps<{ project: ProjectDetail; lecturersOnly?: boolean }>();
// 报名入口只出现在同时启用名单的活动模块，公开接口仍由服务端重新核验。
const registration = ref<Activity>();
const copying = ref(false);
const rows = ref<Activity[]>([]), busy = ref(false), error = ref(""), editing = ref(false), target = ref<Activity>(), selected = ref<Activity>(), stateItem = ref<Activity>(), state = ref("COMPLETED"), reason = ref(""), result = ref("");
const page = ref(0), pageSize = ref(10);
// 活动接口提供项目内完整列表，仅渲染当前显示页，讲师安排沿用同一分页。
const visibleRows = computed(() => rows.value.slice(page.value * pageSize.value, (page.value + 1) * pageSize.value));
function paginate(next: number, size: number) { page.value = next; pageSize.value = size; }
const canEdit = computed(() => props.project.canManage && props.project.status === "ACTIVE");
async function load() { busy.value = true; error.value = ""; try { rows.value = await activityApi.list(props.project.id); if (selected.value) selected.value = rows.value.find(row => row.id === selected.value?.id); } catch (cause) { error.value = formFeedback.message(cause, "活动读取失败。"); } finally { busy.value = false; } }
async function saveState() { if (!stateItem.value || busy.value) return; busy.value = true; error.value = ""; try { await apiRequest(`/projects/${props.project.id}/activities/${stateItem.value.id}/state`, { method: "POST", body: JSON.stringify({ status: state.value, revision: stateItem.value.revision, reason: reason.value, result: result.value }) }); stateItem.value = undefined; notice.value = "活动状态已更新。"; await load(); } catch (cause) { error.value = formFeedback.message(cause, "活动状态更新失败。"); } finally { busy.value = false; } }
onMounted(load);
</script>
<template><section class="project-module" :aria-busy="busy"><header class="project-module-heading"><h2 class="project-module-title"><AppIcon :name="lecturersOnly ? 'graduation' : 'calendar'" :size="20" />{{ lecturersOnly ? '讲师授课安排' : '活动场次' }}</h2><div class="identity-actions"><button v-if="canEdit && !lecturersOnly" class="primary-action" @click="target = undefined; copying = false; editing = true">新建活动</button><button class="secondary-action" :disabled="busy" @click="load">刷新</button></div></header><p v-if="error" role="alert" class="identity-error">{{ error }}</p><PageState v-if="busy" kind="loading" title="正在读取活动" /><PageState v-else-if="!rows.length && !error" kind="empty" title="尚无活动" /><div v-else class="identity-table-scroll"><table class="identity-table"><thead><tr><th>活动</th><th>时间 / 地区</th><th>状态 / 容量</th><th>操作</th></tr></thead><tbody><tr v-for="item in visibleRows" :key="item.id"><td><strong>{{ item.name }}</strong><p>{{ activityTypeName(item.kind) }} · {{ deliveryModes[activityDelivery(item)] }}</p></td><td>{{ new Date(item.starts_at).toLocaleString('zh-CN') }}<p>{{ item.region }}</p></td><td><span class="module-status" :data-state="item.status">{{ activityStates[item.status] }}</span><p>{{ item.capacity === null ? '人数不限' : `${item.capacity} 人` }}</p></td><td><div class="identity-actions"><button class="identity-link" @click="selected = item">议程与讲师</button><button v-if="!lecturersOnly && project.enabledModules.includes('roster')" class="identity-link" @click="registration = item">报名码</button><button v-if="canEdit && item.status === 'PLANNED' && !lecturersOnly" class="identity-link" @click="target = item; copying = false; editing = true">编辑</button><button v-if="canEdit && !lecturersOnly" class="identity-link" @click="target = item; copying = true; editing = true">复制活动计划</button><button v-if="canEdit && !lecturersOnly" class="identity-link" @click="stateItem = item; state = item.status === 'PLANNED' ? 'COMPLETED' : 'PLANNED'; reason = ''; result = item.result">变更状态</button></div></td></tr></tbody></table></div><PaginationControl v-if="rows.length" :page="page" :page-size="pageSize" :total="rows.length" :busy="busy" @change="paginate" /><ActivityRegistrationDialog v-if="registration" :project-id="project.id" :activity="registration" :can-manage="canEdit && registration.status === 'PLANNED'" @close="registration = undefined" /><ActivityAgendaPanel v-if="selected" :key="selected.id" :project="project" :activity="selected" /><ActivityEditorDialog v-if="editing" :project-id="project.id" :item="target" :copy="copying" @close="editing = false" @saved="editing = false; notice = '活动已保存。'; load()" /><el-dialog v-if="stateItem" :model-value="true" title="活动状态变更" width="min(520px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="stateItem = undefined"><form v-field-errors="formFeedback" class="identity-form" @submit.prevent="saveState"><p v-if="error" class="identity-error" role="alert">{{ error }}</p><label>目标状态<select name="state" v-model="state"><option v-for="(label, value) in activityStates" :key="value" :value="value">{{ label }}</option></select></label><label>备注（选填）<textarea name="result" v-model="result" maxlength="3000" /></label><OperationReason v-if="stateItem.status !== 'PLANNED' && state === 'PLANNED'" v-model="reason" :options="['补录资料', '更正记录', '继续执行']" /><button class="primary-action" :disabled="busy">确认状态变更</button></form></el-dialog></section></template>

