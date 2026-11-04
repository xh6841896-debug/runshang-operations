<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { useAppearancePreferences } from "../composables/useAppearancePreferences";
import WorkspacePageHeader from "../components/workspace/WorkspacePageHeader.vue";
import { useFormFeedback } from "../composables/useFormFeedback";
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import { apiRequest } from "../api/http";
import { useAuthStore } from "../stores/auth";
import PasswordStrength from "../components/PasswordStrength.vue";

// 设置中心复用同一改密表单，旧独立路由仍承接临时密码强制更换流程。
withDefaults(defineProps<{ embedded?: boolean }>(), { embedded: false });

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();

// 本人账号页只读取当前会话资料；密码只在本次请求中提交，不写日志或浏览器存储。
const auth = useAuthStore(), router = useRouter();
const appearance = useAppearancePreferences(), linear = computed(() => appearance.value === "linear");
const currentPassword = ref(""), newPassword = ref(""), confirmation = ref(""), error = ref(""), busy = ref(false);
const visible = ref({ current: false, next: false, confirmation: false });
const roleLabels: Record<string, string> = { SYSTEM_ADMIN: "系统管理员", COMPANY_LEADER: "总经理", CHAIRMAN: "董事长", DEPARTMENT_MANAGER: "部门总监", PROJECT_MANAGER: "项目主管", PROJECT_MEMBER: "项目成员" };
// 个人资料与负责人头像统一取姓名首字，避免截取“管理员”的末尾两字。
const initials = computed(() => Array.from((auth.user?.displayName || auth.user?.username || "员").trim())[0] || "员");
const passwordBytes = computed(() => new TextEncoder().encode(newPassword.value).length);
const lengthValid = computed(() => newPassword.value.length >= 8 && !!newPassword.value.trim());
const bytesValid = computed(() => passwordBytes.value <= 72);
const matches = computed(() => !!confirmation.value && confirmation.value === newPassword.value);

// 最低长度和 UTF-8 字节上限与服务端保持一致；本地强度条只提供反馈，不增加字符组合门槛。
async function submit() {
  if (busy.value) return;
  error.value = "";
  if (!lengthValid.value) { formFeedback.errors.value = { newPassword: "新密码至少需要 8 个字符。" }; return; }
  if (!bytesValid.value) { formFeedback.errors.value = { newPassword: "新密码过长，请缩短后重试。" }; return; }
  if (!matches.value) { formFeedback.errors.value = { confirmation: "两次输入的新密码不一致。" }; return; }
  busy.value = true;
  try {
    await apiRequest("/auth/password", { method: "POST", body: JSON.stringify({ currentPassword: currentPassword.value, newPassword: newPassword.value }) });
    // 服务端改密成功后撤销会话；立即清除本地身份和敏感输入，不能保留旧账号菜单。
    auth.clearSession();
    clearInputs();
    await router.replace({ name: "login", query: { reason: "security-updated" } });
  } catch (cause) { error.value = formFeedback.message(cause, "操作失败，请重试。"); }
  finally { busy.value = false; }
}
function clearInputs() {
  currentPassword.value = ""; newPassword.value = ""; confirmation.value = ""; error.value = "";
  formFeedback.errors.value = {};
  visible.value = { current: false, next: false, confirmation: false };
}
</script>

<template>
  <div class="account-page" :class="{'page-wrap':!embedded, 'account-embedded':embedded, 'account-document':linear}">
    <div v-if="!embedded && linear" class="account-document-heading"><RouterLink v-if="!auth.user?.passwordChangeRequired" class="account-back" to="/account/profile">{{ $t("← 返回个人中心") }}</RouterLink><WorkspacePageHeader :title="$t('账号与密码')" :subtitle="$t('管理当前登录账号的密码。')" /></div>
    <div v-else-if="!embedded" class="page-heading"><div><RouterLink v-if="!auth.user?.passwordChangeRequired" class="account-back" to="/account/profile">{{ $t("← 返回个人中心") }}</RouterLink><h1>{{ $t("账号与密码") }}</h1></div></div>
    <!-- 资料与密码表单共用当前会话；只读摘要不增加其他员工或身份切换入口。 -->
    <section class="account-profile" :aria-label="$t('当前账号')">
      <div class="account-person"><span class="account-avatar" aria-hidden="true">{{ initials }}</span><div><h2>{{ auth.user?.displayName }}</h2><p>{{ auth.user?.username }}</p></div></div>
      <dl><div><dt>{{ $t("角色") }}</dt><dd class="account-roles"><span v-for="role in auth.user?.roles" :key="role">{{ $t($t(roleLabels[role]) || role) }}</span></dd></div><div><dt>{{ $t("密码状态") }}</dt><dd><span class="account-status" :class="{ pending: auth.user?.passwordChangeRequired }">{{ auth.user?.passwordChangeRequired ? $t("待更换临时密码") : $t("已设置") }}</span></dd></div></dl>
    </section>
    <div class="account-layout">
      <section class="account-panel" aria-labelledby="password-heading">
        <header class="account-panel-head"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></svg><h2 id="password-heading">{{ $t("修改密码") }}</h2></header>
        <p v-if="linear" class="account-password-intro">{{ $t("更新密码后需要重新登录。") }}</p>
        <form v-field-errors="formFeedback" class="account-form" :aria-busy="busy" @submit.prevent="submit">
          <p v-if="auth.user?.passwordChangeRequired" role="status" class="account-warning">{{ $t("请先更换临时密码。") }}</p>
          <p v-if="error" id="password-error" role="alert" class="account-error">{{ $t(error) }}</p>
          <div class="account-field">
            <label for="current-password">{{ $t("当前密码") }}</label><div class="account-input art-input-group"><input name="currentPassword" id="current-password" v-model="currentPassword" :type="visible.current ? 'text' : 'password'" required autocomplete="current-password" maxlength="256" :disabled="busy" :aria-describedby="error ? 'password-error' : undefined" /><button type="button" :disabled="busy" :aria-label="visible.current ? $t('隐藏当前密码') : $t('显示当前密码')" :aria-pressed="visible.current" @click="visible.current = !visible.current"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/><path v-if="visible.current" d="m3 3 18 18"/></svg></button></div>
          </div>
          <div class="account-field">
            <label for="new-password">{{ $t("新密码") }}</label><div class="account-input art-input-group"><input name="newPassword" id="new-password" v-model="newPassword" :type="visible.next ? 'text' : 'password'" required autocomplete="new-password" minlength="8" maxlength="72" :disabled="busy" aria-describedby="password-rule" :aria-invalid="newPassword ? !lengthValid || !bytesValid : undefined" /><button type="button" :disabled="busy" :aria-label="visible.next ? $t('隐藏新密码') : $t('显示新密码')" :aria-pressed="visible.next" @click="visible.next = !visible.next"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/><path v-if="visible.next" d="m3 3 18 18"/></svg></button></div>
            <div class="account-field-meta"><small id="password-rule">{{ $t("至少 8 个字符") }}</small></div>
            <PasswordStrength :password="newPassword" />
          </div>
          <div class="account-field">
            <label for="confirm-password">{{ $t("确认新密码") }}</label><div class="account-input art-input-group"><input name="confirmation" id="confirm-password" v-model="confirmation" :type="visible.confirmation ? 'text' : 'password'" required autocomplete="new-password" minlength="8" maxlength="72" :disabled="busy" :aria-invalid="confirmation ? !matches : undefined" aria-describedby="password-match" /><button type="button" :disabled="busy" :aria-label="visible.confirmation ? $t('隐藏确认密码') : $t('显示确认密码')" :aria-pressed="visible.confirmation" @click="visible.confirmation = !visible.confirmation"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/><path v-if="visible.confirmation" d="m3 3 18 18"/></svg></button></div>
            <small id="password-match" class="account-match" :class="{ 'account-invalid': confirmation && !matches }">{{ confirmation ? matches ? $t("两次密码一致") : $t("两次输入的密码不一致") : '' }}</small>
          </div>
          <div class="account-form-actions"><button type="submit" class="primary-action" :disabled="busy">{{ busy ? $t("保存中…") : $t("保存并重新登录") }}</button><button type="button" class="secondary-action" :disabled="busy" @click="clearInputs">{{ $t("清空输入") }}</button></div>
        </form>
      </section>

    </div>
  </div>
</template>

<style scoped>
/* 账号资料与改密表单对应同一会话；只保留真实资料、密码规则和操作反馈。 */
.account-page { max-width: 1150px; }
.account-back { display: inline-flex; margin-bottom: 12px; font-size: var(--rs-font-size-body); color: var(--rs-text-secondary); }
.account-back:hover { color: var(--rs-primary); }
/* 内嵌时沿用设置正文的边界和标题，只保留账号资料及一份密码表单。 */
.account-embedded { width: 100%; }
.account-embedded .account-profile { padding: 0 0 24px; margin-bottom: 24px; border: 0; border-bottom: 1px solid var(--rs-border); border-radius: 0; gap: 24px; background: transparent; }
.account-embedded .account-person { min-width: 180px; }
.account-embedded .account-person h2 { font-size: 15px; }
.account-embedded .account-profile dl { gap: 24px; }
.account-embedded .account-panel { border: 0; border-radius: 0; background: transparent; }
.account-embedded .account-panel-head { padding: 0 0 16px; min-height: 0; }
.account-embedded .account-form { padding: 24px 0 0; max-width: 480px; }
.account-profile { display: flex; align-items: center; gap: 40px; padding: 24px; margin-bottom: 22px; border: 1px solid var(--rs-border); border-radius: var(--rs-radius-md); background: var(--rs-surface); }
.account-person { display: flex; align-items: center; gap: 14px; min-width: 230px; }
.account-avatar { display: grid; place-items: center; width: 48px; height: 48px; flex-shrink: 0; border-radius: 12px; background: var(--rs-primary-soft); color: var(--rs-primary); font-size: 17px; font-weight: 600; }
.account-person h2 { margin: 0 0 3px; font-size: 18px; font-weight: 600; }
.account-person p { margin: 0; color: var(--rs-text-secondary); font-size: var(--rs-font-size-body); }
.account-profile dl { display: flex; align-items: center; gap: 40px; margin: 0; flex-wrap: wrap; }
.account-profile dt { margin-bottom: 7px; color: var(--rs-text-secondary); font-size: var(--rs-font-size-body); }
.account-profile dd { margin: 0; font-size: var(--rs-font-size-body); }
.account-roles { display: flex; gap: 6px; flex-wrap: wrap; }
.account-roles span { display: inline-flex; padding: 3px 8px; border-radius: 4px; background: var(--rs-primary-soft); color: var(--rs-primary); font-size: var(--rs-font-size-body); }
.account-status { display: inline-flex; align-items: center; gap: 6px; color: var(--rs-success); }
.account-status::before { content: ""; width: 5px; height: 5px; border-radius: 50%; background: currentColor; }
.account-status.pending { color: var(--rs-warning); }
.account-layout { display: grid; grid-template-columns: minmax(0, 1fr); max-width: 760px; }
.account-panel { min-width: 0; overflow: hidden; border: 1px solid var(--rs-border); border-radius: var(--rs-radius-md); background: var(--rs-surface); }
.account-panel-head { display: flex; align-items: center; gap: 9px; min-height: 59px; padding: 16px 24px; border-bottom: 1px solid var(--rs-border); }
.account-panel-head h2 { margin: 0; font-size: 14px; font-weight: 600; }
.account-panel-head svg, .account-input svg { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
.account-panel-head svg { color: var(--rs-primary); }
.account-form { padding: 24px; }
.account-field { margin-bottom: 23px; }
.account-field label { display: block; margin-bottom: 8px; font-size: var(--rs-font-size-body); font-weight: 500; }
.account-input { display: flex; align-items: center; min-height: 44px; border: 1px solid var(--rs-border-strong); border-radius: 6px; transition: border-color 180ms, box-shadow 180ms; }
.account-input:focus-within { border-color: var(--rs-primary); box-shadow: 0 0 0 3px #1267a710; }
.account-input:has([aria-invalid="true"]) { border-color: var(--rs-danger); }
.account-input input { min-width: 0; width: 100%; min-height: 42px; padding: 10px 12px; border: 0; outline: none; border-radius: 6px; color: var(--rs-text); background: transparent; font-size: var(--rs-font-size-body); }
.account-input input:focus-visible { outline: none; }
.account-input button { display: grid; place-items: center; width: 40px; height: 40px; flex-shrink: 0; margin-right: 2px; border: 0; border-radius: 4px; color: var(--rs-text-secondary); background: transparent; transition: background-color 160ms, color 160ms; }
.account-input button:hover { color: var(--rs-primary); background: var(--rs-primary-soft); }
.account-field-meta { display: flex; justify-content: space-between; gap: 10px; margin-top: 7px; }
.account-field small { font-size: var(--rs-font-size-body); color: var(--rs-text-secondary); }
.account-match { display: block; min-height: 17px; margin-top: 7px; }
.account-field .account-invalid { color: var(--rs-danger); }
.account-form-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
.account-form-actions button { min-height: 42px; }
.account-error, .account-warning { padding: 10px 12px; margin: 0 0 22px; border-radius: 5px; color: var(--rs-danger); background: var(--rs-danger-soft); font-size: var(--rs-font-size-body); }
.account-warning { color: var(--rs-warning); background: var(--rs-warning-soft); }
/* 窄屏将资料顺序展开，密码字段保持完整宽度和触摸可用字号。 */
@media (max-width: 980px) { .account-layout { grid-template-columns: 1fr; } .account-profile { gap: 24px; flex-wrap: wrap; } .account-profile dl { gap: 24px; } }
@media (max-width: 600px) { .account-profile { padding: 20px; } .account-person { min-width: 0; width: 100%; } .account-form { padding: 20px 16px; } .account-panel-head { padding-inline: 16px; } .account-input input { font-size: 16px; } .account-field-meta { flex-wrap: wrap; gap: 4px; } }

/* 账号页去除重复卡片边界，以只读身份摘要和字段区域形成清晰的阅读次序。 */
.account-document:not(.account-embedded){display:grid;grid-template-columns:224px minmax(0,1fr);gap:32px 48px;max-width:1080px}.account-document-heading{grid-column:1 / -1}.account-document-heading .account-back{margin-bottom:12px}.account-document .account-profile{align-self:start;display:block;border:0;border-radius:0;background:transparent;padding:0 28px 24px 0;margin:0;border-right:1px solid var(--rs-border)}.account-document .account-person{min-width:0;gap:12px}.account-document .account-person h2{font-size:15px;font-weight:500}.account-document .account-avatar{width:36px;height:36px;border-radius:6px;background:var(--rs-surface-subtle);color:var(--rs-text);font-size:var(--rs-font-size-body)}.account-document .account-profile dl{display:grid;gap:24px;margin-top:28px}.account-document .account-roles span{color:var(--rs-text-secondary);background:var(--rs-surface-subtle);font-size:var(--rs-font-size-body)}.account-document .account-panel{background:transparent;border:0;border-radius:0;overflow:visible}.account-document .account-panel-head{min-height:0;padding:0;border:0}.account-document .account-panel-head h2{font-size:18px;font-weight:500}.account-document .account-panel-head>svg{display:none}.account-password-intro{font-size:var(--rs-font-size-body);color:var(--rs-text-secondary);margin:10px 0 28px;line-height:1.8}.account-document .account-form{padding:0;max-width:440px}.account-document .account-input{min-height:40px;border-radius:5px}.account-document .account-input:focus-within{box-shadow:0 0 0 2px var(--rs-primary-soft)}.account-document .account-input input{min-height:38px;font-size:var(--rs-font-size-body);padding:8px 10px}.account-document .account-input button{height:36px;width:36px}.account-document .account-field{margin-bottom:24px}.account-document .account-form-actions{border-top:1px solid var(--rs-border);padding-top:24px;margin-top:28px;gap:16px}.account-document .account-form-actions .secondary-action{border:0;background:transparent;color:var(--rs-text-secondary)}
.account-document.account-embedded .account-profile{display:flex;align-items:center;padding:0 0 24px;border-right:0;border-bottom:1px solid var(--rs-border);margin-bottom:28px;gap:24px}.account-document.account-embedded .account-profile dl{display:flex;gap:24px;margin:0}.account-document.account-embedded .account-person{min-width:180px}
@media(max-width:780px){.account-document:not(.account-embedded){grid-template-columns:minmax(0,1fr);gap:24px}.account-document .account-profile{border-right:0;border-bottom:1px solid var(--rs-border);padding:0 0 24px;display:flex;flex-wrap:wrap;gap:24px}.account-document .account-profile dl{display:flex;gap:24px;margin:0}.account-document .account-form{max-width:none}.account-document.account-embedded .account-person{min-width:0}.account-document.account-embedded .account-profile dl{gap:20px}.account-document .account-input input{font-size:16px}.account-document .account-person{width:auto}}
</style>
