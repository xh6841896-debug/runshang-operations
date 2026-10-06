<script setup lang="ts">
import { computed, ref } from "vue";
import type { ProjectDetail, ProjectMember } from "../../api/projects";
import ProjectMemberDialog from "./ProjectMemberDialog.vue";
/** 有效成员和历史退出记录分开显示；仅草稿及执行中允许维护，移出不删除历史关系。 */
const props = defineProps<{ project: ProjectDetail }>();
const emit = defineEmits<{ changed: [] }>();
const history = ref(false), dialog = ref(false), removing = ref(false), selected = ref<ProjectMember>();
const editable = computed(() => props.project.canManage && ["DRAFT", "ACTIVE"].includes(props.project.status));
const rows = computed(() => props.project.members.filter(member => history.value || member.leftAt === null));
function open(member?: ProjectMember, remove = false) { selected.value = member; removing.value = remove; dialog.value = true; }
function saved() { dialog.value = false; emit("changed"); }
const date = (value: string) => new Date(value).toLocaleString("zh-CN");
</script>

<template>
  <section>
    <div class="identity-toolbar"><div><h2>项目成员</h2></div><button v-if="editable" class="primary-action" @click="open()">添加内部成员</button></div>
    <label class="project-check project-history-toggle"><input v-model="history" type="checkbox" />显示历史退出记录</label>
    <div class="identity-table-scroll"><table class="identity-table"><thead><tr><th>员工 / 部门</th><th>职责</th><th>加入时间</th><th>当前状态</th><th v-if="editable">操作</th></tr></thead><tbody><tr v-for="member in rows" :key="member.id"><td><strong>{{ member.displayName }}{{ member.employeeId === project.managerId && !member.leftAt ? '（负责人）' : '' }}</strong><small>{{ member.departmentName }}{{ member.employeeStatus === 'DISABLED' ? ' · 账号已停用' : '' }}</small></td><td>{{ member.responsibility === 'MANAGER' ? '管理职责' : '普通成员' }}<small>{{ member.duties }}</small></td><td>{{ date(member.joinedAt) }}</td><td>{{ member.leftAt ? '已退出' : '有效成员' }}<small v-if="member.leftAt">{{ date(member.leftAt) }}</small></td><td v-if="editable"><div v-if="!member.leftAt && member.employeeId !== project.managerId" class="identity-row-actions"><button class="identity-link" :disabled="member.employeeStatus === 'DISABLED'" @click="open(member)">调整职责</button><button class="identity-link" @click="open(member, true)">移出项目</button></div><span v-else class="identity-muted">{{ member.leftAt ? '历史记录' : project.status === 'DRAFT' ? '通过编辑项目转交' : '项目负责人' }}</span></td></tr></tbody></table></div>
    <ProjectMemberDialog v-if="dialog" :project="project" :member="selected" :removing="removing" @close="dialog = false" @saved="saved" />
  </section>
</template>
