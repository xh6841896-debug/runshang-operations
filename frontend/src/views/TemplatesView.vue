<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { ApiError } from "../api/http";
import { templateApi, type TemplateOverview, type ProjectTemplate, type ProjectType } from "../api/projects";
import PageState from "../components/PageState.vue";
import ProjectTypeEditor from "../components/projects/ProjectTypeEditor.vue";
import TemplateEditor from "../components/projects/TemplateEditor.vue";
import TemplateVersionDialog from "../components/projects/TemplateVersionDialog.vue";
import "../styles/identity.css";
import "../styles/projects.css";

/** 管理员配置中心：类型和模板分开维护，列表明确区分编辑中的草稿与最新发布版。 */
const data = ref<TemplateOverview>({ types: [], templates: [] });
const busy = ref(true), error = ref(""), denied = ref(false), notice = ref("");
const tab = ref<"templates" | "types">("templates"), filter = ref("");
const editor = ref<"type" | "template" | null>(null), selectedType = ref<ProjectType>(), selectedTemplate = ref<ProjectTemplate>();
const versionMode = ref<"publish" | "history" | null>(null);
const visible = computed(() => data.value.templates.filter(item => !filter.value || item.typeId === filter.value));
const typeName = (id: string) => data.value.types.find(item => item.id === id)?.name || "未知类型";
async function load() {
  busy.value = true; error.value = ""; denied.value = false;
  try { data.value = await templateApi.overview(); }
  catch (cause) { denied.value = cause instanceof ApiError && cause.status === 403; error.value = cause instanceof ApiError ? cause.message : "无法读取项目模板，请重试。"; }
  finally { busy.value = false; }
}
function editType(record?: ProjectType) { selectedType.value = record; editor.value = "type"; }
function editTemplate(record?: ProjectTemplate) { selectedTemplate.value = record; editor.value = "template"; }
function version(record: ProjectTemplate, mode: "publish" | "history") { selectedTemplate.value = record; versionMode.value = mode; }
async function saved() { editor.value = null; versionMode.value = null; notice.value = "操作已完成。"; await load(); }
onMounted(load);
</script>

<template>
  <div class="project-page">
    <header class="page-heading"><div><h1>项目类型与模板</h1></div><button class="secondary-action" :disabled="busy" @click="load">刷新</button></header>
    <p v-if="notice" role="status" class="identity-notice">{{ notice }}</p>
    <PageState v-if="busy" kind="loading" title="正在读取配置" />
    <PageState v-else-if="error" :kind="denied ? 'forbidden' : 'error'" :title="denied ? '无模板管理权限' : '配置加载失败'" :description="error"><button v-if="!denied" class="secondary-action" @click="load">重试</button></PageState>
    <section v-else class="identity-panel">
      <nav class="identity-tabs" aria-label="模板管理导航"><button :class="{ selected: tab === 'templates' }" :aria-pressed="tab === 'templates'" @click="tab = 'templates'">项目模板 <span>{{ data.templates.length }}</span></button><button :class="{ selected: tab === 'types' }" :aria-pressed="tab === 'types'" @click="tab = 'types'">项目类型 <span>{{ data.types.length }}</span></button></nav>
      <div class="identity-panel-body">
        <template v-if="tab === 'templates'">
          <div class="identity-toolbar"><div class="identity-filters"><label>项目类型<select v-model="filter"><option value="">全部类型</option><option v-for="type in data.types" :key="type.id" :value="type.id">{{ type.name }}</option></select></label></div><button class="primary-action" :disabled="!data.types.length" @click="editTemplate()">新建模板</button></div>
          <PageState v-if="!data.types.length" kind="empty" title="暂无项目类型"><button class="primary-action" @click="editType()">新建项目类型</button></PageState>
          <PageState v-else-if="!visible.length" kind="empty" title="暂无项目模板" />
          <div v-else class="identity-table-scroll"><table class="identity-table"><thead><tr><th>模板</th><th>所属类型</th><th>使用状态</th><th>最新发布版</th><th>操作</th></tr></thead><tbody><tr v-for="record in visible" :key="record.id"><td><strong>{{ record.name }}</strong><small>{{ record.code }} · {{ record.description }}</small></td><td>{{ typeName(record.typeId) }}</td><td><span class="identity-status" :class="{ disabled: record.status === 'DISABLED' }">{{ record.status === 'ACTIVE' ? '启用' : '停用' }}</span></td><td>{{ record.publishedVersion ? `V${record.publishedVersion}` : '尚未发布' }}</td><td><div class="identity-row-actions"><button class="identity-link" @click="editTemplate(record)">编辑草稿</button><button class="identity-link" :disabled="record.status !== 'ACTIVE' || data.types.find(t => t.id === record.typeId)?.status !== 'ACTIVE'" @click="version(record, 'publish')">发布版本</button><button class="identity-link" @click="version(record, 'history')">版本记录</button></div></td></tr></tbody></table></div>
        </template>
        <template v-else>
          <div class="identity-toolbar identity-toolbar-end"><button class="primary-action" @click="editType()">新建项目类型</button></div>
          <PageState v-if="!data.types.length" kind="empty" title="暂无项目类型" />
          <div v-else class="identity-table-scroll"><table class="identity-table"><thead><tr><th>类型</th><th>编码</th><th>排序</th><th>状态</th><th>操作</th></tr></thead><tbody><tr v-for="record in data.types" :key="record.id"><td><strong>{{ record.name }}</strong><small>{{ record.description }}</small></td><td>{{ record.code }}</td><td>{{ record.sortOrder }}</td><td>{{ record.status === 'ACTIVE' ? '启用' : '停用' }}</td><td><button class="identity-link" @click="editType(record)">编辑类型</button></td></tr></tbody></table></div>
        </template>
      </div>
    </section>
    <ProjectTypeEditor v-if="editor === 'type'" :record="selectedType" @close="editor = null" @saved="saved" />
    <TemplateEditor v-if="editor === 'template'" :record="selectedTemplate" :types="data.types" @close="editor = null" @saved="saved" />
    <TemplateVersionDialog v-if="versionMode && selectedTemplate" :record="selectedTemplate" :mode="versionMode" @close="versionMode = null" @saved="saved" />
  </div>
</template>
