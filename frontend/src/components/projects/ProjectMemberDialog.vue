<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
// 现有业务表单使用 Art 容器，字段名称、原生校验及提交权限沿用本组件的处理。
import { useFormFeedback } from "../../composables/useFormFeedback";
import { computed, onMounted, reactive, ref, watch } from "vue";
import ProjectHandoverSummary from "./ProjectHandoverSummary.vue";
import { projectApi, type ProjectDetail, type ProjectMember, type ProjectOptions, type ProjectHandover } from "../../api/projects";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();

/** 批量新增一次提交并原子授权；既有成员单独编辑，不因全选覆盖原有管理职责。 */
const props = defineProps<{ project: ProjectDetail; member?: ProjectMember; removing?: boolean }>();
const emit = defineEmits<{ close: []; saved: [] }>();
const form = reactive({ employeeId: props.member?.employeeId || "", responsibility: props.member?.responsibility || "MEMBER" as "MANAGER"|"MEMBER", duties: props.member?.duties || "", reason: "" });
const options = ref<ProjectOptions>(), busy = ref(false), error = ref(""), confirmed = ref(false), search = ref(""), selectedIds = ref<string[]>([]);
const employees = computed(() => options.value?.employees.filter(e => e.id === props.member?.employeeId || !props.project.members.some(m => m.leftAt === null && m.employeeId === e.id)) || []);
const visibleEmployees = computed(() => employees.value.filter(employee => [employee.displayName, departmentName(employee.departmentId)].some(value => value.toLowerCase().includes(search.value.trim().toLowerCase()))));
const allVisibleSelected = computed(() => visibleEmployees.value.length > 0 && visibleEmployees.value.every(employee => selectedIds.value.includes(employee.id)));
const canManageSelection = computed(() => props.member ? options.value?.employees.find(e => e.id === form.employeeId)?.canManage : selectedIds.value.length > 0 && selectedIds.value.every(id => employees.value.find(employee => employee.id === id)?.canManage));
const handover=ref<ProjectHandover>(),handoverBusy=ref(false),handoverError=ref(''),handoverTo=ref('');
const pending=computed(()=>!!handover.value&&(handover.value.work.length>0||handover.value.materials.length>0));
const recipients=computed(()=>props.project.members.filter(member=>!member.leftAt&&member.employeeStatus==='ACTIVE'&&member.employeeId!==props.member?.employeeId));
const removalReady=computed(()=>!props.removing||(!handoverBusy.value&&!!handover.value&&(!pending.value||!!handoverTo.value)));
const hasSelection = computed(() => !!props.removing || (props.member ? !!form.employeeId : selectedIds.value.length > 0));
function departmentName(id: string) { return options.value?.departments.find(department => department.id === id)?.name || ""; }
// 只全选当前搜索结果，切换搜索保留已勾选人员；选人变化后重新确认授权影响。
function toggleVisible() { const visible = visibleEmployees.value.map(employee => employee.id); selectedIds.value = allVisibleSelected.value ? selectedIds.value.filter(id => !visible.includes(id)) : [...new Set([...selectedIds.value, ...visible])]; }
watch([() => form.employeeId, () => [...selectedIds.value]], () => { if (!canManageSelection.value) form.responsibility = "MEMBER"; confirmed.value = false; });
watch(handoverTo,()=>{confirmed.value=false;});
watch(() => form.responsibility, () => { confirmed.value = false; });
async function load() { busy.value = true; error.value = ""; try { options.value = await projectApi.options(props.project.id); } catch (cause) { error.value = formFeedback.message(cause, "内部员工目录加载失败。"); } finally { busy.value = false; } }
// 人员移出前展示责任；交接人必须显式选择，失败保留选择并由字段提示说明。
async function previewHandover(){if(!props.member)return;handoverBusy.value=true;handoverError.value='';try{handover.value=await projectApi.handover(props.project.id,props.member.employeeId);}catch(cause){handoverError.value=formFeedback.message(cause,'交接清单读取失败。');}finally{handoverBusy.value=false;}}
async function save() {
  if (busy.value || !hasSelection.value || !confirmed.value || !removalReady.value) return;
  busy.value = true; error.value = "";
  try {
    if (props.removing && props.member) await projectApi.remove(props.project.id, props.member.employeeId, props.project.revision, form.reason,handoverTo.value||undefined);
    else if (props.member) await projectApi.member(props.project.id, { ...form, revision: props.project.revision });
    else await projectApi.members(props.project.id, { employeeIds: selectedIds.value, responsibility: form.responsibility, duties: form.duties, reason: form.reason, revision: props.project.revision });
    emit("saved");
  } catch (cause) { error.value = formFeedback.message(cause, "成员变更失败，请核对后重试。"); }
  finally { busy.value = false; }
}
onMounted(() => { if (props.removing) void previewHandover();else void load(); });
</script>

<template>
  <el-dialog :model-value="true" :title="removing ? $t('移出项目成员') : member ? $t('调整项目职责') : $t('批量添加内部成员')" width="min(680px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')">
    <ArtForm v-field-errors="formFeedback" class="identity-form" :aria-busy="busy" @submit.prevent="save">
      <p v-if="error" class="identity-error" role="alert">{{ $t(error) }} <button v-if="!removing && !options" type="button" class="identity-link" @click="load">{{ $t("重试") }}</button></p>
      <p v-if="removing" class="identity-notice">{{ $t("将移出 ") }}<strong>{{ member?.displayName }}</strong>{{ $t("，结束其当前项目成员授权。独立获授本部门或全公司范围的账号仍按原权限访问。") }}</p>
      <template v-if="removing"><p v-if="handoverBusy" role="status">{{ $t('正在读取交接清单…') }}</p><p v-if="handoverError" role="alert" class="identity-error">{{ $t(handoverError) }} <button type="button" class="identity-link" @click="previewHandover">{{ $t('重试') }}</button></p><ProjectHandoverSummary v-if="handover" :value="handover" /><label v-if="pending">{{ $t('交接给') }}<ArtSelect name="handoverTo" v-model="handoverTo" required><option value="" disabled>{{ $t('请选择项目成员') }}</option><option v-for="employee in recipients" :key="employee.employeeId" :value="employee.employeeId">{{employee.displayName}}</option></ArtSelect></label></template>
      <p v-else-if="busy && !options" role="status">{{ $t("正在读取可用内部员工…") }}</p>
      <template v-else-if="options">
        <label v-if="member">{{ $t("内部员工") }}<ArtSelect name="employeeId" v-model="form.employeeId" required disabled><option v-for="employee in employees" :key="employee.id" :value="employee.id">{{ employee.displayName }} · {{ departmentName(employee.departmentId) }}</option></ArtSelect></label>
        <fieldset v-else class="member-picker" :disabled="busy">
          <legend>{{ $t("选择内部员工") }}</legend>
          <label>{{ $t("查找员工") }}<input name="search" v-model="search" type="search" :placeholder="$t('姓名或部门')" /></label>
          <div class="member-picker-summary"><label class="project-check"><input type="checkbox" :checked="allVisibleSelected" :disabled="!visibleEmployees.length" @change="toggleVisible" />{{ $t("全选当前结果") }}</label><span aria-live="polite">{{ $t("已选 ") }}{{ selectedIds.length }}{{ $t(" 人") }}</span></div>
          <div class="member-picker-list"><label v-for="employee in visibleEmployees" :key="employee.id" class="member-picker-option"><input name="selectedIds" v-model="selectedIds" type="checkbox" :value="employee.id" /><span>{{ employee.displayName }}<small>{{ departmentName(employee.departmentId) }}</small></span></label></div>
          <p v-if="!visibleEmployees.length" class="identity-muted">{{ search.trim() ? $t("没有匹配的员工") : $t("可用员工均已加入项目") }}</p>
        </fieldset>
        <label>{{ $t("项目职责") }}<ArtSelect name="responsibility" v-model="form.responsibility" :disabled="busy||member?.employeeId===project.managerId"><option value="MEMBER">{{ $t("普通成员（执行分配任务、提交反馈）") }}</option><option value="MANAGER" :disabled="!canManageSelection">{{ $t("协管人员（可安排本项目工作）") }}</option></ArtSelect></label>
        <label>{{ $t("职责说明") }}<textarea name="duties" v-model="form.duties" maxlength="500" rows="2" /></label>
      </template>
      <template v-if="removing || options"><label class="project-check"><input name="confirmed" v-model="confirmed" type="checkbox" required :disabled="busy || !hasSelection" />{{ $t("已核对员工身份及授权影响") }}</label><div class="identity-form-actions"><button type="button" class="secondary-action" :disabled="busy" @click="emit('close')">{{ $t("取消") }}</button><button class="primary-action" :disabled="busy || !confirmed || !hasSelection || !removalReady">{{ busy ? $t("处理中…") : removing ? $t("确认移出") : member ? $t("确认授权") : $t("添加所选 {0} 人",[selectedIds.length]) }}</button></div></template>
    </ArtForm>
  </el-dialog>
</template>

<style scoped>
/* 人员选择随对话框正文统一滚动；底部保存区沿用常驻操作栏，避免再次出现双滚动条。 */
.member-picker{min-width:0;margin:0;padding:14px;border:1px solid var(--rs-border);border-radius:8px}.member-picker legend{padding:0 6px;font-weight:600}.member-picker-summary{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:14px 0;color:var(--rs-text-secondary);font-size:var(--rs-font-size-body)}.member-picker-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.member-picker-option{display:flex;align-items:center;gap:10px;padding:10px;border:1px solid var(--rs-border);border-radius:6px;background:var(--rs-surface);cursor:pointer}.member-picker-option:has(input:checked){border-color:var(--rs-primary);background:var(--rs-primary-soft)}.member-picker-option input{flex:none}.member-picker-option span{min-width:0;overflow-wrap:anywhere}.member-picker-option small{display:block;margin-top:4px;color:var(--rs-text-secondary);font-size:var(--rs-font-size-body)}@media(max-width:480px){.member-picker-list{grid-template-columns:1fr}}
</style>
