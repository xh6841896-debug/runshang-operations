<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { computed } from "vue";
import AppIcon from "../AppIcon.vue";
/** 负责人头像统一取姓名第一个字；去除首尾空格，无姓名时显示通用用户图标。 */
const props=defineProps<{ name?: string | null }>();
const initial=computed(()=>Array.from(props.name?.trim() || "")[0] || "");
</script>
<template><span class="owner-badge"><span class="owner-avatar" aria-hidden="true"><template v-if="initial">{{ initial }}</template><AppIcon v-else name="user" :size="13" /></span><span>{{ name || $t("未指定") }}</span></span></template>
<style scoped>
.owner-badge{display:inline-flex;align-items:center;gap:8px;font-size:var(--rs-font-size-body);white-space:nowrap}.owner-avatar{display:inline-flex;align-items:center;justify-content:center;flex:0 0 25px;width:25px;height:25px;border-radius:50%;background:var(--rs-primary-soft);color:var(--rs-primary);font-size:var(--rs-font-size-body);font-weight:600}
</style>
