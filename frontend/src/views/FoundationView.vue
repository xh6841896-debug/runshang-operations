<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { useRoute } from "vue-router";
import PageState from "../components/PageState.vue";

// 未开放模块保留真实状态与返回入口，不展示开发阶段的实现说明。
const route = useRoute();
</script>

<template>
  <div class="page-wrap">
    <!-- 页面不虚构尚未实现的数据或操作。 -->
    <header class="page-heading">
      <div><h1>{{ $t(route.meta.title) }}</h1></div>
    </header>
    <section class="content-panel standalone-state">
      <PageState kind="empty" :title="$t('暂未开放')">
        <RouterLink to="/" class="secondary-action">{{ $t("返回工作台") }}</RouterLink>
      </PageState>
    </section>
  </div>
</template>
