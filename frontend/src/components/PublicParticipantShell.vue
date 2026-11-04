<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import brandLogo from "../assets/company-logo.png";
/** 公开参会页面独立于员工会话和导航；活动信息、确认动作、回执在同一单列中顺序呈现。 */
defineProps<{ busy?: boolean }>();
</script>
<template>
  <main class="participant-page">
    <header class="participant-brand"><img :src="brandLogo" width="5398" height="1506" :alt="$t('润商网络')" /><span>{{ $t("活动参与") }}</span></header>
    <section class="participant-card" :aria-busy="busy"><slot /></section>
    <footer class="participant-footer">{{ $t("润商网络 · 培训及会展项目管理系统") }}<br /><span>{{ $t("请妥善保管您的个人参与链接。") }}</span></footer>
  </main>
</template>
<style scoped>
/* 公开端与后台共用 Art 语义令牌；仍独立于员工会话，不把参会人带入后台导航。 */
.participant-page { min-height:100dvh; padding:32px 24px calc(32px + env(safe-area-inset-bottom)); background:var(--rs-canvas); color:var(--rs-text); font-family:var(--rs-font); }
.participant-brand { display:flex; align-items:center; justify-content:space-between; gap:24px; max-width:640px; margin:0 auto 48px; }.participant-brand img { width:168px; height:auto; max-width:65%; object-fit:contain; }.participant-brand>span { color:var(--rs-text-secondary); font-size:14px; }
.participant-card { max-width:640px; min-height:340px; margin:auto; padding:36px; background:var(--rs-surface); border:1px solid var(--rs-border); border-radius:var(--rs-radius-lg); }.participant-footer { max-width:640px; margin:32px auto 0; color:var(--rs-text-secondary); font-size:var(--rs-font-size-body); line-height:1.8; }.participant-footer>span { color:var(--rs-text-faint); }
@media(max-width:420px) { .participant-page { padding:24px 16px calc(24px + env(safe-area-inset-bottom)); }.participant-brand { margin-bottom:32px; }.participant-brand img { width:150px; }.participant-brand>span { font-size:var(--rs-font-size-body); }.participant-card { min-height:320px; padding:28px 20px; } }
</style>
