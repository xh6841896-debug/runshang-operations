<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import WorkspacePageHeader from "../components/workspace/WorkspacePageHeader.vue";
import AppIcon from "../components/AppIcon.vue";
import { useAppearancePreferences } from "../composables/useAppearancePreferences";
import { useTransientMessage } from "../composables/useTransientMessage";
import { ApiError } from "../api/http";
import { templateApi, moduleLabels, confirmationLabels, type TemplateOverview, type ProjectType } from "../api/projects";
import RecycleActionDialog from "../components/RecycleActionDialog.vue";
import PageState from "../components/PageState.vue";
import ProjectTypeEditor from "../components/projects/ProjectTypeEditor.vue";
import "../styles/identity.css";
import "../styles/projects.css";

/** 管理员直接维护项目类型默认模块；新建项目不再要求创建模板、保存草稿或发布版本。 */
defineProps<{ embedded?: boolean }>();
const emit = defineEmits<{ changed: []; editingChange: [value: boolean] }>();
const appearance = useAppearancePreferences(), linear = computed(() => appearance.value === "linear");
// 查找与状态仅过滤本次已授权返回的类型，不改变冻结模板或已有项目。
const query = ref(""), status = ref("");
const typeRows = computed(() => data.value.types.filter(item => (!status.value || item.status === status.value) && (item.name + " " + (item.description || "")).toLowerCase().includes(query.value.trim().toLowerCase())));
const data = ref<TemplateOverview>({ types: [], templates: [] });
const busy = ref(true), error = ref(""), denied = ref(false), notice = useTransientMessage();
// 回收类型后只影响新项目选择，已有项目的冻结快照继续保留。
const trashType = ref<ProjectType>();
const editing = ref(false), selected = ref<ProjectType>();
watch(editing,value=>emit("editingChange",value));
async function load() {
  busy.value = true; error.value = ""; denied.value = false;
  try { data.value = await templateApi.overview(); }
  catch (cause) { denied.value = cause instanceof ApiError && cause.status === 403; error.value = cause instanceof ApiError ? cause.message : "无法读取项目类型，请重试。"; }
  finally { busy.value = false; }
}
function edit(record?: ProjectType) { selected.value = record; editing.value = true; }
async function saved() { editing.value = false; notice.value = "项目类型已保存。"; emit("changed"); await load(); }
onMounted(load);
</script>

<template>
  <div class="project-page" :class="{'type-directory':linear}">
    <WorkspacePageHeader v-if="linear && !embedded && !editing" title="项目类型" subtitle="定义新项目采用的模块与确认规则。"><template #actions><button class="secondary-action" :disabled="busy" @click="load"><AppIcon name="refresh" :size="16" />刷新</button><button class="primary-action" :disabled="busy || denied" @click="edit()"><AppIcon name="plus" :size="16" />新建项目类型</button></template></WorkspacePageHeader>
    <header v-else-if="!editing" class="page-heading"><div v-if="!embedded"><h1>项目类型</h1></div><div class="identity-actions"><button class="primary-action" :disabled="busy || denied" @click="edit()">新建项目类型</button><button class="secondary-action" :disabled="busy" @click="load">刷新</button></div></header>

    <PageState v-if="busy" kind="loading" title="正在读取项目类型" />
    <PageState v-else-if="error" :kind="denied ? 'forbidden' : 'error'" :title="denied ? '无项目类型管理权限' : '配置加载失败'" :description="error"><button v-if="!denied" class="secondary-action" @click="load">重试</button></PageState>
    <section v-else-if="!editing" class="identity-panel identity-panel-body">
      <template v-if="linear">
        <div class="type-directory-toolbar"><label class="type-search"><AppIcon name="search" :size="16" /><input v-model="query" type="search" placeholder="查找项目类型" aria-label="查找项目类型" maxlength="160" /></label><label class="type-status"><span>状态</span><select v-model="status" aria-label="项目类型状态"><option value="">全部状态</option><option value="ACTIVE">启用</option><option value="DISABLED">停用</option></select></label><span class="type-result-count">{{ typeRows.length }} 个类型</span></div>
        <PageState v-if="!typeRows.length" kind="empty" :title="data.types.length ? '没有匹配的项目类型' : '暂无项目类型'" compact />
        <ul v-else class="type-records" aria-label="项目类型目录"><li v-for="record in typeRows" :key="record.id"><span class="type-record-icon"><AppIcon name="layers" :size="20" /></span><div class="type-record-main"><div class="type-record-title"><button @click="edit(record)">{{ record.name }}</button><span class="identity-status" :class="{disabled:record.status !== 'ACTIVE'}">{{ record.status === 'ACTIVE' ? '启用' : '停用' }}</span></div><p v-if="record.description">{{ record.description }}</p><div class="type-modules"><span v-for="module in record.modules || []" :key="module">{{ moduleLabels[module] }}</span><span v-if="!record.modules?.length">通用项目</span></div></div><div class="type-confirmation"><small>默认确认角色</small><span>{{ confirmationLabels[record.confirmationRole || 'SYSTEM_ADMIN'] }}</span></div><div class="type-record-actions"><button class="identity-link" :aria-label="'编辑' + record.name" @click="edit(record)">编辑</button><el-popover placement="bottom-end" trigger="click" :width="160"><template #reference><button class="secondary-action type-more" :aria-label="record.name + '的更多操作'"><AppIcon name="more" :size="16" /></button></template><button class="identity-link" @click="trashType = record">移入回收站</button></el-popover></div></li></ul>
      </template>
      <PageState v-else-if="!data.types.length" kind="empty" title="暂无项目类型" />
      <div v-else class="identity-table-scroll"><table class="identity-table"><thead><tr><th>类型</th><th>默认模块</th><th>默认确认角色</th><th>状态</th><th>操作</th></tr></thead><tbody><tr v-for="record in data.types" :key="record.id"><td><strong>{{ record.name }}</strong><small v-if="record.description">{{ record.description }}</small></td><td>{{ (record.modules || []).map(module => moduleLabels[module]).join('、') || '通用项目' }}</td><td>{{ confirmationLabels[record.confirmationRole || 'SYSTEM_ADMIN'] }}</td><td>{{ record.status === 'ACTIVE' ? '启用' : '停用' }}</td><td><div class="identity-actions type-row-actions"><button class="identity-link" @click="edit(record)">编辑类型</button><button class="identity-link" @click="trashType = record">删除类型</button></div></td></tr></tbody></table></div>
    </section>
    <RecycleActionDialog v-if="trashType" kind="PROJECT_TYPE" :id="trashType.id" :name="trashType.name" :revision="trashType.revision" @close="trashType = undefined" @saved="trashType = undefined; notice = '项目类型已移入回收站。'; emit('changed'); load()" />
    <ProjectTypeEditor v-if="editing" :record="selected" :embedded="embedded" @close="editing = false" @saved="saved" />
  </div>
</template>

<style scoped>
/* 编辑与删除保留独立点击区域和固定间距，窄屏沿用表格横向滚动，避免操作挤在一起。 */
.type-row-actions { gap: 16px; flex-wrap: nowrap; }

/* 类型使用可扫描的目录记录；模块摘要与确认角色同一行，次要删除动作收入菜单。 */
.type-directory .identity-panel-body{padding:0;background:transparent}
.type-directory-toolbar{display:flex;gap:16px;align-items:center;padding:8px 0 20px;border-bottom:1px solid var(--rs-border)}
.type-search{display:flex;gap:8px;align-items:center;flex:1;max-width:360px;color:var(--rs-text-secondary)}
.type-search input{border:0;outline:0;background:transparent;width:100%;min-width:0;font:inherit;font-size:13px;color:var(--rs-text);padding:10px 0}
.type-search:focus-within{outline:2px solid var(--rs-primary);outline-offset:3px;border-radius:4px}
.type-status{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--rs-text-secondary)}
.type-status select{min-height:36px;border:1px solid var(--rs-border);background:var(--rs-surface);border-radius:5px;color:var(--rs-text);padding:6px 8px;font:inherit}
.type-result-count{margin-left:auto;font-size:12px;color:var(--rs-text-secondary);white-space:nowrap}
.type-records{list-style:none;margin:0;padding:0}.type-records>li{display:grid;grid-template-columns:36px minmax(0,1fr) 140px auto;gap:20px;align-items:center;padding:24px 0;border-bottom:1px solid var(--rs-border)}
.type-record-icon{display:grid;place-items:center;width:36px;height:36px;border:1px solid var(--rs-border);border-radius:6px;color:var(--rs-text-secondary)}
.type-record-main{min-width:0}.type-record-title{display:flex;align-items:center;gap:12px}.type-record-title>button{padding:0;border:0;background:transparent;text-align:left;font:inherit;font-size:14px;font-weight:600;color:var(--rs-text)}.type-record-title>button:hover{text-decoration:underline;text-underline-offset:4px}.type-record-main p{margin:8px 0;font-size:12px;color:var(--rs-text-secondary);line-height:1.8;overflow-wrap:anywhere}
.type-modules{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}.type-modules>span{font-size:10px;padding:3px 6px;background:var(--rs-surface-subtle);color:var(--rs-text-secondary);border-radius:3px}
.type-confirmation{display:grid;gap:8px;font-size:12px}.type-confirmation small{font-size:10px;color:var(--rs-text-secondary)}.type-record-actions{display:flex;gap:6px;align-items:center}.type-more{width:32px;padding:4px;border-color:transparent;background:transparent}
@media(max-width:700px){.type-directory-toolbar{flex-wrap:wrap;gap:12px}.type-search{flex-basis:100%;max-width:none}.type-result-count{margin-left:auto}.type-records>li{grid-template-columns:32px minmax(0,1fr) auto;gap:12px;padding:20px 0}.type-record-icon{width:32px;height:32px}.type-confirmation{grid-column:2;grid-row:2;display:flex;gap:8px}.type-record-actions{grid-column:3;grid-row:1}.type-record-title{flex-wrap:wrap;gap:8px}}
</style>
