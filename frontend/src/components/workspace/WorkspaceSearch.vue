<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
// 现有业务表单使用 Art 容器，字段名称、原生校验及提交权限沿用本组件的处理。
import { computed, ref, watch } from "vue";
import { projectApi, type Project } from "../../api/projects";
import { resourceApi, resourceLabels, type Resource, type ResourceKind } from "../../api/resources";
import { useAuthStore } from "../../stores/auth";
import { ApiError } from "../../api/http";
import AppIcon from "../AppIcon.vue";

/** 搜索复用服务端授权接口；只保存当前弹窗结果，不缓存账号或跨会话的业务数据。 */
const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ close: [] }>();
const auth = useAuthStore(), query = ref(""), scope = ref<"projects" | "resources">("projects");
const kind = ref<ResourceKind>("ENTERPRISE"), projects = ref<Project[]>([]), resources = ref<Resource[]>([]);
const busy = ref(false), searched = ref(false), error = ref(""), total = ref(0), input = ref<HTMLInputElement>();
// 共享资源入口统一依据独立读权限，成员无需获得项目管理权限即可搜索资源。
const canSearchResources = computed(() => auth.can("resource:read"));
let request = 0;
async function search() {
  const current = ++request; busy.value = true; searched.value = true; error.value = ""; projects.value = []; resources.value = []; total.value = 0;
  try {
    if (scope.value === "projects") {
      const result = await projectApi.list(query.value.trim(), "", 0);
      if (request === current) { projects.value = result.items.slice(0, 10); total.value = result.total; }
    } else if (canSearchResources.value) {
      const result = await resourceApi.list(kind.value, query.value.trim(), 0);
      if (request === current) { resources.value = result.items.slice(0, 10); total.value = result.total; }
    }
  } catch (cause) { if (request === current) error.value = cause instanceof ApiError ? cause.message : "搜索失败，请重试。"; }
  finally { if (request === current) busy.value = false; }
}
function changeScope(value: "projects" | "resources") { scope.value = value; void search(); }
watch(() => props.open, value => { ++request; busy.value = false; if (value) { query.value = ""; scope.value = "projects"; searched.value = false; projects.value = []; resources.value = []; error.value = ""; } });
</script>
<template>
  <el-dialog :model-value="open" :title="$t('搜索工作空间')" width="min(680px, calc(100vw - 24px))" class="workspace-search-dialog" @close="emit('close')" @opened="input?.focus()">
    <ArtForm class="workspace-search-form" @submit.prevent="search">
      <label class="search-input art-input-group"><AppIcon name="search" /><input ref="input" v-model="query" :aria-label="$t('项目名称、编号或资源名称')" :placeholder="$t('搜索项目、资源…')" maxlength="160" autocomplete="off" /></label>
      <button class="primary-action" :disabled="busy">{{ busy ? $t("搜索中…") : $t("搜索") }}</button>
    </ArtForm>
    <div class="workspace-search-scopes"><button :class="{selected:scope === 'projects'}" :aria-pressed="scope === 'projects'" @click="changeScope('projects')">{{ $t("项目") }}</button><button v-if="canSearchResources" :class="{selected:scope === 'resources'}" :aria-pressed="scope === 'resources'" @click="changeScope('resources')">{{ $t("共享资源") }}</button><ArtSelect v-if="scope === 'resources'" v-model="kind" :aria-label="$t('资源分类')" @change="search"><option v-for="(label,key) in resourceLabels" :key="key" :value="key">{{ $t(label) }}</option></ArtSelect></div>
    <p v-if="error" class="identity-error" role="alert">{{ $t(error) }} <button class="identity-link" @click="search">{{ $t("重试") }}</button></p>
    <p v-else-if="busy" class="search-status" role="status">{{ $t("正在搜索…") }}</p>
    <template v-else-if="searched">
      <p class="search-status" role="status">{{ total ? $t("共 ") + total + $t(" 项结果") : $t("没有符合条件的结果") }}</p>
      <div class="workspace-search-results"><RouterLink v-for="item in projects" :key="item.id" :to="'/projects/' + item.id" @click="emit('close')"><span class="search-result-icon"><AppIcon name="folder" /></span><span><strong>{{ item.name }}</strong><small>{{ item.code }} · {{ item.snapshot.typeName }}</small></span><AppIcon name="chevron" :size="16" /></RouterLink><RouterLink v-for="item in resources" :key="item.id" :to="{path:'/resources',query:{kind:item.kind,search:query}}" @click="emit('close')"><span class="search-result-icon"><AppIcon name="users" /></span><span><strong>{{ item.name }}</strong><small>{{ $t(resourceLabels[item.kind]) }} · {{ item.region || $t("未设地区") }}</small></span><AppIcon name="chevron" :size="16" /></RouterLink></div>
      <RouterLink v-if="total > 10" class="search-more identity-link" :to="{path:scope === 'projects' ? '/projects' : '/resources',query:{search:query,...(scope === 'resources' ? {kind} : {})}}" @click="emit('close')">{{ $t("查看全部结果 →") }}</RouterLink>
    </template>
  </el-dialog>
</template>
<style scoped>
/* 搜索结果保持完整名称；小屏表单换行，所有入口可使用原生键盘操作。 */
.workspace-search-form{display:flex;gap:10px}.search-input{display:flex;align-items:center;gap:10px;flex:1;min-width:0;border:1px solid var(--rs-border);border-radius:8px;padding:0 12px}.search-input input{width:100%;min-width:0;border:0;background:none;min-height:44px;color:var(--rs-text)}.search-input:focus-within{outline:2px solid var(--rs-primary);outline-offset:2px}.search-input input:focus{outline:none}.workspace-search-scopes{display:flex;align-items:center;gap:8px;margin:20px 0 8px}.workspace-search-scopes button{padding:7px 14px;border:0;border-radius:6px;background:transparent;color:var(--rs-text-secondary);cursor:pointer}.workspace-search-scopes button.selected{color:var(--rs-primary);background:var(--rs-primary-soft,#e8f2fa)}.workspace-search-scopes select{margin-left:auto;max-width:140px}.search-status{padding:12px 0;color:var(--rs-text-secondary);font-size:var(--rs-font-size-body)}.workspace-search-results{max-height:380px;overflow:auto}.workspace-search-results a{display:flex;align-items:center;gap:12px;padding:14px 8px;text-decoration:none;color:var(--rs-text);border-bottom:1px solid var(--rs-border);border-radius:6px;transition:background .18s,transform .18s}.workspace-search-results a:hover{background:var(--rs-primary-soft,#e8f2fa);transform:translateX(2px)}.workspace-search-results a>span:nth-child(2){flex:1;min-width:0}.workspace-search-results strong{display:block;font-size:14px;overflow-wrap:anywhere}.workspace-search-results small{display:block;margin-top:4px;color:var(--rs-text-secondary)}.search-result-icon{color:var(--rs-primary);background:var(--rs-primary-soft,#e8f2fa);padding:10px;border-radius:8px}.search-more{display:block;margin-top:16px}
@media(max-width:420px){.workspace-search-form{flex-wrap:wrap}.workspace-search-form .primary-action{width:100%}.search-input{flex-basis:100%}}
</style>
