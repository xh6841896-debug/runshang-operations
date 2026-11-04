<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
// 现有业务表单使用 Art 容器，字段名称、原生校验及提交权限沿用本组件的处理。
import SpreadsheetLayoutButton from "./SpreadsheetLayoutButton.vue";
// 列表新打开时采用当前员工默认条数，分页查询仍由原接口校验权限。
import { useDefaultPageSize } from "../../composables/useUserPreferences";
import { focusedPage } from "../../api/focused-page";
import { useRecordFocus } from "../../composables/useRecordFocus";
import { useFormFeedback } from "../../composables/useFormFeedback";
import PaginationControl from "../PaginationControl.vue";

import { useTransientMessage } from "../../composables/useTransientMessage";
import AppIcon from "../AppIcon.vue";
import { useAppearancePreferences } from "../../composables/useAppearancePreferences";
import "../../styles/project-module.css";
// 日常保存不再要求填写操作原因，操作者、时间和前后值仍由服务端审计。
import { computed, onMounted, ref } from "vue";
import { downloadArchive } from "../../api/http";
import type { PageResult, ProjectDetail } from "../../api/projects";
import { executionApi, type IndicatorInput, type IndicatorRecord } from "../../api/execution";
import PageState from "../PageState.vue";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();

/** 指标使用显式人工统计口径和填报依据，不把未接入的业务自动统计伪装为完成值。 */
const props = defineProps<{ project: ProjectDetail }>();
const appearance = useAppearancePreferences(), linear = computed(() => appearance.value === "linear");
const data = ref<PageResult<IndicatorRecord>>(), page = ref(0), pageSize = useDefaultPageSize(), busy = ref(false), error = ref(""), notice = useTransientMessage();
const dialog = ref(false), selected = ref<IndicatorRecord>(), saving = ref(false), saveError = ref("");
const empty = (): IndicatorInput => ({ revision: 0, name: "", unit: "", target: 0, actual: 0, calculation: "", explanation: "", reason: "" });
const form = ref<IndicatorInput>(empty());
const focusId = useRecordFocus(busy);
let focusPending = true;
const managing = computed(() => props.project.canManage && props.project.status === "ACTIVE");
async function load() { busy.value = true; error.value = ""; data.value = undefined; try { const result=await focusedPage(index=>executionApi.indicators(props.project.id,index,pageSize.value),page.value,pageSize.value,focusPending?focusId():undefined);data.value=result.data;page.value=result.page;focusPending=false; } catch (cause) { error.value = formFeedback.message(cause, "指标加载失败。"); } finally { busy.value = false; } }
function open(row?: IndicatorRecord) { selected.value = row; form.value = row ? { revision: row.revision, name: row.name, unit: row.unit, target: row.target, actual: row.actual, calculation: row.calculation, explanation: row.explanation, reason: "" } : empty(); saveError.value = ""; dialog.value = true; }
async function save() {
  if (saving.value) return; saving.value = true; saveError.value = "";
  try { await executionApi.indicator(props.project.id, selected.value?.id, form.value); dialog.value = false; notice.value = "指标及填报依据已保存。"; await load(); }
  catch (cause) { saveError.value = formFeedback.message(cause, "指标保存失败。"); }
  finally { saving.value = false; }
}
async function exportRows() { busy.value=true; error.value=""; try { await downloadArchive(`/projects/${props.project.id}/export?kind=INDICATORS`, "项目指标.xlsx"); } catch (cause) { error.value=formFeedback.message(cause, "指标导出失败。"); } finally { busy.value=false; } }
onMounted(load);
// 换页与调整条数共用加载入口，修改条数时由控件归零页码。
function changePageSize(next: number, size: number) { page.value = next; pageSize.value = size; void load(); }
</script>

<template>
  <section class="execution-section project-module" :aria-busy="busy">
    <!-- 标题与操作同排，导出和新增成组，避免导出按钮独占标题下方。 -->
    <header class="project-module-heading"><h2 class="project-module-title"><AppIcon name="chart" :size="20" />{{ $t("项目指标") }}</h2><div class="identity-actions"><SpreadsheetLayoutButton kind="INDICATORS" /><button class="secondary-action" :disabled="busy" @click="exportRows">{{ $t("导出指标") }}</button><button v-if="managing" class="primary-action" @click="open()">{{ $t("新增指标") }}</button></div></header>

    <PageState v-if="busy" kind="loading" :title="$t('正在读取指标')" />
    <PageState v-else-if="error" kind="error" :title="$t('指标加载失败')" :description="$t(error)"><button class="secondary-action" @click="load">{{ $t("重试") }}</button></PageState>
    <PageState v-else-if="data && !data.items.length" kind="empty" :title="$t('暂无项目指标')" :description="$t('明确目标值、统计口径和填报依据，便于对照实际完成情况。')"><button v-if="managing" class="secondary-action" @click="open()">{{ $t("新增项目指标") }}</button></PageState>
    <template v-else-if="data">
      <!-- 完成值与目标值固定对齐；进度条仅展示已有人工填报，不替代统计口径或自动推算业务数据。 -->
      <ul v-if="linear" class="indicator-records" :aria-label="$t('项目指标列表')"><li v-for="row in data.items" :key="row.id" :id="'record-'+row.id" :class="{'focused-record':focusId()===row.id}">
        <div class="indicator-description"><strong>{{ row.name }}</strong><small>{{ row.unit }}</small><details><summary>{{ $t("统计口径与填报依据") }}</summary><dl><div><dt>{{ $t("统计口径") }}</dt><dd>{{ row.calculation }}</dd></div><div><dt>{{ $t("填报依据") }}</dt><dd>{{ row.explanation || $t("尚未填报") }}</dd></div></dl></details></div>
        <div class="indicator-values"><div><span>{{ $t("完成值") }}</span><strong>{{ row.actual }}</strong></div><div><span>{{ $t("目标值") }}</span><strong>{{ row.target }}</strong></div><p v-if="row.target > 0"><progress :value="row.actual" :max="row.target" :aria-label="row.name + $t('完成进度')" /><span :class="{'execution-risk':row.actual < row.target}">{{ (row.actual / row.target * 100).toFixed(1) }}%</span></p><p v-else class="indicator-no-target">{{ $t("无需计算完成率") }}</p></div>
        <button v-if="managing" class="identity-link" @click="open(row)">{{ $t("维护指标") }}</button>
      </li></ul>
      <div v-else class="identity-table-scroll"><ArtNativeTable scope="components/projects/ProjectIndicatorsPanel.vue:2332" class="identity-table"><thead><tr><th>{{ $t("指标 / 统计口径") }}</th><th>{{ $t("完成 / 目标") }}</th><th>{{ $t("填报依据") }}</th><th v-if="managing">{{ $t("操作") }}</th></tr></thead><tbody><tr v-for="row in data.items" :key="row.id" :id="'record-'+row.id" :class="{'focused-record':focusId()===row.id}"><td><strong>{{ row.name }}</strong><small>{{ row.calculation }}</small></td><td>{{ row.actual }} / {{ row.target }} {{ row.unit }}<small>{{ row.target > 0 ? `${(row.actual / row.target * 100).toFixed(1)}%` : $t("无需计算完成率") }}</small><small v-if="row.actual < row.target" class="execution-risk">{{ $t("指标未达标") }}</small></td><td class="execution-text">{{ row.explanation || $t("尚未填报") }}</td><td v-if="managing"><button class="identity-link" @click="open(row)">{{ $t("维护指标") }}</button></td></tr></tbody></ArtNativeTable></div><PaginationControl :page="page" :page-size="pageSize" :total="data.total" :busy="busy" @change="changePageSize" /></template>
    <el-dialog v-if="dialog" :model-value="true" :title="selected ? $t('维护项目指标') : $t('新增项目指标')" width="min(640px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!saving" :show-close="!saving" @close="dialog = false"><ArtForm v-field-errors="formFeedback" class="identity-form" @submit.prevent="save"><p v-if="saveError" role="alert" class="identity-error">{{ $t(saveError) }}</p><label>{{ $t("指标名称") }}<input name="name" v-model="form.name" required maxlength="100" /></label><div class="execution-form-grid"><label>{{ $t("单位") }}<input name="unit" v-model="form.unit" required maxlength="30" /></label><label>{{ $t("目标值") }}<input name="target" v-model.number="form.target" type="number" required min="0" max="999999999.999" step="0.001" /></label><label>{{ $t("完成值") }}<input name="actual" v-model.number="form.actual" type="number" required min="0" max="999999999.999" step="0.001" /></label></div><label>{{ $t("统计口径") }}<textarea name="calculation" v-model="form.calculation" required maxlength="1000" rows="2" /></label><label>{{ $t("填报依据") }}<textarea name="explanation" v-model="form.explanation" :required="form.actual > 0" maxlength="3000" rows="3" /></label><div class="identity-actions"><button type="button" class="secondary-action" :disabled="saving" @click="dialog = false">{{ $t("取消") }}</button><button class="primary-action" :disabled="saving">{{ saving ? $t("保存中…") : $t("保存指标") }}</button></div></ArtForm></el-dialog>
  </section>
</template>

<style scoped>
/* 指标使用同宽数值栏和原生进度，长口径按需展开；所有实际值、超额完成值及填报依据保持可见可读。 */
.indicator-records{list-style:none;margin:0;padding:0;border-top:1px solid var(--rs-border)}.indicator-records>li{display:grid;grid-template-columns:minmax(0,1fr) minmax(190px,240px) auto;gap:24px;align-items:start;padding:24px 0;border-bottom:1px solid var(--rs-border)}.indicator-description>strong{font-size:14px;font-weight:600}.indicator-description>small{color:var(--rs-text-secondary);margin-left:10px;font-size:var(--rs-font-size-body)}.indicator-description details{margin-top:12px;max-width:55ch;font-size:var(--rs-font-size-body)}.indicator-description summary{cursor:pointer;color:var(--rs-text-secondary);width:fit-content}.indicator-description summary:focus-visible{outline:2px solid var(--rs-primary);outline-offset:4px}.indicator-description dl{margin:12px 0 0}.indicator-description dl>div{margin:12px 0}.indicator-description dt{color:var(--rs-text-secondary);margin-bottom:5px}.indicator-description dd{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.7}.indicator-values{display:grid;grid-template-columns:1fr 1fr;gap:10px 20px;font-variant-numeric:tabular-nums}.indicator-values>div>span{display:block;font-size:var(--rs-font-size-body);color:var(--rs-text-secondary);margin-bottom:4px}.indicator-values strong{font-size:24px;font-weight:500;letter-spacing:-.03em;overflow-wrap:anywhere}.indicator-values p{grid-column:1/-1;display:flex;align-items:center;gap:10px;margin:0;font-size:var(--rs-font-size-body);line-height:1.6}.indicator-values progress{width:100%;min-width:0;height:5px;accent-color:var(--rs-primary)}.indicator-values p>span{white-space:nowrap}.indicator-values .indicator-no-target{color:var(--rs-text-secondary)}.indicator-records>li>button{margin-top:19px;white-space:nowrap}
@media(max-width:700px){.indicator-records>li{grid-template-columns:minmax(0,1fr);gap:18px}.indicator-values{max-width:300px}.indicator-records>li>button{margin:0;justify-self:start}}
</style>
