<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { useAuthStore } from "../../stores/auth";
import AppIcon from "../AppIcon.vue";

/** 两种外观共用同一账号菜单，个人偏好及管理入口统一进入设置，授权仍由页面和后端独立校验。 */
const emit = defineEmits<{ logout: [] }>();
const auth = useAuthStore(), route = useRoute(), open = ref(false);
const trigger = ref<HTMLButtonElement>(), menu = ref<HTMLElement>();
// 设置入口记录当前业务地址，关闭设置时恢复原记录及筛选上下文。
const settingsTarget = computed(() => ({path:"/settings",query:{returnTo:route.path.startsWith("/settings") ? route.query.returnTo : route.fullPath}}));
const initial = computed(() => auth.user?.displayName?.slice(0, 1) || "内");
watch(() => route.fullPath, () => { open.value = false; });

/** 键盘展开后进入首项，Esc 关闭并交还焦点；路由跳转只关闭菜单，不抢走新页面焦点。 */
async function openFromKeyboard() { open.value = true; await nextTick(); menu.value?.querySelector<HTMLElement>('[role="menuitem"]')?.focus(); }
function closeFromKeyboard() { open.value = false; trigger.value?.focus(); }
function moveFocus(direction: 1 | -1) {
  const items = Array.from(menu.value?.querySelectorAll<HTMLElement>('[role="menuitem"]') || []);
  if (!items.length) return;
  const index = items.indexOf(document.activeElement as HTMLElement);
  items[(index + direction + items.length) % items.length]?.focus();
}
</script>
<template>
  <el-popover v-model:visible="open" placement="bottom-end" :width="244" trigger="click">
    <template #reference><button ref="trigger" class="account-control" type="button" aria-label="账号菜单" aria-haspopup="menu" :aria-expanded="open" @keydown.down.prevent="openFromKeyboard" @keydown.esc.stop.prevent="closeFromKeyboard"><span class="account-avatar">{{ initial }}</span><span class="account-copy"><strong>{{ auth.user?.displayName }}</strong><small>{{ auth.user?.username }}</small></span></button></template>
    <div ref="menu" class="account-popover" role="menu" aria-label="账号操作" @keydown.down.prevent="moveFocus(1)" @keydown.up.prevent="moveFocus(-1)" @keydown.esc.stop.prevent="closeFromKeyboard"><span>{{ auth.user?.displayName }}</span><strong>{{ auth.user?.username }}</strong><RouterLink role="menuitem" :to="settingsTarget" @click="open = false"><AppIcon name="settings" :size="16" />系统设置</RouterLink><button role="menuitem" type="button" @click="open = false; emit('logout')"><AppIcon name="logout" :size="16" />退出登录</button></div>
  </el-popover>
</template>
