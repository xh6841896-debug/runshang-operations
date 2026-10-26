<script setup lang="ts">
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
  <footer class="build-version" aria-label="运行版本">
    <span>界面 {{ build.revision }}{{ build.dirty ? ' · 开发中' : '' }}</span>
    <span v-if="backend" :title="backend">服务 {{ backend.slice(0, 12) }}</span>
    <time :datetime="build.builtAt">构建于 {{ new Date(build.builtAt).toLocaleString('zh-CN') }}</time>
  </footer>
</template>
<style scoped>
/* 版本作为低频核对信息，不抢占设置操作区域。 */
.build-version { display: flex; flex-wrap: wrap; gap: 8px 20px; margin-top: 24px; padding-top: 16px; border-top: 1px solid var(--rs-border); color: var(--rs-text-secondary); font-size: 12px; overflow-wrap: anywhere; }
</style>
