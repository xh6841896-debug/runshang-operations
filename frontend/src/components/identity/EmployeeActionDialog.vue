<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
// 现有业务表单使用 Art 容器，字段名称、原生校验及提交权限沿用本组件的处理。
import { useFormFeedback } from "../../composables/useFormFeedback";
import { ref } from "vue";
import { identityApi, type Employee } from "../../api/identity";
import PasswordStrength from "../PasswordStrength.vue";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();

/** 高风险动作仍核对员工与后果；临时密码至少八字符，强度在本地显示且不持久化。 */
const props = defineProps<{ employee: Employee; action: "password" | "sessions/revoke" | "mfa/reset" }>();
const emit = defineEmits<{ close: []; saved: [] }>();
const reason = ref(""), password = ref(""), error = ref("");
const busy = ref(false), confirmed = ref(false);
const labels = { password: "重置密码", "sessions/revoke": "撤销会话", "mfa/reset": "重置验证器" };
async function submit() {
  busy.value = true; error.value = "";
  try {
    await identityApi.action(props.employee.id, props.action, { revision: props.employee.revision, reason: reason.value, ...(props.action === "password" ? { password: password.value } : {}) });
    password.value = ""; emit("saved");
  } catch (cause) { error.value = formFeedback.message(cause, "操作未完成，请检查连接后重试。"); }
  finally { busy.value = false; }
}
</script>

<template>
  <el-dialog :model-value="true" :title="$t(labels[action])" width="min(500px, calc(100vw - 32px))" :close-on-click-modal="false" :show-close="!busy" :close-on-press-escape="!busy" @close="emit('close')">
    <ArtForm v-field-errors="formFeedback" class="identity-form" :aria-busy="busy" @submit.prevent="submit">
      <p>{{ $t("操作员工：") }}<strong>{{ employee.displayName }}（{{ employee.username }}）</strong></p>
      <p class="identity-notice">{{ $t("该员工的现有会话将失效。") }}{{ action === 'password' ? $t("新密码为临时密码，下次登录必须修改。") : action === 'mfa/reset' ? $t("请先通过公司内部渠道核验本人身份。原验证器和恢复码将失效，下次登录需重新绑定。") : $t("员工需要重新验证身份后才能继续操作。") }}</p>
      <p v-if="error" class="identity-error" role="alert">{{ $t(error) }}</p>
      <label v-if="action === 'password'">{{ $t("新临时密码") }}<input name="password" v-model="password" type="password" minlength="8" maxlength="72" required autocomplete="new-password" /><PasswordStrength :password="password" /></label>
      <label class="identity-inline"><input name="confirmed" v-model="confirmed" type="checkbox" required />{{ $t("我已核对员工身份及本次操作的影响") }}</label>
      <div class="identity-form-actions"><button class="secondary-action" type="button" :disabled="busy" @click="emit('close')">{{ $t("取消") }}</button><button class="primary-action" :disabled="busy || !confirmed">{{ $t(busy ? $t("处理中…") : $t("确认{0}",[$t(labels[action])])) }}</button></div>
    </ArtForm>
  </el-dialog>
</template>
