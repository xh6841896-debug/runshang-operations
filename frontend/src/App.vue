<script setup lang="ts">
import { watchEffect } from "vue";
import { useRoute } from "vue-router";
import { useAuthStore } from "./stores/auth";
import { useAppearancePreferences } from "./composables/useAppearancePreferences";

/** 员工外观同步至 body 浮层；登录与公众页使用新设计，独立赛事舞台始终保留原动画。 */
const route = useRoute(), auth = useAuthStore(), appearance = useAppearancePreferences();
watchEffect(() => {
  document.documentElement.dataset.appearance = route.name === "race-display" ? "classic"
    : auth.authenticated && !route.meta.public && appearance.value === "classic" ? "classic" : "vercel";
});
</script>

<!-- 主题标记不参与认证和路由挂载，已输入的业务表单不因外观处理而重置。 -->
<template>
  <RouterView />
</template>
