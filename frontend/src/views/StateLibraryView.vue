<script setup lang="ts">
import PageState from "../components/PageState.vue";
</script>

<template>
  <div class="page-wrap">
    <!-- 供开发验收通用页面状态，后续业务页直接复用 PageState。 -->
    <header class="page-heading">
      <div><span class="eyebrow">COMMON STATES</span><h1>通用页面状态</h1><p>所有后续业务页面复用同一套等待、空内容、失败恢复和无权限表达。</p></div>
      <span class="status-tag success">WCAG 基线</span>
    </header>
    <section class="state-gallery">
      <PageState compact kind="loading" title="正在加载" description="保留页面结构，避免整页跳动。" />
      <PageState compact kind="empty" title="暂无内容" description="说明当前状态并给出下一步。" />
      <PageState compact kind="error" title="加载失败" description="保留上下文并提供恢复操作。"><button class="secondary-action" type="button">重新加载</button></PageState>
      <PageState compact kind="forbidden" title="无访问权限" description="不展示目标业务数据或敏感详情。"><RouterLink class="secondary-action" to="/">返回工作台</RouterLink></PageState>
    </section>
  </div>
</template>
