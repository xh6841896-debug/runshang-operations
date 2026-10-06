<script setup lang="ts">
import PublicParticipantShell from "../components/PublicParticipantShell.vue";
/** 授权失败不展示上游响应或凭证，用户重新扫码启动新的验证。 */
</script>
<template><PublicParticipantShell><div class="wechat-error" role="alert"><h1>微信识别失败</h1><p>请在微信中重新扫码</p></div></PublicParticipantShell></template>
<style scoped>.wechat-error{padding:32px 0;text-align:center}.wechat-error h1{font-size:24px}.wechat-error p{color:var(--rs-text-secondary)}</style>
