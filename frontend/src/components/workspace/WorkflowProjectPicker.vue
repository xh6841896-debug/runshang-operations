<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
// 现有业务表单使用 Art 容器，字段名称、原生校验及提交权限沿用本组件的处理。
/** 全局新建先明确所属项目；选择时复核管理权限，再进入原有创建表单，服务端仍独立授权。 */
import { ref, watch } from "vue";
import type { WorkflowKind } from "../../api/workflow";
import { apiRequest, ApiError } from "../../api/http";
import PaginationControl from '../PaginationControl.vue';
import { useDefaultPageSize } from '../../composables/useUserPreferences';
const props = defineProps<{ kind: WorkflowKind }>();
const emit = defineEmits<{ close: []; selected: [project: string] }>();
const search = ref(""); const page = ref(0); const items = ref<any[]>([]); const total = ref(0); const loading = ref(false); const error = ref("");
// 选择项目也沿用统一分页，不再用固定 25 条推算服务端结果。
const pageSize=useDefaultPageSize();
function paginate(next:number,size:number){pageSize.value=size;if(page.value!==next)page.value=next;else void load();}
let request = 0;
async function load() {
  const current = ++request; loading.value = true; error.value = "";
  try {
    const result = await apiRequest<any>(`/projects?${new URLSearchParams({ search: search.value, page: String(page.value),pageSize:String(pageSize.value) })}`);
    if (current !== request) return;
    total.value = result.total;
    items.value = result.items.filter((project: any) => (props.kind === "materials" ? ["DRAFT", "ACTIVE"].includes(project.status) : project.status === "ACTIVE") && (props.kind !== "activities" || project.enabledModules?.includes("activities")));
  } catch (failure) { if (current === request) error.value = failure instanceof ApiError ? failure.message : "项目读取失败，请重试。"; }
  finally { if (current === request) loading.value = false; }
}
watch(page, load, { immediate: true });
function submit() { if (page.value) page.value = 0; else void load(); }
async function selectProject(id: string) {
  loading.value = true; error.value = "";
  try {
    const project = await apiRequest<any>(`/projects/${id}`);
    if (!project.canManage) { error.value = "此项目只有查看权限，请选择你负责的项目。"; return; }
    emit("selected", id);
  } catch (failure) { error.value = failure instanceof ApiError ? failure.message : "项目读取失败，请重试。"; }
  finally { loading.value = false; }
}
</script>
<template>
  <ElDialog :model-value="true" :title="$t('选择所属项目')" width="560px" class="workflow-project-picker" @close="emit('close')">
    <ArtForm class="workflow-project-search" @submit.prevent="submit"><input v-model="search" type="search" :aria-label="$t('搜索所属项目')" :placeholder="$t('搜索项目名称')" maxlength="160" /><button type="submit" class="secondary-action" :disabled="loading">{{ $t("搜索") }}</button></ArtForm>
    <p v-if="error" role="alert" class="identity-error">{{ $t(error) }} <button type="button" class="identity-link" @click="load">{{ $t("重试") }}</button></p>
    <p v-else-if="loading" role="status">{{ $t("正在读取项目…") }}</p>
    <ul v-if="!loading && items.length" class="workflow-project-options"><li v-for="item in items" :key="item.id"><button type="button" @click="selectProject(item.id)"><strong>{{ item.name }}</strong><span>{{ item.code }} · {{ item.managerName }}</span></button></li></ul>
    <p v-else-if="!loading && !error" class="workflow-empty">{{ search ? $t("本页没有匹配的项目") : $t("本页没有可新建此业务的项目") }}</p>
    <PaginationControl class="workflow-pagination" :page="page" :page-size="pageSize" :total="total" :busy="loading" @change="paginate" />
  </ElDialog>
</template>
