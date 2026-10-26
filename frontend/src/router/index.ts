import { createRouter, createWebHistory, type RouteRecordRaw, type RouteLocationNormalized } from "vue-router";
import { appBase } from "../app-path";
import { pinia } from "../stores";
import { useAuthStore } from "../stores/auth";
import { preferredHome } from "../composables/useUserPreferences";

// 扩展路由元数据：页面标题用于工作区页头，permission 用于前端导航体验。
declare module "vue-router" {
  interface RouteMeta {
    public?: boolean;
    title?: string;
    permission?: string;
    description?: string;
    section?: string;
  }
}

// 业务页面按需加载；审计页面复用已有的身份与项目只读查询接口。
export const routes: RouteRecordRaw[] = [
  { path: "/participant/:token", name: "public-binding", component: () => import("../views/PublicParticipantView.vue"), meta: { public: true, title: "确认报名身份" } },
  { path: "/check-in/:token", name: "public-checkin", component: () => import("../views/PublicParticipantView.vue"), meta: { public: true, title: "活动签到" } },
  { path: "/wechat-error", name: "public-wechat-error", component: () => import("../views/PublicWechatErrorView.vue"), meta: { public: true, title: "微信识别" } },
  {
    path: "/registration/:token",
    name: "public-registration",
    component: () => import("../views/PublicRegistrationView.vue"),
    meta: { public: true, title: "企业报名" },
  },
  {
    path: "/login",
    name: "login",
    component: () => import("../views/LoginView.vue"),
    meta: { public: true, title: "内部员工登录" },
  },
  {
    path: "/",
    component: () => import("../layout/AppShell.vue"),
    children: [
      { path: "", name: "dashboard", component: () => import("../views/DashboardView.vue"), meta: { title: "工作台" } },
      {
        path: "projects",
        name: "projects",
        component: () => import("../views/ProjectsView.vue"),
        meta: { title: "项目管理", permission: "project:read" },
      },
      { path: "projects/:id", name: "project-detail", component: () => import("../views/ProjectDetailView.vue"), meta: { title: "项目详情", permission: "project:read" } },
      // 列表和详情分别拥有模块地址，组件继续复用原项目接口及授权，刷新也不会切换到项目管理。
      ...(["activities", "tasks", "materials"] as const).map(kind => ({
        path: kind, name: kind, component: () => import("../views/WorkflowCenterView.vue"), props: { kind },
        meta: { title: { activities: "活动管理", tasks: "任务中心", materials: "材料中心" }[kind], permission: "project:read" },
      })),
      ...(["activities", "tasks", "materials"] as const).flatMap(kind => [
        { path: `${kind}/:project`, name: `${kind}-project`, component: () => import("../views/WorkflowRecordView.vue"), props: { kind }, meta: { section: kind, title: { activities: "活动安排", tasks: "项目任务", materials: "项目材料" }[kind], permission: "project:read" } },
        { path: `${kind}/:project/:${kind === "activities" ? "activity" : "record"}`, name: `${kind}-detail`, component: () => import("../views/WorkflowRecordView.vue"), props: { kind }, meta: { section: kind, title: { activities: "活动详情", tasks: "任务详情", materials: "材料详情" }[kind], permission: "project:read" } },
      ]),
      // 共享资源的历史记录沿用资源入口；查看关联项目和活动后可回到原资源及筛选位置。
      { path: "resources/:resource/projects/:id", name: "resource-project-detail", component: () => import("../views/ProjectDetailView.vue"), meta: { section: "resources", title: "关联项目", permission: "project:read" } },
      { path: "resources/:resource/activities/:project/:activity", name: "resource-activity-detail", component: () => import("../views/WorkflowRecordView.vue"), props: { kind: "activities" }, meta: { section: "resources", title: "历史活动", permission: "project:read" } },
      ...["activities/:project/:activity", "resources/:resource/activities/:project/:activity"].flatMap((path, index) => [
        { path: `${path}/registration-design`, name: `workspace-registration-design-${index}`, component: () => import("../views/RegistrationDesignerView.vue"), props: (route: RouteLocationNormalized) => ({ key: route.path }), meta: { section: index ? "resources" : "activities", title: "报名页面设计", permission: "project:read" } },
        { path: `${path}/venue-layout`, name: `workspace-venue-layout-${index}`, component: () => import("../views/VenueLayoutView.vue"), props: (route: RouteLocationNormalized) => ({ key: route.path }), meta: { section: index ? "resources" : "activities", title: "场地布置", permission: "project:read" } },
      ]),
      // 页面设计与场地方案单独进入；路径作为实例键，切换活动时不会复用未保存的编辑器状态。
      { path: "projects/:project/activities/:activity/registration-design", name: "registration-design", component: () => import("../views/RegistrationDesignerView.vue"), props: (route: RouteLocationNormalized) => ({ key: route.path }), meta: { title: "报名页面设计", permission: "project:read" } },
      { path: "projects/:project/activities/:activity/venue-layout", name: "activity-venue-layout", component: () => import("../views/VenueLayoutView.vue"), props: (route: RouteLocationNormalized) => ({ key: route.path }), meta: { title: "活动场地布置", permission: "project:read" } },
      { path: "resources/:id/layout", name: "venue-layout", component: () => import("../views/VenueLayoutView.vue"), props: (route: RouteLocationNormalized) => ({ key: route.path }), meta: { title: "场地底图与布置", permission: "resource:read" } },
      // 场次入口与控制台在工作区内，独立播放路由使用同样的员工权限但不加载后台外壳。
      { path: "races", name: "races", component: () => import("../views/RacesView.vue"), meta: { title: "赛事大屏", permission: "race:read" } },
      { path: "races/:id", name: "race-control", component: () => import("../views/RaceControlView.vue"), meta: { title: "比赛控制台", permission: "race:read" } },
      { path: "resources", name: "resources", component: () => import("../views/ResourcesView.vue"), meta: { title: "共享资源", permission: "resource:read" } },
      {
        path: "templates",
        name: "templates",
        component: () => import("../views/TemplatesView.vue"),
        meta: { title: "项目类型", permission: "template:manage" },
      },
      {
        path: "admin/identity",
        name: "identity",
        component: () => import("../views/IdentityView.vue"),
        meta: { title: "组织与权限", permission: "identity:manage" },
      },
      // 回收站细分权限由页面和服务端按记录类型复核，不扩大现有管理范围。
      { path: "recycle-bin", name: "recycle-bin", component: () => import("../views/RecycleBinView.vue"), meta: { title: "回收站" } },
      { path: "account/security", name: "personal-security", component: () => import("../views/PersonalSecurityView.vue"), meta: { title: "账号与密码" } },
      // 每位员工可管理本人工作习惯，系统管理入口继续按原权限限制。
      { path: "settings", name: "settings", component: () => import("../views/SettingsView.vue"), meta: { title: "系统设置" } },
      // 账号页嵌入同一设置布局，刷新和浏览器返回均可保留设置分类；旧改密路由继续兼容。
      { path: "settings/security", name: "settings-security", component: () => import("../views/SettingsView.vue"), meta: { title: "账号与密码" } },
      {
        path: "audit",
        name: "audit",
        component: () => import("../views/AuditView.vue"),
        meta: { title: "审计记录", permission: "audit:read" },
      },
      {
        path: "states",
        name: "states",
        component: () => import("../views/StateLibraryView.vue"),
        meta: { title: "页面状态" },
      },
      { path: "forbidden", name: "forbidden", component: () => import("../views/ForbiddenView.vue"), meta: { title: "无访问权限" } },
    ],
  },
  { path: "/race-display/:id", name: "race-display", component: () => import("../views/RaceDisplayView.vue"), meta: { title: "赛事播放", permission: "race:read" } },
  // 未知地址保留原路径并明确提示，避免静默跳转掩盖失效链接；页面不包含业务数据。
  { path: "/:pathMatch(.*)*", name: "not-found", component: () => import("../views/NotFoundView.vue"), meta: { public: true, title: "页面不存在" } },
];

const router = createRouter({
  // 与静态资源使用同一部署目录，RouterLink 和刷新后的登录跳转不会脱离 /hwpx/。
  history: createWebHistory(appBase()),
  routes,
  // 同一项目切换业务页签保留位置，浏览器返回恢复历史位置。
  scrollBehavior: (to, from, saved) => saved || (to.path === from.path || String(to.name).startsWith("settings") && String(from.name).startsWith("settings") ? false : { top: 0 }),
});

/**
 * 全局导航守卫先恢复会话，再处理登录跳转和菜单级权限提示。
 * 这里的权限判断只减少无效导航，真正的数据访问仍由后端授权。
 */
router.beforeEach(async (to) => {
  // 外部参会流程只使用自己的活动凭证及微信身份，不恢复员工账号或进入后台导航。
  if (["public-registration", "public-binding", "public-checkin", "public-wechat-error"].includes(String(to.name))) return true;
  const auth = useAuthStore(pinia);
  await auth.bootstrap();
  if (to.meta.public) {
    if (to.name === "login" && auth.authenticated) return preferredHome();
    return true;
  }
  if (!auth.authenticated) {
    return { name: "login", query: { redirect: to.fullPath } };
  }
  // 临时密码账号只能进入本人改密页，后端对全部 API 独立实施相同限制。
  if (auth.user?.passwordChangeRequired && to.name !== "personal-security") return { name: "personal-security" };
  if (to.name === "identity" && !auth.user?.roles.includes("SYSTEM_ADMIN")) return { name: "forbidden" };
  if (to.meta.permission && !auth.can(to.meta.permission)) {
    return { name: "forbidden" };
  }
  return true;
});

// 标签页只展示产品名称，具体页面名称由工作区页头提供。
router.afterEach(() => {
  document.title = "培训及会展项目管理系统";
});

export default router;
