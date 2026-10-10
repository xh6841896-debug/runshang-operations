<script setup lang="ts">
import { onUnmounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import AppIcon from "../AppIcon.vue";
import { ApiError, apiRequest } from "../../api/http";
import { executionApi, riskLabels, workTab, type Todo, type Workspace } from "../../api/execution";

/** 消息复用服务端按本人职责筛选的待办与确认事项；关闭后丢弃结果，避免跨账号残留。 */
const route = useRoute(), open = ref(false), busy = ref(false), error = ref("");
const data = ref<Workspace>(), page = ref(0);
let request = 0;
const filters = () => ({ status: "", priority: "", deadline: "", projectId: "", page: page.value });
async function load() {
  const current = ++request; busy.value = true; error.value = ""; data.value = undefined;
  try { const result = await executionApi.workspace(filters()); if (current === request && open.value) data.value = result; }
  catch (cause) { if (current === request && open.value) error.value = cause instanceof ApiError ? cause.message : "消息读取失败，请重试。"; }
  finally { if (current === request) busy.value = false; }
}
async function mark(item: Todo) {
  if (busy.value) return;
  const current = ++request; busy.value = true; error.value = "";
  try {
    await apiRequest("/projects/notices", { method: "POST", body: JSON.stringify({ ...filters(), projectId: null, itemId: item.id, kind: item.kind, read: !item.read }) });
    if (current === request && open.value) await load();
  } catch (cause) { if (current === request && open.value) error.value = cause instanceof ApiError ? cause.message : "阅读状态更新失败，请重试。"; }
  finally { if (current === request) busy.value = false; }
}
function turn(value: number) { page.value = value; void load(); }
function icon(kind: string) { return ({ CONFIRMATION: "shield", CLOSURE: "folder", ACTIVITY: "calendar", MATERIAL: "file", ISSUE: "alert" } as Record<string, string>)[kind] || "check-square"; }
watch(open, value => {
  if (value) { page.value = 0; void load(); }
  else { ++request; data.value = undefined; error.value = ""; busy.value = false; }
});
watch(() => route.fullPath, () => { open.value = false; });
onUnmounted(() => { ++request; });
</script>
<template>
  <button type="button" class="icon-control" aria-label="消息通知" :aria-expanded="open" @click="open = true"><AppIcon name="bell" :size="20" /></button>
  <el-drawer v-model="open" title="消息通知" direction="rtl" size="min(440px, 100vw)" class="notification-drawer">
    <div class="notification-heading"><strong>待处理事项<span v-if="data"> · {{ data.todos.total }}</span></strong><button class="identity-link" :disabled="busy" @click="load">刷新</button></div>
    <p v-if="busy" role="status" class="notification-state">正在读取消息…</p>
    <div v-if="error" class="notification-error" role="alert"><p>{{ error }}</p><button class="secondary-action" :disabled="busy" @click="load">重试</button></div>
    <template v-if="data && !busy">
      <div v-if="!data.todos.items.length" class="notification-empty"><AppIcon name="bell" :size="26" /><p>暂无消息</p></div>
      <ul v-else class="notification-list"><li v-for="item in data.todos.items" :key="item.kind + '-' + item.id" :class="{ 'notification-read': item.read }">
        <span class="notification-icon" aria-hidden="true"><AppIcon :name="icon(item.kind)" :size="18" /></span>
        <div class="notification-copy"><RouterLink :to="{ path: '/projects/' + item.projectId, query: { tab: workTab(item.kind) } }" @click="open = false">{{ item.name }}</RouterLink><small>{{ item.projectName }}</small><div class="notification-meta"><span>{{ riskLabels[item.risk] || '待处理' }}</span><time v-if="item.dueDate">{{ item.dueDate }}</time></div><button type="button" class="identity-link notification-read-action" @click="mark(item)">{{ item.read ? '标为未读' : '标为已读' }}</button></div>
      </li></ul>
      <nav v-if="data.todos.total > 25" class="notification-pagination" aria-label="消息分页"><button class="secondary-action" :disabled="page === 0" @click="turn(page - 1)">上一页</button><span>第 {{ page + 1 }} 页</span><button class="secondary-action" :disabled="(page + 1) * 25 >= data.todos.total" @click="turn(page + 1)">下一页</button></nav>
    </template>
  </el-drawer>
</template>
<style scoped>
/* 消息保持单列阅读，抽屉承载唯一滚动区；已读状态仍保留足够对比度。 */
.notification-heading{display:flex;align-items:center;justify-content:space-between;padding-bottom:18px;border-bottom:1px solid var(--rs-border);font-size:14px}.notification-heading span{color:var(--rs-text-secondary);font-weight:400}.notification-list{list-style:none;padding:0;margin:0}.notification-list li{display:flex;gap:12px;padding:20px 0;border-bottom:1px solid var(--rs-border)}.notification-icon{display:grid;place-items:center;flex:0 0 36px;height:36px;border-radius:9px;background:var(--rs-primary-soft);color:var(--rs-primary)}.notification-copy{min-width:0;flex:1}.notification-copy>a{font-size:14px;font-weight:600;color:var(--rs-text);text-decoration:none;overflow-wrap:anywhere}.notification-copy>a:hover{color:var(--rs-primary)}.notification-copy small{display:block;color:var(--rs-text-secondary);font-size:12px;margin-top:7px;overflow-wrap:anywhere}.notification-meta{display:flex;flex-wrap:wrap;gap:12px;color:var(--rs-text-secondary);font-size:11px;margin-top:10px}.notification-read-action{font-size:12px;margin-top:10px}.notification-read .notification-copy>a{font-weight:400}.notification-read .notification-icon{background:var(--rs-surface-soft,#f5f7fa);color:var(--rs-text-secondary)}.notification-state,.notification-empty{padding:40px 0;text-align:center;color:var(--rs-text-secondary)}.notification-empty svg{color:var(--rs-primary)}.notification-empty p{font-size:13px}.notification-error{color:var(--rs-danger,#b42318);font-size:13px;padding:16px 0}.notification-pagination{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:20px;font-size:12px}
</style>
