<script setup lang="ts">
import brandLogo from "../assets/company-logo.png";
// 不存在的页面不展示目标路径或内部信息；返回工作台仍通过原有会话和权限守卫。
</script>
<template>
  <main class="not-found-page">
    <header><img :src="brandLogo" width="5398" height="1506" alt="润商网络" /></header>
    <section class="not-found-content" aria-labelledby="not-found-title">
      <p class="not-found-code" aria-hidden="true">404</p>
      <h1 id="not-found-title">404 · 页面不存在</h1>
      <p>这个页面可能已被移动，或链接地址有误。<br />回到工作台，继续处理项目工作。</p>
      <RouterLink to="/">返回工作台<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 12h16m-6-6 6 6-6 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg></RouterLink>
    </section>
    <footer>培训及会展项目管理系统</footer>
  </main>
</template>
<style scoped>
/* 失效地址采用品牌化独立页面，信息与唯一返回动作靠留白组织，适配短屏与手机。 */
.not-found-page { min-height:100dvh; display:grid; grid-template-rows:auto 1fr auto; gap:48px; padding:36px clamp(24px,6vw,96px); background:#fbfbfa; color:#262724; font-family:"SF Pro Display","Helvetica Neue","PingFang SC","Microsoft YaHei",sans-serif; }.not-found-page header img { width:168px; height:auto; object-fit:contain; }.not-found-content { width:min(100%,720px); align-self:center; justify-self:center; padding-block:28px 64px; }.not-found-code { margin:0 0 24px; color:#d7dad1; font-size:clamp(100px,14vw,180px); font-weight:650; line-height:.9; letter-spacing:-.07em; font-variant-numeric:tabular-nums; }.not-found-content h1 { margin:0 0 16px; font-size:30px; font-weight:600; letter-spacing:-.03em; line-height:1.3; }.not-found-content>p:not(.not-found-code) { margin:0; color:#777972; font-size:15px; line-height:1.8; }.not-found-content a { display:inline-flex; align-items:center; gap:32px; min-height:48px; margin-top:32px; padding:12px 18px; border-radius:5px; background:#262724; color:#fff; font-size:14px; text-decoration:none; transition:background 180ms,transform 180ms; }.not-found-content a svg { width:18px; height:18px; }.not-found-content a:hover { background:#41433e; }.not-found-content a:active { transform:scale(.99); }.not-found-content a:focus-visible { outline:3px solid #262724; outline-offset:4px; }.not-found-page footer { color:#777972; font-size:12px; }
@media(max-width:420px) { .not-found-page { padding:24px; gap:32px; }.not-found-page header img { width:150px; }.not-found-content h1 { font-size:25px; }.not-found-content { padding-block:24px; } }
@media(prefers-reduced-motion:reduce) { .not-found-content a { transition:none; } }
/* 缺失页面使用同一中性品牌样式；只保留原有返回动作，不展示失效路径或内部数据。 */
.not-found-page { background:#fff; color:#171717; font-family:var(--rs-font); font-size:14px; }
.not-found-page header img { width:150px; }
.not-found-content { max-width:560px; }
.not-found-code { color:#e5e5e5; font-size:clamp(88px,12vw,144px); }
.not-found-content h1 { font-size:28px; letter-spacing:-.025em; }
.not-found-content>p:not(.not-found-code) { color:#666; font-size:14px; }
.not-found-content a { background:#171717; border-radius:6px; gap:24px; }
.not-found-content a:hover { background:#333; }
.not-found-content a:focus-visible { outline:2px solid #0070f3; outline-offset:3px; }
.not-found-page footer { color:#666; font-size:12px; }
@media(max-width:420px) { .not-found-content h1 { font-size:24px; } }
</style>
