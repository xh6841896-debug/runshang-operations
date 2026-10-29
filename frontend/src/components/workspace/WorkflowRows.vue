<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
/** 工作台和中心列表共享直达操作；进度与私有文件沿用原组件及服务端权限复核。 */
import { useWorkflowDialogs } from "../../composables/useWorkflowDialogs";
import { RouterLink, useRoute } from "vue-router";
import type { WorkflowKind, WorkflowRecord } from "../../api/workflow";
import { workflowDate, workflowLocation } from "../../api/workflow";
import WorkProgressDialog from "../projects/WorkProgressDialog.vue";
import MaterialFilesDialog from "../projects/MaterialFilesDialog.vue";
const props = defineProps<{ kind: WorkflowKind; items: WorkflowRecord[] }>();
const route = useRoute();
function location(row: WorkflowRecord, tab = "agenda") { return workflowLocation(props.kind, row, tab, route.path === `/${props.kind}` ? route.fullPath : undefined); }
const emit = defineEmits<{ updated: [] }>();
const { editing, files, opening, openError, openRecord } = useWorkflowDialogs();
const labels: Record<string, string> = { PLANNED: "待开展", COMPLETED: "已完成", CANCELLED: "已取消", NOT_STARTED: "未开始", IN_PROGRESS: "进行中", BLOCKED: "受阻", MISSING: "待补材料", UPLOADED: "已上传", PENDING: "待确认", EXEMPT: "已豁免" };
function saved() { editing.value = undefined; emit("updated"); }
function closeFiles() { files.value = undefined; emit("updated"); }
</script>

<template>
  <p v-if="openError" class="identity-error" role="alert">{{ $t(openError) }}</p>
  <ul class="workflow-rows" :aria-busy="opening">
    <li v-for="row in items" :key="row.id" class="workflow-row">
      <div class="workflow-row-copy">
        <RouterLink class="workflow-row-title" :to="location(row)">{{ row.name }}</RouterLink>
        <div class="workflow-row-meta">
          <span>{{ row.projectName }}</span>
          <span v-if="props.kind === 'activities'">{{ $t(workflowDate(row.startsAt)) }}{{ row.region ? ` · ${row.region}` : '' }}</span>
          <span v-else>{{ row.ownerName || $t("未分配负责人") }} · {{ $t(workflowDate(row.dueDate)) }}</span>
          <span v-if="row.activityName">{{ row.activityName }}</span>
        </div>
      </div>
      <span class="workflow-status" :class="{ 'workflow-status-attention': row.status === 'BLOCKED' || row.status === 'MISSING' }">{{ $t($t(labels[row.status]) || row.status) }}</span>
      <div class="workflow-row-actions">
        <template v-if="props.kind === 'activities'">
          <RouterLink class="identity-link" :to="location(row)">{{ $t("议程") }}</RouterLink>
          <RouterLink v-if="row.enabledModules?.includes('roster')" class="identity-link" :to="location(row, 'roster')">{{ $t("报名名单") }}</RouterLink>
          <RouterLink v-if="row.enabledModules?.includes('attendance')" class="identity-link" :to="location(row, 'attendance')">{{ $t("签到") }}</RouterLink>
        </template>
        <button v-else-if="props.kind === 'tasks' && row.canExecute && !['COMPLETED', 'CANCELLED'].includes(row.status)" type="button" class="secondary-action" @click="openRecord(row, 'tasks')">{{ $t("更新进度") }}</button>
        <button v-else-if="props.kind === 'materials'" type="button" class="secondary-action" @click="openRecord(row, 'materials')">{{ row.canUpload ? $t("补充材料") : $t("查看文件") }}</button>
        <RouterLink v-else class="identity-link" :to="location(row)">{{ $t("查看详情") }}</RouterLink>
      </div>
    </li>
  </ul>
  <WorkProgressDialog v-if="editing" :project-id="editing.projectId" :work="editing" :can-manage="editing.canManage" @close="editing = undefined" @saved="saved" />
  <MaterialFilesDialog v-if="files" :project-id="files.projectId" :item="files" :can-edit="files.canManage && ['DRAFT', 'ACTIVE'].includes(files.projectStatus)" @close="closeFiles" />
</template>
