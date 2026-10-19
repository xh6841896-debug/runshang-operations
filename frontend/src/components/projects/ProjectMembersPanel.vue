<script setup lang="ts">
import AppIcon from "../AppIcon.vue";
import ActionMenu from "../ActionMenu.vue";
import { useAppearancePreferences } from "../../composables/useAppearancePreferences";
import "../../styles/project-module.css";
import PageState from "../PageState.vue";
import OwnerBadge from "./OwnerBadge.vue";
import { computed, ref } from "vue";
import type { ProjectDetail, ProjectMember } from "../../api/projects";
import ProjectMemberDialog from "./ProjectMemberDialog.vue";
/** 有效成员和历史退出记录分开显示；仅草稿及执行中允许维护，移出不删除历史关系。 */
const props = defineProps<{ project: ProjectDetail }>();
const appearance = useAppearancePreferences(), linear = computed(() => appearance.value === "linear");
// 成员摘要只统计当前有效关系，退出历史仍保留在原记录中，不改变员工与项目授权。
const activeMembers = computed(() => props.project.members.filter(member => member.leftAt === null));
const emit = defineEmits<{ changed: [] }>();
const history = ref(false), dialog = ref(false), removing = ref(false), selected = ref<ProjectMember>();
const editable = computed(() => props.project.canManage && ["DRAFT", "ACTIVE"].includes(props.project.status));
const rows = computed(() => props.project.members.filter(member => history.value || member.leftAt === null));
function open(member?: ProjectMember, remove = false) { selected.value = member; removing.value = remove; dialog.value = true; }
function saved() { dialog.value = false; emit("changed"); }
const date = (value: string) => new Date(value).toLocaleString("zh-CN");
</script>

<template>
  <section class="project-module" :class="{'members-directory': linear}">
    <header class="project-module-heading"><h2 class="project-module-title"><AppIcon name="users" :size="20" />项目成员</h2><div class="identity-actions"><button v-if="editable" class="primary-action" @click="open()">批量添加成员</button></div></header>
    <div v-if="linear" class="members-directory-toolbar"><p><strong>{{ activeMembers.length }}</strong> 位有效成员<span>管理职责 {{ activeMembers.filter(member => member.responsibility === 'MANAGER').length }} 人</span></p><label class="project-check"><input v-model="history" type="checkbox" />显示退出记录</label></div>
    <label v-else class="project-check project-history-toggle"><input v-model="history" type="checkbox" />显示历史退出记录</label>
    <PageState v-if="!rows.length" kind="empty" title="暂无项目成员" description="添加参与项目的员工，再分配管理或执行职责。"><button v-if="editable" class="secondary-action" @click="open()">添加项目成员</button></PageState>
    <ul v-else-if="linear" class="member-records" aria-label="项目成员列表">
      <li v-for="member in rows" :key="member.id" :class="{'member-left': member.leftAt}">
        <div class="member-person"><OwnerBadge :name="member.displayName" /><p>{{ member.departmentName }}<span v-if="member.employeeStatus === 'DISABLED'"> · 账号已停用</span></p></div>
        <div class="member-duty"><strong>{{ member.employeeId === project.managerId && !member.leftAt ? '项目负责人' : member.responsibility === 'MANAGER' ? '管理职责' : '普通成员' }}</strong><small>{{ member.leftAt ? '已退出 · ' + date(member.leftAt) : '加入于 ' + date(member.joinedAt) }}</small></div>
        <ActionMenu v-if="editable && !member.leftAt && member.employeeId !== project.managerId" :label="member.displayName + '的更多操作'"><template #primary><button class="identity-link" :disabled="member.employeeStatus === 'DISABLED'" @click="open(member)">调整职责</button></template><button class="identity-link" @click="open(member, true)">移出项目</button></ActionMenu>
        <span v-else class="member-record-note">{{ member.leftAt ? '历史记录' : editable && project.status === 'DRAFT' ? '通过编辑项目转交' : '' }}</span>
      </li>
    </ul>
    <div v-else class="identity-table-scroll"><table class="identity-table"><thead><tr><th>员工 / 部门</th><th>职责</th><th>加入时间</th><th>当前状态</th><th v-if="editable">操作</th></tr></thead><tbody><tr v-for="member in rows" :key="member.id"><td><OwnerBadge :name="member.displayName" /><small v-if="member.employeeId === project.managerId && !member.leftAt">项目负责人</small><small>{{ member.departmentName }}{{ member.employeeStatus === 'DISABLED' ? ' · 账号已停用' : '' }}</small></td><td>{{ member.responsibility === 'MANAGER' ? '管理职责' : '普通成员' }}</td><td>{{ date(member.joinedAt) }}</td><td><span class="module-status" :data-state="member.leftAt ? 'DISABLED' : 'ACTIVE'">{{ member.leftAt ? '已退出' : '有效成员' }}</span><small v-if="member.leftAt">{{ date(member.leftAt) }}</small></td><td v-if="editable"><div v-if="!member.leftAt && member.employeeId !== project.managerId" class="identity-row-actions"><button class="identity-link" :disabled="member.employeeStatus === 'DISABLED'" @click="open(member)">调整职责</button><button class="identity-link" @click="open(member, true)">移出项目</button></div><span v-else class="identity-muted">{{ member.leftAt ? '历史记录' : project.status === 'DRAFT' ? '通过编辑项目转交' : '项目负责人' }}</span></td></tr></tbody></table></div>
    <ProjectMemberDialog v-if="dialog" :project="project" :member="selected" :removing="removing" @close="dialog = false" @saved="saved" />
  </section>
</template>

<style scoped>
/* 新外观以人员和职责两组信息组织成员；窄屏把操作移到同一条记录下方，避免姓名与长日期挤在横向表格里。 */
.members-directory-toolbar{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;padding:0 0 16px;border-bottom:1px solid var(--rs-border);color:var(--rs-text-secondary);font-size:12px}.members-directory-toolbar p{margin:0}.members-directory-toolbar strong{color:var(--rs-text);font-size:20px;font-variant-numeric:tabular-nums;margin-right:4px}.members-directory-toolbar p span{margin-left:20px}.member-records{list-style:none;padding:0;margin:0}.member-records>li{display:grid;grid-template-columns:minmax(140px,1fr) minmax(180px,1fr) auto;align-items:center;gap:20px;padding:20px 0;border-bottom:1px solid var(--rs-border)}.member-person p{margin:6px 0 0 33px;color:var(--rs-text-secondary);font-size:12px;overflow-wrap:anywhere}.member-duty strong{font-size:13px;font-weight:500}.member-duty small{display:block;margin-top:6px;color:var(--rs-text-secondary);font-size:12px;font-variant-numeric:tabular-nums}.member-record-note{font-size:12px;color:var(--rs-text-secondary)}.member-left .member-person,.member-left .member-duty{color:var(--rs-text-secondary)}.members-directory :deep(.owner-avatar){border-radius:6px;background:var(--rs-surface-subtle);color:var(--rs-text)}
@media(max-width:700px){.member-records>li{grid-template-columns:minmax(0,1fr);gap:12px}.member-person p{margin-left:33px}.member-duty{padding-left:33px}.member-records :deep(.record-actions){padding-left:33px}.member-record-note{padding-left:33px}.members-directory-toolbar p span{margin-left:12px}}
</style>
