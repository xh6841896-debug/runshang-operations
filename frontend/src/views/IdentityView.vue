<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { ApiError } from "../api/http";
import { identityApi, type Department, type EditorKind, type Employee, type IdentityOverview, type IdentityRecord } from "../api/identity";
import PageState from "../components/PageState.vue";
import IdentityEditor from "../components/identity/IdentityEditor.vue";
import EmployeeActionDialog from "../components/identity/EmployeeActionDialog.vue";
import EmployeeBatchDialog from "../components/identity/EmployeeBatchDialog.vue";
import IdentityAuditPanel from "../components/identity/IdentityAuditPanel.vue";
import { useAuthStore } from "../stores/auth";
import "../styles/identity.css";

/** 身份管理工作区：真实 API 驱动，筛选和分页只影响显示，服务端独立执行管理员授权。 */
const router = useRouter(), auth = useAuthStore();
const data = ref<IdentityOverview>({ departments: [], employees: [], roles: [], permissions: [] });
const loading = ref(true), error = ref(""), forbidden = ref(false), notice = ref("");
const tab = ref<EditorKind | "audit">("employees"), search = ref(""), departmentFilter = ref(""), page = ref(1);
const editor = ref<{ kind: EditorKind; record?: IdentityRecord }>();
const action = ref<{ employee: Employee; action: "password" | "sessions/revoke" | "mfa/reset" }>();
const batch = ref(false);
const tabs = [{ key: "employees", label: "员工账号" }, { key: "departments", label: "部门架构" }, { key: "roles", label: "角色权限" }, { key: "audit", label: "操作记录" }] as const;
const departmentName = (id: string | null) => data.value.departments.find(row => row.id === id)?.name || "—";
const employeeName = (id: string | null) => data.value.employees.find(row => row.id === id)?.displayName || "未指定";
const roleNames = (ids: string[]) => data.value.roles.filter(row => ids.includes(row.id)).map(row => row.name).join("、");
const filteredEmployees = computed(() => data.value.employees.filter(row => (!departmentFilter.value || row.departmentId === departmentFilter.value) && `${row.username} ${row.displayName}`.toLowerCase().includes(search.value.toLowerCase())));
// 刷新或筛选减少数据时收回越界页码，避免卡片区出现空页。
watch(filteredEmployees, rows => { page.value = Math.min(page.value, Math.max(1, Math.ceil(rows.length / 20))); });
const employeeRows = computed(() => filteredEmployees.value.slice((page.value - 1) * 20, page.value * 20));
const departmentRows = computed(() => {
  const ordered: { department: Department; depth: number }[] = [];
  function append(parent: string | null, depth: number) { for (const department of data.value.departments.filter(row => row.parentId === parent)) { ordered.push({ department, depth }); append(department.id, depth + 1); } }
  append(null, 0); return ordered;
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
function selectTab(value: typeof tab.value) { tab.value = value; search.value = ""; departmentFilter.value = ""; page.value = 1; notice.value = ""; }
onMounted(load);
</script>

<template>
  <div class="page-wrap identity-page">
    <div class="page-heading"><div><h1>组织与权限</h1></div><button class="secondary-action" :disabled="loading" @click="load">刷新</button></div>
    <p v-if="notice" class="identity-notice" role="status">{{ notice }}</p>
    <PageState v-if="loading" kind="loading" title="正在读取组织信息" />
    <PageState v-else-if="error" :kind="forbidden ? 'forbidden' : 'error'" :title="forbidden ? '无身份管理权限' : '加载失败'" :description="error"><button v-if="!forbidden" class="secondary-action" @click="load">重新加载</button></PageState>
    <section v-else class="identity-panel">
      <nav class="identity-tabs" aria-label="身份管理分类"><button v-for="item in tabs" :key="item.key" :aria-current="tab === item.key ? 'page' : undefined" :class="{ selected: tab === item.key }" @click="selectTab(item.key)">{{ item.label }}<span v-if="item.key !== 'audit'">{{ data[item.key].length }}</span></button></nav>
      <div class="identity-panel-body">
        <template v-if="tab === 'employees'">
          <div class="identity-toolbar"><div class="identity-filters"><label>查找员工<input v-model="search" type="search" placeholder="姓名或账号" @input="page = 1" /></label><label>所属部门<select v-model="departmentFilter" @change="page = 1"><option value="">全部部门</option><option v-for="department in data.departments" :key="department.id" :value="department.id">{{ department.name }}</option></select></label></div><div class="identity-actions"><button class="secondary-action" @click="batch = true">批量创建</button><button class="primary-action" @click="editor = { kind: 'employees' }">新建员工</button></div></div>
          <PageState v-if="!filteredEmployees.length" kind="empty" title="暂无符合条件的员工" compact />
          <!-- 人员卡片按职责展示，避免小团队维护时横向滚动整张权限表。 -->
          <div v-else class="team-grid"><article v-for="employee in employeeRows" :key="employee.id" class="team-card"><header><span class="team-avatar">{{ employee.displayName.slice(0,1) }}</span><div><h3>{{ employee.displayName }}</h3><small>{{ employee.username }}</small></div><span class="identity-status" :class="{disabled:employee.status==='DISABLED'}">{{ employee.status==='ACTIVE'?'启用':'停用' }}</span></header><p>{{ departmentName(employee.departmentId) }}</p><p class="team-roles">{{ roleNames(employee.roleIds) }}</p><small v-if="employee.passwordChangeRequired">待修改临时密码</small><footer><button class="identity-link" @click="editor={kind:'employees',record:employee}">编辑资料</button><button v-if="employee.id!==auth.user?.id" class="identity-link" @click="action={employee,action:'password'}">重置密码</button><button class="identity-link" @click="action={employee,action:'sessions/revoke'}">撤销会话</button></footer></article></div>
          <div v-if="filteredEmployees.length" class="identity-pagination"><span>共 {{ filteredEmployees.length }} 人</span><button class="secondary-action" :disabled="page === 1" @click="page--">上一页</button><span>第 {{ page }} 页</span><button class="secondary-action" :disabled="page * 20 >= filteredEmployees.length" @click="page++">下一页</button></div>
        </template>
        <template v-else-if="tab === 'departments'">
          <div class="identity-toolbar identity-toolbar-end"><button class="primary-action" @click="editor = { kind: 'departments' }">新建部门</button></div>
          <PageState v-if="!departmentRows.length" kind="empty" title="尚未建立部门" compact />
          <div v-else class="identity-table-scroll" tabindex="0" role="region" aria-label="部门层级，可横向滚动"><table class="identity-table"><thead><tr><th scope="col">部门架构</th><th scope="col">编码</th><th scope="col">负责人</th><th scope="col">员工数</th><th scope="col">状态</th><th scope="col">操作</th></tr></thead><tbody><tr v-for="{ department, depth } in departmentRows" :key="department.id"><td><span class="identity-tree-prefix" aria-hidden="true">{{ '　'.repeat(Math.min(depth, 5)) }}{{ depth ? '└ ' : '' }}</span><strong>{{ department.name }}</strong><small v-if="department.parentId">上级：{{ departmentName(department.parentId) }}</small></td><td>{{ department.code }}</td><td>{{ employeeName(department.managerEmployeeId) }}</td><td>{{ data.employees.filter(row => row.departmentId === department.id).length }}</td><td>{{ department.status === 'ACTIVE' ? '启用' : '停用' }}</td><td><button class="identity-link" :aria-label="`编辑${department.name}`" @click="editor = { kind: 'departments', record: department }">编辑</button></td></tr></tbody></table></div>
        </template>
        <template v-else-if="tab === 'roles'">
          <div class="identity-toolbar identity-toolbar-end"><button class="primary-action" @click="editor = { kind: 'roles' }">新建角色</button></div>
          <div class="identity-table-scroll" tabindex="0" role="region" aria-label="角色权限列表，可横向滚动"><table class="identity-table"><thead><tr><th scope="col">角色</th><th scope="col">职责与权限</th><th scope="col">状态</th><th scope="col">操作</th></tr></thead><tbody><tr v-for="role in data.roles" :key="role.id"><td><strong>{{ role.name }}</strong><small>{{ role.systemRole ? '系统预设' : '自定义角色' }}</small></td><td>{{ role.description }}<small>{{ data.permissions.filter(permission => role.permissionIds.includes(permission.id)).map(permission => permission.description).join('、') || '未授予业务权限' }}</small></td><td>{{ role.status === 'ACTIVE' ? '启用' : '停用' }}</td><td><span v-if="role.systemRole" class="identity-muted">预设保护</span><button v-else class="identity-link" :aria-label="`编辑${role.name}`" @click="editor = { kind: 'roles', record: role }">编辑</button></td></tr></tbody></table></div>
        </template>
        <IdentityAuditPanel v-else />
      </div>
    </section>
    <IdentityEditor v-if="editor" :kind="editor.kind" :record="editor.record" :data="data" @close="editor = undefined" @saved="saved" />
    <EmployeeActionDialog v-if="action" :employee="action.employee" :action="action.action" @close="action = undefined" @saved="saved" />
    <EmployeeBatchDialog v-if="batch" :data="data" @close="batch = false" @saved="saved" />
  </div>
</template>

<style scoped>
/* 人员管理采用可换行卡片，部门、权限仍分别切换，避免同时堆叠多个管理区域。 */
.team-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(280px,100%),1fr));gap:20px}.team-card{display:flex;flex-direction:column;border:1px solid var(--rs-border);border-radius:12px;padding:20px}.team-card header{display:flex;align-items:center;gap:12px}.team-card h3{margin:0 0 4px;font-size:16px}.team-card small{color:var(--rs-text-secondary)}.team-card header>.identity-status{margin-left:auto}.team-avatar{display:grid;place-items:center;width:40px;height:40px;border-radius:12px;background:var(--rs-primary-soft);color:var(--rs-primary);font-weight:600}.team-card p{font-size:14px}.team-roles{color:var(--rs-text-secondary);min-height:22px}.team-card footer{border-top:1px solid var(--rs-border);padding-top:12px;margin-top:auto;display:flex;flex-wrap:wrap;gap:8px}.team-card:hover{border-color:#b6c9eb;box-shadow:0 8px 24px #203f7710}.identity-tabs{flex-wrap:wrap;overflow:visible}
</style>
