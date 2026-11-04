<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { dateLocale } from "../locales";
// 语言只作用于日期和操作提示，不改变业务状态值、记录正文或提交数据。

import { onMounted, ref } from "vue";
import { apiRequest } from "../api/http";

/** 设置页提供可核对的界面与服务版本，未知版本如实显示；不读取基础设施或任何秘密。 */
const build = typeof __RUNSHANG_BUILD__ === "undefined" ? { revision: "unknown", dirty: true, builtAt: new Date().toISOString() } : __RUNSHANG_BUILD__;
const backend = ref("");
onMounted(async () => {
  try { const value = await apiRequest<{ revision?: string }>("/system/version"); backend.value = value.revision && value.revision !== "unknown" ? value.revision : "未记录"; }
  catch { backend.value = "暂时无法读取"; }
});
</script>
<template>
  <footer class="build-version" :aria-label="$t('运行版本')">
    <span>{{ $t("界面 ") }}{{ build.revision }}{{ build.dirty ? $t(" · 开发中") : '' }}</span>
    <span v-if="backend" :title="backend">{{ $t("服务 ") }}{{ backend.slice(0, 12) }}</span>
    <time :datetime="build.builtAt">{{ $t("构建于 ") }}{{ new Date(build.builtAt).toLocaleString(dateLocale()) }}</time>
  </footer>
</template>
<style scoped>
/* 版本作为低频核对信息，不抢占设置操作区域。 */
.build-version { display: flex; flex-wrap: wrap; gap: 8px 20px; margin-top: 24px; padding-top: 16px; border-top: 1px solid var(--rs-border); color: var(--rs-text-secondary); font-size: var(--rs-font-size-body); overflow-wrap: anywhere; }
</style>
