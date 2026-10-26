import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ElPopover } from "element-plus";
import { createMemoryHistory, createRouter } from "vue-router";
import { projectApi, type ProjectDetail } from "../src/api/projects";
import ProjectDetailView from "../src/views/ProjectDetailView.vue";

const appearance = vi.hoisted(() => ({ value: "linear" }));
vi.mock("../src/composables/useAppearancePreferences", () => ({ useAppearancePreferences: () => appearance }));
vi.mock("../src/api/projects", async original => ({ ...await original<typeof import("../src/api/projects")>(), projectApi: { detail: vi.fn() } }));
const project = { id: "navigation-project", name: "导航验证项目", code: "NAV-01", status: "DRAFT", canManage: false, executionInitialized: false, enabledModules: [], members: [], snapshot: { typeName: "通用项目", definition: {} } } as unknown as ProjectDetail;

// 导航收起不能改变模块门禁或旧链接；业务面板在此隔离，避免为界面导航访问无关业务接口。
async function open(query = "", enabledModules: ProjectDetail["enabledModules"] = []) {
  vi.mocked(projectApi.detail).mockResolvedValue({ ...project, enabledModules });
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: "/projects", component: { template: "<div />" } }, { path: "/projects/:id", component: ProjectDetailView }] });
  await router.push("/projects/navigation-project" + query);
  await router.isReady();
  const wrapper = mount(ProjectDetailView, { global: { plugins: [router], components: { ElPopover }, stubs: {
    teleport: true, AppIcon: true, PageState: true, PresetSummary: true, ProjectStatusBadge: true,
    ProjectMembersPanel: true, ProjectAuditPanel: true, ProjectEditDialog: true, ProjectLifecyclePanel: true,
    ProjectWorkPanel: true, ProjectIndicatorsPanel: true, ProjectOverviewPanel: true, ProjectMaterialsPanel: true,
    ProjectClosurePanel: true, ProjectActivitiesPanel: true, ProjectEnterprisePanel: true, ProjectResourcesPanel: true,
    ProjectCommunicationsPanel: true, ProjectModulesDialog: true, RecycleActionDialog: true,
  } } });
  await flushPromises();
  return { wrapper, router };
}

describe("项目详情的常用入口与更多功能", () => {
  beforeEach(() => { vi.clearAllMocks(); appearance.value = "linear"; });
  for (const mode of ["classic", "linear"]) it(`${mode} 外观只常驻通用入口，禁用的活动和企业服务不出现`, async () => {
    appearance.value = mode;
    const { wrapper } = await open();
    expect(wrapper.findAll(".project-feature-nav > a").map(link => link.text())).toEqual(["概览", "任务", "材料"]);
    await wrapper.get(".project-feature-more").trigger("click"); await flushPromises();
    const menu = wrapper.get(".project-feature-menu");
    expect(menu.text()).toContain("日志");
    expect(menu.text()).not.toContain("企业服务");
    expect(menu.text()).not.toContain("活动");
    wrapper.unmount();
  });

  it("次级直链显示当前位置，更多菜单保留启用模块，切换常用入口保持活动范围", async () => {
    const { wrapper, router } = await open("?tab=audit&activity=activity-b&returnToClosure=1", ["activities", "enterpriseService"]);
    expect(wrapper.findAll(".project-feature-nav > a").map(link => link.text())).toEqual(["概览", "任务", "活动", "材料"]);
    expect(wrapper.get(".project-feature-more").text()).toContain("更多功能 · 日志");
    await wrapper.get(".project-feature-more").trigger("click"); await flushPromises();
    expect(wrapper.get('.project-feature-menu a[aria-current="page"]').text()).toBe("日志");
    expect(wrapper.get(".project-feature-menu").text()).toContain("企业服务");
    await wrapper.findAll(".project-feature-nav > a").find(link => link.text() === "任务")!.trigger("click"); await flushPromises();
    expect(router.currentRoute.value.query).toMatchObject({ tab: "tasks", activity: "activity-b", returnToClosure: "1" });
    expect(wrapper.findAllComponents(ElPopover).find(item => item.props("width") === 280)!.props("visible")).toBe(false);
    await vi.waitFor(() => expect(wrapper.get(".project-feature-more").attributes("aria-expanded")).toBe("false"));
    wrapper.unmount();
  });

  it("旧签到直链仍转换到同一场活动，未启用的直链仍被拒绝", async () => {
    const enabled = await open("?tab=attendance&activity=activity-b", ["attendance"]);
    expect(enabled.router.currentRoute.value.query).toMatchObject({ tab: "activities", activityTab: "attendance", activity: "activity-b" });
    enabled.wrapper.unmount();
    const disabled = await open("?tab=attendance");
    expect(disabled.wrapper.findComponent({ name: "PageState" }).props("title")).toBe("此项目未启用该模块");
    disabled.wrapper.unmount();
  });
});
