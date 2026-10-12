<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useTransientMessage } from "../composables/useTransientMessage";
import { ApiError } from "../api/http";
import { templateApi, moduleLabels, confirmationLabels, type TemplateOverview, type ProjectType } from "../api/projects";
import RecycleActionDialog from "../components/RecycleActionDialog.vue";
import PageState from "../components/PageState.vue";
import ProjectTypeEditor from "../components/projects/ProjectTypeEditor.vue";
import "../styles/identity.css";
import "../styles/projects.css";

/** 管理员直接维护项目类型默认模块；新建项目不再要求创建模板、保存草稿或发布版本。 */
const data = ref<TemplateOverview>({ types: [], templates: [] });
const busy = ref(true), error = ref(""), denied = ref(false), notice = useTransientMessage();
// 回收类型后只影响新项目选择，已有项目的冻结快照继续保留。
const trashType = ref<ProjectType>();
const editing = ref(false), selected = ref<ProjectType>();
async function load() {
  busy.value = true; error.value = ""; denied.value = false;
  try { data.value = await templateApi.overview(); }
  catch (cause) { denied.value = cause instanceof ApiError && cause.status === 403; error.value = cause instanceof ApiError ? cause.message : "无法读取项目类型，请重试。"; }
  finally { busy.value = false; }
}
function edit(record?: ProjectType) { selected.value = record; editing.value = true; }
async function saved() { editing.value = false; notice.value = "项目类型已保存。"; await load(); }
onMounted(load);
</script>

<template>
  <div class="project-page">
    <header class="page-heading"><div><h1>项目类型</h1></div><button class="secondary-action" :disabled="busy" @click="load">刷新</button></header>
    <p v-if="notice" role="status" class="identity-notice">{{ notice }}</p>
    <PageState v-if="busy" kind="loading" title="正在读取项目类型" />
    <PageState v-else-if="error" :kind="denied ? 'forbidden' : 'error'" :title="denied ? '无项目类型管理权限' : '配置加载失败'" :description="error"><button v-if="!denied" class="secondary-action" @click="load">重试</button></PageState>
    <section v-else class="identity-panel identity-panel-body">
      <div class="identity-toolbar identity-toolbar-end"><button class="primary-action" @click="edit()">新建项目类型</button></div>
      <PageState v-if="!data.types.length" kind="empty" title="暂无项目类型" />
      <div v-else class="identity-table-scroll"><table class="identity-table"><thead><tr><th>类型</th><th>默认模块</th><th>默认确认角色</th><th>状态</th><th>操作</th></tr></thead><tbody><tr v-for="record in data.types" :key="record.id"><td><strong>{{ record.name }}</strong><small v-if="record.description">{{ record.description }}</small></td><td>{{ (record.modules || []).map(module => moduleLabels[module]).join('、') || '通用项目' }}</td><td>{{ confirmationLabels[record.confirmationRole || 'SYSTEM_ADMIN'] }}</td><td>{{ record.status === 'ACTIVE' ? '启用' : '停用' }}</td><td><div class="identity-actions type-row-actions"><button class="identity-link" @click="edit(record)">编辑类型</button><button class="identity-link" @click="trashType = record">删除类型</button></div></td></tr></tbody></table></div>
    </section>
    <RecycleActionDialog v-if="trashType" kind="PROJECT_TYPE" :id="trashType.id" :name="trashType.name" :revision="trashType.revision" @close="trashType = undefined" @saved="trashType = undefined; notice = '项目类型已移入回收站。'; load()" />
    <ProjectTypeEditor v-if="editing" :record="selected" @close="editing = false" @saved="saved" />
  </div>
</template>

<style scoped>
/* 编辑与删除保留独立点击区域和固定间距，窄屏沿用表格横向滚动，避免操作挤在一起。 */
.type-row-actions { gap: 16px; flex-wrap: nowrap; }
</style>
