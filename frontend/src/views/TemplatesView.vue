<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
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
import PaginationControl from '../components/PaginationControl.vue';
import { useDefaultPageSize } from '../composables/useUserPreferences';
import "../styles/identity.css";
import "../styles/projects.css";

/** 管理员直接维护项目类型默认模块；新建项目不再要求创建模板、保存草稿或发布版本。 */
defineProps<{ embedded?: boolean }>();
const emit = defineEmits<{ changed: []; editingChange: [value: boolean] }>();
const appearance = useAppearancePreferences(), linear = computed(() => appearance.value === "linear");
// 查找与状态仅过滤本次已授权返回的类型，不改变冻结模板或已有项目。
const data = ref<TemplateOverview>({ types: [], templates: [] });
const query = ref(""), status = ref("");
const typeRows = computed(() => data.value.types.filter(item => (!status.value || item.status === status.value) && (item.name + " " + (item.description || "")).toLowerCase().includes(query.value.trim().toLowerCase())));
// 类型接口返回已授权全集，界面分页只切片展示，不改变配置、冻结快照或删除目标。
const page=ref(0),pageSize=useDefaultPageSize();
const pageTypeRows=computed(()=>typeRows.value.slice(page.value*pageSize.value,(page.value+1)*pageSize.value));
function paginate(next:number,size:number){pageSize.value=size;page.value=next;}
watch([query,status],()=>page.value=0);
watch(()=>typeRows.value.length,total=>page.value=Math.min(page.value,Math.max(0,Math.ceil(total/pageSize.value)-1)));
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
    <WorkspacePageHeader v-if="!embedded && !editing" :title="$t('项目类型')" :subtitle="$t('定义新项目采用的模块与确认规则。')"><template #actions><button class="secondary-action" :disabled="busy" @click="load"><AppIcon name="refresh" :size="16" />{{ $t("刷新") }}</button><button class="primary-action" :disabled="busy || denied" @click="edit()"><AppIcon name="plus" :size="16" />{{ $t("新建项目类型") }}</button></template></WorkspacePageHeader>
    <header v-else-if="!editing" class="page-heading"><div v-if="!embedded"><h1>{{ $t("项目类型") }}</h1></div><div class="identity-actions"><button class="primary-action" :disabled="busy || denied" @click="edit()">{{ $t("新建项目类型") }}</button><button class="secondary-action" :disabled="busy" @click="load">{{ $t("刷新") }}</button></div></header>

    <PageState v-if="busy" kind="loading" :title="$t('正在读取项目类型')" />
    <PageState v-else-if="error" :kind="denied ? 'forbidden' : 'error'" :title="denied ? $t('无项目类型管理权限') : $t('配置加载失败')" :description="$t(error)"><button v-if="!denied" class="secondary-action" @click="load">{{ $t("重试") }}</button></PageState>
    <section v-else-if="!editing" class="identity-panel identity-panel-body">
      <!-- Art 的筛选栏同时服务目录和表格，避免旧版正文丢失查找入口。 -->
        <div class="type-directory-toolbar"><label class="type-search art-input-group"><AppIcon name="search" :size="16" /><input v-model="query" type="search" :placeholder="$t('查找项目类型')" :aria-label="$t('查找项目类型')" maxlength="160" /></label><label class="type-status"><span>{{ $t("状态") }}</span><ArtSelect v-model="status" :aria-label="$t('项目类型状态')"><option value="">{{ $t("全部状态") }}</option><option value="ACTIVE">{{ $t("启用") }}</option><option value="DISABLED">{{ $t("停用") }}</option></ArtSelect></label><span class="type-result-count">{{ typeRows.length }}{{ $t(" 个类型") }}</span></div>
      <template v-if="linear">

        <PageState v-if="!typeRows.length" kind="empty" :title="data.types.length ? $t('没有匹配的项目类型') : $t('暂无项目类型')" compact />
        <ul v-else class="type-records" :aria-label="$t('项目类型目录')"><li v-for="record in pageTypeRows" :key="record.id"><span class="type-record-icon"><AppIcon name="layers" :size="20" /></span><div class="type-record-main"><div class="type-record-title"><button @click="edit(record)">{{ record.name }}</button><span class="identity-status" :class="{disabled:record.status !== 'ACTIVE'}">{{ record.status === 'ACTIVE' ? $t("启用") : $t("停用") }}</span></div><p v-if="record.description">{{ record.description }}</p><div class="type-modules"><span v-for="module in record.modules || []" :key="module">{{ $t(moduleLabels[module]) }}</span><span v-if="!record.modules?.length">{{ $t("通用项目") }}</span></div></div><div class="type-confirmation"><small>{{ $t("默认确认角色") }}</small><span>{{ $t(confirmationLabels[record.confirmationRole || 'SYSTEM_ADMIN']) }}</span></div><div class="type-record-actions"><button class="identity-link" :aria-label="$t('编辑') + record.name" @click="edit(record)">{{ $t("编辑") }}</button><el-popover placement="bottom-end" trigger="click" :width="160"><template #reference><button class="secondary-action type-more" :aria-label="record.name + $t('的更多操作')"><AppIcon name="more" :size="16" /></button></template><button class="identity-link" @click="trashType = record">{{ $t("移入回收站") }}</button></el-popover></div></li></ul>
      </template>
      <PageState v-else-if="!typeRows.length" kind="empty" :title="$t('暂无项目类型')" />
      <div v-else class="identity-table-scroll"><ArtNativeTable scope="views/TemplatesView.vue:3650" class="identity-table"><thead><tr><th>{{ $t("类型") }}</th><th>{{ $t("默认模块") }}</th><th>{{ $t("默认确认角色") }}</th><th>{{ $t("状态") }}</th><th>{{ $t("操作") }}</th></tr></thead><tbody><tr v-for="record in pageTypeRows" :key="record.id"><td><strong>{{ record.name }}</strong><small v-if="record.description">{{ record.description }}</small></td><td>{{ $t([...(record.modules || []).map(module => $t(moduleLabels[module])),...(record.customModules || []).map(module=>module.name)].join('、') || $t("通用项目")) }}</td><td>{{ $t(confirmationLabels[record.confirmationRole || 'SYSTEM_ADMIN']) }}</td><td>{{ record.status === 'ACTIVE' ? $t("启用") : $t("停用") }}</td><td><div class="identity-actions type-row-actions"><button class="identity-link" @click="edit(record)">{{ $t("编辑类型") }}</button><button class="identity-link" @click="trashType = record">{{ $t("删除类型") }}</button></div></td></tr></tbody></ArtNativeTable></div>
      <PaginationControl v-if="typeRows.length" :page="page" :page-size="pageSize" :total="typeRows.length" @change="paginate" />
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
.type-search input{border:0;outline:0;background:transparent;width:100%;min-width:0;font:inherit;font-size:var(--rs-font-size-body);color:var(--rs-text);padding:10px 0}
.type-search:focus-within{outline:2px solid var(--rs-primary);outline-offset:3px;border-radius:4px}
.type-status{display:flex;align-items:center;gap:8px;font-size:var(--rs-font-size-body);color:var(--rs-text-secondary)}
.type-status select{min-height:36px;border:1px solid var(--rs-border);background:var(--rs-surface);border-radius:5px;color:var(--rs-text);padding:6px 8px;font:inherit}
.type-result-count{margin-left:auto;font-size:var(--rs-font-size-body);color:var(--rs-text-secondary);white-space:nowrap}
.type-records{list-style:none;margin:0;padding:0}.type-records>li{display:grid;grid-template-columns:36px minmax(0,1fr) 140px auto;gap:20px;align-items:center;padding:24px 0;border-bottom:1px solid var(--rs-border)}
.type-record-icon{display:grid;place-items:center;width:36px;height:36px;border:1px solid var(--rs-border);border-radius:6px;color:var(--rs-text-secondary)}
.type-record-main{min-width:0}.type-record-title{display:flex;align-items:center;gap:12px}.type-record-title>button{padding:0;border:0;background:transparent;text-align:left;font:inherit;font-size:14px;font-weight:600;color:var(--rs-text)}.type-record-title>button:hover{text-decoration:underline;text-underline-offset:4px}.type-record-main p{margin:8px 0;font-size:var(--rs-font-size-body);color:var(--rs-text-secondary);line-height:1.8;overflow-wrap:anywhere}
.type-modules{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}.type-modules>span{font-size:var(--rs-font-size-body);padding:3px 6px;background:var(--rs-surface-subtle);color:var(--rs-text-secondary);border-radius:3px}
.type-confirmation{display:grid;gap:8px;font-size:var(--rs-font-size-body)}.type-confirmation small{font-size:var(--rs-font-size-body);color:var(--rs-text-secondary)}.type-record-actions{display:flex;gap:6px;align-items:center}.type-more{width:32px;padding:4px;border-color:transparent;background:transparent}
@media(max-width:700px){.type-directory-toolbar{flex-wrap:wrap;gap:12px}.type-search{flex-basis:100%;max-width:none}.type-result-count{margin-left:auto}.type-records>li{grid-template-columns:32px minmax(0,1fr) auto;gap:12px;padding:20px 0}.type-record-icon{width:32px;height:32px}.type-confirmation{grid-column:2;grid-row:2;display:flex;gap:8px}.type-record-actions{grid-column:3;grid-row:1}.type-record-title{flex-wrap:wrap;gap:8px}}
</style>
