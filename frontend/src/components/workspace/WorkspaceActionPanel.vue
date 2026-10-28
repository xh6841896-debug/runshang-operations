<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
/** 首页突出当天可处理的业务事项；原有工作台小组件和个人偏好继续独立保留。 */
import { computed, onMounted, ref } from "vue";
import { workflowApi, type WorkflowKind, type WorkflowPage } from "../../api/workflow";
import { ApiError } from "../../api/http";
import WorkflowRows from "./WorkflowRows.vue";
import "../../styles/workflow-centers.css";
// 将已读取的真实分页总数交给首页概览卡片，不为装饰统计增加第二套查询。
const emit=defineEmits<{summary:[Partial<Record<WorkflowKind,number>>]}>();
const selected = ref<WorkflowKind>("activities");
const labels: Record<WorkflowKind, string> = { activities: "今天的活动", tasks: "我的任务", materials: "待补材料" };
const results = ref<Partial<Record<WorkflowKind, WorkflowPage>>>({});
const errors = ref<Partial<Record<WorkflowKind, string>>>({});
const loading = ref(false);
const current = computed(() => results.value[selected.value]);
const filters = (kind: WorkflowKind) => kind === "activities" ? { status: "PLANNED", period: "TODAY" } : { status: "OPEN", mine: true };
async function refresh() {
  loading.value = true;
  // 三类独立请求，某一个失败不吞掉其他可以处理的事项；每类只读取前五条。
  await Promise.all((Object.keys(labels) as WorkflowKind[]).map(async kind => {
    errors.value[kind] = "";
    try { results.value[kind] = await workflowApi.list(kind, { ...filters(kind), pageSize: 5 }); }
    catch (failure) { errors.value[kind] = failure instanceof ApiError ? failure.message : "加载失败，请重试。"; }
  }));
  emit('summary',Object.fromEntries((Object.keys(labels) as WorkflowKind[]).filter(kind=>!errors.value[kind]&&results.value[kind]).map(kind=>[kind,results.value[kind]!.total])));
  loading.value = false;
}
onMounted(refresh);
</script>

<template>
  <section class="content-panel workspace-actions" :aria-label="$t('当前待办事项')" :aria-busy="loading">
    <header class="workspace-actions-heading"><h2>{{ $t("现在要做") }}</h2><button type="button" class="identity-link" :disabled="loading" :aria-busy="loading" @click="refresh">{{ loading?$t("刷新中…"):$t("刷新") }}</button></header>
    <nav class="workspace-action-tabs" :aria-label="$t('待办分类')"><button v-for="(label, kind) in labels" :key="kind" type="button" :aria-pressed="selected === kind" @click="selected = kind">{{ $t(label) }}<span v-if="results[kind]">{{ results[kind]?.total }}</span></button></nav>
    <div v-if="loading" class="workflow-skeleton" role="status" :aria-label="$t('正在读取事项')"><div v-for="n in 2" :key="n"></div></div>
    <p v-else-if="errors[selected]" class="identity-error" role="alert">{{ $t(errors[selected]) }}</p>
    <WorkflowRows v-else-if="current?.items.length" :kind="selected" :items="current.items" @updated="refresh" />
    <p v-else class="workflow-empty">{{ selected === 'activities' ? $t("今天没有待开展的活动") : selected === 'tasks' ? $t("当前没有分配给你的待办任务") : $t("当前没有需要你补充或确认的材料") }}</p>
    <footer class="workspace-actions-footer"><RouterLink class="identity-link" :to="{ path: `/${selected}`, query: selected === 'activities' ? { period: 'TODAY', status: 'PLANNED' } : { mine: 'true', status: 'OPEN' } }">{{ $t("查看全部") }}</RouterLink></footer>
  </section>
</template>
