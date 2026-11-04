<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
// 列表新打开时采用当前员工默认条数，分页查询仍由原接口校验权限。
import { useDefaultPageSize } from "../composables/useUserPreferences";
import WorkspacePageHeader from "../components/workspace/WorkspacePageHeader.vue";
import { useAppearancePreferences } from "../composables/useAppearancePreferences";
import PaginationControl from "../components/PaginationControl.vue";
import { computed, onMounted, ref, watch } from "vue";
import { useTransientMessage } from "../composables/useTransientMessage";
import { useRouter } from "vue-router";
import { ApiError } from "../api/http";
import { identityApi, type Department, type EditorKind, type Employee, type IdentityOverview, type IdentityRecord } from "../api/identity";
import AppIcon from "../components/AppIcon.vue";
import PageState from "../components/PageState.vue";
import OwnerBadge from "../components/projects/OwnerBadge.vue";
import IdentityEditor from "../components/identity/IdentityEditor.vue";
import EmployeeActionDialog from "../components/identity/EmployeeActionDialog.vue";
import EmployeeBatchDialog from "../components/identity/EmployeeBatchDialog.vue";
import IdentityAuditPanel from "../components/identity/IdentityAuditPanel.vue";
import { useAuthStore } from "../stores/auth";
import "../styles/identity.css";

/** 组织工作区按部门、员工和角色展示资料；两套外观共用账号操作菜单，不改变服务端授权边界。 */
// 独立菜单只展示对应业务面板，旧组织入口由路由兼容跳转。
const props=defineProps<{section?:'employees'|'departments'|'roles'|'audit'}>();
const pageTitle=computed(()=>({employees:'用户管理',departments:'部门管理',roles:'角色管理',audit:'操作日志'})[props.section||'employees']);
const router = useRouter(), auth = useAuthStore();
const appearance = useAppearancePreferences(), linear = computed(() => appearance.value === "linear");
const data = ref<IdentityOverview>({ departments: [], employees: [], roles: [], permissions: [] });
const loading = ref(true), error = ref(""), forbidden = ref(false), notice = useTransientMessage();
const tab = ref<Exclude<EditorKind,"positions"> | "audit">(props.section||"employees"), search = ref(""), departmentFilter = ref(""), statusFilter = ref(""), page = ref(1);
// 员工已由组织接口按权限提供，显示分页只切片当前筛选结果。
const pageSize = useDefaultPageSize();
function paginate(next: number, size: number) { page.value = next + 1; pageSize.value = size; }
const employeeView = ref<"table" | "cards">("table"), selectedRoleId = ref("");
const editor = ref<{ kind: EditorKind; record?: IdentityRecord }>();
const action = ref<{ employee: Employee; action: "password" | "sessions/revoke" | "mfa/reset" }>();
const batch = ref(false);
const tabs = [{ key: "employees", label: "员工账号" }, { key: "departments", label: "部门架构" }, { key: "roles", label: "角色权限" }, { key: "audit", label: "操作记录" }] as const;
const departmentName = (id: string | null) => data.value.departments.find(row => row.id === id)?.name || "—";
const employeeName = (id: string | null) => data.value.employees.find(row => row.id === id)?.displayName || "未指定";
const roleNames = (ids: string[]) => data.value.roles.filter(row => ids.includes(row.id)).map(row => row.name).join("、") || "未分配角色";
// 部门树人数与员工筛选均含下级部门；明细中的直属人数仍按员工实际归属统计。
function descendants(id: string) {
  const ids = new Set([id]);
  function append(parent: string) {
    for (const department of data.value.departments.filter(row => row.parentId === parent && !ids.has(row.id))) {
      ids.add(department.id); append(department.id);
    }
  }
  append(id); return ids;
}
const departmentCount = (id: string) => { const ids = descendants(id); return data.value.employees.filter(row => ids.has(row.departmentId)).length; };
const filteredEmployees = computed(() => {
  const ids = departmentFilter.value ? descendants(departmentFilter.value) : null;
  const keyword = search.value.trim().toLowerCase();
  return data.value.employees.filter(row => (!ids || ids.has(row.departmentId))
    && (!statusFilter.value || row.status === statusFilter.value)
    && (row.username + " " + row.displayName).toLowerCase().includes(keyword));
});
watch(filteredEmployees, rows => { page.value = Math.min(page.value, Math.max(1, Math.ceil(rows.length / pageSize.value))); });
const employeeRows = computed(() => filteredEmployees.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value));
const departmentRows = computed(() => {
  const ordered: { department: Department; depth: number }[] = [];
  function append(parent: string | null, depth: number) {
    for (const department of data.value.departments.filter(row => row.parentId === parent).sort((a, b) => a.sortOrder - b.sortOrder)) {
      ordered.push({ department, depth }); append(department.id, depth + 1);
    }
  }
  append(null, 0); return ordered;
});
const selectedRole = computed(() => data.value.roles.find(row => row.id === selectedRoleId.value) ?? data.value.roles.find(row => !row.systemRole) ?? data.value.roles[0]);
const permissionGroups = computed(() => {
  const groups = [
    { name: "工作空间", icon: "home", items: data.value.permissions.filter(row => row.code.startsWith("workspace:")) },
    { name: "项目协作", icon: "folder", items: data.value.permissions.filter(row => row.code.startsWith("project:")) },
    { name: "共享资源", icon: "layers", items: data.value.permissions.filter(row => row.code.startsWith("resource:")) },
    { name: "组织信息", icon: "users", items: data.value.permissions.filter(row => row.code.startsWith("identity:") && row.code !== "identity:manage") },
    { name: "组织治理", icon: "shield", items: data.value.permissions.filter(row => row.code === "identity:manage" || /^(audit|template):/.test(row.code)) },
    { name: "其他权限", icon: "settings", items: data.value.permissions.filter(row => !/^(workspace|project|resource|identity|audit|template):/.test(row.code)) },
  ];
  return groups.filter(group => group.items.length);
});
async function load() {
  loading.value = true; error.value = ""; forbidden.value = false;
  try { data.value = await identityApi.overview(); }
  catch (cause) {
    if (cause instanceof ApiError && cause.status === 401) { auth.clearSession(); await router.replace({ name: "login", query: { reason: "expired" } }); return; }
    forbidden.value = cause instanceof ApiError && cause.status === 403;
    error.value = cause instanceof ApiError ? cause.message : "暂时无法连接身份服务，请检查网络后重试。";
  } finally { loading.value = false; }
}
async function saved() { editor.value = undefined; action.value = undefined; batch.value = false; notice.value = "已保存。"; await load(); }
function clearFilters() { search.value = ""; departmentFilter.value = ""; statusFilter.value = ""; page.value = 1; }
function selectTab(value: typeof tab.value) { tab.value = value; clearFilters(); notice.value = ""; }
onMounted(load);
</script>

<template>
  <div class="page-wrap identity-page" :class="{'management-document':linear}">
    <WorkspacePageHeader v-if="linear" :title="$t(pageTitle)" :subtitle="$t('管理组织中的人员、部门与访问范围。')"><template #actions><button class="secondary-action" :disabled="loading" @click="load"><AppIcon name="refresh" :size="16" />{{ $t("刷新") }}</button><button v-if="!loading && !error && tab !== 'audit'" class="primary-action" @click="editor = { kind: tab === 'employees' ? 'employees' : tab === 'departments' ? 'departments' : 'roles' }"><AppIcon name="plus" :size="16" />{{ tab === 'employees' ? $t("新建员工") : tab === 'departments' ? $t("新建部门") : $t("新建角色") }}</button></template></WorkspacePageHeader>
    <div v-else class="page-heading"><h1>{{ $t(pageTitle) }}</h1><button class="secondary-action" :disabled="loading" @click="load"><AppIcon name="refresh" :size="16" />{{ $t("刷新") }}</button></div>

    <PageState v-if="loading" kind="loading" :title="$t('正在读取组织信息')" />
    <PageState v-else-if="error" :kind="forbidden ? 'forbidden' : 'error'" :title="forbidden ? $t('无身份管理权限') : $t('加载失败')" :description="$t(error)"><button v-if="!forbidden" class="secondary-action" @click="load">{{ $t("重新加载") }}</button></PageState>
    <section v-else class="identity-panel">
      <nav v-if="!section" class="identity-tabs" :aria-label="$t('身份管理分类')"><button v-for="item in tabs" :key="item.key" :aria-current="tab === item.key ? 'page' : undefined" :class="{ selected: tab === item.key }" @click="selectTab(item.key)">{{ $t(item.label) }}<span v-if="item.key !== 'audit'">{{ data[item.key].length }}</span></button></nav>
      <Transition name="workspace-tab" mode="out-in"><div :key="tab" class="org-tab-content"><div v-if="tab === 'employees' || tab === 'departments'" class="org-layout">
        <aside class="org-department-aside">
          <div class="org-aside-heading"><h2>{{ tab === 'employees' ? $t("部门筛选") : $t("层级关系") }}</h2><small>{{ tab === 'employees' ? $t("含下级部门") : data.departments.length + $t(" 个部门") }}</small></div>
          <nav class="org-dept-tree" :aria-label="$t('部门层级')">
            <button v-if="tab === 'employees'" class="org-tree-item" :class="{ selected: !departmentFilter }" :aria-current="!departmentFilter ? 'true' : undefined" @click="departmentFilter = ''; page = 1"><AppIcon name="users" :size="17" /><span>{{ $t("全部员工") }}</span><small>{{ data.employees.length }}</small></button>
            <component :is="tab === 'employees' ? 'button' : 'div'" v-for="{ department, depth } in departmentRows" :key="department.id"
              class="org-tree-item" :class="{ selected: tab === 'employees' && departmentFilter === department.id }"
              :style="{ '--depth': Math.min(depth, 3) }" :aria-current="tab === 'employees' && departmentFilter === department.id ? 'true' : undefined"
              @click="tab === 'employees' && (departmentFilter = department.id, page = 1)">
              <AppIcon :name="depth ? 'folder' : 'building'" :size="17" /><span>{{ department.name }}</span><small>{{ departmentCount(department.id) }}</small>
            </component>
          </nav>
        </aside>
        <section v-if="tab === 'employees'" class="org-roster">
          <div class="identity-toolbar">
            <div class="identity-filters">
              <label class="org-search">{{ $t("查找员工") }}<span class="art-input-group"><AppIcon name="search" :size="17" /><input v-model="search" type="search" :placeholder="$t('姓名或账号')" @input="page = 1" /></span></label>
              <label>{{ $t("所属部门") }}<ArtSelect v-model="departmentFilter" @change="page = 1"><option value="">{{ $t("全部部门") }}</option><option v-for="{ department, depth } in departmentRows" :key="department.id" :value="department.id">{{ '　'.repeat(depth) + department.name }}</option></ArtSelect></label>
              <label>{{ $t("账号状态") }}<ArtSelect v-model="statusFilter" @change="page = 1"><option value="">{{ $t("全部状态") }}</option><option value="ACTIVE">{{ $t("启用") }}</option><option value="DISABLED">{{ $t("停用") }}</option></ArtSelect></label>
              <button class="identity-link" @click="clearFilters">{{ $t("清除") }}</button>
            </div>
            <div class="identity-actions"><button class="secondary-action" @click="batch = true">{{ $t("批量创建") }}</button><button v-if="!linear" class="primary-action" @click="editor = { kind: 'employees' }"><AppIcon name="plus" :size="17" />{{ $t("新建员工") }}</button></div>
          </div>
          <div class="org-list-heading"><span>{{ $t("共 ") }}<strong>{{ filteredEmployees.length }}</strong>{{ $t(" 位员工") }}</span><div class="org-view-group" role="group" :aria-label="$t('名单显示方式')"><button :aria-label="$t('表格视图')" :aria-pressed="employeeView === 'table'" @click="employeeView = 'table'"><AppIcon name="list" :size="18" /></button><button :aria-label="$t('卡片视图')" :aria-pressed="employeeView === 'cards'" @click="employeeView = 'cards'"><AppIcon name="grid" :size="18" /></button></div></div>
          <PageState v-if="!filteredEmployees.length" kind="empty" :title="$t('暂无符合条件的员工')" compact />
          <div v-else-if="employeeView === 'table'" class="identity-table-scroll" tabindex="0" role="region" :aria-label="$t('员工账号列表，可横向滚动')">
            <ArtNativeTable scope="views/IdentityView.vue:5336" class="identity-table org-employee-table"><thead><tr><th scope="col">{{ $t("员工 / 账号") }}</th><th scope="col">{{ $t("所属部门") }}</th><th scope="col">{{ $t("角色") }}</th><th scope="col">{{ $t("岗位") }}</th><th scope="col">{{ $t("状态") }}</th><th scope="col">{{ $t("操作") }}</th></tr></thead>
              <tbody><tr v-for="employee in employeeRows" :key="employee.id" class="employee-row">
                <td><div class="org-person"><span class="team-avatar" aria-hidden="true">{{ Array.from(employee.displayName.trim())[0] || $t("员") }}</span><div><strong>{{ employee.displayName }}</strong><small>{{ employee.username }}</small><small v-if="employee.passwordChangeRequired" class="org-password-pending">{{ $t("待修改临时密码") }}</small></div></div></td>
                <td>{{ departmentName(employee.departmentId) }}</td><td><span class="org-role-name">{{ roleNames(employee.roleIds) }}</span></td><td>{{ (data.positions||[]).filter(position=>employee.positionIds?.includes(position.id)).map(position=>position.name).join("、")||"—" }}</td>
                <td><span class="identity-status" :class="{ disabled: employee.status === 'DISABLED' }"><i />{{ employee.status === 'ACTIVE' ? $t("启用") : $t("停用") }}</span></td>
                <td><div class="identity-row-actions"><button class="identity-link" @click="editor = { kind: 'employees', record: employee }">{{ $t("编辑资料") }}</button><el-popover placement="bottom-end" trigger="click" :width="172"><template #reference><button class="secondary-action employee-more" :aria-label="employee.displayName + $t('的账号操作')"><AppIcon name="more" :size="16" /></button></template><div class="employee-action-menu"><button v-if="employee.id !== auth.user?.id" class="identity-link" @click="action = { employee, action: 'password' }">{{ $t("重置密码") }}</button><button class="identity-link" @click="action = { employee, action: 'sessions/revoke' }">{{ $t("撤销登录会话") }}</button></div></el-popover></div></td>
              </tr></tbody>
            </ArtNativeTable>
          </div>
          <div v-else class="team-grid"><article v-for="employee in employeeRows" :key="employee.id" class="team-card employee-row">
            <header><span class="team-avatar" aria-hidden="true">{{ Array.from(employee.displayName.trim())[0] || $t("员") }}</span><div><h3>{{ employee.displayName }}</h3><small>{{ employee.username }}</small></div><span class="identity-status" :class="{ disabled: employee.status === 'DISABLED' }"><i />{{ employee.status === 'ACTIVE' ? $t("启用") : $t("停用") }}</span></header>
            <dl class="org-card-meta"><div><dt>{{ $t("所属部门") }}</dt><dd>{{ departmentName(employee.departmentId) }}</dd></div><div><dt>{{ $t("分配角色") }}</dt><dd>{{ roleNames(employee.roleIds) }}</dd></div></dl><small v-if="employee.passwordChangeRequired" class="org-password-pending">{{ $t("待修改临时密码") }}</small>
            <footer><button class="identity-link" @click="editor = { kind: 'employees', record: employee }">{{ $t("编辑资料") }}</button><el-popover placement="bottom-end" trigger="click" :width="172"><template #reference><button class="secondary-action employee-more" :aria-label="employee.displayName + $t('的账号操作')"><AppIcon name="more" :size="16" /></button></template><div class="employee-action-menu"><button v-if="employee.id !== auth.user?.id" class="identity-link" @click="action = { employee, action: 'password' }">{{ $t("重置密码") }}</button><button class="identity-link" @click="action = { employee, action: 'sessions/revoke' }">{{ $t("撤销登录会话") }}</button></div></el-popover></footer>
          </article></div>
          <PaginationControl v-if="filteredEmployees.length" :page="page-1" :page-size="pageSize" :total="filteredEmployees.length" :busy="loading" @change="paginate" />
        </section>
        <section v-else class="org-roster">
          <div class="org-section-heading"><h2>{{ $t("部门明细") }}</h2><button v-if="!linear" class="primary-action" @click="editor = { kind: 'departments' }"><AppIcon name="plus" :size="17" />{{ $t("新建部门") }}</button></div>
          <PageState v-if="!departmentRows.length" kind="empty" :title="$t('尚未建立部门')" compact />
          <div v-else class="identity-table-scroll" tabindex="0" role="region" :aria-label="$t('部门层级，可横向滚动')"><ArtNativeTable scope="views/IdentityView.vue:9426" class="identity-table"><thead><tr><th scope="col">{{ $t("部门名称") }}</th><th scope="col">{{ $t("编码") }}</th><th scope="col">{{ $t("负责人") }}</th><th scope="col">{{ $t("直属员工") }}</th><th scope="col">{{ $t("状态") }}</th><th scope="col">{{ $t("操作") }}</th></tr></thead><tbody>
            <tr v-for="{ department, depth } in departmentRows" :key="department.id"><td><div class="org-dept-name" :style="{ '--depth': Math.min(depth, 3) }"><AppIcon :name="depth ? 'folder' : 'building'" :size="17" /><div><strong>{{ department.name }}</strong><small>{{ department.parentId ? $t("上级：") + departmentName(department.parentId) : $t("顶级组织") }}</small></div></div></td><td><span class="org-code">{{ department.code }}</span></td><td><OwnerBadge :name="department.managerEmployeeId ? employeeName(department.managerEmployeeId) : undefined" /></td><td>{{ data.employees.filter(row => row.departmentId === department.id).length }}{{ $t(" 人") }}</td><td><span class="identity-status" :class="{ disabled: department.status === 'DISABLED' }"><i />{{ department.status === 'ACTIVE' ? $t("启用") : $t("停用") }}</span></td><td><button class="identity-link" :aria-label="$t('编辑') + department.name" @click="editor = { kind: 'departments', record: department }">{{ $t("编辑") }}</button></td></tr>
          </tbody></ArtNativeTable></div>
        </section>
      </div>
      <div v-else-if="tab === 'roles'" class="org-role-layout">
        <aside class="org-role-aside"><div class="org-aside-heading"><h2>{{ $t("角色列表") }}</h2><button v-if="!linear" class="identity-link" :aria-label="$t('新建角色')" @click="editor = { kind: 'roles' }"><AppIcon name="plus" :size="16" />{{ $t("新建") }}</button></div>
          <template v-for="system in [true, false]" :key="String(system)"><h3 class="org-role-label">{{ system ? $t("系统预设") : $t("自定义角色") }}</h3><div class="org-role-list">
            <button v-for="role in data.roles.filter(row => row.systemRole === system)" :key="role.id" class="org-role-select" :class="{ selected: selectedRole?.id === role.id }" :aria-current="selectedRole?.id === role.id ? 'true' : undefined" @click="selectedRoleId = role.id">
              <span class="org-role-icon"><AppIcon :name="system ? 'shield' : 'user'" :size="18" /></span><span><strong>{{ role.name }}</strong><small>{{ data.employees.filter(row => row.roleIds.includes(role.id)).length }}{{ $t(" 位员工 · ") }}{{ role.status === 'ACTIVE' ? $t("启用") : $t("停用") }}</small></span><AppIcon name="chevron" :size="14" />
            </button>
          </div></template>
        </aside>
        <!-- 权限明细只读呈现服务端返回值；系统角色不提供编辑入口，授权仍由原有确认表单与后端校验完成。 -->
        <section v-if="selectedRole" class="org-role-detail">
          <div class="org-role-title"><div><div class="org-inline-tags"><span class="org-role-type">{{ selectedRole.systemRole ? $t("系统预设") : $t("自定义角色") }}</span><span class="identity-status" :class="{ disabled: selectedRole.status === 'DISABLED' }"><i />{{ selectedRole.status === 'ACTIVE' ? $t("启用") : $t("停用") }}</span><span v-if="selectedRole.importantRole" class="org-important">{{ $t("重要角色") }}</span></div><h2>{{ selectedRole.name }}</h2><p v-if="selectedRole.description">{{ selectedRole.description }}</p><span class="org-code">{{ selectedRole.code }}</span></div>
            <!-- 预设角色与自定义角色共用权限编辑；稳定编码和最后管理员检查由服务端执行。 -->
            <button class="secondary-action" :aria-label="$t('编辑') + selectedRole.name" @click="editor = { kind: 'roles', record: selectedRole }">{{ $t("编辑角色") }}</button>
          </div>
          <div class="org-permission-heading"><h3>{{ $t("菜单与操作权限") }}</h3><span>{{ selectedRole.permissionIds.length }}{{ $t(" 项已授予") }}</span></div>
          <div class="org-permission-grid"><section v-for="group in permissionGroups" :key="group.name" class="org-permission-group"><h4><AppIcon :name="group.icon" :size="17" />{{ group.name }}</h4>
            <div v-for="permission in group.items" :key="permission.id" class="org-permission-row" :class="{ granted: selectedRole.permissionIds.includes(permission.id) }"><span class="org-permission-mark"><AppIcon v-if="selectedRole.permissionIds.includes(permission.id)" name="check" :size="13" /><span v-else aria-hidden="true">—</span></span><span>{{ $t(permission.description) }}<small>{{ permission.code }}</small></span><small>{{ selectedRole.permissionIds.includes(permission.id) ? $t("已授予") : $t("未授予") }}</small></div>
          </section></div>
        </section>
        <PageState v-else kind="empty" :title="$t('尚未建立角色')" compact />
      </div>
      <div v-else class="identity-panel-body"><IdentityAuditPanel /></div></div></Transition>
    </section>
    <IdentityEditor v-if="editor" :kind="editor.kind" :record="editor.record" :data="data" @close="editor = undefined" @saved="saved" />
    <EmployeeActionDialog v-if="action" :employee="action.employee" :action="action.action" @close="action = undefined" @saved="saved" />
    <EmployeeBatchDialog v-if="batch" :data="data" @close="batch = false" @saved="saved" />
  </div>
</template>

<style scoped>
/* 业务表面随主题变化，媒体和业务自定义颜色保持原有语义。 */
/* 组织页面复用设计稿的部门树与名单分区；窄屏改为上下排列，表格仅保留局部横向滚动。操作按钮沿用全局的文字宽度换行，避免挤成竖排。 */
.identity-page .page-heading button,.identity-actions button,.org-section-heading button{display:inline-flex;gap:8px;align-items:center}
.org-layout{display:grid;grid-template-columns:210px minmax(0,1fr);min-width:0;min-height:460px}.org-department-aside,.org-role-aside{min-width:0;padding:24px 16px;background:var(--rs-surface-subtle);border-right:1px solid var(--rs-border)}
.org-aside-heading{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0 8px;margin-bottom:16px}.org-aside-heading h2{font-size:14px;margin:0}.org-aside-heading small{font-size:var(--rs-font-size-body);color:var(--rs-text-secondary)}
.org-dept-tree{display:grid;gap:4px}.org-tree-item{display:flex;align-items:center;gap:9px;width:100%;min-width:0;min-height:44px;text-align:left;border:0;border-radius:8px;background:transparent;color:var(--rs-text);padding:10px 8px 10px calc(8px + var(--depth,0)*14px);font-size:var(--rs-font-size-body)}
.org-tree-item>svg{flex-shrink:0;color:var(--rs-text-secondary)}.org-tree-item>span{min-width:0;overflow-wrap:anywhere}.org-tree-item>small{margin-left:auto;color:var(--rs-text-secondary);font-size:var(--rs-font-size-body)}
button.org-tree-item:hover,.org-role-select:hover{background:var(--rs-primary-soft)}.org-tree-item.selected{background:var(--rs-primary-soft);color:var(--rs-primary);font-weight:600}.org-tree-item.selected>svg{color:var(--rs-primary)}
.org-roster{min-width:0;padding:24px}.identity-toolbar{gap:16px;margin-bottom:20px}.identity-filters{gap:12px;flex:1}.identity-filters label{flex:1;min-width:110px}.identity-filters .org-search{min-width:180px;flex:2}.org-search>span{position:relative}.org-search svg{position:absolute;left:12px;top:14px;color:var(--rs-text-secondary)}.org-search input{padding-left:36px}.identity-actions{margin-left:auto}.org-list-heading{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:16px;color:var(--rs-text-secondary);font-size:var(--rs-font-size-body)}.org-list-heading strong{color:var(--rs-text);font-weight:600}
.org-view-group{display:flex;padding:3px;border:1px solid var(--rs-border);border-radius:8px;background:var(--rs-surface-subtle);gap:2px}.org-view-group button{display:grid;place-items:center;width:36px;height:34px;border:0;border-radius:5px;background:transparent;color:var(--rs-text-secondary)}.org-view-group button[aria-pressed='true']{background:var(--rs-surface);color:var(--rs-primary);box-shadow:0 1px 4px #203f7714}.org-view-group button:hover{color:var(--rs-primary)}
.identity-table-scroll{border-color:var(--rs-border);border-radius:10px}.identity-table{min-width:760px}.org-employee-table{min-width:800px}.org-person{display:flex;align-items:center;gap:12px;min-width:160px}.org-person strong{display:block}.org-person small{font-size:var(--rs-font-size-body)}.team-avatar{display:grid;place-items:center;width:38px;height:38px;flex-shrink:0;border-radius:10px;background:var(--rs-primary-soft);color:var(--rs-primary);font-weight:600}
.identity-status{align-items:center;gap:6px;border-radius:5px;white-space:nowrap;font-size:var(--rs-font-size-body);padding:3px 8px}.identity-status i{width:5px;height:5px;border-radius:50%;background:currentColor}
.org-role-name{display:block;max-width:180px;line-height:1.7;overflow-wrap:anywhere}.identity-row-actions{min-width:210px;gap:4px}.identity-row-actions .identity-link{padding:4px 6px;font-size:var(--rs-font-size-body)}.org-password-pending{color:var(--rs-warning)!important;font-size:var(--rs-font-size-body)!important}
.team-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.team-card{display:flex;flex-direction:column;border:1px solid var(--rs-border);border-radius:10px;padding:18px;min-width:0}.team-card header{display:flex;align-items:center;gap:12px}.team-card h3{margin:0 0 4px;font-size:15px;overflow-wrap:anywhere}.team-card small{color:var(--rs-text-secondary)}.team-card header>.identity-status{margin-left:auto}.team-card footer{border-top:1px solid var(--rs-border);padding-top:10px;margin-top:auto;display:flex;flex-wrap:wrap;gap:4px}.team-card:hover{border-color:#b6c9eb;box-shadow:0 8px 24px #203f7710}.org-card-meta{display:grid;gap:12px;margin:20px 0;font-size:var(--rs-font-size-body)}.org-card-meta>div{display:grid;grid-template-columns:60px minmax(0,1fr);gap:8px}.org-card-meta dt{color:var(--rs-text-secondary)}.org-card-meta dd{margin:0;overflow-wrap:anywhere}
.org-section-heading{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:20px}.org-section-heading h2{font-size:16px;margin:0}.org-dept-name{display:flex;align-items:center;gap:9px;min-width:160px;padding-left:calc(var(--depth,0)*12px)}.org-dept-name>svg{color:var(--rs-text-secondary);flex-shrink:0}.org-code{font-size:var(--rs-font-size-body);color:var(--rs-text-secondary);overflow-wrap:anywhere}
.org-role-layout{display:grid;grid-template-columns:240px minmax(0,1fr);min-height:520px}.org-role-aside .org-aside-heading{padding:0;margin-bottom:8px}.org-role-label{font-size:var(--rs-font-size-body);font-weight:400;color:var(--rs-text-secondary);margin:20px 8px 10px}.org-role-list{display:grid;gap:6px}
.org-role-select{display:flex;align-items:center;gap:10px;text-align:left;width:100%;min-width:0;padding:12px 8px;border:1px solid transparent;background:transparent;border-radius:8px;color:var(--rs-text)}.org-role-select.selected{background:var(--rs-surface);border-color:#c7dbea;box-shadow:0 3px 10px #172b4205}.org-role-select>span:nth-child(2){min-width:0;flex:1}.org-role-select strong{display:block;font-size:var(--rs-font-size-body);font-weight:500;overflow-wrap:anywhere}.org-role-select small{display:block;font-size:var(--rs-font-size-body);color:var(--rs-text-secondary);margin-top:5px}.org-role-select>svg{color:var(--rs-text-secondary);flex-shrink:0}
.org-role-icon{display:grid;place-items:center;width:32px;height:32px;flex-shrink:0;border-radius:8px;background:var(--rs-surface-subtle);color:var(--rs-text-secondary)}.selected .org-role-icon{background:var(--rs-primary-soft);color:var(--rs-primary)}
.org-role-detail{padding:28px;min-width:0}.org-role-title{display:flex;align-items:flex-start;justify-content:space-between;gap:16px}.org-role-title>div{min-width:0}.org-inline-tags{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.org-role-type,.org-important{display:inline-flex;border-radius:5px;background:var(--rs-primary-soft);color:var(--rs-primary);padding:3px 8px;font-size:var(--rs-font-size-body)}.org-important{background:var(--rs-warning-soft);color:var(--rs-warning)}.org-role-title h2{font-size:24px;margin:16px 0 8px;overflow-wrap:anywhere}.org-role-title p{font-size:14px;line-height:1.8;color:var(--rs-text-secondary);margin:0 0 8px;overflow-wrap:anywhere}.org-protected-label{display:flex;align-items:center;gap:6px;font-size:var(--rs-font-size-body);color:var(--rs-text-secondary);white-space:nowrap}
.org-permission-heading{display:flex;align-items:center;justify-content:space-between;gap:16px;margin:30px 0 16px}.org-permission-heading h3{margin:0;font-size:15px}.org-permission-heading>span{color:var(--rs-text-secondary);font-size:var(--rs-font-size-body)}
.org-permission-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px}.org-permission-group{border:1px solid var(--rs-border);border-radius:10px;padding:16px;min-width:0}.org-permission-group h4{display:flex;gap:8px;align-items:center;font-size:14px;margin:0 0 12px}.org-permission-group h4 svg{color:var(--rs-text-secondary)}.org-permission-row{display:flex;align-items:center;gap:8px;padding:10px 0;font-size:var(--rs-font-size-body);color:var(--rs-text-secondary)}.org-permission-row>span:nth-child(2){flex:1;min-width:0;overflow-wrap:anywhere}.org-permission-row small{display:block;font-size:var(--rs-font-size-body);color:var(--rs-text-secondary);margin-top:4px;overflow-wrap:anywhere}.org-permission-row>small{flex-shrink:0}.org-permission-mark{display:grid;place-items:center;width:19px;height:19px;flex-shrink:0;border:1px solid var(--rs-border);border-radius:5px}.org-permission-row.granted{color:var(--rs-text)}.granted .org-permission-mark{background:var(--rs-primary-soft);border-color:#d3e3f0;color:var(--rs-primary)}
@media(max-width:1300px){.org-layout{grid-template-columns:180px minmax(0,1fr)}.org-role-layout{grid-template-columns:215px minmax(0,1fr)}.org-roster{padding:20px}.org-permission-grid{grid-template-columns:1fr}.team-grid{grid-template-columns:1fr}}
@media(max-width:1000px){.org-layout,.org-role-layout{grid-template-columns:1fr}.org-department-aside,.org-role-aside{border-right:0;border-bottom:1px solid var(--rs-border);padding:18px 20px}.org-dept-tree{grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 10px}.org-tree-item{padding-left:8px}.org-role-list{grid-template-columns:repeat(2,minmax(0,1fr))}.org-role-detail{padding:24px}.org-permission-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.team-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:600px){.identity-tabs{gap:12px;padding:0 12px}.identity-tabs button{font-size:var(--rs-font-size-body);gap:5px}.identity-tabs button span{padding:0 4px}.org-roster,.org-role-detail{padding:16px}.org-department-aside,.org-role-aside{padding:16px}.org-tree-item{font-size:var(--rs-font-size-body);gap:6px}.org-aside-heading{padding:0}.identity-filters .org-search{flex-basis:100%}.identity-actions{margin-left:0}.team-grid,.org-permission-grid,.org-role-list{grid-template-columns:1fr}.org-role-title{flex-wrap:wrap}.org-role-title h2{font-size:22px}.identity-pagination{gap:7px}.identity-pagination .secondary-action{padding:6px 8px}.org-permission-heading{gap:8px}.org-permission-heading h3{font-size:14px}}

/* 简约工作空间将人员与权限当作文档目录；安全动作收束到显式菜单，仍调用原确认对话框。 */
.management-document .identity-panel{overflow:visible;background:transparent}
.management-document .identity-tabs{padding-inline:0;gap:28px}
.management-document .identity-tabs button{min-height:48px;border-bottom-width:2px}
.management-document .org-layout{grid-template-columns:184px minmax(0,1fr);min-height:0}
.management-document .org-department-aside,.management-document .org-role-aside{padding:24px 20px 24px 0;background:transparent}
.management-document .org-roster{padding:24px 0 0 28px}
.management-document .identity-toolbar{margin-bottom:20px;gap:12px}
.management-document .identity-filters{gap:12px}
.management-document .identity-filters label{font-size:var(--rs-font-size-body);min-width:100px}
.management-document .org-aside-heading{padding-inline:8px}
.management-document .org-aside-heading h2{font-size:var(--rs-font-size-body);font-weight:500;color:var(--rs-text-secondary)}
.management-document .org-tree-item{border-radius:4px;font-size:var(--rs-font-size-body)}
.management-document .org-tree-item>svg,.management-document .org-role-icon,.management-document .org-permission-group h4 svg{color:var(--rs-text-secondary)}
.management-document .org-list-heading{font-size:var(--rs-font-size-body)}
.management-document .identity-table{min-width:680px}
.management-document .identity-row-actions{min-width:108px;flex-wrap:nowrap;gap:8px}
.management-document .employee-more{width:32px;min-height:32px;padding:4px;background:transparent;border-color:transparent}
.employee-action-menu{display:grid;padding:2px}.employee-action-menu .identity-link{justify-content:flex-start;color:var(--rs-text);width:100%;font-size:var(--rs-font-size-body)}
.management-document .team-avatar{width:32px;height:32px;border-radius:5px;background:var(--rs-surface-subtle);color:var(--rs-text);font-size:var(--rs-font-size-body)}
.management-document .org-role-layout{grid-template-columns:216px minmax(0,1fr)}
.management-document .org-role-select{border:0;border-radius:4px;padding:12px 8px;box-shadow:none}
.management-document .org-role-select.selected{background:var(--rs-surface-subtle)}
.management-document .org-role-detail{padding:28px 0 0 32px}
.management-document .org-role-title h2{font-size:22px;font-weight:600;margin-top:12px}
.management-document .org-permission-grid{grid-template-columns:1fr;gap:28px}
.management-document .org-permission-group{padding:0;border:0;border-radius:0}
.management-document .org-permission-group h4{font-size:var(--rs-font-size-body);margin-bottom:8px;padding-bottom:12px;border-bottom:1px solid var(--rs-border)}
.management-document .org-permission-row{border-bottom:1px solid var(--rs-border);padding:12px 0}
.management-document .org-permission-row>small{font-size:var(--rs-font-size-body)}
.management-document .org-permission-mark{border:0;color:var(--rs-text-secondary);background:transparent}
.management-document .granted .org-permission-mark{background:transparent;color:var(--rs-text)}
.management-document .team-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 24px}
.management-document .team-card{padding:20px 0;border:0;border-bottom:1px solid var(--rs-border);border-radius:0;box-shadow:none;background:transparent}
@media(max-width:1100px){.management-document .org-layout,.management-document .org-role-layout{grid-template-columns:1fr}.management-document .org-department-aside,.management-document .org-role-aside{padding:16px 0;border-right:0;border-bottom:1px solid var(--rs-border)}.management-document .org-roster,.management-document .org-role-detail{padding:24px 0 0}.management-document .org-dept-tree,.management-document .org-role-list{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:680px){.management-document .identity-tabs{gap:20px}.management-document .identity-tabs button{font-size:var(--rs-font-size-body)}.management-document .org-dept-tree,.management-document .org-role-list{grid-template-columns:repeat(2,minmax(0,1fr))}.management-document .identity-toolbar{align-items:flex-start}.management-document .identity-filters{flex-basis:100%}.management-document .team-grid{grid-template-columns:1fr}.management-document .org-permission-row>small{display:none}}
</style>
