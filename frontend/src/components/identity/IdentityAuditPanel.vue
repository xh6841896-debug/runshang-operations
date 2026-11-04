<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { translateUi, dateLocale } from "../../locales";
// 语言只作用于日期和操作提示，不改变业务状态值、记录正文或提交数据。

// 列表新打开时采用当前员工默认条数，分页查询仍由原接口校验权限。
import { useDefaultPageSize } from "../../composables/useUserPreferences";
import AppIcon from "../AppIcon.vue";
import { useAppearancePreferences } from "../../composables/useAppearancePreferences";
import PaginationControl from "../PaginationControl.vue";
import { computed, onMounted, ref } from "vue";
import { ElDialog, ElDrawer } from "element-plus";
import { identityApi, type IdentityLog } from "../../api/identity";
import { ApiError } from "../../api/http";
import PageState from "../PageState.vue";

/** 审计只读分页查询；展示操作者、原因、时间和脱敏前后值，不提供修改或删除入口。 */
const appearance = useAppearancePreferences(), linear = computed(() => appearance.value === "linear");
const logs = ref<IdentityLog[]>([]), selected = ref<IdentityLog>();
const page = ref(0), pageSize = useDefaultPageSize(), hasNext = ref(false), loading = ref(true), error = ref("");
const actions: Record<string, string> = { DEPARTMENT_CREATE: "新建部门", DEPARTMENT_UPDATE: "调整部门", EMPLOYEE_CREATE: "创建员工", EMPLOYEE_UPDATE: "调整员工", ROLE_CREATE: "创建角色", ROLE_UPDATE: "调整角色", POSITION_CREATE:"新增岗位", POSITION_UPDATE:"编辑岗位", PASSWORD_RESET: "重置密码", PASSWORD_CHANGE: "本人修改密码", SESSIONS_REVOKE: "撤销会话", MFA_RESET: "重置验证器", MFA_ENROLL: "绑定验证器", MFA_RECOVERY_USED: "使用恢复码", MFA_RECOVERY_REGENERATE: "更换恢复码" };
const fields: Record<string, string> = { id: "记录标识", code: "编码", name: "名称", username: "账号", displayName: "姓名", departmentId: "部门标识", parentId: "上级部门", managerEmployeeId: "部门总监", status: "状态", sortOrder: "排序", revision: "修订号", roleIds: "角色标识", positionIds:"岗位", employeeCount:"关联员工", permissionIds: "权限标识", description: "职责说明", importantRole: "重要角色", systemRole: "预设角色", passwordChangeRequired: "需修改临时密码", mfaEnrolled: "已绑定验证器", enrolled: "已绑定验证器", recoveryCodeConsumed: "恢复码已使用", previousCodesRevoked: "旧恢复码已撤销", passwordChanged: "密码已变更" };
function snapshot(raw: string): Record<string, unknown> { return (JSON.parse(raw) as Record<string, unknown> | null) || {}; }
function display(value: unknown) { if (value === true) return translateUi("是"); if (value === false) return translateUi("否"); if (value === "ACTIVE") return translateUi("启用"); if (value === "DISABLED") return translateUi("停用"); return Array.isArray(value) ? value.join(dateLocale()==='en-US'?', ':'、') : value == null ? translateUi("未设置") : String(value); }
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
  <header v-if="linear" class="identity-audit-heading"><div><h2>{{ $t("操作记录") }}</h2><p>{{ $t("查看组织、员工与角色的调整记录。") }}</p></div><button class="secondary-action" :disabled="loading" @click="load()"><AppIcon name="refresh" :size="14" />{{ $t("刷新") }}</button></header>
  <PageState v-if="loading" kind="loading" :title="$t('正在读取操作记录')" compact />
  <PageState v-else-if="error" kind="error" :title="$t('未能加载操作记录')" :description="$t(error)" compact><button class="secondary-action" @click="load()">{{ $t("重试") }}</button></PageState>
  <template v-else>
    <PageState v-if="!logs.length" kind="empty" :title="$t('暂无操作记录')" compact />
    <div v-else class="identity-table-scroll" tabindex="0" role="region" :aria-label="$t('身份操作记录，可横向滚动')"><ArtNativeTable scope="components/identity/IdentityAuditPanel.vue:783" class="identity-table"><thead><tr><th scope="col">{{ $t("操作时间") }}</th><th scope="col">{{ $t("操作") }}</th><th scope="col">{{ $t("操作者") }}</th><th scope="col">{{ $t("原因") }}</th><th scope="col">{{ $t("详情") }}</th></tr></thead><tbody><tr v-for="entry in logs" :key="entry.id"><td>{{ new Date(entry.occurredAt).toLocaleString(dateLocale(), { hour12: false }) }}</td><td>{{ $t($t(actions[entry.action]) || entry.action) }}</td><td>{{ entry.actorName || $t("系统") }}</td><td>{{ entry.reason }}</td><td><button class="identity-link" @click="selected = entry" :aria-label="$t('查看{0}详情',[$t(actions[entry.action]) || entry.action])">{{ $t("查看") }}</button></td></tr></tbody></ArtNativeTable></div>
    <PaginationControl :page="page" :page-size="pageSize" :has-next="hasNext" :busy="loading" @change="paginate" />
  </template>
  <!-- 侧边检查保留名单与分页位置；经典外观继续使用原有对话框。 -->
  <component :is="linear ? ElDrawer : ElDialog" v-if="selected" :model-value="true" :title="$t('操作详情')" width="min(760px, calc(100vw - 32px))" size="min(560px, 100vw)" :class="{'identity-audit-inspector':linear}" @close="selected = undefined">
    <p>{{ $t(actions[selected.action]) }} · {{ selected.actorName }} · {{ selected.reason }}</p>
    <div class="identity-audit-snapshots" :class="{'identity-audit-documents':linear}"><section v-for="(raw, index) in [selected.beforeData, selected.afterData]" :key="index"><h3>{{ index ? $t("变更后") : $t("变更前") }}</h3><p v-if="!Object.keys(snapshot(raw)).length">{{ $t("无记录") }}</p><dl v-else><template v-for="(value, key) in snapshot(raw)" :key="key"><dt>{{ $t($t(fields[key]) || key) }}</dt><dd>{{ display(value) }}</dd></template></dl></section></div>
    <p class="identity-muted">{{ $t("请求编号：") }}{{ selected.requestId }}</p>
  </component>
</template>

<style scoped>
/* 操作记录作为组织目录的连续分区，前后快照在侧栏按文档顺序展示。 */
.identity-audit-heading{display:flex;justify-content:space-between;gap:24px;align-items:flex-start;padding:4px 0 24px}.identity-audit-heading h2{font-size:16px;font-weight:500;margin:0}.identity-audit-heading p{font-size:var(--rs-font-size-body);color:var(--rs-text-secondary);margin:8px 0 0}.identity-audit-documents{grid-template-columns:minmax(0,1fr);gap:28px;margin:28px 0}.identity-audit-documents section{background:transparent;border-radius:0;padding:0}.identity-audit-documents h3{font-size:14px;font-weight:500;margin:0;padding-bottom:16px;border-bottom:1px solid var(--rs-border)}.identity-audit-documents dl{display:grid;grid-template-columns:112px minmax(0,1fr);font-size:var(--rs-font-size-body);gap:16px;margin:20px 0}.identity-audit-documents dt{font-weight:400;color:var(--rs-text-secondary);margin:0}.identity-audit-documents dd{margin:0;overflow-wrap:anywhere}
@media(max-width:600px){.identity-audit-documents dl{grid-template-columns:88px minmax(0,1fr);gap:12px}.identity-audit-heading{gap:12px}.identity-audit-heading p{max-width:28ch}}
</style>
