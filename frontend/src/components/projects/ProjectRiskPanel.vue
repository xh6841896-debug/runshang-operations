<script setup lang="ts">
import { onMounted, ref } from "vue";
import { ApiError } from "../../api/http";
import { executionApi, kindLabels, riskLabels, workTab, type ExecutionOverview } from "../../api/execution";
import PageState from "../PageState.vue";

/** 项目看板展示实时执行汇总；材料与已启用活动/企业服务纳入风险口径，未启用模块不产生专用风险。 */
const props = defineProps<{ projectId: string }>();
const data = ref<ExecutionOverview>(), busy = ref(false), error = ref(""), page = ref(0);
async function load() { busy.value = true; error.value = ""; data.value = undefined; try { data.value = await executionApi.overview(props.projectId, page.value); } catch (cause) { error.value = cause instanceof ApiError ? cause.message : "执行看板加载失败。"; } finally { busy.value = false; } }
function turn(value: number) { page.value = value; void load(); }
onMounted(load);
</script>

<template>
  <section class="execution-section"><header class="identity-toolbar"><div><h2>执行概况与风险</h2></div><button class="secondary-action" @click="load">刷新风险</button></header>
    <PageState v-if="busy" kind="loading" title="正在汇总执行情况" />
    <PageState v-else-if="error" kind="error" title="风险读取失败" :description="error"><button class="secondary-action" @click="load">重试</button></PageState>
    <template v-else-if="data"><dl class="execution-metrics"><div v-for="item in data.counts" :key="item.kind"><dt>{{ kindLabels[item.kind] }}</dt><dd>{{ item.completed }} / {{ item.total }} <small>已完成</small></dd></div></dl><p v-if="!data.risks.items.length" class="project-empty-inline">暂无待处理风险</p><ul v-else class="execution-risk-list"><li v-for="item in data.risks.items" :key="item.id"><div><strong>{{ item.name }}</strong><small>{{ item.dueDate ? `截止 ${item.dueDate}` : '未设截止日期' }}</small></div><span class="execution-risk">{{ riskLabels[item.risk] }}</span><RouterLink class="identity-link" :to="{ path: `/projects/${projectId}`, query: { tab: workTab(item.kind) } }">查看</RouterLink></li></ul><div v-if="data.risks.total > 25" class="identity-actions execution-pagination"><button class="secondary-action" :disabled="page === 0" @click="turn(page - 1)">上一页</button><span>第 {{ page + 1 }} 页 / 共 {{ data.risks.total }} 项</span><button class="secondary-action" :disabled="(page + 1) * 25 >= data.risks.total" @click="turn(page + 1)">下一页</button></div></template>
  </section>
</template>

