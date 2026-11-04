<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { onMounted, ref } from "vue";
import { executionApi, workTab, type Todo } from "../../api/execution";
import { ApiError } from "../../api/http";

/** 异常只读取当前员工授权待办中的逾期和阻塞事项，不把所有项目普通动态当作提醒。 */
const rows = ref<Todo[]>([]), total = ref(0), error = ref(""), busy = ref(false);
async function load() {
  busy.value = true; error.value = ""; rows.value = []; total.value = 0;
  const filters = { status: "", priority: "", deadline: "", projectId: "", page: 0 };
  const results = await Promise.allSettled([
    executionApi.workspace({ ...filters, deadline: "OVERDUE" }, 3),
    executionApi.workspace({ ...filters, status: "BLOCKED" }, 3),
  ]);
  for (const result of results) {
    if (result.status === "fulfilled") { total.value += result.value.todos.total; rows.value.push(...result.value.todos.items); }
    else error.value = result.reason instanceof ApiError ? result.reason.message : "部分异常提醒读取失败，请重试。";
  }
  rows.value = [...new Map(rows.value.map(item => [item.kind + item.id, item])).values()].slice(0, 5);
  busy.value = false;
}
onMounted(load);
</script>
<template>
  <section class="workspace-alerts content-panel" :aria-label="$t('异常提醒')" :aria-busy="busy">
    <header><h2>{{ $t("异常提醒") }}</h2><button type="button" class="identity-link" :disabled="busy" :aria-busy="busy" @click="load">{{ busy?$t("刷新中…"):$t("刷新") }}</button></header>
    <p v-if="error" role="alert">{{ $t(error) }}</p><p v-else-if="busy" role="status">{{ $t("正在读取异常…") }}</p>
    <ul v-if="rows.length"><li v-for="item in rows" :key="item.kind+item.id"><RouterLink :to="{path:'/projects/'+item.projectId,query:{tab:workTab(item.kind),focus:item.id}}">{{ item.name }}</RouterLink><small>{{ item.projectName }} · {{ item.status==='BLOCKED' ? $t("已阻塞") : $t("已逾期") }}</small></li></ul>
    <p v-else-if="!busy && !error">{{ $t("当前没有逾期或阻塞待办。") }}</p>
    <small v-if="total > rows.length">{{ $t("仅显示前 ") }}{{ rows.length }}{{ $t(" 项，完整事项可在下方待办筛选。") }}</small>
  </section>
</template>
<style scoped>
/* 异常摘要独立成轻量横条，窄屏按照事项自然换行。 */
.workspace-alerts{padding:18px 22px;margin-bottom:20px}.workspace-alerts header{display:flex;justify-content:space-between;align-items:center}.workspace-alerts h2{font-size:15px;margin:0}.workspace-alerts ul{display:flex;gap:16px 28px;flex-wrap:wrap;padding:0;list-style:none}.workspace-alerts li{display:grid;gap:6px;max-width:100%}.workspace-alerts a{color:var(--rs-primary);font-size:var(--rs-font-size-body);overflow-wrap:anywhere}.workspace-alerts p,.workspace-alerts small{font-size:var(--rs-font-size-body);color:var(--rs-text-secondary)}
</style>
