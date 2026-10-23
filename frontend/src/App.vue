<script setup lang="ts">
import { watchEffect } from "vue";
import { useUserPreferences } from "./composables/useUserPreferences";

/** 线上版统一使用 classic 业务布局；员工密度偏好即时同步至全部浮层。 */
const preferences = useUserPreferences();
document.documentElement.dataset.appearance = "classic";
watchEffect(() => {
  document.documentElement.dataset.density = preferences.value.density;
});
</script>

<!-- 主题标记不参与认证和路由挂载，已输入的业务表单不因外观处理而重置。 -->
<template>
  <RouterView />
</template>
