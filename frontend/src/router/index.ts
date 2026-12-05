import { translateUi } from "../locales";
import { createRouter, createWebHistory, type RouteRecordRaw, type RouteLocationNormalized } from "vue-router";
import ServerErrorView from "../views/ServerErrorView.vue";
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
  // 500 页静态加载，懒加载业务分包失败时仍有可用恢复入口。
  {path:'/500',name:'server-error',component:ServerErrorView,meta:{public:true,title:'服务异常'}},
  {path:'/404',name:'explicit-not-found',component:()=>import('../views/NotFoundView.vue'),meta:{public:true,title:'页面不存在'}},
  {path:"/survey/:token",name:"public-survey",component:()=>import("../views/PublicSurveyView.vue"),meta:{public:true,title:"活动评价问卷"}},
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
      ...(["activities", "tasks"] as const).map(kind => ({
        path: kind, name: kind, component: () => import("../views/WorkflowCenterView.vue"), props: { kind },
        meta: { title: { activities: "活动管理", tasks: "任务中心" }[kind], permission: "project:read" },
      })),
      // 三种文件视图共用工作台和导航标签。旧文件地址保留目录、筛选与回收站状态。
      { path: "materials", name: "materials", component: () => import("../views/MaterialFilesWorkspaceView.vue"), meta: { title: "材料与文件" } },
      { path: "files", redirect: to => ({ name: "materials", query: { ...to.query, view: "files" }, hash: to.hash }) },
      ...(["activities", "tasks", "materials"] as const).flatMap(kind => [
        { path: `${kind}/:project`, name: `${kind}-project`, component: () => import("../views/WorkflowRecordView.vue"), props: { kind }, meta: { section: kind, title: { activities: "活动安排", tasks: "项目任务", materials: "项目材料" }[kind], permission: "project:read" } },
        { path: `${kind}/:project/:${kind === "activities" ? "activity" : "record"}`, name: `${kind}-detail`, component: () => import("../views/WorkflowRecordView.vue"), props: { kind }, meta: { section: kind, title: { activities: "活动详情", tasks: "任务详情", materials: "材料详情" }[kind], permission: "project:read" } },
      ]),
      // 共享资源的历史记录沿用资源入口；查看关联项目和活动后可回到原资源及筛选位置。
      { path: "resources/:resource/projects/:id", name: "resource-project-detail", component: () => import("../views/ProjectDetailView.vue"), meta: { section: "resources", title: "关联项目", permission: "project:read" } },
      { path: "resources/:resource/activities/:project/:activity", name: "resource-activity-detail", component: () => import("../views/WorkflowRecordView.vue"), props: { kind: "activities" }, meta: { section: "resources", title: "历史活动", permission: "project:read" } },
      ...["activities/:project/:activity", "resources/:resource/activities/:project/:activity"].flatMap((path, index) => [
        { path: `${path}/registration-design`, name: `workspace-registration-design-${index}`, component: () => import("../views/RegistrationDesignerView.vue"), props: (route: RouteLocationNormalized) => ({ key: route.path }), meta: { section: index ? "resources" : "activities", title: "报名页面设计", permission: "project:read" } },
      ]),
      // 页面设计与场地方案单独进入；路径作为实例键，切换活动时不会复用未保存的编辑器状态。
      { path: "projects/:project/activities/:activity/registration-design", name: "registration-design", component: () => import("../views/RegistrationDesignerView.vue"), props: (route: RouteLocationNormalized) => ({ key: route.path }), meta: { title: "报名页面设计", permission: "project:read" } },
      // 场次入口与控制台在工作区内，独立播放路由使用同样的员工权限但不加载后台外壳。
      { path: "races", name: "races", component: () => import("../views/RacesView.vue"), meta: { title: "赛事大屏", permission: "race:read" } },
      // AI 工具作为独立员工入口，任务归属由服务端校验。
      { path: "ai-images", name: "ai-images", component: () => import("../views/AiImagesView.vue"), meta: { title: "AI 生图与分层" } },
      // 独立台阶演示只使用样例，进入控制台仍要求赛事管理权限。
      { path: "races/demo/steps", name: "race-demo", component: () => import("../components/races/RaceVersionPreview.vue"), props: { demo: true }, meta: { title: "演示控制台", permission: "race:manage" } },
      { path: "races/:id", name: "race-control", component: () => import("../views/RaceControlView.vue"), meta: { title: "比赛控制台", permission: "race:read" } },
      { path: "resources", name: "resources", component: () => import("../views/ResourcesView.vue"), meta: { title: "共享资源", permission: "resource:read" } },
      {
        path: "templates",
        name: "templates",
        component: () => import("../views/TemplatesView.vue"),
        meta: { title: "项目类型", permission: "template:manage" },
      },
      // 组织管理拆为独立业务入口，历史地址保留跳转，全部继续要求管理员角色。
      {path:'admin/identity',name:'identity',redirect:'/admin/users'},
      ...([['users','employees','用户管理'],['roles','roles','角色管理'],['departments','departments','部门管理'],['logs','audit','操作日志']] as const).map(([path,section,title])=>({path:'admin/'+path,name:'identity-'+path,component:()=>import('../views/IdentityView.vue'),props:{section},meta:{title,permission:'identity:manage'}})),
      {path:'admin/positions',name:'positions',component:()=>import('../views/PositionsView.vue'),meta:{title:'岗位管理',permission:'identity:manage'}},
      // 回收站细分权限由页面和服务端按记录类型复核，不扩大现有管理范围。
      { path: "recycle-bin", name: "recycle-bin", component: () => import("../views/RecycleBinView.vue"), meta: { title: "回收站" } },
      { path: "account/security", name: "personal-security", component: () => import("../views/PersonalSecurityView.vue"), meta: { title: "账号与密码" } },
      // 个人中心仅查询当前员工，密码与设备操作复用已有认证接口。
      { path: "account/profile", name: "personal-profile", component: () => import("../views/PersonalProfileView.vue"), meta: { title: "个人中心" } },
      // 历史设置地址仅兼容跳转；个人偏好归入个人中心，管理页面保留原角色和权限守卫。
      { path: "settings", name: "settings", redirect: to => { const section=String(to.query.section||"preferences"); const admin:Record<string,string>={identity:"/admin/identity",audit:"/audit",recycle:"/recycle-bin"}; return admin[section] || (["workspace","appearance"].includes(section)?{path:"/",query:{preferences:"workspace"}}:{path:"/account/profile",query:{tab:["security","sessions","notifications"].includes(section)?section:"preferences"}}); } },
      // 普通改密入口归入个人中心；临时密码强制更新仍使用上面的独立安全路由。
      { path: "settings/security", name: "settings-security", redirect: {path:"/account/profile",query:{tab:"security"}} },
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
      {path:'result/:status(success|failure)',name:'operation-result',component:()=>import('../views/OperationResultView.vue'),meta:{title:'操作结果'}},
      {path:'403',name:'error-403',component:()=>import('../views/ForbiddenView.vue'),meta:{title:'无访问权限'}},
      { path: "forbidden", name: "forbidden", component: () => import("../views/ForbiddenView.vue"), meta: { title: "无访问权限" } },
    ],
  },
  // 独立场地工作页保留原深链接、返回上下文和员工权限守卫，不加载管理系统导航外壳。
  ...["/activities/:project/:activity", "/resources/:resource/activities/:project/:activity"].map((path, index) => ({
    path: `${path}/venue-layout`, name: `workspace-venue-layout-${index}`, component: () => import("../views/VenueLayoutView.vue"), props: (route: RouteLocationNormalized) => ({ key: route.path }), meta: { section: index ? "resources" : "activities", title: "场地布置", permission: "project:read" },
  })),
  { path: "/projects/:project/activities/:activity/venue-layout", name: "activity-venue-layout", component: () => import("../views/VenueLayoutView.vue"), props: (route: RouteLocationNormalized) => ({ key: route.path }), meta: { title: "活动场地布置", permission: "project:read" } },
  { path: "/resources/:id/layout", name: "venue-layout", component: () => import("../views/VenueLayoutView.vue"), props: (route: RouteLocationNormalized) => ({ key: route.path }), meta: { section: "resources", title: "场地底图与布置", permission: "resource:read" } },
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
  if (["public-survey", "public-registration", "public-binding", "public-checkin", "public-wechat-error"].includes(String(to.name))) return true;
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
  if (to.path.startsWith("/admin/") && !auth.user?.roles.includes("SYSTEM_ADMIN")) return { name: "forbidden" };
  // 共享资源读者可浏览已授权文件，材料清单的项目读权限单独保留。
  if (to.name === "materials" && !auth.can("project:read")) {
    if (!auth.can("resource:read")) return { name: "forbidden" };
    if (to.query.view !== "files") return { name: "materials", query: { view: "files" }, replace: true };
  }
  if (to.meta.permission && !auth.can(to.meta.permission)) {
    return { name: "forbidden" };
  }
  return true;
});

// 报名加载期间先显示通用活动入口，成功后由页面使用真实活动名称；后台沿用产品名称。
router.afterEach(to => {
  document.title = translateUi(to.name==='public-registration'?"活动报名":to.name==='public-survey'?"活动评价问卷":"培训及会展项目管理系统");
});

// 只处理实际路由加载失败，保留目标用于手动恢复；不自动重试可能具有写副作用的业务动作。
router.onError((error,to)=>{console.error('页面路由加载失败',error);if(to.path!=='/500')void router.replace({name:'server-error',query:{returnTo:to.fullPath}});});
export default router;
