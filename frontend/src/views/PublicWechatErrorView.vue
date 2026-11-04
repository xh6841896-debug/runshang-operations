<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import PublicParticipantShell from "../components/PublicParticipantShell.vue";
/** 授权失败不展示凭证或上游响应；只允许回到浏览器历史中已知的公开参会入口。 */
const previousPath = window.history.state?.back;
const returnTo = typeof previousPath === "string" && /^\/(registration|participant|check-in)\/[^/?#]+$/.test(previousPath) ? previousPath : undefined;
</script>
<template>
  <PublicParticipantShell>
    <div class="wechat-error" role="alert">
      <svg viewBox="0 0 48 48" width="48" height="48" fill="none" aria-hidden="true"><circle cx="24" cy="24" r="20" stroke="currentColor" stroke-width="2" /><path d="M24 13v14m0 7v1" stroke="currentColor" stroke-width="3" stroke-linecap="round" /></svg>
      <h1>{{ $t("微信识别失败") }}</h1><p>{{ $t("请在微信中重新扫码，继续报名或签到。") }}</p>
      <RouterLink v-if="returnTo" :to="returnTo">{{ $t("返回参与页面") }}</RouterLink>
      <p v-else class="wechat-error-help">{{ $t("关闭此页后，重新扫描活动或个人确认二维码。仍无法识别时，请联系活动工作人员。") }}</p>
    </div>
  </PublicParticipantShell>
</template>
<style scoped>
/* 失败页给出可执行的恢复方式；没有可信前页时不构造包含活动凭证的返回地址。 */
.wechat-error { display:grid; gap:20px; padding:24px 0; color:#9f2f2d; }.wechat-error h1 { color:var(--rs-text); font-size:28px; font-weight:600; letter-spacing:-.03em; line-height:1.3; margin:0; }.wechat-error p { color:var(--rs-text); margin:0; font-size:15px; line-height:1.8; }.wechat-error .wechat-error-help { color:var(--rs-text-secondary); font-size:14px; }.wechat-error a { display:inline-flex; align-items:center; justify-content:center; min-height:48px; margin-top:8px; padding:12px 16px; background:var(--rs-primary); border-radius:5px; color:#fff; font-size:14px; text-decoration:none; }.wechat-error a:focus-visible { outline:3px solid var(--rs-primary); outline-offset:3px; }
@media(max-width:420px) { .wechat-error h1 { font-size:25px; } }
/* 授权异常保留红色语义和已有可信返回链接，恢复按钮与公开表单采用同一黑白视觉。 */
.wechat-error { gap:16px; color:#c62828; }
.wechat-error h1 { font-size:26px; letter-spacing:-.025em; }
.wechat-error p { font-size:14px; line-height:1.8; }
.wechat-error .wechat-error-help { padding:16px; border:1px solid var(--rs-border); border-radius:6px; background:#fafafa; font-size:var(--rs-font-size-body); }
.wechat-error a { background:#171717; border-radius:6px; }
.wechat-error a:hover { background:#333; }
.wechat-error a:focus-visible { outline:2px solid #0070f3; outline-offset:3px; }
@media(max-width:420px) { .wechat-error h1 { font-size:24px; } }
</style>
