<script setup lang="ts">
import type { PermissionPreview } from '../../api/identity';
import { readScopeLabels,writeScopeLabels } from '../../api/identity';
/** 最终结果只展示服务端实际策略预览，不在浏览器重新计算授权。 */
defineProps<{value:PermissionPreview}>();
</script>
<template>
 <section aria-label="最终权限预览">
  <h3>最终权限预览</h3><p v-if="value.disabled">账号停用后不能访问系统。</p><p v-if="value.inactiveRole">此角色停用后不再授予权限；员工其他有效角色仍按其配置生效。</p>
  <template v-if="value.affectedEmployees!==undefined"><p>此次角色调整影响 {{ value.affectedEmployees }} 名员工，保存后相关旧会话失效。</p><p>查看：{{ readScopeLabels[value.readScope||'NONE'] }}；维护：{{ writeScopeLabels[value.writeScope||'NONE'] }}。</p><p v-if="value.readProjects?.length">查看指定项目：{{ value.readProjects.map(item=>item.name).join('、') }}</p><p v-if="value.writeProjects?.length">维护指定项目：{{ value.writeProjects.map(item=>item.name).join('、') }}</p><p>新增操作：{{ value.added?.join('、')||'无' }}</p><p>取消操作：{{ value.removed?.join('、')||'无' }}</p></template>
  <template v-else><p>可查看 {{ value.readableProjects }} 个项目，在 {{ value.manageableProjects }} 个项目具备管理职责。</p><ul><li v-for="role in value.roles" :key="role.name">{{ role.name }}：查看{{ readScopeLabels[role.readScope] }}，维护{{ writeScopeLabels[role.writeScope] }}</li></ul><ul><li v-for="project in value.projects" :key="project.id">{{ project.name }} · {{ project.canManage?'具备管理职责':'无项目管理职责' }} · {{ project.canDownload?'可读取原件':'不可读取原件' }} · {{ project.canDelete?'可回收文件':'不可回收文件' }}</li></ul><p v-if="value.operations?.length">授权操作：{{ value.operations.join('、') }}</p><small>实际编辑受项目、模块及文件状态约束。</small><small v-if="(value.readableProjects||0)>20">这里只列前 20 个项目；最终操作仍受当前项目状态、模块和文件状态约束。</small></template>
 </section>
</template>
