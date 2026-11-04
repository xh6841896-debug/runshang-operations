<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
// 表单容器直接换为 ArtForm，原字段校验、提交事件和服务端权限保持在本业务组件。
import { useFormFeedback } from "../../composables/useFormFeedback";
import { computed, nextTick, reactive, ref } from "vue";
import { identityApi, type EditorKind, type IdentityOverview, type IdentityRecord, type IdentityStatus } from "../../api/identity";
import { onBeforeRouteLeave } from "vue-router";
import { useFormExit } from "../../composables/useFormExit";
import ScopeProjectsPicker from "./ScopeProjectsPicker.vue";
import PermissionPreviewPanel from "./PermissionPreview.vue";
import {readScopeLabels,writeScopeLabels,type PermissionPreview} from "../../api/identity";
import PasswordStrength from "../PasswordStrength.vue";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();

/** 三类管理表单共用提交与冲突提示；授权确认保留，日常原因移除，密码强度只在当前表单计算。 */
const props = defineProps<{ kind: EditorKind; record?: IdentityRecord; data: IdentityOverview }>();
const emit = defineEmits<{ close: []; saved: [] }>();
const busy = ref(false), error = ref("");
const errorBox = ref<HTMLElement>(), confirmationBox = ref<HTMLElement>();
const confirming = ref(false);
const form = reactive({ code: "", name: "", parentId: null as string | null, managerEmployeeId: null as string | null,
  sortOrder: 0, username: "", displayName: "", departmentId: "", roleIds: [] as string[], positionIds: [] as string[], initialPassword: "",
  readScope:"PARTICIPATING",writeScope:"RESPONSIBLE",readProjectIds:[] as string[],writeProjectIds:[] as string[],
  description: "", importantRole: false, permissionIds: [] as string[], status: "ACTIVE" as IdentityStatus, revision: 0, reason: "" });
if (props.record) Object.assign(form, JSON.parse(JSON.stringify(props.record)));
else if(props.kind==='roles')form.code='ROLE_'+crypto.randomUUID().replaceAll('-','').toUpperCase();
// 拆分导航后跨菜单仍保护未保存的管理调整，密码只留在当前表单内存中。
const exit=useFormExit(()=>form,()=>emit('close'));
function close(){return busy.value?Promise.resolve(false):exit.requestClose();}
onBeforeRouteLeave(close);
const preview=ref<PermissionPreview>(),preset=ref(''),editingPermissions=ref(false);
function applyPreset(){const role=props.data.roles.find(item=>item.id===preset.value);if(!role)return;const allowed=new Set(permissionOptions.value.map(item=>item.id));form.permissionIds=role.permissionIds.filter(id=>allowed.has(id));form.readScope=role.readScope||'PARTICIPATING';form.writeScope=role.writeScope||'RESPONSIBLE';form.readProjectIds=[...(role.readProjectIds||[])];form.writeProjectIds=[...(role.writeProjectIds||[])];if(!form.name)form.name=role.name+'（自定义）';if(!form.code)form.code='ROLE_'+crypto.randomUUID().replaceAll('-','').toUpperCase();form.description=role.description||'';}
const permissionGroups=computed(()=>['项目与材料','共享资源','赛事','人员与系统','其他'].map(name=>({name,items:permissionOptions.value.filter(item=>{const group=item.code.startsWith('project:')?'项目与材料':item.code.startsWith('resource:')?'共享资源':item.code.startsWith('race:')?'赛事':/^(identity|template|system):/.test(item.code)?'人员与系统':'其他';return group===name;})})).filter(group=>group.items.length));
const title = computed(() => `${props.record ? "编辑" : "新建"}${{ departments: "部门", employees: "员工", roles: "角色", positions:"岗位" }[props.kind]}`);
const managerOptions = computed(() => props.data.employees.filter(employee => employee.departmentId === props.record?.id && employee.status === "ACTIVE"));
// 系统管理员可直接调整自身预设权限；其他角色仍遵循服务端的组织与模板管理安全边界。
const permissionOptions = computed(() => props.record && "code" in props.record && props.record.code === "SYSTEM_ADMIN" ? props.data.permissions : props.data.permissions.filter(permission => !["identity:manage", "template:manage"].includes(permission.code)));

/** 初次提交先展示受影响范围；真实写入只有管理员确认后才发生。 */
async function save() {
  if (!confirming.value) {
    if(props.kind==='employees'||props.kind==='roles'){
      busy.value=true;error.value='';
      try{preview.value=await identityApi.preview(props.kind==='employees'?{employeeId:props.record?.id,departmentId:form.departmentId||undefined,status:form.status,roleIds:form.roleIds}:{roleId:props.record?.id,role:{code:form.code,name:form.name,description:form.description,importantRole:form.importantRole,permissionIds:form.permissionIds,status:form.status,revision:form.revision,readScope:form.readScope,writeScope:form.writeScope,readProjectIds:form.readProjectIds,writeProjectIds:form.writeProjectIds}});}
      catch(cause){error.value=formFeedback.message(cause,'权限预览失败，请重试。');return;}finally{busy.value=false;}
    }
    confirming.value = true; await nextTick();
    // 底部操作常驻后，确认提示仍须滚入正文可视区；只显示影响范围，不提前执行保存。
    confirmationBox.value?.scrollIntoView({ block: "nearest", behavior: "smooth" }); confirmationBox.value?.focus({ preventScroll: true }); return;
  }
  busy.value = true; error.value = "";
  const body = props.kind === "departments"
    ? { code: form.code, name: form.name, parentId: form.parentId, managerEmployeeId: form.managerEmployeeId, sortOrder: form.sortOrder }
    : props.kind === "employees"
      ? { username: form.username, displayName: form.displayName, departmentId: form.departmentId, roleIds: form.roleIds, positionIds: form.positionIds, initialPassword: props.record ? undefined : form.initialPassword }
      : props.kind === "positions" ? {code:form.code,name:form.name,description:form.description,sortOrder:form.sortOrder}
      : { code: form.code, name: form.name, description: form.description, importantRole: form.importantRole, permissionIds: form.permissionIds,readScope:form.readScope,writeScope:form.writeScope,readProjectIds:form.readProjectIds,writeProjectIds:form.writeProjectIds };
  try {
    await identityApi.save(props.kind, props.record?.id, { ...body, status: form.status, revision: form.revision, reason: form.reason });
    form.initialPassword = ""; emit("saved");
  } catch (cause) {
    error.value = formFeedback.message(cause, "暂时无法保存，请检查连接后重试。");
    confirming.value = false; await nextTick(); if (error.value && !Object.keys(formFeedback.errors.value).length) errorBox.value?.focus();
  } finally { busy.value = false; }
}
</script>

<template>
  <el-dialog :model-value="true" :title="$t(title)" width="min(620px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" :before-close="close">
    <ArtForm v-field-errors="formFeedback" class="identity-form" :aria-busy="busy" @submit.prevent="save">
      <p v-if="error" ref="errorBox" class="identity-error" role="alert" tabindex="-1">{{ $t(error) }}</p>
      <fieldset :disabled="busy || confirming">
        <div v-if="kind === 'departments'" class="identity-fields">
          <label>{{ $t("部门名称") }}<input name="name" v-model="form.name" required maxlength="128" autofocus /></label>
          <label>{{ $t("部门编码") }}<input name="code" v-model="form.code" required pattern="[A-Za-z0-9_-]{1,64}" maxlength="64" /><small>{{ $t("字母、数字、下划线或短横线") }}</small></label>
          <label>{{ $t("上级部门") }}<ArtSelect name="parentId" v-model="form.parentId"><option :value="null">{{ $t("无（顶级部门）") }}</option><option v-for="department in data.departments.filter(item => item.id !== record?.id && item.status === 'ACTIVE')" :key="department.id" :value="department.id">{{ department.name }}</option></ArtSelect></label>
          <label>{{ $t("部门总监") }}<ArtSelect name="managerEmployeeId" v-model="form.managerEmployeeId"><option :value="null">{{ $t("暂不指定") }}</option><option v-for="employee in managerOptions" :key="employee.id" :value="employee.id">{{ employee.displayName }}（{{ employee.username }}）</option></ArtSelect></label>
          <label>{{ $t("排序") }}<input name="sortOrder" v-model.number="form.sortOrder" type="number" min="0" step="1" required /></label>
        </div>
        <div v-if="kind === 'employees'" class="identity-fields">
          <label>{{ $t("姓名") }}<input name="displayName" v-model="form.displayName" required maxlength="128" autofocus /></label>
          <label>{{ $t("内部账号") }}<input name="username" v-model="form.username" required pattern="[A-Za-z0-9_.@+\-]{1,128}" maxlength="128" autocomplete="off" /></label>
          <label>{{ $t("所属部门") }}<ArtSelect name="departmentId" v-model="form.departmentId" required><option value="" disabled>{{ $t("请选择部门") }}</option><option v-for="department in data.departments.filter(item => item.status === 'ACTIVE')" :key="department.id" :value="department.id">{{ department.name }}</option></ArtSelect></label>
          <label v-if="!record">{{ $t("临时密码") }}<input name="initialPassword" v-model="form.initialPassword" type="password" required minlength="8" maxlength="72" autocomplete="new-password" /><small>{{ $t("至少 8 个字符；员工首次登录须自行修改。") }}</small><PasswordStrength :password="form.initialPassword" /></label>
          <fieldset v-if="data.positions?.length" class="identity-checks full-width"><legend>{{ $t('分配岗位') }}</legend><label v-for="position in data.positions.filter(item=>item.status==='ACTIVE'||form.positionIds.includes(item.id))" :key="position.id"><input name="positionIds" v-model="form.positionIds" type="checkbox" :value="position.id" />{{ position.name }}{{ position.status==='DISABLED'?$t('（已停用）'):'' }}</label></fieldset>
          <fieldset class="identity-checks full-width"><legend>{{ $t("分配角色（至少一项）") }}</legend><label v-for="role in data.roles.filter(item => item.status === 'ACTIVE')" :key="role.id"><input name="roleIds" v-model="form.roleIds" type="checkbox" :value="role.id" />{{ role.name }}</label></fieldset>
        </div>
        <div v-if="kind === 'positions'" class="identity-fields">
          <label>{{ $t('岗位名称') }}<input name="name" v-model="form.name" required maxlength="128" autofocus /></label>
          <label>{{ $t('岗位编码') }}<input name="code" v-model="form.code" required pattern="[A-Za-z0-9_-]{1,64}" maxlength="64" /></label>
          <label>{{ $t('排序') }}<input name="sortOrder" v-model.number="form.sortOrder" type="number" min="0" step="1" required /></label>
          <label class="full-width">{{ $t('职责说明') }}<textarea name="description" v-model="form.description" maxlength="512" rows="3" /></label>
          <small class="full-width">{{ $t('岗位用于标记工作职责，访问权限由角色决定。') }}</small>
        </div>
        <div v-if="kind === 'roles'" class="identity-fields">
          <div class="full-width"><h3>1. 选择职责</h3><div class="identity-actions"><ArtSelect v-model="preset" aria-label="现有职责模板"><option value="">从现有角色复制设置（可选）</option><option v-for="role in data.roles.filter(item=>item.status==='ACTIVE')" :key="role.id" :value="role.id">{{ role.name }}</option></ArtSelect><button type="button" class="secondary-action" :disabled="!preset" @click="applyPreset">应用职责模板</button></div></div>
          <label>{{ $t("角色名称") }}<input name="name" v-model="form.name" required maxlength="128" autofocus /></label>
          <label v-if="editingPermissions">{{ $t("角色编码") }}<input name="code" v-model="form.code" :disabled="record && 'systemRole' in record && record.systemRole" required pattern="[A-Z][A-Z0-9_]{0,63}" maxlength="64" /><small>{{ $t("大写字母开头，支持数字和下划线。") }}</small></label>
          <label class="full-width">{{ $t("职责说明") }}<textarea name="description" v-model="form.description" maxlength="512" rows="2"></textarea></label>
          <div class="full-width"><h3>2. 设置数据范围</h3><label>查看项目范围<ArtSelect v-model="form.readScope" name="readScope"><option v-for="(label,key) in readScopeLabels" :key="key" :value="key">{{ label }}</option></ArtSelect></label><ScopeProjectsPicker v-if="form.readScope==='SELECTED'" v-model="form.readProjectIds" /><label>维护项目范围<ArtSelect v-model="form.writeScope" name="writeScope"><option v-for="(label,key) in writeScopeLabels" :key="key" :value="key">{{ label }}</option></ArtSelect></label><ScopeProjectsPicker v-if="form.writeScope==='SELECTED'" v-model="form.writeProjectIds" /><small>项目管理只在本角色查看范围内生效。任务执行和本人材料上传仍按相应操作及本人职责判断。参与和负责的具体项目在项目成员中维护。</small><h3>3. 选择操作</h3><p>当前已授权 {{ form.permissionIds.length }} 项操作。</p><button type="button" class="secondary-action" @click="editingPermissions=!editingPermissions">{{ editingPermissions?'收起操作明细':'调整具体操作' }}</button><p>查看清单、读取原件、批量导出、删除与恢复分别授权；删除、恢复还须具备对应项目管理职责。</p></div>
          <fieldset v-if="editingPermissions" v-for="group in permissionGroups" :key="group.name" class="identity-checks full-width"><legend>{{ group.name }}</legend><label v-for="permission in group.items" :key="permission.id"><input name="permissionIds" v-model="form.permissionIds" type="checkbox" :value="permission.id" />{{ $t(permission.description) }}</label></fieldset>
        </div>
        <div class="identity-fields">
          <label>{{ $t("状态") }}<ArtSelect name="status" v-model="form.status"><option value="ACTIVE">{{ $t("启用") }}</option><option value="DISABLED">{{ $t("停用") }}</option></ArtSelect></label>
        </div>
      </fieldset>
      <div v-if="confirming" ref="confirmationBox" class="identity-notice" role="status" tabindex="-1"><strong>{{ $t("确认") }}{{ $t(title) }}？</strong><p v-if="kind === 'employees' || kind === 'roles'">{{ $t("账号或角色调整会使相关员工的旧会话失效。") }}</p><PermissionPreviewPanel v-if="preview" :value="preview" /><p v-if="form.reason.trim()">{{ $t("操作原因：") }}{{ form.reason }}</p></div>
      <div class="identity-form-actions"><button class="secondary-action" type="button" :disabled="busy" @click="confirming ? confirming = false : close()">{{ confirming ? $t("返回修改") : $t("取消") }}</button><button class="primary-action" type="submit" :disabled="busy || (kind === 'employees' && !form.roleIds.length)">{{ busy ? $t("正在保存…") : confirming ? $t("确认保存") : $t("检查并保存") }}</button></div>
    </ArtForm>
  </el-dialog>
</template>
