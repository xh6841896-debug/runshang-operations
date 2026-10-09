<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { useAuthStore } from "../../stores/auth";
import AppIcon from "../AppIcon.vue";

/** 右上角账号菜单向下展开安全入口；可见性仅改善导航，真正授权仍由后端独立校验。 */
const emit = defineEmits<{ logout: [] }>();
const auth = useAuthStore(), route = useRoute(), open = ref(false);
const initial = computed(() => auth.user?.displayName?.slice(0, 1) || "内");
const identityVisible = computed(() => auth.can("identity:manage") && auth.user?.roles.includes("SYSTEM_ADMIN"));
watch(() => route.fullPath, () => { open.value = false; });
</script>
<template>
  <el-popover v-model:visible="open" placement="bottom-end" :width="244" trigger="click">
    <template #reference><button class="account-control" type="button" aria-label="账号菜单" :aria-expanded="open"><span class="account-avatar">{{ initial }}</span><span class="account-copy"><strong>{{ auth.user?.displayName }}</strong><small>{{ auth.user?.username }}</small></span><AppIcon name="chevron" :size="14" /></button></template>
    <div class="account-popover"><span>登录账号</span><strong>{{ auth.user?.username }}</strong><RouterLink v-if="identityVisible" to="/admin/identity" @click="open = false"><AppIcon name="users" :size="16" />组织与权限</RouterLink><RouterLink v-if="auth.can('audit:read')" to="/audit" @click="open = false"><AppIcon name="shield" :size="16" />审计记录</RouterLink><RouterLink to="/account/security" @click="open = false"><AppIcon name="lock" :size="16" />账号与密码</RouterLink><button type="button" @click="open = false; emit('logout')"><AppIcon name="logout" :size="16" />退出登录</button></div>
  </el-popover>
</template>
