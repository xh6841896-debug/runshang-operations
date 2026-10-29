<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import PageState from "../components/PageState.vue";
</script>

<template>
  <div class="page-wrap">
    <!-- 供开发验收通用页面状态，后续业务页直接复用 PageState。 -->
    <header class="page-heading">
      <div><span class="eyebrow">COMMON STATES</span><h1>{{ $t("通用页面状态") }}</h1><p>{{ $t("所有后续业务页面复用同一套等待、空内容、失败恢复和无权限表达。") }}</p></div>
      <span class="status-tag success">{{ $t("WCAG 基线") }}</span>
    </header>
    <section class="state-gallery">
      <PageState compact kind="loading" :title="$t('正在加载')" :description="$t('保留页面结构，避免整页跳动。')" />
      <PageState compact kind="empty" :title="$t('暂无内容')" :description="$t('说明当前状态并给出下一步。')" />
      <PageState compact kind="error" :title="$t('加载失败')" :description="$t('保留上下文并提供恢复操作。')"><button class="secondary-action" type="button">{{ $t("重新加载") }}</button></PageState>
      <PageState compact kind="forbidden" :title="$t('无访问权限')" :description="$t('不展示目标业务数据或敏感详情。')"><RouterLink class="secondary-action" to="/">{{ $t("返回工作台") }}</RouterLink></PageState>
    </section>
  </div>
</template>
