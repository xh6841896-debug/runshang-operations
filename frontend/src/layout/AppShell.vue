<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import AppIcon from "../components/AppIcon.vue";
import brandLogo from "../assets/brand-logo-transparent.png";
import { useAuthStore } from "../stores/auth";
import { useInterfaceMotion } from "../composables/useInterfaceMotion";

/** 侧边栏条目；permission 为空表示所有已登录员工都可见。 */
interface NavItem {
  to: string;
  label: string;
  icon: string;
  permission?: string;
}

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const drawerOpen = ref(false);
const accountOpen = ref(false);
const signingOut = ref(false), logoutError = ref("");
const sidebarCollapsed = ref(false);
const { motionEnabled } = useInterfaceMotion();
// 切换页面后关闭浮层；路由子页继续使用原有组件状态，不通过重新挂载制造动画。
watch(() => route.path, () => { accountOpen.value = false; drawerOpen.value = false; });

// 主导航仅保留日常业务；系统管理入口按用户约定收在账号菜单中。
const primaryItems: NavItem[] = [
  { to: "/", label: "工作台", icon: "grid" },
  { to: "/projects", label: "项目管理", icon: "folder", permission: "project:read" },
  { to: "/resources", label: "共享资源", icon: "users", permission: "project:manage" },
  { to: "/templates", label: "项目类型", icon: "layers", permission: "template:manage" },
];

const governanceItems: NavItem[] = [

  { to: "/admin/identity", label: "组织与权限", icon: "users", permission: "identity:manage" },
  { to: "/audit", label: "审计记录", icon: "shield", permission: "audit:read" },

];

// 过滤只能改善界面体验；用户即使手工输入地址，后端仍会独立校验权限。
const visiblePrimary = computed(() => primaryItems.filter((item) => !item.permission || auth.can(item.permission)));
const visibleGovernance = computed(() => governanceItems.filter((item) =>
  (!item.permission || auth.can(item.permission)) &&
  (item.to !== "/admin/identity" || auth.user?.roles.includes("SYSTEM_ADMIN")),
));
const pageTitle = computed(() => route.meta.title || "工作台");
const userInitial = computed(() => auth.user?.displayName?.slice(0, 1) || "内");

/** 根路由要求精确匹配，其余模块允许子页面沿用高亮状态。 */
function isActive(path: string): boolean {
  return path === "/" ? route.path === "/" : route.path.startsWith(path);
}

/** 先关闭账号浮层，再销毁服务端会话并返回登录页。 */
async function signOut() {
  accountOpen.value = false;
  // 退出期间卸载业务页面；服务端未确认销毁会话时保留重试入口，不能假报成功。
  signingOut.value = true; logoutError.value = "";
  try {
    await auth.logout();
    await router.push({ name: "login" });
  } catch {
    logoutError.value = "退出尚未完成，业务页面已隐藏。请重试以结束服务器会话；刷新页面可能恢复登录。";
  } finally { signingOut.value = false; }
}
</script>

<template>
  <section v-if="signingOut || logoutError" class="identity-form" aria-live="polite">
    <p v-if="signingOut" role="status">正在结束会话…</p>
    <template v-else><p role="alert">{{ logoutError }}</p><button class="primary-action" @click="signOut">重试退出</button></template>
  </section>
  <div v-else class="workspace-shell" :class="{ 'sidebar-collapsed': sidebarCollapsed }" :data-motion="motionEnabled ? 'on' : 'off'">
    <a class="skip-link" href="#mainContent">跳到主要内容</a>

    <!-- 桌面端固定导航：条目已经按当前员工权限过滤。 -->
    <aside class="workspace-sidebar" aria-label="系统导航">
      <div class="sidebar-brand">
        <!-- 导航与登录页使用同一份公司标志，收起侧栏时仍保留完整图形。 -->
        <img class="workspace-brand-logo" :src="brandLogo" alt="润商网络" width="40" height="40" />
        <span><strong>润商网络</strong><small>项目管理系统</small></span>
      </div>

      <nav class="sidebar-nav">
        <span class="nav-section">工作空间</span>
        <RouterLink
          v-for="item in visiblePrimary"
          :key="item.to"
          :to="item.to"
          :class="{ active: isActive(item.to) }"
          :aria-label="item.label"
          :title="item.label"
          :aria-current="isActive(item.to) ? 'page' : undefined"
        >
          <AppIcon :name="item.icon" :size="18" />
          <span>{{ item.label }}</span>
        </RouterLink>
      </nav>
      <button class="sidebar-collapse" type="button" :aria-label="sidebarCollapsed ? '展开导航' : '收起导航'" :aria-expanded="!sidebarCollapsed" :title="sidebarCollapsed ? '展开导航' : '收起导航'" @click="sidebarCollapsed = !sidebarCollapsed"><AppIcon name="chevron" :size="18" /><span>收起导航</span></button>
    </aside>

    <!-- 页头只保留导航和真实账号操作；动效统一开启，无需员工逐个设置。 -->
    <div class="workspace-main">
      <header class="workspace-header">
        <div class="header-leading">
          <button class="icon-control mobile-nav-trigger" type="button" aria-label="打开导航" @click="drawerOpen = true">
            <AppIcon name="menu" />
          </button>
          <strong>{{ pageTitle }}</strong>
        </div>
        <div class="header-actions">
          <el-popover v-model:visible="accountOpen" placement="bottom-end" :width="250" trigger="click">
            <template #reference>
              <button class="account-control" type="button" aria-label="账号菜单" :aria-expanded="accountOpen">
                <span class="account-avatar">{{ userInitial }}</span>
                <span class="account-copy"><strong>{{ auth.user?.displayName }}</strong></span>
                <AppIcon name="chevron" :size="14" />
              </button>
            </template>
            <div class="account-popover">
              <span>登录账号</span>
              <strong>{{ auth.user?.username }}</strong>
              <RouterLink v-for="item in visibleGovernance" :key="item.to" :to="item.to" :aria-current="isActive(item.to) ? 'page' : undefined" @click="accountOpen = false"><AppIcon :name="item.icon" :size="16" />{{ item.label }}</RouterLink>
              <RouterLink to="/account/security" @click="accountOpen = false"><AppIcon name="lock" :size="16" />账号与密码</RouterLink><button type="button" @click="signOut"><AppIcon name="logout" :size="16" />退出登录</button>
            </div>
          </el-popover>
        </div>
      </header>

      <main id="mainContent" class="workspace-content" tabindex="-1">
        <RouterView />
      </main>
    </div>

    <!-- 小屏幕复用同一份可见导航数据，避免两套权限逻辑发生偏差。 -->
    <el-drawer v-model="drawerOpen" direction="ltr" size="280px" :with-header="false" class="mobile-drawer">
      <div class="drawer-brand"><img class="workspace-brand-logo" :src="brandLogo" alt="润商网络" width="38" height="38" /><strong>润商网络</strong><button class="icon-control" type="button" aria-label="关闭导航" @click="drawerOpen = false"><AppIcon name="chevron" :size="18" /></button></div>
      <nav class="drawer-nav" aria-label="移动端导航">
        <RouterLink v-for="item in visiblePrimary" :key="item.to" :to="item.to" :class="{ active: isActive(item.to) }" :aria-current="isActive(item.to) ? 'page' : undefined" @click="drawerOpen = false">
          <AppIcon :name="item.icon" :size="18" />{{ item.label }}
        </RouterLink>
      </nav>
    </el-drawer>
  </div>
</template>
