<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
// 表单容器直接换为 ArtForm，原字段校验、提交事件和服务端权限保持在本业务组件。
import { useFormExit } from "../../composables/useFormExit";
import { useFormFeedback } from "../../composables/useFormFeedback";
import { computed, onMounted, ref } from "vue";
import type { ProjectDetail } from "../../api/projects";
import { executionApi, kindLabels, priorityLabels, type WorkInput, type WorkKind, type WorkRecord } from "../../api/execution";
import ResourcePicker from "./ResourcePicker.vue";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();

/** 计划先显示名称、负责人和截止日期，其他信息按需展开；分配仍仅限当前在职项目成员。 */
const props = defineProps<{ project: ProjectDetail; kind: WorkKind; work?: WorkRecord; sourceExecution?: WorkRecord; sourceIssue?:WorkRecord }>();
const emit = defineEmits<{ close: []; saved: [] }>();
const w = props.work;
const form = ref<WorkInput>({ revision: w?.revision || 0, kind: props.kind, name: w?.name || props.sourceIssue?.name || "", description: w?.description || props.sourceIssue?.description || "", stageId: w?.stageId || props.sourceExecution?.stageId || null, executionId: w?.executionId || props.sourceExecution?.id || null, executionType: w?.executionType || "", ownerId: w ? w.ownerId : (props.project.members.some(member=>member.employeeId===props.project.managerId && !member.leftAt && member.employeeStatus==='ACTIVE') ? props.project.managerId : null), collaborators: [...(w?.collaborators || [])], startDate: w?.startDate || null, dueDate: w?.dueDate || null, priority: w?.priority || "NORMAL", location: w?.location || "", participants: w?.participants || "", activityId: w?.activityId || props.sourceExecution?.activityId || null, enterpriseId: w?.enterpriseId || props.sourceExecution?.enterpriseId || null, materialId: w?.materialId || props.sourceExecution?.materialId || null, reason: "" });
const options = ref<Awaited<ReturnType<typeof executionApi.options>>>(), busy = ref(false), error = ref("");
// 项目内活动、材料由授权选项接口提供；共享企业沿用资源搜索，避免一次加载整库。
const members = computed(() => props.project.members.filter(m => !m.leftAt && m.employeeStatus === "ACTIVE"));
const missingOwner = computed(() => form.value.ownerId && !members.value.some(m => m.employeeId === form.value.ownerId));
const missingCollaborators = computed(() => form.value.collaborators.filter(id => !members.value.some(m => m.employeeId === id)));
if (!form.value.executionType && props.kind === "EXECUTION" && props.project.snapshot.definition.executionTypes.length === 1) form.value.executionType = props.project.snapshot.definition.executionTypes[0]!.name;
const expanded = ref(!!w && !!(w.description || w.stageId || w.executionId || w.activityId || w.enterpriseId || w.materialId || w.collaborators.length || w.startDate || w.priority !== "NORMAL" || w.location || w.participants));
const fields = computed(() => props.project.snapshot.definition.executionTypes.find(t => t.name === form.value.executionType)?.fields || []);
async function load() { busy.value = true; error.value = ""; try { options.value = await executionApi.options(props.project.id); } catch (cause) { error.value = formFeedback.message(cause, "关联计划读取失败。"); } finally { busy.value = false; } }
const { requestClose } = useFormExit(() => form.value, () => emit("close"));
async function save() {
  if (busy.value) return; busy.value = true; error.value = "";
  // 问题转任务复用计划表单，来源由专用接口固定，客户端不能把反馈直接改成任意类别。
  try { const input={...form.value,startDate:form.value.startDate||null,dueDate:form.value.dueDate||null};if(props.sourceIssue)await executionApi.taskFromIssue(props.project.id,props.sourceIssue.id,input);else await executionApi.saveWork(props.project.id,w?.id,input);emit("saved"); }
  catch (cause) { error.value = formFeedback.message(cause, "计划保存失败，请重试。"); }
  finally { busy.value = false; }
}
onMounted(load);
</script>

<template>
  <el-dialog :before-close="requestClose" :model-value="true" :title="$t(`${work ? $t('编辑') : $t('新增')}${kindLabels[kind]}`)" width="min(760px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')">
    <ArtForm :model="form" v-field-errors="formFeedback" class="identity-form" :aria-busy="busy" @submit.prevent="save">
      <p v-if="error" class="identity-error" role="alert">{{ $t(error) }} <button v-if="!options" type="button" class="identity-link" @click="load">{{ $t("重试") }}</button></p>
      <p v-if="!options && busy" role="status">{{ $t("正在读取关联计划…") }}</p>
      <template v-if="options">
        <label>{{ $t("名称") }}<input name="name" v-model="form.name" required maxlength="160" /></label>
        <div class="execution-form-grid">
          <label class="work-owner">{{ $t("负责人") }}<ArtSelect name="ownerId" v-model="form.ownerId"><option :value="null">{{ $t("待分配") }}</option><option v-if="missingOwner" :value="form.ownerId" disabled>{{ $t("原负责人已退出或停用，请重新分配") }}</option><option v-for="member in members" :key="member.employeeId" :value="member.employeeId">{{ member.displayName }}</option></ArtSelect></label>
          <label>{{ $t("开始日期") }}<ArtDatePicker name="startDate" v-model="form.startDate" type="date" /></label>
          <label>{{ $t("截止日期") }}<ArtDatePicker name="dueDate" v-model="form.dueDate" type="date" :min="form.startDate || undefined" /></label>
          <label v-if="kind === 'EXECUTION' && project.snapshot.definition.executionTypes.length > 1">{{ $t("事项类型") }}<ArtSelect name="executionType" v-model="form.executionType" required><option value="" disabled>{{ $t("请选择事项类型") }}</option><option v-for="type in project.snapshot.definition.executionTypes" :key="type.name" :value="type.name">{{ type.name }}</option></ArtSelect></label>
        </div>
        <div :open="expanded">

          <label>{{ kind === 'TASK' ? $t("计划要求") : kind === 'ISSUE' ? $t("问题描述") : $t("记录说明") }}<textarea name="description" v-model="form.description" maxlength="3000" rows="3" /></label>
          <div class="execution-form-grid">
            <label v-if="kind !== 'STAGE' && options.stages.length">{{ $t("关联阶段") }}<ArtSelect name="stageId" v-model="form.stageId"><option :value="null">{{ $t("不关联阶段") }}</option><option v-for="stage in options.stages" :key="stage.id" :value="stage.id">{{ stage.name }}</option></ArtSelect></label>
            <label v-if="kind === 'TASK' && options.executions.length">{{ $t("来源执行事项") }}<ArtSelect name="executionId" v-model="form.executionId"><option :value="null">{{ $t("无来源事项") }}</option><option v-for="item in options.executions" :key="item.id" :value="item.id">{{ item.name }}</option></ArtSelect></label>
            <label v-if="kind === 'TASK' && project.enabledModules.includes('activities')">{{ $t("关联活动") }}<ArtSelect name="activityId" v-model="form.activityId"><option :value="null">{{ $t("不关联活动") }}</option><option v-for="item in options.activities" :key="item.id" :value="item.id">{{ item.name }}</option></ArtSelect></label>
            <label v-if="kind === 'TASK'">{{ $t("关联材料项") }}<ArtSelect name="materialId" v-model="form.materialId"><option :value="null">{{ $t("不关联材料") }}</option><option v-for="item in options.materials" :key="item.id" :value="item.id">{{ item.name }}</option></ArtSelect></label>

            <label>{{ $t("优先级") }}<ArtSelect name="priority" v-model="form.priority"><option v-for="(name, key) in priorityLabels" :key="key" :value="key">{{ $t(name) }}</option></ArtSelect></label>
          </div>
          <ResourcePicker :selected-label="work?.enterpriseName || undefined" name="enterpriseId" :project-id="project.id" v-if="kind === 'TASK'" v-model="form.enterpriseId" kind="ENTERPRISE" :label="$t('关联企业')" />
          <fieldset class="execution-collaborators"><legend>{{ $t("协作人") }}</legend><label v-for="member in members" :key="member.employeeId" class="project-check"><input name="collaborators" v-model="form.collaborators" type="checkbox" :value="member.employeeId" />{{ member.displayName }}</label><label v-for="id in missingCollaborators" :key="id" class="project-check"><input name="collaborators" v-model="form.collaborators" type="checkbox" :value="id" />{{ project.members.find(m => m.employeeId === id)?.displayName || $t("原协作人") }}{{ $t("（已退出或停用，请取消选择）") }}</label></fieldset>
          <label v-if="kind === 'EXECUTION' && (fields.includes('location') || form.location)">{{ $t("地点") }}<input name="location" v-model="form.location" maxlength="500" /><small v-if="!fields.includes('location')">{{ $t("所选类型不支持地点，请清空已有地点或选择其他类型。") }}</small></label>
          <label v-if="kind === 'EXECUTION' && (fields.includes('participants') || form.participants)">{{ $t("参与情况") }}<textarea name="participants" v-model="form.participants" maxlength="1000" rows="2" /></label>
        </div>
        <div class="identity-actions"><button type="button" class="secondary-action" :disabled="busy" @click="requestClose">{{ $t("取消") }}</button><button class="primary-action" :disabled="busy">{{ busy ? $t("保存中…") : (kind === 'TASK' || kind === 'STAGE' ? $t("保存计划") : kind === 'ISSUE' ? $t("保存问题") : $t("保存记录")) }}</button></div>
      </template>
    </ArtForm>
  </el-dialog>
</template>

<style scoped>
/* 负责人独占一行，开始与截止时间成对显示，减少跨行核对日期。 */
.execution-form-grid .work-owner{grid-column:1/-1}
</style>
