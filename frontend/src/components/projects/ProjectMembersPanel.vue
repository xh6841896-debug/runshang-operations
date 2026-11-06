<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { dateLocale } from "../../locales";
// 语言只作用于日期和操作提示，不改变业务状态值、记录正文或提交数据。

import AppIcon from "../AppIcon.vue";
import ActionMenu from "../ActionMenu.vue";
import { useAppearancePreferences } from "../../composables/useAppearancePreferences";
import "../../styles/project-module.css";
import PageState from "../PageState.vue";
import OwnerBadge from "./OwnerBadge.vue";
import { computed, ref, watch } from "vue";
import PaginationControl from '../PaginationControl.vue';
import { useDefaultPageSize } from '../../composables/useUserPreferences';
import type { ProjectDetail, ProjectMember } from "../../api/projects";
import ProjectMemberDialog from "./ProjectMemberDialog.vue";
/** 有效成员和历史退出记录分开显示；仅草稿及执行中允许维护，移出不删除历史关系。 */
const props = defineProps<{ project: ProjectDetail }>();
const appearance = useAppearancePreferences(), linear = computed(() => appearance.value === "linear");
// 成员摘要只统计当前有效关系，退出历史仍保留在原记录中，不改变员工与项目授权。
const activeMembers = computed(() => props.project.members.filter(member => member.leftAt === null));
const emit = defineEmits<{ changed: []; edit:[] }>();
const history = ref(false), dialog = ref(false), removing = ref(false), selected = ref<ProjectMember>();
const editable = computed(() => props.project.canManage && ["DRAFT", "ACTIVE"].includes(props.project.status));
const rows = computed(() => props.project.members.filter(member => history.value || member.leftAt === null));
// 成员权限仍来自完整项目关系，仅对当前展示切页；显示历史或成员数量变化时回到首页。
const page=ref(0),pageSize=useDefaultPageSize();
const pageRows=computed(()=>rows.value.slice(page.value*pageSize.value,(page.value+1)*pageSize.value));
function paginate(next:number,size:number){pageSize.value=size;page.value=next;}
watch([history,()=>rows.value.length],()=>page.value=0);
function open(member?: ProjectMember, remove = false) { selected.value = member; removing.value = remove; dialog.value = true; }
function saved() { dialog.value = false; emit("changed"); }
const date = (value: string) => new Date(value).toLocaleString(dateLocale());
</script>

<template>
  <section class="project-module" :class="{'members-directory': linear}">
    <header class="project-module-heading"><h2 class="project-module-title"><AppIcon name="users" :size="20" />{{ $t("项目成员") }}</h2><div class="identity-actions"><button v-if="editable" class="primary-action" @click="open()">{{ $t("批量添加成员") }}</button></div></header>
    <div v-if="linear" class="members-directory-toolbar"><p><strong>{{ activeMembers.length }}</strong>{{ $t(" 位有效成员") }}<span>{{ $t("协管人员 ") }}{{ activeMembers.filter(member => member.responsibility === 'MANAGER'&&member.employeeId!==project.managerId).length }}{{ $t(" 人") }}</span></p><label class="project-check"><input v-model="history" type="checkbox" />{{ $t("显示退出记录") }}</label></div>
    <label v-else class="project-check project-history-toggle"><input v-model="history" type="checkbox" />{{ $t("显示历史退出记录") }}</label>
    <PageState v-if="!rows.length" kind="empty" :title="$t('暂无项目成员')" :description="$t('添加参与项目的员工，再分配管理或执行职责。')"><button v-if="editable" class="secondary-action" @click="open()">{{ $t("添加项目成员") }}</button></PageState>
    <ul v-else-if="linear" class="member-records" :aria-label="$t('项目成员列表')">
      <li v-for="member in pageRows" :key="member.id" :class="{'member-left': member.leftAt}">
        <div class="member-person"><OwnerBadge :name="member.displayName" /><p>{{ member.departmentName }}<span v-if="member.employeeStatus === 'DISABLED'">{{ $t(" · 账号已停用") }}</span></p></div>
        <div class="member-duty"><strong>{{ member.employeeId === project.managerId && !member.leftAt ? $t("项目负责人") : member.responsibility === 'MANAGER' ? $t("协管人员") : $t("普通成员") }}</strong><small>{{ member.leftAt ? $t("已退出 · ") + date(member.leftAt) : $t("加入于 ") + date(member.joinedAt) }}</small></div>
        <ActionMenu v-if="editable && !member.leftAt && member.employeeId !== project.managerId" :label="member.displayName + $t('的更多操作')"><template #primary><button class="identity-link" :disabled="member.employeeStatus === 'DISABLED'" @click="open(member)">{{ $t("调整职责") }}</button></template><button class="identity-link" @click="open(member, true)">{{ $t("移出项目") }}</button></ActionMenu>
        <button v-else-if="editable&&!member.leftAt" class="identity-link" @click="emit('edit')">{{ $t("转交负责人") }}</button><span v-else class="member-record-note">{{ member.leftAt ? $t("历史记录") : '' }}</span>
      </li>
    </ul>
    <div v-else class="identity-table-scroll"><ArtNativeTable scope="components/projects/ProjectMembersPanel.vue:2384" class="identity-table"><thead><tr><th>{{ $t("员工 / 部门") }}</th><th>{{ $t("职责") }}</th><th>{{ $t("加入时间") }}</th><th>{{ $t("当前状态") }}</th><th v-if="editable">{{ $t("操作") }}</th></tr></thead><tbody><tr v-for="member in pageRows" :key="member.id"><td><OwnerBadge :name="member.displayName" /><small v-if="member.employeeId === project.managerId && !member.leftAt">{{ $t("项目负责人") }}</small><small>{{ member.departmentName }}{{ member.employeeStatus === 'DISABLED' ? $t(" · 账号已停用") : '' }}</small></td><td>{{ member.employeeId === project.managerId && !member.leftAt ? $t("项目负责人") : member.responsibility === 'MANAGER' ? $t("协管人员") : $t("普通成员") }}</td><td>{{ date(member.joinedAt) }}</td><td><span class="module-status" :data-state="member.leftAt ? 'DISABLED' : 'ACTIVE'">{{ member.leftAt ? $t("已退出") : $t("有效成员") }}</span><small v-if="member.leftAt">{{ date(member.leftAt) }}</small></td><td v-if="editable"><div v-if="!member.leftAt && member.employeeId !== project.managerId" class="identity-row-actions"><button class="identity-link" :disabled="member.employeeStatus === 'DISABLED'" @click="open(member)">{{ $t("调整职责") }}</button><button class="identity-link" @click="open(member, true)">{{ $t("移出项目") }}</button></div><span v-else-if="member.leftAt" class="identity-muted">{{ $t("历史记录") }}</span><button v-else class="identity-link" @click="emit('edit')">{{ $t("转交负责人") }}</button></td></tr></tbody></ArtNativeTable></div>
    <PaginationControl v-if="rows.length" :page="page" :page-size="pageSize" :total="rows.length" @change="paginate" />
    <ProjectMemberDialog v-if="dialog" :project="project" :member="selected" :removing="removing" @close="dialog = false" @saved="saved" />
  </section>
</template>

<style scoped>
/* 新外观以人员和职责两组信息组织成员；窄屏把操作移到同一条记录下方，避免姓名与长日期挤在横向表格里。 */
.members-directory-toolbar{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;padding:0 0 16px;border-bottom:1px solid var(--rs-border);color:var(--rs-text-secondary);font-size:var(--rs-font-size-body)}.members-directory-toolbar p{margin:0}.members-directory-toolbar strong{color:var(--rs-text);font-size:20px;font-variant-numeric:tabular-nums;margin-right:4px}.members-directory-toolbar p span{margin-left:20px}.member-records{list-style:none;padding:0;margin:0}.member-records>li{display:grid;grid-template-columns:minmax(140px,1fr) minmax(180px,1fr) auto;align-items:center;gap:20px;padding:20px 0;border-bottom:1px solid var(--rs-border)}.member-person p{margin:6px 0 0 33px;color:var(--rs-text-secondary);font-size:var(--rs-font-size-body);overflow-wrap:anywhere}.member-duty strong{font-size:var(--rs-font-size-body);font-weight:500}.member-duty small{display:block;margin-top:6px;color:var(--rs-text-secondary);font-size:var(--rs-font-size-body);font-variant-numeric:tabular-nums}.member-record-note{font-size:var(--rs-font-size-body);color:var(--rs-text-secondary)}.member-left .member-person,.member-left .member-duty{color:var(--rs-text-secondary)}.members-directory :deep(.owner-avatar){border-radius:6px;background:var(--rs-surface-subtle);color:var(--rs-text)}
@media(max-width:700px){.member-records>li{grid-template-columns:minmax(0,1fr);gap:12px}.member-person p{margin-left:33px}.member-duty{padding-left:33px}.member-records :deep(.record-actions){padding-left:33px}.member-record-note{padding-left:33px}.members-directory-toolbar p span{margin-left:12px}}
</style>
