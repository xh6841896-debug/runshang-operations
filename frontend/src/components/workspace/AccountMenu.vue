<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { useAuthStore } from "../../stores/auth";
import AppIcon from "../AppIcon.vue";
import { useAppearancePreferences } from "../../composables/useAppearancePreferences";
import { useWorkspacePreferences } from "../../composables/useWorkspacePreferences";

/** 右上角账号菜单集中个人入口；账号页进入设置布局，管理权限仍由页面与后端独立校验。 */
const emit = defineEmits<{ logout: [] }>();
const auth = useAuthStore(), route = useRoute(), open = ref(false), settingsOpen = ref(false);
const widgets = useWorkspacePreferences();
// 新外观将管理目的地集中在系统设置，账号菜单只保留个人操作和设置分类快捷入口。
const appearance=useAppearancePreferences(), linear=computed(()=>appearance.value==='linear');
const initial = computed(() => auth.user?.displayName?.slice(0, 1) || "内");
const identityVisible = computed(() => auth.can("identity:manage") && auth.user?.roles.includes("SYSTEM_ADMIN"));
// 回收入口仅对至少具备一种现有管理权限的账号开放，服务端仍按对象复核。
const recycleVisible = computed(() => (auth.can("project:read") && (auth.can("project:manage") || auth.can("project:assigned-manage"))) || (auth.can("resource:read") && auth.can("resource:manage")) || (auth.user?.roles.includes("SYSTEM_ADMIN") && auth.can("template:manage")));
watch(() => route.fullPath, () => { open.value = false; settingsOpen.value = false; });
</script>
<template>
  <el-popover v-model:visible="open" placement="bottom-end" :width="244" trigger="click">
    <template #reference><button class="account-control" type="button" aria-label="账号菜单" :aria-expanded="open"><span class="account-avatar">{{ initial }}</span><span class="account-copy"><strong>{{ auth.user?.displayName }}</strong><small>{{ auth.user?.username }}</small></span><AppIcon name="chevron" :size="14" /></button></template>
    <div class="account-popover"><span>登录账号</span><strong>{{ auth.user?.username }}</strong><RouterLink v-if="!linear && identityVisible" to="/admin/identity" @click="open = false"><AppIcon name="users" :size="16" />组织与权限</RouterLink><RouterLink v-if="!linear && auth.user?.roles.includes('SYSTEM_ADMIN') && auth.can('template:manage')" to="/templates" @click="open = false"><AppIcon name="layers" :size="16" />项目类型管理</RouterLink><RouterLink v-if="!linear && auth.can('audit:read')" to="/audit" @click="open = false"><AppIcon name="shield" :size="16" />审计记录</RouterLink><RouterLink v-if="!linear && recycleVisible" to="/recycle-bin" @click="open = false"><AppIcon name="trash" :size="16" />回收站</RouterLink><RouterLink to="/settings" @click="open = false"><AppIcon name="settings" :size="16" />系统设置</RouterLink><RouterLink to="/settings/security" @click="open = false"><AppIcon name="lock" :size="16" />账号与密码</RouterLink><RouterLink v-if="linear" :to="{path:'/settings',query:{section:'workspace'}}" @click="open=false"><AppIcon name="grid" :size="16" />工作台设置</RouterLink><button v-else type="button" @click="open = false; settingsOpen = true"><AppIcon name="settings" :size="16" />工作台设置</button><button type="button" @click="open = false; emit('logout')"><AppIcon name="logout" :size="16" />退出登录</button></div>
  </el-popover>
  <!-- 弹窗挂到 body，避免页头背景滤镜将固定遮罩限制在页头范围；动效仍保持默认开启。 -->
  <el-dialog v-model="settingsOpen" append-to-body title="工作台设置" width="min(460px, calc(100vw - 24px))"><div class="workspace-widget-options"><label><span><AppIcon name="sun" />天气</span><input v-model="widgets.weather" type="checkbox" /></label><label><span><AppIcon name="calendar" />日程日历</span><input v-model="widgets.calendar" type="checkbox" /></label><label><span><AppIcon name="clock" />项目动态</span><input v-model="widgets.updates" type="checkbox" /></label></div><template #footer><button class="primary-action" @click="settingsOpen=false">完成</button></template></el-dialog>
</template>

<style scoped>
/* 设置表单独立于弹出菜单，保持窄屏触达面积，并沿用对话框唯一正文滚动区。 */
.workspace-widget-options label{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:18px 0;border-bottom:1px solid var(--rs-border)}.workspace-widget-options label>span{display:flex;align-items:center;gap:12px}.workspace-widget-options svg{color:var(--rs-primary)}.workspace-widget-options input{width:18px;height:18px;accent-color:var(--rs-primary)}
</style>
