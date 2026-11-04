<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { computed } from "vue";
import { passwordStrength } from "../utils/passwordStrength";

/** 新建、重置和本人改密共用颜色及文字提示；颜色不是唯一可辨识信息。 */
const props = defineProps<{ password: string }>();
const strength = computed(() => passwordStrength(props.password));
const labels = { weak: "弱", medium: "中", strong: "强" };
const scores = { weak: 1, medium: 2, strong: 3 };
</script>

<template>
  <div v-if="password" class="password-strength" :class="strength" role="status" aria-live="polite">
    <span class="strength-bars" aria-hidden="true"><i v-for="index in 3" :key="index" :class="{ filled: index <= scores[strength] }" /></span>
    <span>{{ $t("强度：") }}{{ $t(labels[strength]) }}</span>
  </div>
</template>

<style scoped>
/* 同时提供文字与分段条；低饱和底色不抢占表单主要操作。 */
.password-strength{display:flex;align-items:center;gap:8px;font-size:var(--rs-font-size-body);margin-top:6px}.strength-bars{display:flex;gap:4px;width:80px}.strength-bars i{height:4px;flex:1;border-radius:2px;background:var(--rs-surface-subtle)}.weak{color:#b42318}.medium{color:#b54708}.strong{color:#067647}.strength-bars i.filled{background:currentColor}
</style>
