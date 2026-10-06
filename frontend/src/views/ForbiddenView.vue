<script setup lang="ts">
import PageState from "../components/PageState.vue";
</script>

<template>
  <div class="page-wrap narrow-page">
    <!-- 无权限页面不泄露目标模块名称、记录数量等业务细节。 -->
    <section class="content-panel standalone-state">
      <PageState kind="forbidden" title="暂无访问权限">
        <RouterLink to="/" class="secondary-action">返回工作台</RouterLink>
      </PageState>
    </section>
  </div>
</template>
