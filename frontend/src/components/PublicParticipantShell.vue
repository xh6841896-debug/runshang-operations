<script setup lang="ts">
import brandLogo from "../assets/company-logo.png";
/** 公开参会页面独立于员工会话和导航；活动信息、确认动作、回执在同一单列中顺序呈现。 */
defineProps<{ busy?: boolean }>();
</script>
<template>
  <main class="participant-page">
    <header class="participant-brand"><img :src="brandLogo" width="5398" height="1506" alt="润商网络" /><span>活动参与</span></header>
    <section class="participant-card" :aria-busy="busy"><slot /></section>
    <footer class="participant-footer">润商网络 · 培训及会展项目管理系统<br /><span>请妥善保管您的个人参与链接。</span></footer>
  </main>
</template>
<style scoped>
/* 通过色阶和留白区分活动与办理区域，不用大阴影；公开端的中性令牌不会受后台外观影响。 */
.participant-page { --rs-text:#262724; --rs-text-secondary:#777972; --rs-primary:#262724; --rs-primary-hover:#41433e; --rs-primary-soft:#f2f3ef; --rs-border:#e8e9e5; --rs-secondary:#346538; --rs-danger:#9f2f2d; min-height:100dvh; padding:32px 24px calc(32px + env(safe-area-inset-bottom)); background:#fbfbfa; color:var(--rs-text); font-family:"SF Pro Display","Helvetica Neue","PingFang SC","Microsoft YaHei",sans-serif; }
.participant-brand { display:flex; align-items:center; justify-content:space-between; gap:24px; max-width:640px; margin:0 auto 48px; }.participant-brand img { width:168px; height:auto; max-width:65%; object-fit:contain; }.participant-brand>span { color:var(--rs-text-secondary); font-size:14px; }
.participant-card { max-width:640px; min-height:340px; margin:auto; padding:36px; background:#fff; border-radius:8px; }.participant-footer { max-width:640px; margin:32px auto 0; color:var(--rs-text-secondary); font-size:12px; line-height:1.8; }.participant-footer>span { color:#979a91; }
@media(max-width:420px) { .participant-page { padding:24px 16px calc(24px + env(safe-area-inset-bottom)); }.participant-brand { margin-bottom:32px; }.participant-brand img { width:150px; }.participant-brand>span { font-size:13px; }.participant-card { min-height:320px; padding:28px 20px; } }
</style>
