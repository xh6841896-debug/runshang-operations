<script setup lang="ts">
import type { ProjectDetails, ProjectOptions } from "../../api/projects";
import RegionPicker from "../RegionPicker.vue";
/** 新建先填写名称；补充资料均选填，部门与负责人沿用认证默认值，非管理员不能越权指定。 */
const form = defineModel<ProjectDetails>({ required: true });
defineProps<{ options: ProjectOptions; editing?: boolean; initiation?: boolean }>();
</script>

<template>
  <label>项目名称<input v-model="form.name" required maxlength="160" /></label>
  <details :open="editing" class="project-extra-fields">
    <summary>补充资料（选填）</summary>
    <div class="identity-fields">
      <label>所属部门<select v-model="form.departmentId" required :disabled="!options.administrator"><option value="">请选择部门</option><option v-for="department in options.departments" :key="department.id" :value="department.id">{{ department.name }}</option></select></label>
      <label>项目负责人<select v-model="form.managerId" required :disabled="!editing && !options.administrator"><option value="">请选择负责人</option><option v-for="employee in options.employees.filter(item => item.canManage)" :key="employee.id" :value="employee.id">{{ employee.displayName }} · {{ options.departments.find(d => d.id === employee.departmentId)?.name }}</option></select><small v-if="editing">转交后，原负责人保留普通成员身份，管理职责撤销。</small></label>
      <label>委托或服务单位<input v-model="form.serviceUnit" maxlength="200" /></label>
      <label>服务地区<RegionPicker v-model="form.region" /></label>
      <label>计划开始日期<input v-model="form.startDate" type="date" /></label>
      <label>计划结束日期<input v-model="form.endDate" type="date" :min="form.startDate || undefined" /></label>
      <label class="full-width">服务对象<input v-model="form.targetAudience" maxlength="500" /></label>
      <label class="full-width">项目目标<textarea v-model="form.objective" maxlength="3000" rows="3" /></label>
    </div>
  </details>
</template>
