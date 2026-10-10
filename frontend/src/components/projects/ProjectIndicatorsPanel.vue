<script setup lang="ts">
import { useTransientMessage } from "../../composables/useTransientMessage";
import AppIcon from "../AppIcon.vue";
import "../../styles/project-module.css";
// 日常保存不再要求填写操作原因，操作者、时间和前后值仍由服务端审计。
import { computed, onMounted, ref } from "vue";
import { ApiError, downloadArchive } from "../../api/http";
import type { PageResult, ProjectDetail } from "../../api/projects";
import { executionApi, type IndicatorInput, type IndicatorRecord } from "../../api/execution";
import PageState from "../PageState.vue";

/** 指标使用显式人工统计口径和填报依据，不把未接入的业务自动统计伪装为完成值。 */
const props = defineProps<{ project: ProjectDetail }>();
const data = ref<PageResult<IndicatorRecord>>(), page = ref(0), busy = ref(false), error = ref(""), notice = useTransientMessage();
const dialog = ref(false), selected = ref<IndicatorRecord>(), saving = ref(false), saveError = ref("");
const empty = (): IndicatorInput => ({ revision: 0, name: "", unit: "", target: 0, actual: 0, calculation: "", explanation: "", reason: "" });
const form = ref<IndicatorInput>(empty());
const managing = computed(() => props.project.canManage && props.project.status === "ACTIVE");
async function load() { busy.value = true; error.value = ""; data.value = undefined; try { data.value = await executionApi.indicators(props.project.id, page.value); } catch (cause) { error.value = cause instanceof ApiError ? cause.message : "指标加载失败。"; } finally { busy.value = false; } }
function open(row?: IndicatorRecord) { selected.value = row; form.value = row ? { revision: row.revision, name: row.name, unit: row.unit, target: row.target, actual: row.actual, calculation: row.calculation, explanation: row.explanation, reason: "" } : empty(); saveError.value = ""; dialog.value = true; }
async function save() {
  if (saving.value) return; saving.value = true; saveError.value = "";
  try { await executionApi.indicator(props.project.id, selected.value?.id, form.value); dialog.value = false; notice.value = "指标及填报依据已保存。"; await load(); }
  catch (cause) { saveError.value = cause instanceof ApiError ? cause.message : "指标保存失败。"; }
  finally { saving.value = false; }
}
function turn(value: number) { page.value = value; void load(); }
async function exportRows() { busy.value=true; error.value=""; try { await downloadArchive(`/projects/${props.project.id}/export?kind=INDICATORS`, "项目指标.xlsx"); } catch (cause) { error.value=cause instanceof ApiError ? cause.message : "指标导出失败。"; } finally { busy.value=false; } }
onMounted(load);
</script>

<template>
  <section class="execution-section project-module" :aria-busy="busy">
    <!-- 标题与操作同排，导出和新增成组，避免导出按钮独占标题下方。 -->
    <header class="project-module-heading"><h2 class="project-module-title"><AppIcon name="chart" :size="20" />项目指标</h2><div class="identity-actions"><button class="secondary-action" :disabled="busy" @click="exportRows">导出指标</button><button v-if="managing" class="primary-action" @click="open()">新增指标</button></div></header>
    <p v-if="notice" class="identity-notice" role="status">{{ notice }}</p>
    <PageState v-if="busy" kind="loading" title="正在读取指标" />
    <PageState v-else-if="error" kind="error" title="指标加载失败" :description="error"><button class="secondary-action" @click="load">重试</button></PageState>
    <PageState v-else-if="data && !data.items.length" kind="empty" title="暂无项目指标" />
    <template v-else-if="data"><div class="identity-table-scroll"><table class="identity-table"><thead><tr><th>指标 / 统计口径</th><th>完成 / 目标</th><th>填报依据</th><th v-if="managing">操作</th></tr></thead><tbody><tr v-for="row in data.items" :key="row.id"><td><strong>{{ row.name }}</strong><small>{{ row.calculation }}</small></td><td>{{ row.actual }} / {{ row.target }} {{ row.unit }}<small>{{ row.target > 0 ? `${(row.actual / row.target * 100).toFixed(1)}%` : '无需计算完成率' }}</small><small v-if="row.actual < row.target" class="execution-risk">指标未达标</small></td><td class="execution-text">{{ row.explanation || '尚未填报' }}</td><td v-if="managing"><button class="identity-link" @click="open(row)">维护指标</button></td></tr></tbody></table></div><div class="identity-actions execution-pagination"><button class="secondary-action" :disabled="page === 0" @click="turn(page - 1)">上一页</button><span>第 {{ page + 1 }} 页 / 共 {{ data.total }} 项</span><button class="secondary-action" :disabled="(page + 1) * 25 >= data.total" @click="turn(page + 1)">下一页</button></div></template>
    <el-dialog v-if="dialog" :model-value="true" :title="selected ? '维护项目指标' : '新增项目指标'" width="min(640px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!saving" :show-close="!saving" @close="dialog = false"><form class="identity-form" @submit.prevent="save"><p v-if="saveError" role="alert" class="identity-error">{{ saveError }}</p><label>指标名称<input v-model="form.name" required maxlength="100" /></label><div class="execution-form-grid"><label>单位<input v-model="form.unit" required maxlength="30" /></label><label>目标值<input v-model.number="form.target" type="number" required min="0" max="999999999.999" step="0.001" /></label><label>完成值<input v-model.number="form.actual" type="number" required min="0" max="999999999.999" step="0.001" /></label></div><label>统计口径<textarea v-model="form.calculation" required maxlength="1000" rows="2" /></label><label>填报依据<textarea v-model="form.explanation" :required="form.actual > 0" maxlength="3000" rows="3" /></label><div class="identity-actions"><button type="button" class="secondary-action" :disabled="saving" @click="dialog = false">取消</button><button class="primary-action" :disabled="saving">{{ saving ? '保存中…' : '保存指标' }}</button></div></form></el-dialog>
  </section>
</template>
