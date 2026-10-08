<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";
import { ApiError, apiRequest } from "../api/http";
import { useAuthStore } from "../stores/auth";
import PasswordStrength from "../components/PasswordStrength.vue";
import "../styles/identity.css";
// 本人改密后撤销会话；八字符最低长度与服务端一致，强度提示不限制字符组合。
const auth=useAuthStore(), router=useRouter();
const currentPassword=ref(""),newPassword=ref(""),confirmation=ref(""),error=ref(""),busy=ref(false);
async function submit(){
 error.value="";
 if(newPassword.value!==confirmation.value){error.value="两次输入的新密码不一致。";return;}
 busy.value=true;
 try{await apiRequest("/auth/password",{method:"POST",body:JSON.stringify({currentPassword:currentPassword.value,newPassword:newPassword.value})});auth.clearSession();await router.replace({name:"login",query:{reason:"security-updated"}});}
 catch(cause){error.value=cause instanceof ApiError?cause.message:"操作失败，请重试。";}finally{busy.value=false;}
}
</script>
<template><div class="page-wrap narrow-page"><div class="page-heading"><h1>账号与密码</h1></div><section class="identity-panel identity-panel-body"><h2>修改密码</h2><p v-if="auth.user?.passwordChangeRequired" role="status">请先更换临时密码。</p><form class="identity-form personal-security-form" @submit.prevent="submit"><p v-if="error" role="alert" class="identity-error">{{ error }}</p><label>当前密码<input v-model="currentPassword" type="password" required autocomplete="current-password" maxlength="256" /></label><label>新密码<input v-model="newPassword" type="password" required autocomplete="new-password" minlength="8" maxlength="72" /><small>至少 8 个字符。</small><PasswordStrength :password="newPassword" /></label><label>确认新密码<input v-model="confirmation" type="password" required autocomplete="new-password" minlength="8" maxlength="72" /></label><button class="primary-action" :disabled="busy">{{ busy?'保存中…':'保存并重新登录' }}</button></form></section></div></template>
