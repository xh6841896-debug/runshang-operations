<script setup lang="ts">
/** 手机公开页沿用润商品牌，只提供当前参会流程，不加载员工导航或后台会话。 */
defineProps<{ busy?: boolean }>();
</script>
<template><main class="participant-page"><header class="participant-brand"><span aria-hidden="true">润</span><strong>润商</strong></header><section class="participant-card" :aria-busy="busy"><slot /></section></main></template>
<style scoped>
.participant-page{min-height:100svh;padding:24px 16px calc(32px + env(safe-area-inset-bottom));background:var(--rs-canvas);font-family:var(--rs-font);color:var(--rs-text)}.participant-brand{display:flex;align-items:center;gap:10px;max-width:620px;margin:0 auto 24px}.participant-brand span{display:grid;place-items:center;width:36px;height:36px;border-radius:10px;background:var(--rs-primary);color:white;font-size:22px;font-weight:700}.participant-brand strong{font-size:18px}.participant-card{max-width:620px;margin:auto;padding:28px;background:white;border:1px solid var(--rs-border);border-radius:20px;box-shadow:0 12px 36px #1f3d6210}@media(max-width:420px){.participant-page{padding-top:18px}.participant-card{padding:24px 20px;border-radius:16px}}
</style>
