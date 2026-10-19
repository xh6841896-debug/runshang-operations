<script setup lang="ts">
// 按需注册搜索选择控件，避免仅渲染未注册的自定义标签。
import { ElSelect, ElOption } from "element-plus";
import type { ProjectDetails, ProjectOptions } from "../../api/projects";
import RegionPicker from "../RegionPicker.vue";
/** 项目周期精确到分钟；部门与负责人沿用认证默认值，管理资格由后端员工目录和实时授权判断。 */
const form = defineModel<ProjectDetails>({ required: true });
defineProps<{ options: ProjectOptions; editing?: boolean; initiation?: boolean; compact?: boolean }>();
</script>

<template>
  <label>项目名称<input name="name" v-model="form.name" required maxlength="160" /></label>
  <!-- 创建时先填写名称和类型，已有负责人默认值及补充资料可按需展开；编辑与立项仍完整展示。 -->
  <component :is="compact ? 'details' : 'div'">
  <summary v-if="compact">负责人及补充资料</summary>
  <div class="identity-fields">
    <label>所属部门<select name="departmentId" v-model="form.departmentId" required :disabled="initiation || !options.administrator"><option value="">请选择部门</option><option v-for="department in options.departments" :key="department.id" :value="department.id">{{ department.name }}</option></select></label>
    <label>项目负责人<el-select filterable aria-label="项目负责人" name="managerId" v-model="form.managerId" required :disabled="initiation || (!editing && !options.administrator)"><el-option v-for="employee in options.employees.filter(item => item.canManage)" :key="employee.id" :value="employee.id" :label="employee.displayName + ' · ' + (options.departments.find(d => d.id === employee.departmentId)?.name || '')" /></el-select><small v-if="editing">转交后，原负责人保留普通成员身份，管理职责撤销。</small></label>
    <label>委托或服务单位<input name="serviceUnit" v-model="form.serviceUnit" maxlength="200" /></label>
    <label>所属区域<RegionPicker name="region" v-model="form.region" /></label>
    <label>计划开始时间<input name="startDate" v-model="form.startDate" type="datetime-local" step="60" /></label>
    <label>计划结束时间<input name="endDate" v-model="form.endDate" type="datetime-local" step="60" :min="form.startDate || undefined" /></label>
    <label class="full-width">服务对象<input name="targetAudience" v-model="form.targetAudience" maxlength="500" /></label>
    <label class="full-width">项目目标<textarea name="objective" v-model="form.objective" maxlength="3000" rows="3" /></label>
  </div>
  </component>
</template>
