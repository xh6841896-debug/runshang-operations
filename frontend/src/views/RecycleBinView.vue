<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { ApiError } from "../api/http";
import { recycleApi, type RecycleItem, type RecycleKind } from "../api/recycle-bin";
import { useAuthStore } from "../stores/auth";
import { useTransientMessage } from "../composables/useTransientMessage";
import PageState from "../components/PageState.vue";
import PaginationControl from "../components/PaginationControl.vue";
import { resourceLabels } from "../api/resources";
import "../styles/identity.css";

// 入口与各模块现有权限一致；页面只展示名称和回收信息，恢复仍由服务端实时复核权限及版本。
const auth = useAuthStore();
const tabs = computed(() => [
  { kind: "PROJECT" as RecycleKind, label: "项目", allowed: auth.can("project:read") && (auth.can("project:manage") || auth.can("project:assigned-manage")) },
  { kind: "RESOURCE" as RecycleKind, label: "共享资源", allowed: auth.can("resource:read") && auth.can("resource:manage") },
  { kind: "PROJECT_TYPE" as RecycleKind, label: "项目类型", allowed: auth.user?.roles.includes("SYSTEM_ADMIN") && auth.can("template:manage") },
].filter(tab => tab.allowed));
const kind = ref<RecycleKind>(tabs.value[0]?.kind || "PROJECT"), rows = ref<RecycleItem[]>([]);
const busy = ref(false), restoring = ref(""), error = ref(""), actionError = ref(""), notice = useTransientMessage();
const page = ref(0), pageSize = ref(10), total = ref(0);
let requestNumber = 0;
async function load() {
  const current = ++requestNumber; busy.value = true; error.value = "";
  try {
    const result = await recycleApi.list(kind.value, page.value, pageSize.value);
    if (current !== requestNumber) return;
    rows.value = result.items; total.value = result.total;
    if (!rows.value.length && page.value > 0) { page.value--; await load(); }
  } catch (cause) { if (current === requestNumber) error.value = cause instanceof ApiError ? cause.message : "回收站读取失败，请重试。"; }
  finally { if (current === requestNumber) busy.value = false; }
}
function changeKind(value: RecycleKind) { kind.value = value; page.value = 0; actionError.value = ""; void load(); }
function turn(next: number, size: number) { page.value = next; pageSize.value = size; void load(); }
async function restore(item: RecycleItem) {
  if (restoring.value) return;
  restoring.value = item.id; actionError.value = "";
  try { await recycleApi.restore(kind.value, item.id, item.revision); notice.value = `“${item.name}”已恢复。`; await load(); }
  catch (cause) { actionError.value = cause instanceof ApiError ? cause.message : "恢复失败，请重试。"; }
  finally { restoring.value = ""; }
}
function formatTime(value: string) { return new Date(value).toLocaleString("zh-CN", { hour12: false }); }
onMounted(() => { if (tabs.value.length) void load(); });
</script>
<template>
  <div class="page-wrap identity-page">
    <header class="page-heading"><h1>回收站</h1><button class="secondary-action" :disabled="busy || !!restoring || !tabs.length" @click="load">刷新</button></header>
    <p v-if="notice" role="status" class="identity-notice">{{ notice }}</p>
    <p v-if="actionError" role="alert" class="identity-error">{{ actionError }}</p>
    <PageState v-if="!tabs.length" kind="forbidden" title="无回收站管理权限" />
    <section v-else class="identity-panel">
      <nav class="identity-tabs" aria-label="回收站分类"><button v-for="item in tabs" :key="item.kind" :class="{ selected: kind === item.kind }" :aria-pressed="kind === item.kind" :disabled="!!restoring" @click="changeKind(item.kind)">{{ item.label }}</button></nav>
      <div class="identity-panel-body">
        <PageState v-if="busy" kind="loading" title="正在读取回收站" />
        <PageState v-else-if="error" kind="error" title="回收站读取失败" :description="error"><button class="secondary-action" @click="load">重试</button></PageState>
        <PageState v-else-if="!rows.length" kind="empty" title="回收站为空" />
        <div v-else class="identity-table-scroll"><table class="identity-table"><thead><tr><th>名称</th><th>回收时间</th><th>操作人</th><th>操作</th></tr></thead><tbody><tr v-for="item in rows" :key="item.id"><td><strong>{{ item.name }}</strong><small v-if="item.code">{{ item.code }}</small><small v-if="item.kind">{{ resourceLabels[item.kind as keyof typeof resourceLabels] }}</small></td><td>{{ formatTime(item.deletedAt) }}</td><td>{{ item.deletedBy || '—' }}</td><td><button class="identity-link" :disabled="!!restoring" :aria-label="'恢复' + item.name" @click="restore(item)">{{ restoring === item.id ? '恢复中…' : '恢复' }}</button></td></tr></tbody></table></div>
        <PaginationControl v-if="!error && total > 0" :page="page" :page-size="pageSize" :total="total" :busy="busy || !!restoring" @change="turn" />
      </div>
    </section>
  </div>
</template>
