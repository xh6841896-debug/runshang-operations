<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import {computed,watch} from 'vue';
import { ElFormItem, ElInput, ElSelect, ElOption } from 'element-plus';
import 'element-plus/es/components/form-item/style/css';
import 'element-plus/es/components/input/style/css';
import type { ProjectDetails, ProjectOptions } from '../../api/projects';
import RegionPicker from '../RegionPicker.vue';
/** 项目创建与编辑直接使用 Art 同款表单控件；字段名称、分钟精度和授权默认值保持不变。 */
const form=defineModel<ProjectDetails>({required:true});
const props=defineProps<{options:ProjectOptions;editing?:boolean;initiation?:boolean}>();
// 新建负责人限所选部门且具备管理资格；编辑、历史交接沿用已确认的跨部门协作规则。
const managers=computed(()=>props.options.employees.filter(employee=>employee.canManage&&(props.editing||employee.departmentId===form.value.departmentId)));
watch(()=>form.value.departmentId,()=>{if(!props.editing&&form.value.managerId&&!managers.value.some(employee=>employee.id===form.value.managerId))form.value.managerId='';});
</script>
<template>
 <ElFormItem :label="$t('项目名称')" prop="name" :rules="[{required:true,message:$t('请填写项目名称'),trigger:'blur'}]" required><ElInput name="name" v-model="form.name" required maxlength="160" show-word-limit :placeholder="$t('请输入项目名称')" /></ElFormItem>
 <div class="identity-fields">
  <ElFormItem :label="$t('所属部门')" prop="departmentId" :rules="[{required:true,message:$t('请选择所属部门'),trigger:'change'}]" required><ElSelect name="departmentId" v-model="form.departmentId" :aria-label="$t('所属部门')" :disabled="initiation||!options.administrator"><ElOption v-for="department in options.departments" :key="department.id" :label="department.name" :value="department.id" /></ElSelect></ElFormItem>
  <ElFormItem :label="$t('项目负责人')" prop="managerId" :rules="[{required:true,message:$t('请选择项目负责人'),trigger:'change'}]" required><ElSelect name="managerId" v-model="form.managerId" filterable :aria-label="$t('项目负责人')" :disabled="initiation||(!editing&&!options.administrator)"><ElOption v-for="employee in managers" :key="employee.id" :value="employee.id" :label="employee.displayName+' · '+(options.departments.find(department=>department.id===employee.departmentId)?.name||'')" /></ElSelect><small v-if="!editing">{{ $t("负责人仅显示所选部门内具备项目管理资格的员工。") }}</small><small v-if="editing">{{ $t("转交后，原负责人保留普通成员身份，管理职责撤销。") }}</small></ElFormItem>
  <ElFormItem :label="$t('委托或服务单位')"><ElInput name="serviceUnit" v-model="form.serviceUnit" maxlength="200" clearable /></ElFormItem>
  <ElFormItem :label="$t('所属区域')"><RegionPicker name="region" v-model="form.region" /></ElFormItem>
  <ElFormItem :label="$t('计划开始时间')"><ArtDatePicker name="startDate" v-model="form.startDate" type="datetime-local" step="60" /></ElFormItem>
  <ElFormItem :label="$t('计划结束时间')"><ArtDatePicker name="endDate" v-model="form.endDate" type="datetime-local" step="60" :min="form.startDate||undefined" /></ElFormItem>
  <ElFormItem :label="$t('项目目标')" class="full-width"><ElInput name="objective" v-model="form.objective" type="textarea" maxlength="3000" show-word-limit :rows="4" /></ElFormItem>
 </div>
</template>
