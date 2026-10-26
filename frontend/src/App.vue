<script setup lang="ts">
import { watchEffect } from "vue";
import { useUserPreferences } from "./composables/useUserPreferences";
// 全站固定使用原系统样式，登录、弹窗与业务页不再因历史账号偏好套用黑白主题。
document.documentElement.dataset.appearance = "classic";
const preferences = useUserPreferences();
watchEffect(() => { document.documentElement.dataset.density = preferences.value.density; });
</script>

<!-- 主题标记不参与认证和路由挂载，已输入的业务表单不因外观处理而重置。 -->
<template>
  <RouterView />
</template>
