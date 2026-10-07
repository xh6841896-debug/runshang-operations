<script setup lang="ts">
import PageState from "../components/PageState.vue";

// 不存在的页面只提供返回入口；会话与业务权限仍由目标页面的路由守卫检查。
</script>

<template>
  <main class="not-found-page">
    <PageState kind="error" title="404 · 页面不存在">
      <RouterLink class="secondary-action" to="/">返回工作台</RouterLink>
    </PageState>
  </main>
</template>

<style scoped>
/* 桌面与移动端共用居中状态页，不展示不存在路径或内部实现说明。 */
.not-found-page { min-height: 100dvh; display: grid; place-items: center; padding: 24px; }
.not-found-page :deep(.page-state) { width: min(100%, 640px); }
</style>
