<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
// 列表新打开时采用当前员工默认条数，分页查询仍由原接口校验权限。
import { useDefaultPageSize } from "../../composables/useUserPreferences";
import { computed, onUnmounted, ref, watch } from "vue";
import { useUserPreferences } from "../../composables/useUserPreferences";
import { useRoute } from "vue-router";
import AppIcon from "../AppIcon.vue";
import ArtIcon from "../art/ArtIcon.vue";
import { useArtLabels } from "../../composables/useArtLabels";
import PaginationControl from "../PaginationControl.vue";
import { ApiError, apiRequest } from "../../api/http";
import { executionApi, riskLabels, workTab, type Todo, type Workspace } from "../../api/execution";

/** 消息复用服务端按本人职责筛选的待办与确认事项；关闭后丢弃结果，避免跨账号残留。 */
const route = useRoute(), open = ref(false), busy = ref(false), error = ref("");
const t=useArtLabels();
const data = ref<Workspace>(), page = ref(0), pageSize = useDefaultPageSize();
const bell = ref<HTMLButtonElement>();
// 偏好只筛选当前已授权结果，不改变服务端待办、阅读状态或业务提醒职责。
const preferences = useUserPreferences();
const visibleTodos = computed(() => (data.value?.todos.items || []).filter(item => preferences.value.noticeKinds.includes(item.kind) && (!preferences.value.unreadOnly || !item.read)));
// 下拉层不锁定正文滚动；Esc 仅关闭本层并将键盘焦点交还铃铛。
function closeWithEscape(event: KeyboardEvent) {
  if (event.key === "Escape" && open.value) { open.value = false; bell.value?.focus(); }
}
let request = 0;
const filters = () => ({ status: "", priority: "", deadline: "", projectId: "", page: page.value });
async function load() {
  const current = ++request; busy.value = true; error.value = ""; data.value = undefined;
  try { const result = await executionApi.workspace(filters(), pageSize.value); if (current === request && open.value) data.value = result; }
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
function turn(value: number, size: number) { page.value = value; pageSize.value = size; void load(); }
function icon(kind: string) { return ({ CONFIRMATION: "shield", CLOSURE: "folder", ACTIVITY: "calendar", MATERIAL: "file", ISSUE: "alert" } as Record<string, string>)[kind] || "check-square"; }
watch(open, value => {
  if (value) { document.addEventListener("keydown", closeWithEscape); page.value = 0; void load(); }
  else { document.removeEventListener("keydown", closeWithEscape); ++request; data.value = undefined; error.value = ""; busy.value = false; }
});
watch(() => route.fullPath, () => { open.value = false; });
onUnmounted(() => { ++request; document.removeEventListener("keydown", closeWithEscape); });
</script>
<template>
  <el-popover v-model:visible="open" trigger="click" placement="bottom-end" :offset="10" :popper-style="{ width: 'min(440px, calc(100vw - 24px))', padding: '0' }">
    <template #reference><button ref="bell" type="button" class="icon-control notifications-control" :aria-label="t('消息通知')" :aria-expanded="open" aria-haspopup="dialog"><ArtIcon name="bell" :size="20" /></button></template>
    <section class="notification-dropdown" role="dialog" :aria-label="$t('消息通知')" aria-modal="false">
    <div class="notification-heading"><strong>{{ $t("待处理事项") }}<span v-if="data"> · {{ data.todos.total }}</span></strong><button class="identity-link" :disabled="busy" @click="load">{{ $t("刷新") }}</button></div>
    <p v-if="busy" role="status" class="notification-state">{{ $t("正在读取消息…") }}</p>
    <div v-if="error" class="notification-error" role="alert"><p>{{ $t(error) }}</p><button class="secondary-action" :disabled="busy" @click="load">{{ $t("重试") }}</button></div>
    <template v-if="data && !busy">
      <div v-if="!visibleTodos.length" class="notification-empty"><AppIcon name="bell" :size="26" /><p>{{ data.todos.items.length ? $t("本页没有符合通知偏好的事项") : $t("暂无消息") }}</p><RouterLink to="/settings?section=notifications" @click="open=false">{{ $t("调整通知偏好") }}</RouterLink></div>
      <ul v-else class="notification-list"><li v-for="item in visibleTodos" :key="item.kind + '-' + item.id" :class="{ 'notification-read': item.read }">
        <span class="notification-icon" aria-hidden="true"><AppIcon :name="icon(item.kind)" :size="18" /></span>
        <div class="notification-copy"><RouterLink :to="{ path: '/projects/' + item.projectId, query: { tab: workTab(item.kind) } }" @click="open = false">{{ item.name }}</RouterLink><small>{{ item.projectName }}</small><div class="notification-meta"><span>{{ $t(riskLabels[item.risk] || $t("待处理")) }}</span><time v-if="item.dueDate">{{ item.dueDate }}</time></div><button type="button" class="identity-link notification-read-action" @click="mark(item)">{{ item.read ? $t("标为未读") : $t("标为已读") }}</button></div>
      </li></ul>
      <PaginationControl :aria-label="$t('消息分页')" v-if="data.todos.total > 0" :page="page" :page-size="pageSize" :total="data.todos.total" :busy="busy" @change="turn" />
    </template>
    </section>
  </el-popover>
</template>
<style scoped>
/* 消息从铃铛下方展开，浮层自身滚动且不遮罩/锁定页面；窄屏宽高由视口约束。 */
.notification-dropdown{max-height:min(620px,calc(100dvh - 100px));overflow:auto;overscroll-behavior:contain;padding:20px;border-radius:8px}
.notification-heading{display:flex;align-items:center;justify-content:space-between;padding-bottom:18px;border-bottom:1px solid var(--rs-border);font-size:14px}.notification-heading span{color:var(--rs-text-secondary);font-weight:400}.notification-list{list-style:none;padding:0;margin:0}.notification-list li{display:flex;gap:12px;padding:20px 0;border-bottom:1px solid var(--rs-border)}.notification-icon{display:grid;place-items:center;flex:0 0 36px;height:36px;border-radius:9px;background:var(--rs-primary-soft);color:var(--rs-primary)}.notification-copy{min-width:0;flex:1}.notification-copy>a{font-size:14px;font-weight:600;color:var(--rs-text);text-decoration:none;overflow-wrap:anywhere}.notification-copy>a:hover{color:var(--rs-primary)}.notification-copy small{display:block;color:var(--rs-text-secondary);font-size:var(--rs-font-size-body);margin-top:7px;overflow-wrap:anywhere}.notification-meta{display:flex;flex-wrap:wrap;gap:12px;color:var(--rs-text-secondary);font-size:var(--rs-font-size-body);margin-top:10px}.notification-read-action{font-size:var(--rs-font-size-body);margin-top:10px}.notification-read .notification-copy>a{font-weight:400}.notification-read .notification-icon{background:var(--rs-surface-soft,#f5f7fa);color:var(--rs-text-secondary)}.notification-state,.notification-empty{padding:40px 0;text-align:center;color:var(--rs-text-secondary)}.notification-empty svg{color:var(--rs-primary)}.notification-empty p{font-size:var(--rs-font-size-body)}.notification-error{color:var(--rs-danger,#b42318);font-size:var(--rs-font-size-body);padding:16px 0}.notification-pagination{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:20px;font-size:var(--rs-font-size-body)}
</style>
