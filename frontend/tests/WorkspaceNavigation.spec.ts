import { mount, flushPromises, type VueWrapper } from "@vue/test-utils";
import { defineComponent, h } from "vue";
import { createRouter, createMemoryHistory, RouterView, type RouteRecordRaw, type RouteLocationNormalizedLoaded } from "vue-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { routes } from "../src/router";
import { useAuthStore } from "../src/stores/auth";
import { activityLocation, activityEditorLocation, provideWorkspaceTrail, workspaceReturn } from "../src/composables/useWorkspaceNavigation";
import WorkspaceBreadcrumbs from "../src/components/workspace/WorkspaceBreadcrumbs.vue";
import WorkflowRows from "../src/components/workspace/WorkflowRows.vue";
import WorkflowRecordView from "../src/views/WorkflowRecordView.vue";
import WorkflowProjectPicker from "../src/components/workspace/WorkflowProjectPicker.vue";
import ProjectWorkPanel from "../src/components/projects/ProjectWorkPanel.vue";
import ProjectMaterialsPanel from "../src/components/projects/ProjectMaterialsPanel.vue";
import AppShell from "../src/layout/AppShell.vue";

// 使用真实组件和正式路由配置验证模块归属、深链接及返回；接口替身不改本机业务数据。
const mocks = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("../src/api/http", async original => ({ ...(await original<typeof import("../src/api/http")>()), apiRequest: mocks.request }));
import { emptyDefinition, type ProjectDetail } from "../src/api/projects";
// 使用完整本机类型构造项目，测试接口替身不能掩盖源码契约差异。
const project: ProjectDetail = { departmentId: "d", managerId: "employee", serviceUnit: "", region: "", targetAudience: "", objective: "", startDate: null, endDate: null, typeId: "type", departmentName: "部门", managerName: "员工", snapshot: { typeId: "type", typeCode: "TRAINING", typeName: "培训", description: "", definition: emptyDefinition() }, createdAt: "", updatedAt: "", members: [], executionInitialized: true, confirmerId: null, confirmerName: null, confirmedBy: null, confirmedAt: null, id: "p", name: "培训项目", code: "P-1", status: "ACTIVE", canManage: false, enabledModules: ["activities", "lecturers", "roster", "attendance"], revision: 0 };
const activity = { id: "a", name: "专题培训", kind: "TRAINING", status: "PLANNED", starts_at: "2030-01-01T01:00:00Z", ends_at: "2030-01-01T03:00:00Z", region: "福州", revision: 0 };
let wrapper: VueWrapper | undefined;
beforeEach(() => {
  mocks.request.mockReset();
  useAuthStore().user = { id: "employee", departmentId: "d", username: "staff", displayName: "员工", roles: [], permissions: ["project:read", "race:read", "resource:read"], passwordChangeRequired: false };
  mocks.request.mockImplementation(async (path: string) => path === "/projects/p" ? project : path === "/projects/p/activities" ? [activity] : path === "/material-categories" ? [] : path === "/projects/p/work-options" ? { stages: [], executions: [], members: [] } : { items: [], total: 0 });
});
afterEach(() => { wrapper?.unmount(); wrapper = undefined; });
function routerFor(records: RouteRecordRaw[] = routes) { return createRouter({ history: createMemoryHistory(), routes: records }); }
const Host = defineComponent({ setup() { provideWorkspaceTrail(); return () => h("div", [h(WorkspaceBreadcrumbs), h(RouterView)]); } });

describe("模块导航与页面层级", () => {
  // 独立工作页沿用原链接与权限，避免只修共享场地却让活动入口仍嵌在管理外壳。
  it("场地四种入口独立显示且保留模块权限",()=>{
    const router=routerFor();
    for(const [path,permission] of [["/resources/v/layout","resource:read"],["/activities/p/a/venue-layout","project:read"],["/projects/p/activities/a/venue-layout","project:read"],["/resources/v/activities/p/a/venue-layout","project:read"]]){
      const target=router.resolve(path!);
      expect(target.matched).toHaveLength(1);
      expect(target.meta.permission).toBe(permission);
      expect(target.meta.public).not.toBe(true);
    }
  });
  it("从结项检查选场和打开设计器都保留安全返回上下文", async()=>{
    const router=routerFor();await router.push('/projects/p?tab=evaluation&returnToClosure=1&returnTo=/projects?page=2');
    const route=router.currentRoute.value;
    expect(activityLocation(route,'p','a','evaluation')).toMatchObject({path:'/activities/p/a',query:{activityTab:'evaluation',returnToClosure:'1',returnTo:route.fullPath}});
    expect(activityEditorLocation(route,'p','a','venue-layout').query).toMatchObject({returnToClosure:'1'});
    await router.replace('/projects/p?returnToClosure=arbitrary');
    expect(activityLocation(router.currentRoute.value,'p','a').query).not.toHaveProperty('returnToClosure');
  });

  it("活动、任务、材料和资源历史的正式深链接均属于自己的模块", () => {
    const router = routerFor();
    for (const [path, section] of [["/activities/p/a", "activities"], ["/activities/p/a/registration-design", "activities"], ["/activities/p/a/venue-layout", "activities"], ["/tasks/p/t", "tasks"], ["/materials/p/m", "materials"], ["/resources/l/activities/p/a", "resources"], ["/resources/l/projects/p", "resources"]] as const) {
      const resolved = router.resolve(path); expect(resolved.meta.section).toBe(section); expect(resolved.name).not.toBe("not-found");
    }
    expect(router.resolve("/projects/p").name).toBe("project-detail");
  });
  it("二级菜单聚合执行协作且个人偏好不再出现在侧栏", async () => {
    const router = routerFor([{ path: "/projects", component: { template: "<div>项目列表</div>" }, meta: { title: "项目管理" } }]);
    await router.push("/projects"); await router.isReady();
    wrapper = mount(AppShell, { global: { plugins: [router], stubs: { AccountMenu: true, WorkspaceNotifications: true, ElDrawer: true } } });
    await flushPromises();
    // 图片工具与赛事是同级入口，员工无需独立项目权限即可进入工具页。
    expect(wrapper.findAll(".art-menu-link-row > a").map(a => a.text())).toEqual(["工作台", "赛事大屏", "AI 生图与分层"]);
    expect(routerFor().resolve("/ai-images").meta.public).not.toBe(true);
    // 只读员工从执行协作进入唯一的材料与文件入口，菜单不因旧文件入口露出系统管理分组。
    expect(wrapper.findAll(".art-menu-parent").map(a=>a.text())).toEqual(["项目管理","执行协作","共享资源"]);
    await wrapper.get('button[aria-label="执行协作子菜单"]').trigger("click");
    const menu=wrapper.get(".art-menu");
    expect(menu.findAll('a[href="/materials"]').map(link=>link.text())).toEqual(["材料与文件"]);
    expect(menu.findAll('a[href="/files"]')).toHaveLength(0);
    expect(wrapper.find(".art-menu").text()).not.toContain("系统设置");
    expect(wrapper.get("nav[aria-label='页面位置']").text()).toBe("项目管理");
    expect(wrapper.get(".art-header").text()).not.toContain("培训及会展项目管理系统");
  });
  it("活动内切换议程、名单和材料不重载项目；设计器链接也留在活动模块", async () => {
    const router = routerFor([{ path: "/activities/:project/:activity", component: WorkflowRecordView, props: { kind: "activities" }, meta: { section: "activities" } }]);
    await router.push({ path: "/activities/p/a", query: { returnTo: "/activities?status=PLANNED&page=2" } }); await router.isReady();
    const failures: unknown[] = [];
    wrapper = mount(Host, { global: { plugins: [router], config: { errorHandler: error => failures.push(error) }, stubs: {
      ActivityAgendaPanel: { template: "<div>议程正文</div>" }, ProjectRosterPanel: { template: "<div>名单正文</div>" }, ProjectMaterialsPanel: { template: "<div>本场材料正文</div>" }, ElPopover: true,
    } } });
    await flushPromises();
    expect(wrapper.text()).toContain("议程正文");
    const crumb = () => wrapper!.get("nav[aria-label='页面位置']");
    expect(crumb().text()).toContain("活动管理/专题培训/议程安排");
    expect(crumb().findAll("a")[0]!.attributes("href")).toContain("status=PLANNED");
    expect(wrapper.findAll("a").find(a => a.text() === "报名设计")!.attributes("href")).toContain("/activities/p/a/registration-design");
    for (const [label, content] of [["报名与名单", "名单正文"], ["本场材料", "本场材料正文"], ["议程安排", "议程正文"]]) {
      await wrapper.findAll("a").find(a => a.text() === label && a.classes().includes("selected") === false)!.trigger("click"); await flushPromises();
      expect(router.currentRoute.value.path).toBe("/activities/p/a"); expect(wrapper.text()).toContain(content);
    }
    expect(mocks.request.mock.calls.filter(([path]) => path === "/projects/p")).toHaveLength(1);
    expect(failures).toEqual([]);
  });
  it("三个列表的详情链接保留原筛选，所属项目作为上下文文本", async () => {
    for (const kind of ["activities", "tasks", "materials"] as const) {
      const router = routerFor([{ path: `/${kind}`, component: { template: "<div />" } }, { path: `/${kind}/:project/:record`, component: { template: "<div />" } }]);
      await router.push(`/${kind}?search=培训&page=2`); await router.isReady();
      wrapper = mount(WorkflowRows, { props: { kind, items: [{ id: "r", projectId: "p", projectName: "项目", projectStatus: "ACTIVE", name: "记录", status: "PLANNED", canManage: false }] }, global: { plugins: [router] } });
      const target = router.resolve(wrapper.get(".workflow-row-title").attributes("href")!);
      expect(target.path).toBe(`/${kind}/p/r`); expect(target.query.returnTo).toBe(`/${kind}?search=培训&page=2`);
      expect(wrapper.find(".workflow-row-meta a").exists()).toBe(false); wrapper.unmount(); wrapper = undefined;
    }
  });
  it("返回链允许来源项目详情并拒绝站外地址及活动递归", () => {
    const router = routerFor();
    // 工作区返回项目的白名单一致，任务和材料也不能接受站外地址。
    for(const section of ['tasks','materials']) { const returnTo='/projects/p?tab=tasks';expect(workspaceReturn(router.resolve({path:`/${section}/p/t`,query:{returnTo}}) as RouteLocationNormalizedLoaded)).toBe(returnTo);expect(workspaceReturn(router.resolve({path:`/${section}/p/t`,query:{returnTo:'//example.com'}}) as RouteLocationNormalizedLoaded)).toBe(`/${section}`); }
    for(const returnTo of ['/projects/p?tab=activities&returnTo=%2Fprojects%3Fpage%3D2','/resources/l/projects/p?tab=activities'])expect(workspaceReturn(router.resolve({path:'/activities/p/a',query:{returnTo}}) as RouteLocationNormalizedLoaded)).toBe(returnTo);
    for (const returnTo of ["https://example.com", "//example.com", "/projects", "/activities/p/a"]) {
      expect(workspaceReturn(router.resolve({ path: "/activities/p/a", query: { returnTo } }) as any)).toBe("/activities");
    }
  });
});

describe("模块详情和新建上下文", () => {
  it("任务详情定位目标页后只出现目标任务及其操作", async () => {
    mocks.request.mockImplementation(async (path: string) => ({ items: [{ id: "other", name: "其他任务", status: "IN_PROGRESS", progress: 0 }, { id: "t", name: "目标任务", status: "IN_PROGRESS", progress: 10, canExecute: true }], total: 2 }));
    const router = routerFor([{ path: "/tasks/:project/:record", component: { template: "<div />" } }]); await router.push("/tasks/p/t"); await router.isReady();
    wrapper = mount(ProjectWorkPanel, { props: { project, kind: "TASK", recordId: "t" }, global: { plugins: [router] } }); await flushPromises();
    await vi.dynamicImportSettled(); await flushPromises();
    expect(wrapper.text()).toContain("目标任务"); expect(wrapper.text()).not.toContain("其他任务"); expect(wrapper.text()).toContain("更新进度"); expect(wrapper.emitted("context")?.[0]?.[0]).toMatchObject({ id: "t" });
  });
  it("本场材料由服务端限定活动，其他活动及项目级材料不会混入", async () => {
    // 活动范围现在交给服务端筛选；夹具必须核对查询参数，不能返回未授权范围再要求前端过滤。
    mocks.request.mockImplementation(async (path: string) => {
      if (path.includes("/materials?")) { expect(new URL(path,'http://local').searchParams.get('activityId')).toBe('a'); return { items: [{ id: "target", name: "本场课件", activityId: "a", status: "MISSING", directoryName: "材料" }], total: 1 }; }
      if (path.endsWith("work-options")) return { stages: [], executions: [], members: [] };
      if (path.endsWith("/activities")) return [activity];
      return [];
    });
    const router = routerFor([{ path: "/activities/:project/:activity", component: { template: "<div />" } }]); await router.push("/activities/p/a?activityTab=materials"); await router.isReady();
    wrapper = mount(ProjectMaterialsPanel, { props: { project, activityId: "a" }, global: { plugins: [router] } }); await flushPromises();
    await vi.dynamicImportSettled(); await flushPromises();
    expect(wrapper.text()).toContain("本场课件"); expect(wrapper.text()).not.toContain("其他活动材料");
  });
  it("只读项目不能进入创建，错误后仍可重新选择", async () => {
    mocks.request.mockImplementation(async (path: string) => path.startsWith("/projects?") ? { items: [project], total: 1 } : project);
    wrapper = mount(WorkflowProjectPicker, { props: { kind: "activities" }, global: { stubs: { ElDialog: { template: "<div><slot /></div>" } } } }); await flushPromises();
    await wrapper.get(".workflow-project-options button").trigger("click"); await flushPromises();
    expect(wrapper.text()).toContain("此项目只有查看权限"); expect(wrapper.emitted("selected")).toBeUndefined(); expect(wrapper.find(".workflow-project-options button").exists()).toBe(true);
  });
});
