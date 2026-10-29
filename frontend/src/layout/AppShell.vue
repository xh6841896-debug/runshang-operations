<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import ArtPageBoundary from "../components/art/ArtPageBoundary.vue";
import { translateUi } from "../locales";
// 语言只作用于日期和操作提示，不改变业务状态值、记录正文或提交数据。

import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { provideWorkspaceTrail, workspaceSection } from '../composables/useWorkspaceNavigation';
import WorkspaceBreadcrumbs from '../components/workspace/WorkspaceBreadcrumbs.vue';
import PageState from '../components/PageState.vue';
import AccountMenu from '../components/workspace/AccountMenu.vue';
import WorkspaceSearch from '../components/workspace/WorkspaceSearch.vue';
import WorkspaceNotifications from '../components/workspace/WorkspaceNotifications.vue';
import ArtIcon from '../components/art/ArtIcon.vue';
import ArtSidebar from '../components/art/ArtSidebar.vue';
import ArtWorkTabs from '../components/art/ArtWorkTabs.vue';
import ArtSettingsPanel from '../components/art/ArtSettingsPanel.vue';
import ArtCommunications from '../components/art/ArtCommunications.vue';
import { artGroups, artNavigation, visibleArtNavigation } from '../components/art/navigation';
import { useAuthStore } from '../stores/auth';
import { useArtPreferences } from '../composables/useArtPreferences';
import { useArtLabels } from '../composables/useArtLabels';
import { toggleArtTheme } from '../composables/useArtTheme';
import BrandLogo from '../components/BrandLogo.vue';

/** Art 外壳统一导航与外观，业务路由、员工会话和服务端权限仍由原系统管理。 */
const route=useRoute(),router=useRouter(),auth=useAuthStore(),p=useArtPreferences(),t=useArtLabels();
provideWorkspaceTrail();
const drawerOpen=ref(false),settingsOpen=ref(false),searchOpen=ref(false),communicationOpen=ref(false),helpOpen=ref(false),quickOpen=ref(false),languageOpen=ref(false);
const signingOut=ref(false),logoutError=ref(''),group=ref('workspace'),progress=ref(false),fullscreen=ref(false),searchTrigger=ref<HTMLButtonElement>();
const mobileMedia=window.matchMedia('(max-width: 760px)'),mobile=ref(mobileMedia.matches);
function mobileChanged(event:MediaQueryListEvent){mobile.value=event.matches;drawerOpen.value=false;}
const visiblePrimary=computed(()=>visibleArtNavigation(auth.can,auth.user?.roles));
const groups=computed(()=>artGroups.filter(g=>visiblePrimary.value.some(item=>item.group===g.id)));
const transition=computed(()=>!p.value.motion?'art-none':'art-'+p.value.pageTransition);
const darkMedia=window.matchMedia('(prefers-color-scheme: dark)'),systemDark=ref(darkMedia.matches);
const dark=computed(()=>p.value.theme==='dark'||p.value.theme==='system'&&systemDark.value);
function darkChanged(event:MediaQueryListEvent){systemDark.value=event.matches;}
watch(()=>route.fullPath,()=>{drawerOpen.value=false;searchOpen.value=false;communicationOpen.value=false;quickOpen.value=false;group.value=route.path==='/templates'?'workspace':artNavigation.find(item=>item.to==='/'?route.path==='/':(route.path===item.to||route.path.startsWith(item.to+'/')))?.group||'system';},{immediate:true});
// 消费旧设置链接的展示参数，关闭抽屉后不会因刷新再次自动打开。
watch(()=>route.query.preferences,value=>{if(value==='workspace'){settingsOpen.value=true;const query={...route.query};delete query.preferences;void router.replace({query});}},{immediate:true});
function closeSearch(){searchOpen.value=false;void nextTick(()=>searchTrigger.value?.focus());}
function collapse(){if(window.matchMedia('(max-width: 760px)').matches)drawerOpen.value=true;else p.value.sidebarCollapsed=!p.value.sidebarCollapsed;}
// 原有编辑器的 beforeunload 会拦截刷新；不用重建路由的方式跳过其草稿保护。
function refresh(){window.location.reload();}
function shortcut(event:KeyboardEvent){
 const target=event.target as HTMLElement,command=(event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k';
 if(!auth.can('project:read')||target.closest('[role="dialog"],input[type="password"]'))return;
 if(!command&&(event.key!=='/'||event.ctrlKey||event.metaKey||event.altKey||target.closest('input,textarea,select,[contenteditable="true"]')))return;
 event.preventDefault();searchOpen.value=!searchOpen.value;
}
async function enterFullscreen(){try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{ElMessage.error(translateUi("当前浏览器暂不支持全屏，请使用浏览器全屏菜单。"));}}
function fullscreenChanged(){fullscreen.value=Boolean(document.fullscreenElement);}
// 进度来自真实导航生命周期；错误和取消导航也会结束，不用计时器伪造加载完成。
const removeBefore=router.beforeEach(()=>{progress.value=true;}),removeAfter=router.afterEach(()=>{progress.value=false;}),removeError=router.onError(()=>{progress.value=false;});
onMounted(()=>{window.addEventListener('keydown',shortcut);document.addEventListener('fullscreenchange',fullscreenChanged);mobileMedia.addEventListener('change',mobileChanged);darkMedia.addEventListener('change',darkChanged);});
onUnmounted(()=>{window.removeEventListener('keydown',shortcut);document.removeEventListener('fullscreenchange',fullscreenChanged);mobileMedia.removeEventListener('change',mobileChanged);darkMedia.removeEventListener('change',darkChanged);removeBefore();removeAfter();removeError();});
async function signOut(locked=false){
 signingOut.value=true;logoutError.value='';const redirect=route.fullPath;
 // 锁屏复用服务端撤销会话，再要求重新认证；浏览器不保存密码或解锁凭证。
 try{await auth.logout();await router.push(locked?{name:'login',query:{reason:'locked',redirect}}:{name:'login'});}catch{logoutError.value='退出尚未完成，请重试。';}finally{signingOut.value=false;}
}
</script>
<template>
 <main v-if="signingOut||logoutError" class="art-logout"><BrandLogo /><PageState v-if="signingOut" kind="loading" :title="$t('正在退出登录')" /><PageState v-else kind="error" :title="$t('退出登录未完成')" :description="$t(logoutError)"><button class="primary-action" @click="signOut()">{{ $t("重试退出") }}</button></PageState></main>
 <div v-else class="workspace-shell art-workspace" :data-layout="p.menuLayout" :data-collapsed="p.sidebarCollapsed" :data-menu-style="p.menuStyle" :data-motion="p.motion?'on':'off'">
  <a class="skip-link" href="#mainContent">{{ $t("跳到主要内容") }}</a><div v-if="p.showProgress&&progress" class="art-navigation-progress" role="progressbar" :aria-label="$t('页面加载中')"></div>
  <aside v-if="p.menuLayout!=='horizontal'" class="art-sidebar" :aria-label="$t('系统导航')"><ArtSidebar :items="visiblePrimary" :group="group" @group="group=$event" /></aside>
  <div class="art-main">
   <header class="art-header"><div class="art-header-left"><RouterLink v-if="p.menuLayout==='horizontal'" to="/" class="art-header-brand"><BrandLogo /></RouterLink><button v-if="p.showMenuButton||mobile" class="art-icon-button art-menu-control" :aria-label="mobile?$t('打开导航'):t(p.sidebarCollapsed?'展开导航':'收起导航')" :aria-expanded="mobile?drawerOpen:!p.sidebarCollapsed" @click="collapse"><ArtIcon name="menu" /></button><button v-if="p.showRefreshButton" class="art-icon-button art-refresh-control" :aria-label="t('刷新页面')" @click="refresh"><ArtIcon name="refresh" /></button>
    <el-popover v-if="p.showFastEnter" v-model:visible="quickOpen" trigger="click" placement="bottom-start" :width="340" :show-arrow="false"><template #reference><button class="art-icon-button art-quick-control" :aria-label="t('快捷入口')"><ArtIcon name="apps" /></button></template><div class="art-quick-grid"><RouterLink v-for="item in visiblePrimary" :key="item.to" :to="item.to" @click="quickOpen=false"><ArtIcon :name="item.icon" :size="24" /><span>{{t(item.label)}}</span></RouterLink></div></el-popover>
    <WorkspaceBreadcrumbs v-if="p.showBreadcrumb&&!['horizontal','mixed'].includes(p.menuLayout)" />
   </div>
   <nav v-if="p.menuLayout==='horizontal'" class="art-header-menu" :aria-label="$t('水平导航')"><RouterLink v-for="item in visiblePrimary" :key="item.to" :to="item.to" :class="{active:item.to==='/'?route.path==='/':(route.path===item.to||route.path.startsWith(item.to+'/'))}"><ArtIcon :name="item.icon" :size="17" /><span>{{t(item.label)}}</span></RouterLink></nav>
   <nav v-else-if="p.menuLayout==='mixed'" class="art-header-menu" :aria-label="$t('混合导航')"><button v-for="g in groups" :key="g.id" :class="{active:group===g.id}" @click="group=g.id">{{t(g.label)}}</button></nav>
   <div class="art-header-right"><button v-if="p.showSearch&&auth.can('project:read')" ref="searchTrigger" class="art-search-button" :aria-label="t('搜索')+$t('工作空间')" aria-keyshortcuts="Control+k Meta+k /" @click="searchOpen=true"><ArtIcon name="search" :size="16" /><span>{{t('搜索')}}</span><kbd>Ctrl K</kbd></button><button v-if="p.showFullscreen" class="art-icon-button art-fullscreen-control" :aria-label="t('全屏')" :aria-pressed="fullscreen" @click="enterFullscreen"><ArtIcon name="fullscreen" /></button>
    <el-popover v-if="p.showLanguage" v-model:visible="languageOpen" trigger="click" :width="120" placement="bottom-end" :show-arrow="false"><template #reference><button class="art-icon-button art-language-control" :aria-label="t('语言')"><ArtIcon name="translate" /></button></template><div class="art-popup-list"><button :class="{active:p.locale==='zh'}" @click="p.locale='zh';languageOpen=false">{{ $t("简体中文 ") }}<span v-if="p.locale==='zh'">✓</span></button><button :class="{active:p.locale==='en'}" @click="p.locale='en';languageOpen=false">English <span v-if="p.locale==='en'">✓</span></button></div></el-popover>
    <WorkspaceNotifications v-if="p.showNotification&&auth.can('project:read')" /><button v-if="p.showCommunication&&auth.can('project:read')" class="art-icon-button art-chat-control" :aria-label="t('项目沟通')" @click="communicationOpen=true"><ArtIcon name="message" /></button><button class="art-icon-button art-settings-control" :aria-label="t('系统设置')" @click="settingsOpen=true"><ArtIcon name="settings" /></button><button v-if="p.showThemeToggle" class="art-icon-button" :aria-label="t('切换主题')" @click="toggleArtTheme($event)"><ArtIcon :name="dark?'sun':'moon'" /></button><AccountMenu @logout="signOut()" @lock="signOut(true)" @help="helpOpen=true" /></div>
   </header>
   <ArtWorkTabs v-if="p.showTabs" />
   <main id="mainContent" class="workspace-content art-content" tabindex="-1"><RouterView v-slot="{Component,route:pageRoute}"><Transition :name="transition" mode="out-in"><ArtPageBoundary :key="pageRoute.path"><component :is="Component" :key="String(pageRoute.name).startsWith('settings')?'settings':pageRoute.path" /></ArtPageBoundary></Transition></RouterView></main>
   <footer class="art-page-footer">{{ $t("培训及会展项目管理系统") }}</footer>
  </div>
  <div v-if="p.watermark" class="art-watermark" aria-hidden="true"><span v-for="n in 12" :key="n">{{auth.user?.displayName||auth.user?.username}}</span></div>
  <el-drawer v-model="drawerOpen" direction="ltr" size="260px" :with-header="false" class="art-mobile-drawer"><button class="art-icon-button art-mobile-close" :aria-label="$t('关闭导航')" @click="drawerOpen=false"><ArtIcon name="close" /></button><ArtSidebar :items="visiblePrimary" :group="group" mobile @navigate="drawerOpen=false" /></el-drawer>
  <WorkspaceSearch v-if="auth.can('project:read')&&searchOpen" :open="searchOpen" @close="closeSearch" /><ArtSettingsPanel :open="settingsOpen" @close="settingsOpen=false" /><ArtCommunications v-if="auth.can('project:read')" :open="communicationOpen" @close="communicationOpen=false" />
  <el-dialog v-model="helpOpen" :title="$t('工作空间使用帮助')" width="min(560px, calc(100vw - 32px))"><div class="art-help"><p>{{ $t("从侧栏进入项目、活动、任务或材料列表。菜单和可执行操作会按本人权限显示。") }}</p><p><kbd>Ctrl / ⌘ K</kbd>{{ $t(" 或 ") }}<kbd>/</kbd>{{ $t(" 打开搜索，") }}<kbd>Esc</kbd>{{ $t(" 关闭浮层。标签页可快速回到已访问的位置，右键可批量关闭。") }}</p><p>{{ $t("右上角齿轮调整主题、菜单、标签和动效；头像菜单进入个人资料、密码与登录设备。") }}</p><p>{{ $t("消息铃铛显示本人待处理事项，沟通入口进入有权查看的项目沟通记录。锁屏会结束当前登录，重新认证后回到原页面。") }}</p></div></el-dialog>
 </div>
</template>
