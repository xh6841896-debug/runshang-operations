<script setup lang="ts">
import PaginationControl from "../PaginationControl.vue";
import { onMounted, ref } from "vue";
import { identityApi, type IdentityLog } from "../../api/identity";
import { ApiError } from "../../api/http";
import PageState from "../PageState.vue";

/** 审计只读分页查询；展示操作者、原因、时间和脱敏前后值，不提供修改或删除入口。 */
const logs = ref<IdentityLog[]>([]), selected = ref<IdentityLog>();
const page = ref(0), pageSize = ref(10), hasNext = ref(false), loading = ref(true), error = ref("");
const actions: Record<string, string> = { DEPARTMENT_CREATE: "新建部门", DEPARTMENT_UPDATE: "调整部门", EMPLOYEE_CREATE: "创建员工", EMPLOYEE_UPDATE: "调整员工", ROLE_CREATE: "创建角色", ROLE_UPDATE: "调整角色", PASSWORD_RESET: "重置密码", PASSWORD_CHANGE: "本人修改密码", SESSIONS_REVOKE: "撤销会话", MFA_RESET: "重置验证器", MFA_ENROLL: "绑定验证器", MFA_RECOVERY_USED: "使用恢复码", MFA_RECOVERY_REGENERATE: "更换恢复码" };
const fields: Record<string, string> = { id: "记录标识", code: "编码", name: "名称", username: "账号", displayName: "姓名", departmentId: "部门标识", parentId: "上级部门", managerEmployeeId: "部门总监", status: "状态", sortOrder: "排序", revision: "修订号", roleIds: "角色标识", permissionIds: "权限标识", description: "职责说明", importantRole: "重要角色", systemRole: "预设角色", passwordChangeRequired: "需修改临时密码", mfaEnrolled: "已绑定验证器", enrolled: "已绑定验证器", recoveryCodeConsumed: "恢复码已使用", previousCodesRevoked: "旧恢复码已撤销", passwordChanged: "密码已变更" };
function snapshot(raw: string): Record<string, unknown> { return (JSON.parse(raw) as Record<string, unknown> | null) || {}; }
function display(value: unknown) { if (value === true) return "是"; if (value === false) return "否"; if (value === "ACTIVE") return "启用"; if (value === "DISABLED") return "停用"; return Array.isArray(value) ? value.join("、") : String(value ?? "未设置"); }
async function load(nextPage = page.value) {
  loading.value = true; error.value = "";
  try { const result = await identityApi.logPage(nextPage, pageSize.value); logs.value = result.items; hasNext.value = result.hasNext; page.value = nextPage; }
  catch (cause) { error.value = cause instanceof ApiError ? cause.message : "操作记录加载失败，请重试。"; }
  finally { loading.value = false; }
}
function paginate(next: number, size: number) { pageSize.value = size; void load(next); }
onMounted(() => load());
</script>

<template>
  <PageState v-if="loading" kind="loading" title="正在读取操作记录" compact />
  <PageState v-else-if="error" kind="error" title="未能加载操作记录" :description="error" compact><button class="secondary-action" @click="load()">重试</button></PageState>
  <template v-else>
    <PageState v-if="!logs.length" kind="empty" title="暂无操作记录" compact />
    <div v-else class="identity-table-scroll" tabindex="0" role="region" aria-label="身份操作记录，可横向滚动"><table class="identity-table"><thead><tr><th scope="col">操作时间</th><th scope="col">操作</th><th scope="col">操作者</th><th scope="col">原因</th><th scope="col">详情</th></tr></thead><tbody><tr v-for="entry in logs" :key="entry.id"><td>{{ new Date(entry.occurredAt).toLocaleString('zh-CN', { hour12: false }) }}</td><td>{{ actions[entry.action] || entry.action }}</td><td>{{ entry.actorName || '系统' }}</td><td>{{ entry.reason }}</td><td><button class="identity-link" @click="selected = entry" :aria-label="`查看${actions[entry.action] || entry.action}详情`">查看</button></td></tr></tbody></table></div>
    <PaginationControl :page="page" :page-size="pageSize" :has-next="hasNext" :busy="loading" @change="paginate" />
  </template>
  <el-dialog v-if="selected" :model-value="true" title="操作详情" width="min(760px, calc(100vw - 32px))" @close="selected = undefined">
    <p>{{ actions[selected.action] }} · {{ selected.actorName }} · {{ selected.reason }}</p>
    <div class="identity-audit-snapshots"><section v-for="(raw, index) in [selected.beforeData, selected.afterData]" :key="index"><h3>{{ index ? '变更后' : '变更前' }}</h3><p v-if="!Object.keys(snapshot(raw)).length">无记录</p><dl v-else><template v-for="(value, key) in snapshot(raw)" :key="key"><dt>{{ fields[key] || key }}</dt><dd>{{ display(value) }}</dd></template></dl></section></div>
    <p class="identity-muted">请求编号：{{ selected.requestId }}</p>
  </el-dialog>
</template>
