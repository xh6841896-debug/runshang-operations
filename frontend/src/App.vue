<script setup lang="ts">
import { watchEffect } from "vue";
import { useRoute } from "vue-router";
import { useAuthStore } from "./stores/auth";
import { useAppearancePreferences } from "./composables/useAppearancePreferences";

/** 外观在根元素统一切换，让传送到 body 的弹窗同步；公众页面和赛事播放保留自身设计。 */
const route = useRoute(), auth = useAuthStore(), appearance = useAppearancePreferences();
watchEffect(() => {
  document.documentElement.dataset.appearance = auth.authenticated && !route.meta.public && route.name !== "race-display" ? appearance.value : "classic";
});
</script>

<!-- 页面只切换视觉主题，不重新挂载当前路由，因此表单输入和选中的活动仍保留。 -->
<template>
  <RouterView />
</template>
