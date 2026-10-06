<script setup lang="ts">
import type { ProjectDetails, ProjectOptions } from "../../api/projects";
/** 新建与编辑共用通用项目字段；非管理员不能借表单调整创建部门或指定他人为初始负责人。 */
const form = defineModel<ProjectDetails>({ required: true });
defineProps<{ options: ProjectOptions; editing?: boolean; initiation?: boolean }>();
</script>

<template>

  <div class="identity-fields">
    <label class="full-width">项目名称<input v-model="form.name" required maxlength="160" /></label>
    <label>所属部门<select v-model="form.departmentId" required :disabled="!options.administrator"><option value="">请选择部门</option><option v-for="department in options.departments" :key="department.id" :value="department.id">{{ department.name }}</option></select></label>
    <label>项目负责人<select v-model="form.managerId" required :disabled="!editing && !options.administrator"><option value="">请选择负责人</option><option v-for="employee in options.employees.filter(item => item.canManage)" :key="employee.id" :value="employee.id">{{ employee.displayName }} · {{ options.departments.find(d => d.id === employee.departmentId)?.name }}</option></select><small v-if="editing">转交后，原负责人保留普通成员身份，管理职责撤销。</small></label>

    <label>委托或服务单位<input v-model="form.serviceUnit" :required="initiation" maxlength="200" /></label>
    <label>服务地区<input v-model="form.region" :required="initiation" maxlength="100" /></label>
    <label>计划开始日期<input v-model="form.startDate" :required="initiation" type="date" /></label>
    <label>计划结束日期<input v-model="form.endDate" :required="initiation" type="date" :min="form.startDate || undefined" /></label>
    <label class="full-width">服务对象<input v-model="form.targetAudience" :required="initiation" maxlength="500" /></label>
    <label class="full-width">项目目标<textarea v-model="form.objective" :required="initiation" maxlength="3000" rows="3" /></label>
  </div>
</template>
