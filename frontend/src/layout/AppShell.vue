<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import AppIcon from "../components/AppIcon.vue";
import PageState from "../components/PageState.vue";
import AccountMenu from "../components/workspace/AccountMenu.vue";
import WorkspaceSearch from "../components/workspace/WorkspaceSearch.vue";
import WorkspaceNotifications from "../components/workspace/WorkspaceNotifications.vue";
import { useAppearancePreferences } from "../composables/useAppearancePreferences";
import brandIcon from "../assets/brand-logo-transparent.png";
import brandLogo from "../assets/company-logo.png";
import { useAuthStore } from "../stores/auth";
import { useInterfaceMotion } from "../composables/useInterfaceMotion";

/** 工作空间保留真实路由和授权导航；页面过渡不缓存旧页面，登出和失效会话仍立即卸载业务内容。 */
const route = useRoute(), router = useRouter(), auth = useAuthStore();
const appearance=useAppearancePreferences(), linear=computed(()=>appearance.value==='linear');
// 只接受设置页传来的固定标记，不把用户输入解析成任意返回地址。
const returningToSettings=computed(()=>['identity','templates','audit','recycle-bin'].includes(String(route.name)) && route.query.fromSettings==='1');
const drawerOpen = ref(false), sidebarCollapsed = ref(false), searchOpen = ref(false);
const signingOut = ref(false), logoutError = ref("");
const searchTrigger = ref<HTMLButtonElement>(), sidebarSearchTrigger = ref<HTMLButtonElement>();
/** 搜索关闭后把焦点交还触发按钮，键盘用户可以继续导航。 */
function closeSearch() { searchOpen.value=false; void nextTick(()=>{const trigger=linear.value && window.matchMedia("(min-width:761px)").matches ? sidebarSearchTrigger.value : searchTrigger.value;trigger?.focus();}); }
const { motionEnabled } = useInterfaceMotion();
const primaryItems = [
  {to:"/",label:"工作台",icon:"grid",permission:""},
  {to:"/projects",label:"项目管理",icon:"folder",permission:"project:read"},
  {to:"/resources",label:"共享资源",icon:"users",permission:"resource:read"},
  // 沿用现场操作约定：完整授权的导航中赛事大屏位于第五项，各入口仍按权限显示。
  {to:"/templates",label:"项目类型",icon:"layers",permission:"template:manage"},
  {to:"/races",label:"赛事大屏",icon:"flag",permission:"race:read"},
];
const visiblePrimary = computed(()=>primaryItems.filter(item=>!item.permission || auth.can(item.permission)));
const pageTitle = computed(()=>route.meta.title || "工作台");
function isActive(path: string) { return path === "/" ? route.path === "/" : route.path.startsWith(path); }
watch(()=>route.fullPath,()=>{drawerOpen.value=false;searchOpen.value=false;});
/** 快捷键只在非输入区工作，不劫持密码输入、编辑器或已有弹窗。 */
function shortcut(event: KeyboardEvent) {
  const target=event.target as HTMLElement;
  if(event.key!=="/" || event.ctrlKey || event.metaKey || event.altKey || target.closest("input,textarea,select,[contenteditable='true'],[role='dialog']") || !auth.can("project:read")) return;
  event.preventDefault();searchOpen.value=true;
}
onMounted(()=>window.addEventListener("keydown",shortcut));
onUnmounted(()=>window.removeEventListener("keydown",shortcut));
async function signOut() {
  signingOut.value=true;logoutError.value="";
  try{await auth.logout();await router.push({name:"login"});}
  catch{logoutError.value="退出尚未完成，请重试。";}
  finally{signingOut.value=false;}
}
</script>
<template>
  <!-- 退出时卸载业务页面，仅展示品牌与操作状态；失败后只允许重试，不恢复敏感内容。 -->
  <main v-if="signingOut || logoutError" class="logout-page" aria-label="退出登录">
    <section class="logout-card">
      <div class="logout-brand"><img class="workspace-brand-logo" :src="brandLogo" alt="润商网络" width="5398" height="1506" /><span><small>培训及会展项目管理系统</small></span></div>
      <PageState v-if="signingOut" kind="loading" title="正在退出登录" description="请稍候，即将返回登录页。" />
      <PageState v-else kind="error" title="退出登录未完成" :description="logoutError"><button type="button" class="primary-action" @click="signOut">重试退出</button></PageState>
    </section>
  </main>
  <div v-else class="workspace-shell" :class="{'sidebar-collapsed':sidebarCollapsed,'linear-workspace':linear}" :data-motion="motionEnabled ? 'on' : 'off'">
    <a class="skip-link" href="#mainContent">跳到主要内容</a>
    <aside class="workspace-sidebar" aria-label="系统导航">
      <div v-if="linear" class="workspace-brand-compact"><img :src="brandIcon" alt="润商网络" width="32" height="32" /><span><strong>润商网络</strong><small>培训及会展项目管理系统</small></span></div><div v-else class="sidebar-brand"><img class="workspace-brand-logo" :src="brandLogo" alt="润商网络" width="5398" height="1506" /><span><small>培训及会展项目管理系统</small></span></div>
      <button v-if="linear && auth.can('project:read')" ref="sidebarSearchTrigger" class="sidebar-search" aria-label="搜索工作空间" @click="searchOpen=true"><AppIcon name="search" :size="16" /><span>搜索工作空间</span><kbd>/</kbd></button>
      <nav class="sidebar-nav"><span class="nav-section">工作空间</span><RouterLink v-for="item in visiblePrimary" :key="item.to" :to="item.to" :class="{active:isActive(item.to)}" :aria-label="item.label" :title="item.label" :aria-current="isActive(item.to) ? 'page' : undefined"><AppIcon :name="item.icon" :size="18" /><span>{{ item.label }}</span></RouterLink></nav>
      <div class="sidebar-system"><RouterLink to="/settings" class="sidebar-settings" :class="{active:isActive('/settings')}" aria-label="系统设置" title="系统设置" :aria-current="isActive('/settings') ? 'page' : undefined"><AppIcon name="settings" :size="18" /><span>系统设置</span></RouterLink></div><div class="sidebar-bottom"><div v-if="linear" class="sidebar-account"><AccountMenu @logout="signOut" /></div><button class="sidebar-collapse" :aria-label="sidebarCollapsed ? '展开导航' : '收起导航'" :aria-expanded="!sidebarCollapsed" @click="sidebarCollapsed=!sidebarCollapsed"><AppIcon name="chevron" :size="16" /><span>{{ sidebarCollapsed ? '展开导航' : '收起导航' }}</span></button></div>
    </aside>
    <div class="workspace-main"><header class="workspace-header"><div class="header-leading"><button class="icon-control mobile-nav-trigger" aria-label="打开导航" @click="drawerOpen=true"><AppIcon name="menu" /></button><RouterLink v-if="returningToSettings" class="header-settings-return" :to="{path:'/settings',query:{section:'management'}}">← 返回系统设置</RouterLink><RouterLink v-else-if="linear" to="/" class="header-home-link">工作空间</RouterLink><span v-else class="header-workspace-name">培训及会展项目管理系统</span><AppIcon class="breadcrumb-divider" name="chevron" :size="14" /><strong>{{ pageTitle }}</strong></div><div class="header-actions"><button v-if="auth.can('project:read')" ref="searchTrigger" :class="{'header-search-secondary':linear}" class="workspace-search-trigger" aria-label="搜索工作空间" @click="searchOpen=true"><AppIcon name="search" :size="17" /><span>搜索项目、资源…</span></button><WorkspaceNotifications v-if="auth.can('project:read')" /><div class="header-account"><AccountMenu @logout="signOut" /></div></div></header>
      <main id="mainContent" class="workspace-content" tabindex="-1"><RouterView v-slot="{ Component, route: pageRoute }"><Transition name="workspace-route" mode="out-in"><component :is="Component" :key="pageRoute.path" /></Transition></RouterView></main>
    </div>
    <el-drawer v-model="drawerOpen" direction="ltr" size="280px" :with-header="false" class="mobile-drawer"><div class="drawer-brand"><img class="workspace-brand-logo" :src="brandLogo" alt="润商网络" width="5398" height="1506" /><button class="icon-control" aria-label="关闭导航" @click="drawerOpen=false"><AppIcon name="chevron" :size="18" /></button></div><nav class="drawer-nav" aria-label="移动端导航"><RouterLink v-for="item in visiblePrimary" :key="item.to" :to="item.to" :class="{active:isActive(item.to)}" @click="drawerOpen=false"><AppIcon :name="item.icon" :size="18" />{{ item.label }}</RouterLink><RouterLink to="/settings" @click="drawerOpen=false"><AppIcon name="settings" :size="18" />系统设置</RouterLink></nav></el-drawer>
    <WorkspaceSearch v-if="auth.can('project:read') && searchOpen" :open="searchOpen" @close="closeSearch" />
  </div>
</template>
<style scoped>
/* 独立退出页沿用系统品牌与通用状态样式，在桌面和窄屏都保持居中、可读。 */
.logout-page { min-height:100dvh; display:grid; place-items:center; padding:24px; background:var(--rs-canvas); }
.logout-card { width:min(100%,420px); padding:28px 28px 24px; border:1px solid var(--rs-border); border-radius:var(--rs-radius-lg); background:var(--rs-surface); box-shadow:0 8px 32px #172b4208; }
.logout-brand { display:flex; align-items:center; justify-content:center; gap:10px; padding-bottom:24px; border-bottom:1px solid var(--rs-border); }
.logout-brand img { width:40px; height:40px; object-fit:contain; }
.logout-brand small { display:block; }
.logout-brand small { margin-top:2px; color:var(--rs-text-secondary); font-size:12px; }
.logout-card :deep(.page-state) { min-height:0; padding:28px 0 4px; }
.logout-card :deep(.page-state h2) { font-size:17px; }
.logout-card :deep(.page-state p) { font-size:13px; }
.logout-card :deep(.state-actions) { width:100%; margin-top:20px; }
.logout-card .primary-action { width:100%; min-height:42px; }
/* 侧栏只承载业务导航，账号与安全操作统一放在右上角；收起后仍保留链接名称和展开按钮。 */
.workspace-shell { grid-template-columns:216px minmax(0,1fr); transition:grid-template-columns .28s cubic-bezier(.2,.8,.2,1); }
.workspace-sidebar { width:auto; min-width:0; background:#f8fafc; border-right:1px solid var(--rs-border); padding:26px 16px 18px; display:flex; flex-direction:column; }
.workspace-main { margin-left:0; min-width:0; }
.sidebar-brand { padding:0 0 32px; gap:10px; }
.sidebar-brand small { font-size:10px; margin-top:4px; }
.sidebar-nav { display:flex; flex-direction:column; flex:0 0 auto; gap:4px; margin-top:16px; }
.sidebar-nav a { min-height:44px; border-radius:7px; margin-bottom:5px; font-size:13px; gap:12px; padding-inline:12px; }
/* 文字淡出时仍占原位，图标必须固定尺寸，不能被窄侧栏的剩余宽度压缩。 */
.sidebar-nav a > .app-icon,.sidebar-collapse > .app-icon { flex-shrink:0; }
.sidebar-nav a.active { background:#e4eff8; color:var(--rs-primary); }
.nav-section { font-size:10px; padding:6px 12px 12px; }
.sidebar-bottom { margin-top:auto; padding-top:16px; }
.sidebar-collapse { display:flex; margin:0; width:100%; justify-content:flex-start; padding-left:10px; }
.workspace-header { height:64px; min-height:64px; padding:0 32px; background:white; border-bottom:1px solid var(--rs-border); }
.header-leading { font-size:12px; gap:14px; min-width:0; }
.header-leading strong { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.header-workspace-name { color:var(--rs-text-secondary); white-space:nowrap; }
.breadcrumb-divider { color:var(--rs-text-secondary); flex-shrink:0; }
.workspace-content { padding:30px 32px 36px; }
.workspace-search-trigger { display:flex; gap:9px; align-items:center; background:#f8fafc; border:1px solid var(--rs-border); border-radius:7px; color:var(--rs-text-secondary); padding:8px 12px; cursor:pointer; font-size:12px; transition:border-color .18s,background .18s; }
.workspace-search-trigger:hover { border-color:var(--rs-primary); background:#eef5fb; }
.header-actions { flex-shrink:0; }
.header-account :deep(.account-control) { padding:4px 8px; background:transparent; border-color:transparent; }
.header-account :deep(.account-copy) { text-align:left; max-width:120px; }
.header-account :deep(.account-copy strong) { font-size:12px; }
.header-account :deep(.account-copy small) { display:block; color:var(--rs-text-secondary); font-size:10px; margin-top:2px; }
.header-account :deep(.account-avatar) { border-radius:50%; }
.workspace-shell.sidebar-collapsed { grid-template-columns:76px minmax(0,1fr); }


@media (max-width:1100px) {
  .header-workspace-name,.breadcrumb-divider { display:none; }
  .workspace-search-trigger { padding:8px; }
  .workspace-search-trigger span { display:none; }
}
@media (max-width:1000px) {
  .workspace-content { padding:24px; }
  .workspace-header { padding-inline:24px; }
}
@media (max-width:760px) {
  .workspace-shell,.workspace-shell.sidebar-collapsed { display:block; }
  .mobile-nav-trigger { display:inline-grid; }
  .workspace-sidebar { display:none; }
  .workspace-header { padding:0 16px; gap:8px; }
  .workspace-content { padding:22px 16px 32px; }
  .header-account :deep(.account-control) { padding:4px; background:none; border:0; }
  .header-account :deep(.account-copy),.header-account :deep(.account-control > svg) { display:none; }
  .header-actions { gap:8px; }
  .header-leading { gap:8px; }
}
/* 设置紧随业务导航，账号操作留在侧栏尾部；功能入口不再贴在整页最底端。 */
.sidebar-system{margin-top:16px;padding-top:12px;border-top:1px solid var(--rs-border)}.header-settings-return{font-size:12px;color:var(--rs-primary);white-space:nowrap}
/* 设置入口和收起导航共用底部区域，收起后保留可访问名称。 */
.sidebar-settings{display:flex;align-items:center;gap:12px;padding:10px;border-radius:6px;font-size:13px;color:var(--rs-text-secondary)}.sidebar-settings:hover,.sidebar-settings.active{background:var(--rs-primary-soft);color:var(--rs-primary)}.sidebar-settings .app-icon{flex-shrink:0}.sidebar-collapsed .sidebar-settings{justify-content:center}.sidebar-collapsed .sidebar-settings span{display:none}
/* 完整横向原图按容器等比缩放，收起侧栏也不裁切公司文字。 */
.sidebar-brand,.logout-brand { flex-direction:column; align-items:flex-start; }
.sidebar-brand .workspace-brand-logo { width:100%; height:auto; transition:width .28s ease; }
.sidebar-brand small { font-size:12px; letter-spacing:0; white-space:normal; line-height:1.6; }
.logout-brand { align-items:center; }.logout-brand img { width:200px; height:auto; }
.drawer-brand .workspace-brand-logo { width:180px; height:auto; }
</style>
