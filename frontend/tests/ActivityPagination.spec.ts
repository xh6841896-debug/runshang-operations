import { flushPromises, mount } from "@vue/test-utils";
import { expect, it, vi } from "vitest";
import { createMemoryHistory, createRouter } from "vue-router";
import type { ProjectDetail } from "../src/api/projects";
import ProjectActivitiesPanel from "../src/components/projects/ProjectActivitiesPanel.vue";

// 复现20个活动全部挤在一页的场景；验证真实表格行数、翻页和条数切换。
const list = vi.hoisted(() => vi.fn());
vi.mock("../src/api/activities", async original => ({ ...await original<typeof import("../src/api/activities")>(), activityApi: { list } }));
it("20个活动默认两页，切换20条后只剩一页", async () => {
  list.mockResolvedValue(Array.from({ length: 20 }, (_, index) => ({ id: `activity-${index}`, name: `活动${index + 1}`, kind: "TRAINING", starts_at: "2026-10-10T09:00:00Z", region: "福建省", status: "PLANNED", capacity: null })));
  const project = { id: "project", canManage: false, status: "ACTIVE", enabledModules: [] } as unknown as ProjectDetail;
  // 活动中心通过真实查询参数保存单场分区，分页测试也提供正式组件需要的路由上下文。
  const router=createRouter({history:createMemoryHistory(),routes:[{path:"/projects/:id",component:{template:"<div />"}}]});
  await router.push("/projects/project?tab=activities");
  const wrapper = mount(ProjectActivitiesPanel, { props: { project }, global: { plugins:[router], stubs: { ElDialog: true } } });
  await flushPromises();
  expect(wrapper.findAll("tbody tr")).toHaveLength(10);
  expect(wrapper.findAll("tbody tr")[0]!.text()).toContain("活动1");
  await wrapper.findAll("button").find(button => button.text() === "下一页")!.trigger("click");
  expect(wrapper.findAll("tbody tr")).toHaveLength(10);
  expect(wrapper.findAll("tbody tr")[0]!.text()).toContain("活动11");
  expect(wrapper.findAll("button").find(button => button.text() === "下一页")!.attributes("disabled")).toBeDefined();
  await wrapper.get('.pagination-size .art-select-constraint').setValue("20");
  expect(wrapper.findAll("tbody tr")).toHaveLength(20);
  expect(wrapper.findAll("button").find(button => button.text() === "上一页")!.attributes("disabled")).toBeDefined();
  wrapper.unmount();
});
