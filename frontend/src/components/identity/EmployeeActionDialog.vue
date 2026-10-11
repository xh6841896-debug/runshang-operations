<script setup lang="ts">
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
  <el-dialog :model-value="true" :title="labels[action]" width="min(500px, calc(100vw - 32px))" :close-on-click-modal="false" :show-close="!busy" :close-on-press-escape="!busy" @close="emit('close')">
    <form v-field-errors="formFeedback" class="identity-form" :aria-busy="busy" @submit.prevent="submit">
      <p>操作员工：<strong>{{ employee.displayName }}（{{ employee.username }}）</strong></p>
      <p class="identity-notice">该员工的现有会话将失效。{{ action === 'password' ? '新密码为临时密码，下次登录必须修改。' : action === 'mfa/reset' ? '请先通过公司内部渠道核验本人身份。原验证器和恢复码将失效，下次登录需重新绑定。' : '员工需要重新验证身份后才能继续操作。' }}</p>
      <p v-if="error" class="identity-error" role="alert">{{ error }}</p>
      <label v-if="action === 'password'">新临时密码<input name="password" v-model="password" type="password" minlength="8" maxlength="72" required autocomplete="new-password" /><PasswordStrength :password="password" /></label>
      <label class="identity-inline"><input name="confirmed" v-model="confirmed" type="checkbox" required />我已核对员工身份及本次操作的影响</label>
      <div class="identity-form-actions"><button class="secondary-action" type="button" :disabled="busy" @click="emit('close')">取消</button><button class="primary-action" :disabled="busy || !confirmed">{{ busy ? '处理中…' : `确认${labels[action]}` }}</button></div>
    </form>
  </el-dialog>
</template>
