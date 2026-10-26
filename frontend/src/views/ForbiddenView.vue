<script setup lang="ts">
import PageState from "../components/PageState.vue";
import AppIcon from "../components/AppIcon.vue";
import { useAppearancePreferences } from "../composables/useAppearancePreferences";
// 权限失败只说明恢复方式，不展示目标模块名称、记录数量等受限业务信息。
const appearance = useAppearancePreferences();
</script>
<template>
  <div v-if="appearance === 'linear'" class="permission-page">
    <section class="permission-message" aria-labelledby="permission-title">
      <AppIcon name="lock" :size="32" />
      <h1 id="permission-title">暂无访问权限</h1>
      <p>当前账号无法打开此页面。<br />如需访问，请联系系统管理员确认权限。</p>
      <RouterLink to="/">返回工作台<AppIcon name="arrow" :size="18" /></RouterLink>
    </section>
  </div>
  <div v-else class="page-wrap narrow-page">
    <section class="content-panel standalone-state"><PageState kind="forbidden" title="暂无访问权限"><RouterLink to="/" class="secondary-action">返回工作台</RouterLink></PageState></section>
  </div>
</template>
<style scoped>
/* 新外观中状态页退出卡片套层，保留明确主操作；经典外观继续使用原有组件。 */
.permission-page { display:grid; align-items:center; min-height:calc(100dvh - 128px); padding:40px clamp(24px,7vw,100px); }.permission-message { width:min(100%,620px); margin:auto; }.permission-message>svg { color:#777972; }.permission-message h1 { margin:24px 0 16px; font-size:32px; line-height:1.3; font-weight:600; letter-spacing:-.03em; }.permission-message p { margin:0; color:#777972; font-size:15px; line-height:1.8; }.permission-message a { display:inline-flex; align-items:center; gap:24px; min-height:44px; margin-top:32px; padding:12px 16px; background:#262724; border-radius:5px; color:#fff; font-size:14px; text-decoration:none; }.permission-message a:focus-visible { outline:3px solid #262724; outline-offset:4px; }
@media(max-width:420px) { .permission-message h1 { font-size:27px; } }
</style>
