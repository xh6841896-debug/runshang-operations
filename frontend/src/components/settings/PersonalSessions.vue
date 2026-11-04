<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { dateLocale } from "../../locales";
// 语言只作用于日期和操作提示，不改变业务状态值、记录正文或提交数据。

import { onMounted, ref } from "vue";
import { apiRequest } from "../../api/http";

/** 本人设备列表只接收不可登录的摘要标识；撤销前明确确认，不提供其他员工会话或退出当前设备的旁路。 */
interface Session { id:string;device:string;createdAt:string;lastAccessedAt:string;expiresAt:string;current:boolean }
const sessions=ref<Session[]>([]), busy=ref(false), removing=ref(""), error=ref(""), notice=ref("");
async function load() {
  busy.value=true;error.value="";
  try { sessions.value=await apiRequest<Session[]>("/auth/sessions"); }
  catch(cause) { error.value=cause instanceof Error?cause.message:"登录设备读取失败，请重试。"; }
  finally { busy.value=false; }
}
async function revoke(session:Session) {
  if(removing.value || !window.confirm(`退出「${session.device}」的登录？该设备正在打开的后台或赛事播放页将失去访问权限。`))return;
  removing.value=session.id;error.value="";notice.value="";
  try { await apiRequest(`/auth/sessions/${session.id}`,{method:"DELETE"});notice.value="已退出该设备。";await load(); }
  catch(cause) { error.value=cause instanceof Error?cause.message:"退出失败，请刷新核对。"; }
  finally { removing.value=""; }
}
const time=(value:string)=>new Date(value).toLocaleString(dateLocale(),{hour12:false});
onMounted(load);
</script>
<template><div class="personal-sessions"><div class="identity-actions"><button class="secondary-action" :disabled="busy || !!removing" @click="load">{{ $t("刷新设备") }}</button></div><p v-if="busy" role="status">{{ $t("正在读取登录设备…") }}</p><p v-if="error" role="alert" class="identity-error">{{ $t(error) }}</p><p v-if="notice" role="status">{{ $t(notice) }}</p><p class="identity-muted">{{ $t("仅显示当前有效会话。退出播放电脑会中断赛事画面，请先与现场人员确认。") }}</p><ul><li v-for="session in sessions" :key="session.id"><div><strong>{{ session.device }}</strong><span v-if="session.current">{{ $t("当前设备") }}</span><small>{{ $t("登录：") }}{{ time(session.createdAt) }}</small><small>{{ $t("最近活动：") }}{{ time(session.lastAccessedAt) }}</small></div><button v-if="!session.current" class="secondary-action" :disabled="!!removing || busy" @click="revoke(session)">{{ removing===session.id?$t("正在退出…"):$t("退出此设备") }}</button></li></ul></div></template>
<style scoped>
/* 会话信息在窄屏纵向排列，避免时间和设备操作互相挤压。 */
.personal-sessions ul{list-style:none;margin:20px 0 0;padding:0}.personal-sessions li{display:flex;justify-content:space-between;gap:20px;align-items:center;padding:20px 0;border-top:1px solid var(--rs-border)}.personal-sessions strong{font-size:14px}.personal-sessions small{display:block;margin-top:8px;color:var(--rs-text-secondary)}.personal-sessions li span{font-size:var(--rs-font-size-body);margin-left:12px;color:var(--rs-primary)}@media(max-width:520px){.personal-sessions li{align-items:flex-start;flex-direction:column}}
</style>
