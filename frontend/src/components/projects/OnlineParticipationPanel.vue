<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
// 现有业务表单使用 Art 容器，字段名称、原生校验及提交权限沿用本组件的处理。
import SpreadsheetLayoutButton from "./SpreadsheetLayoutButton.vue";
// 列表新打开时采用当前员工默认条数，分页查询仍由原接口校验权限。
import { useDefaultPageSize } from "../../composables/useUserPreferences";
import { useTransientMessage } from "../../composables/useTransientMessage";
// 保存结果使用统一浮层，刷新列表不挤动正文和弹窗布局。
const notice = useTransientMessage();
import { useFormFeedback } from "../../composables/useFormFeedback";
import PaginationControl from "../PaginationControl.vue";
import { readPage } from "../../api/pagination";
import AppIcon from "../AppIcon.vue";
import PageState from "../PageState.vue";
import "../../styles/project-module.css";
import { onMounted, ref } from "vue";
import OperationReason from "../OperationReason.vue";
import { apiRequest, downloadArchive } from "../../api/http";
import type { PageResult } from "../../api/projects";
import ExcelImportDialog from "./ExcelImportDialog.vue";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();
/** 未匹配线上记录保留原始明细，人工匹配只选择当前场次人员，统计仅计正式名单。 */
const props = defineProps<{ projectId: string; activityId: string; canEdit: boolean }>();
interface Record { id: string; name: string; phone: string; enterprise_name: string; meeting_account: string; entered_at: string; left_at: string; minutes: number; matched_name: string | null; revision: number }
const rows = ref<Record[]>([]), page = ref(0), pageSize = useDefaultPageSize(), total = ref(0), matched = ref(0), busy = ref(false), error = ref(""), importing = ref(false), matching = ref<Record>(), search = ref(""), candidates = ref<{ id: string; name: string; enterprise_name: string }[]>([]), selected = ref(""), reason = ref("");
const root = `/projects/${props.projectId}/activities/${props.activityId}`;
async function load() { busy.value = true; error.value = ""; try { let summary = 0; const data = await readPage(async index => { const result = await apiRequest<PageResult<Record> & { matchedFormal: number }>(`${root}/online?page=${index}`); summary = result.matchedFormal; return result; }, page.value, pageSize.value); rows.value = data.items; total.value = data.total; matched.value = summary; } catch (cause) { error.value = formFeedback.message(cause, "线上记录读取失败。"); } finally { busy.value = false; } }
async function find() { busy.value = true; error.value = ""; try { const data = await apiRequest<PageResult<{ id: string; name: string; enterprise_name: string }>>(`${root}/roster?${new URLSearchParams({ search: search.value })}`); candidates.value = data.items; } catch (cause) { error.value = formFeedback.message(cause, "名单搜索失败。"); } finally { busy.value = false; } }
async function match() { if (!matching.value || busy.value) return; busy.value = true; error.value = ""; try { await apiRequest(`${root}/online/${matching.value.id}/match`, { method: "POST", body: JSON.stringify({ rosterId: selected.value, revision: matching.value.revision, reason: reason.value }) }); matching.value = undefined; notice.value = "参与记录已匹配。"; await load(); } catch (cause) { error.value = formFeedback.message(cause, "匹配失败。"); } finally { busy.value = false; } }
/** 导出全部线上原始记录，未匹配人员也保留供人工核查。 */
async function exportRows() {
  busy.value = true; error.value = "";
  try { await downloadArchive(`/projects/${props.projectId}/export?${new URLSearchParams({ kind: "ONLINE", activityId: props.activityId })}`, "线上参与记录.xlsx"); }
  catch (cause) { error.value = formFeedback.message(cause, "线上记录导出失败。"); }
  finally { busy.value = false; }
}
function paginate(next: number, size: number) { page.value = next; pageSize.value = size; void load(); }
onMounted(load);
</script>
<template><section class="project-module project-module-subsection" :aria-busy="busy"><header class="project-module-heading"><h3 class="project-module-title"><AppIcon name="users" :size="19" />{{ $t("线上参与记录") }}</h3><div class="identity-actions"><SpreadsheetLayoutButton :kind="'ONLINE'" /><button class="secondary-action" :disabled="busy" @click="exportRows">{{ $t("导出线上记录") }}</button><button v-if="canEdit" class="secondary-action" @click="importing = true">{{ $t("导入线上记录") }}</button></div></header><p>{{ $t("已匹配正式名单 ") }}{{ matched }}{{ $t(" 人；未匹配或非正式人员不计出勤。") }}</p><p v-if="error" class="identity-error" role="alert">{{ $t(error) }}</p><PageState v-if="busy" compact kind="loading" :title="$t('正在读取线上参与记录')" /><PageState v-else-if="!rows.length && !error" compact kind="empty" :title="$t('暂无线上记录')" /><div v-if="rows.length" class="identity-table-scroll"><ArtNativeTable scope="components/projects/OnlineParticipationPanel.vue:872" class="identity-table"><thead><tr><th>{{ $t("姓名 / 企业") }}</th><th>{{ $t("参与时长") }}</th><th>{{ $t("匹配情况") }}</th><th v-if="canEdit">{{ $t("操作") }}</th></tr></thead><tbody><tr v-for="item in rows" :key="item.id"><td><strong>{{ item.name }}</strong><p>{{ item.enterprise_name || $t("未填写企业") }}</p></td><td>{{ item.minutes }}{{ $t(" 分钟") }}</td><td><span class="module-status" :data-state="item.matched_name ? 'ACTIVE' : 'PENDING'">{{ item.matched_name || $t("未匹配") }}</span></td><td v-if="canEdit"><button class="identity-link" @click="matching = item; search = item.name; candidates = []; selected = ''; reason = ''">{{ $t("人工匹配 / 修正") }}</button></td></tr></tbody></ArtNativeTable></div><PaginationControl :page="page" :page-size="pageSize" :total="total" :busy="busy" @change="paginate" /><ExcelImportDialog v-if="importing" :project-id="projectId" :activity-id="activityId" kind="ONLINE" @close="importing = false" @saved="load" /><el-dialog v-if="matching" :model-value="true" :title="$t('匹配当前活动名单')" width="min(600px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="matching = undefined"><p>{{ $t("原始记录：") }}{{ matching.name }} · {{ matching.phone }} · {{ matching.enterprise_name }} · {{ matching.meeting_account }}</p><p v-if="error" role="alert">{{ $t(error) }}</p><ArtForm v-field-errors="formFeedback" class="identity-form" @submit.prevent="find"><label>{{ $t("姓名 / 手机号") }}<input name="search" v-model="search" maxlength="100" /></label><button class="secondary-action" :disabled="busy">{{ $t("搜索本活动名单") }}</button></ArtForm><ArtForm v-field-errors="formFeedback" class="identity-form" @submit.prevent="match"><label>{{ $t("确认关联人员") }}<ArtSelect name="selected" v-model="selected" required><option value="" disabled>{{ $t("请选择人员") }}</option><option v-for="person in candidates" :key="person.id" :value="person.id">{{ person.name }} · {{ person.enterprise_name }}</option></ArtSelect></label><OperationReason v-model="reason" :options="['名单匹配修正', '重复记录处理', '线下核实后修正']" /><button class="primary-action" :disabled="busy || !selected">{{ $t("确认关联并重新统计") }}</button></ArtForm></el-dialog></section></template>
