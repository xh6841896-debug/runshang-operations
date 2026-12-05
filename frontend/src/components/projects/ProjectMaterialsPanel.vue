<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
// 现有业务表单使用 Art 容器，字段名称、原生校验及提交权限沿用本组件的处理。
// 列表新打开时采用当前员工默认条数，分页查询仍由原接口校验权限。
import { useDefaultPageSize } from "../../composables/useUserPreferences";
import { focusedPage } from "../../api/focused-page";
import { useRecordFocus } from "../../composables/useRecordFocus";
import { projectActivityKey } from "../../composables/useActivitySelection";
import { useFormExit } from "../../composables/useFormExit";
import { useFormFeedback } from "../../composables/useFormFeedback";
import PaginationControl from "../PaginationControl.vue";

import { useTransientMessage } from "../../composables/useTransientMessage";
import AppIcon from "../AppIcon.vue";
import ActionMenu from "../ActionMenu.vue";
import "../../styles/project-module.css";
import OwnerBadge from "./OwnerBadge.vue";
import { useRoute } from "vue-router";
import { computed, inject, onMounted, ref } from "vue";
import { downloadArchive, apiRequest } from "../../api/http";
import { materialApi, materialStates, type MaterialItem, type MaterialInput, type MaterialCategory } from "../../api/materials";
import type { ProjectDetail } from "../../api/projects";
import { executionApi } from "../../api/execution";
import PageState from "../PageState.vue";
import MaterialCategoriesDialog from "./MaterialCategoriesDialog.vue";
import MaterialFilesDialog from "./MaterialFilesDialog.vue";
import OperationReason from "../OperationReason.vue";
import SupplementMaterialDialog from "./SupplementMaterialDialog.vue";
import { useAuthStore } from "../../stores/auth";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();

/** 清单由管理者维护；被指派成员依服务端能力上传本人材料，冻结和修订冲突继续由服务端拦截。 */
const props = defineProps<{ project: ProjectDetail; recordId?: string; activityId?: string; customModuleId?:string; moduleName?:string }>();
const emit = defineEmits<{ context: [row: MaterialItem | undefined] }>();
const route = useRoute();
let createPending = route.query.create === "1";
const auth = useAuthStore();
const currentActivity = inject(projectActivityKey, ref(""));
const continueToFiles = ref(false);
const rows = ref<MaterialItem[]>([]), categories = ref<MaterialCategory[]>([]), works = ref<{ id: string; name: string }[]>([]);
const page = ref(0), pageSize = useDefaultPageSize(), total = ref(0), busy = ref(false), error = ref(""), notice = useTransientMessage();
const editing = ref(false), target = ref<string>(), exempting = ref<MaterialItem>(), reason = ref(""), categoryOpen = ref(false), categoryCreating = ref(false);
const activities = ref<{ id: string; name: string }[]>([]), services = ref<{ id: string; name: string }[]>([]);
const files = ref<MaterialItem>(), supplementOpen = ref(false);
const form = ref<MaterialInput>(empty());
const focusId = useRecordFocus(busy);
let focusPending = true;
const canEdit = computed(() => props.project.canManage && ["DRAFT", "ACTIVE"].includes(props.project.status));
// 三种关联使用一个互斥归属控件，接口仍按原字段提交，旧记录原样回显。
const affiliation = computed({get:()=>form.value.workId ? `work:${form.value.workId}` : form.value.activityId ? `activity:${form.value.activityId}` : form.value.serviceId ? `service:${form.value.serviceId}` : "",set:(value:string)=>{const [kind,id]=value.split(":");form.value.workId=kind==="work"?id!:null;form.value.activityId=kind==="activity"?id!:null;form.value.serviceId=kind==="service"?id!:null;}});
const missingAffiliation=computed(()=>!!affiliation.value && ![...works.value.map(item=>`work:${item.id}`),...activities.value.map(item=>`activity:${item.id}`),...services.value.map(item=>`service:${item.id}`)].includes(affiliation.value));
const {requestClose,reset:resetDraft}=useFormExit(()=>form.value,()=>{editing.value=false;});
// 类别创建沿用全局管理员权限，新增记录可立即在当前清单选用。
function selectNewCategory(category: MaterialCategory) {
  categories.value.push(category);
  form.value.categoryId = category.id;
  categoryCreating.value = false;
}
function empty(): MaterialInput { return { name: "", description: "", required: false, categoryId: null, workId: null, activityId: activities.value.some(a=>a.id===currentActivity.value) ? currentActivity.value : null, serviceId: null, ownerId: null, dueDate: null, customModuleId:props.customModuleId || null, directoryName: props.moduleName?.replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').replace(/\.+$/,'').trim() || "项目材料", revision: 0, reason: "" }; }
async function load() {
  busy.value = true; error.value = "";
  try {
    const [list, cats, options] = await Promise.all([focusedPage(index=>materialApi.list(props.project.id,index,pageSize.value,props.customModuleId,props.activityId),page.value,pageSize.value,props.recordId || (focusPending?focusId():undefined)), materialApi.categories(), executionApi.options(props.project.id)]);
    const items=props.recordId?list.data.items.filter(item=>item.id===props.recordId):list.data.items;
    total.value=props.recordId?items.length:list.data.total;page.value=props.recordId?0:list.page;
    rows.value=items;focusPending=false;categories.value=cats;works.value=[...options.stages,...options.executions];
    if (props.project.enabledModules.includes("activities")) activities.value = await apiRequest(`/projects/${props.project.id}/activities`);
    if (props.project.enabledModules.includes("enterpriseService")) services.value = await apiRequest(`/projects/${props.project.id}/enterprise-services`);
    emit("context",props.recordId?rows.value[0]:undefined);
    if(createPending && !props.recordId && canEdit.value){createPending=false;edit();}
  } catch (cause) { error.value = formFeedback.message(cause, "材料清单读取失败，请重试。"); }
  finally { busy.value = false; }
}
function edit(item?: MaterialItem) {
  target.value = item?.id; form.value = item ? { customModuleId:item.customModuleId, name: item.name, description: item.description, required: item.required, categoryId: item.categoryId, workId: item.workId, activityId: item.activityId, serviceId: item.serviceId, ownerId: item.ownerId, dueDate: item.dueDate, directoryName: item.directoryName, revision: item.revision, reason: "" } : { ...empty(), categoryId: categories.value.find(cat => cat.status === "ACTIVE" && cat.name === "过程记录")?.id || categories.value.find(cat => cat.status === "ACTIVE")?.id || null };
  continueToFiles.value=false; resetDraft(); editing.value = true; error.value = "";
}
async function save() {
  if (busy.value) return; busy.value = true; error.value = "";
  try { const id=await materialApi.save(props.project.id,target.value,{...form.value,dueDate:form.value.dueDate||null}); editing.value=false; notice.value="材料清单已保存。";
    if(continueToFiles.value){const result=await focusedPage(index=>materialApi.list(props.project.id,index,pageSize.value,props.customModuleId,props.activityId),0,pageSize.value,id);files.value=result.data.items.find(item=>item.id===id);}
    await load(); }
  catch (cause) { error.value = formFeedback.message(cause, "材料保存失败。"); }
  finally { busy.value = false; }
}
async function exemption() {
  if (!exempting.value || busy.value) return; busy.value = true; error.value = "";
  try { await materialApi.exemption(props.project.id, exempting.value, exempting.value.status !== "EXEMPT", reason.value); exempting.value = undefined; notice.value = "豁免状态已保存。"; await load(); }
  catch (cause) { error.value = formFeedback.message(cause, "豁免操作失败。"); }
  finally { busy.value = false; }
}
async function archive() { if (busy.value) return; busy.value = true; error.value = ""; try { await downloadArchive(`/projects/${props.project.id}/material-archive`, `材料包-${props.project.code}.zip`); } catch (cause) { error.value = formFeedback.message(cause, "材料包导出失败。"); } finally { busy.value = false; } }
function changePage(value: number) { page.value = value; void load(); }
onMounted(load);
// 换页与调整条数共用加载入口，修改条数时由控件归零页码。
function changePageSize(next: number, size: number) { page.value = next; pageSize.value = size; void load(); }
</script>

<template>
  <section class="project-module" :aria-busy="busy">
    <header class="project-module-heading"><h2 class="project-module-title"><AppIcon name="file" :size="20" />{{ $t("材料清单") }}</h2><ActionMenu :label="$t('材料清单更多操作')"><template #primary><button v-if="project.canManage && project.status === 'CLOSED' && !customModuleId" class="primary-action" @click="supplementOpen = true">{{ $t("补充归档") }}</button><button v-if="canEdit && !recordId" class="primary-action" @click="edit()">{{ $t("新增材料项") }}</button></template><button class="identity-link" :disabled="busy" @click="archive">{{ $t("导出材料包") }}</button><button v-if="auth.user?.roles.includes('SYSTEM_ADMIN')" class="identity-link" @click="categoryOpen = true">{{ $t("管理类别") }}</button><button :disabled="busy" class="identity-link" @click="load">{{ $t("刷新") }}</button></ActionMenu></header>

    <p v-if="error" role="alert" class="identity-error">{{ $t(error) }}</p>
    <PageState v-if="busy" kind="loading" :title="$t('正在读取材料清单')" />
    <PageState v-else-if="!rows.length && !error" kind="empty" :title="$t('暂无材料项')" />
    <div v-else class="identity-table-scroll"><ArtNativeTable scope="components/projects/ProjectMaterialsPanel.vue:1141" class="identity-table"><thead><tr><th>{{ $t("材料 / 归属") }}</th><th>{{ $t("类别") }}</th><th>{{ $t("负责人 / 期限") }}</th><th>{{ $t("状态") }}</th><th>{{ $t("操作") }}</th></tr></thead><tbody><tr v-for="item in rows" :key="item.id" :id="'record-'+item.id" :class="{'focused-record':focusId()===item.id}"><td><!-- 从材料名称直接查看执行中的附件和目录，使用与操作栏相同的权限入口。 --><button type="button" class="identity-link" :aria-label="$t('查看文件')+' · '+item.name" @click="files=item"><strong>{{ item.name }}</strong></button><p>{{ item.workName || activities.find(a => a.id === item.activityId)?.name || services.find(s => s.id === item.serviceId)?.name || $t("项目级") }} · {{ item.required ? $t("必交") : $t("选交") }}</p><p>{{ item.description }}</p></td><td>{{ item.categoryName || $t("待分类") }}<p>{{ item.directoryName }}</p></td><td><OwnerBadge :name="item.ownerName" /><p>{{ item.dueDate || $t("未设期限") }}</p></td><td><span class="module-status" :data-state="item.status">{{ $t($t(materialStates[item.status]) || item.status) }}</span><p v-if="item.status === 'EXEMPT'">{{ item.exemptionReason }} · {{ item.exemptedByName }}</p></td><td><ActionMenu :label="item.name+$t('的材料操作')" :has-more="canEdit && ((!item.supplementary && item.status!=='EXEMPT') || ['MISSING','EXEMPT'].includes(item.status))"><template #primary><button class="identity-link" @click="files = item">{{ item.canUpload ? $t("上传与文件") : $t("查看文件") }}</button><span v-if="!canEdit && !item.canUpload" class="identity-muted">{{ $t("只读") }}</span></template><template v-if="canEdit"><button v-if="!item.supplementary && item.status!=='EXEMPT'" class="identity-link" @click="edit(item)">{{ $t("编辑") }}</button><button v-if="['MISSING','EXEMPT'].includes(item.status)" class="identity-link" @click="exempting = item; reason = ''; error = ''">{{ item.status === 'EXEMPT' ? $t("撤销豁免") : $t("豁免") }}</button></template></ActionMenu></td></tr></tbody></ArtNativeTable></div>
    <PaginationControl v-if="!recordId" :page="page" :page-size="pageSize" :total="total" :busy="busy" @change="changePageSize" />
    <el-dialog :before-close="requestClose" v-if="editing" :model-value="true" :title="$t('维护材料清单')" width="min(680px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="editing = false">
      <ArtForm v-field-errors="formFeedback" class="identity-form" @submit.prevent="save"><p v-if="error" class="identity-error" role="alert">{{ $t(error) }}</p><label>{{ $t("材料名称") }}<input name="name" v-model="form.name" required maxlength="160" /></label><label>{{ $t("材料要求") }}<textarea name="description" v-model="form.description" maxlength="1000" /></label><div class="identity-fields"><label>{{ $t("类别") }}<ArtSelect name="categoryId" v-model="form.categoryId"><option :value="null">{{ $t("待分类") }}</option><option v-for="cat in categories.filter(c => c.status === 'ACTIVE' || c.id === form.categoryId)" :key="cat.id" :value="cat.id">{{ cat.name }}{{ cat.status === 'DISABLED' ? $t("（已停用）") : '' }}</option></ArtSelect></label><div v-if="auth.user?.roles.includes('SYSTEM_ADMIN')" class="identity-actions"><button type="button" class="identity-link" @click="categoryCreating = true">{{ $t("新增材料类别") }}</button></div><label>{{ $t("材料归属") }}<ArtSelect name="affiliation" v-model="affiliation"><option value="">{{ $t("项目整体") }}</option><option v-if="missingAffiliation" :value="affiliation">{{ $t("原关联记录（当前不可选）") }}</option><optgroup v-if="activities.length" :label="$t('活动')"><option v-for="item in activities" :key="item.id" :value="'activity:'+item.id">{{ item.name }}</option></optgroup><optgroup v-if="works.length" :label="$t('阶段与执行记录')"><option v-for="item in works" :key="item.id" :value="'work:'+item.id">{{ item.name }}</option></optgroup><optgroup v-if="services.length" :label="$t('企业服务')"><option v-for="item in services" :key="item.id" :value="'service:'+item.id">{{ item.name }}</option></optgroup></ArtSelect></label><label>{{ $t("负责人") }}<ArtSelect name="ownerId" v-model="form.ownerId"><option :value="null">{{ $t("待分配") }}</option><option v-for="person in project.members.filter(m => !m.leftAt && m.employeeStatus === 'ACTIVE')" :key="person.id" :value="person.employeeId">{{ person.displayName }}</option></ArtSelect></label><label>{{ $t("截止日期") }}<ArtDatePicker name="dueDate" v-model="form.dueDate" type="date" /></label></div><label>{{ $t("归档目录") }}<input name="directoryName" v-model="form.directoryName" required maxlength="100" /></label><label class="project-check"><input name="required" v-model="form.required" type="checkbox" />{{ $t("结项前必交") }}</label><div class="identity-actions"><button type="button" class="secondary-action" :disabled="busy" @click="requestClose">{{ $t("取消") }}</button><button class="secondary-action" :disabled="busy" @click="continueToFiles=false">{{ $t("保存清单") }}</button><button class="primary-action" :disabled="busy" @click="continueToFiles=true">{{ busy ? $t("保存中…") : $t("保存并上传文件") }}</button></div></ArtForm>
    </el-dialog>
    <el-dialog v-if="exempting" :model-value="true" :title="exempting.status === 'EXEMPT' ? $t('撤销材料豁免') : $t('确认材料豁免')" width="min(520px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="exempting = undefined"><ArtForm v-field-errors="formFeedback" class="identity-form" @submit.prevent="exemption"><p>{{ exempting.name }}{{ $t("：豁免后不再作为必交缺失项。") }}</p><p v-if="error" role="alert" class="identity-error">{{ $t(error) }}</p><OperationReason v-model="reason" :options="exempting.status === 'EXEMPT' ? ['恢复收集要求', '更正豁免'] : ['本项目不适用', '材料要求已调整', '另有等效材料']" /><button class="primary-action" :disabled="busy">{{ $t("确认操作") }}</button></ArtForm></el-dialog>
    <MaterialFilesDialog v-if="files" :project-id="project.id" :item="files" @close="files = undefined; load()" />
    <SupplementMaterialDialog v-if="supplementOpen" :project-id="project.id" :categories="categories" @close="supplementOpen = false" @saved="supplementOpen = false; notice = '补充材料已归档。'; load()" />
    <MaterialCategoriesDialog v-if="categoryCreating" creating @close="categoryCreating = false" @saved="selectNewCategory" />
    <MaterialCategoriesDialog v-if="categoryOpen" @close="categoryOpen = false; load()" />
  </section>
</template>





