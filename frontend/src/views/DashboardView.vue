<script setup lang="ts">
import ProjectReportPanel from "../components/projects/ProjectReportPanel.vue";
import WorkspaceTodosPanel from "../components/projects/WorkspaceTodosPanel.vue";
import PageState from "../components/PageState.vue";
import "../styles/identity.css";
import "../styles/projects.css";
import "../styles/execution.css";
import { useAuthStore } from "../stores/auth";

// 工作台优先展示授权项目统计与个人待办。
const auth = useAuthStore();
</script>

<template>
  <div class="page-wrap">
    <!-- 统计与待办使用真实授权数据；无项目权限时保留可用的个人账号入口。 -->
    <header class="page-heading">
      <div><h1>工作台</h1></div>
    </header>

    <ProjectReportPanel v-if="auth.can('project:read')" />
    <WorkspaceTodosPanel v-if="auth.can('project:read')" />
    <section v-else class="content-panel"><PageState kind="empty" title="暂无可查看的项目"><RouterLink to="/account/security" class="secondary-action">账号与密码</RouterLink></PageState></section>
  </div>
</template>
