import { flushPromises, mount } from "@vue/test-utils";
import { expect, it, vi } from "vitest";
import { apiRequest } from "../src/api/http";
import { activityApi } from "../src/api/activities";
import type { ProjectDetail } from "../src/api/projects";
import ProjectRosterPanel from "../src/components/projects/ProjectRosterPanel.vue";
vi.mock("../src/api/http", async original => ({ ...await original<typeof import("../src/api/http")>(), apiRequest: vi.fn() }));
vi.mock("../src/api/activities", async original => ({ ...await original<typeof import("../src/api/activities")>(), activityApi: { list: vi.fn() } }));
/** 活动切换后的错误状态不能继续展示或操作上一活动人员。 */
it("切换活动失败会撤下旧名单，重试后显示新范围", async () => {
  vi.mocked(activityApi.list).mockResolvedValue([{ id: "a", name: "甲", status: "PLANNED" }, { id: "b", name: "乙", status: "PLANNED" }] as Awaited<ReturnType<typeof activityApi.list>>);
  vi.mocked(apiRequest).mockResolvedValueOnce({ items: [{ id: "person-a", name: "甲人员", status: "FORMAL" }], total: 1 }).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ items: [{ id: "person-b", name: "乙人员", status: "FORMAL" }], total: 1 });
  const wrapper = mount(ProjectRosterPanel, { props: { project: { id: "p", canManage: true, status: "ACTIVE" } as ProjectDetail } });
  await flushPromises(); expect(wrapper.text()).toContain("甲人员");
  await wrapper.findAll("select")[0]!.setValue("b"); await flushPromises();
  expect(wrapper.text()).not.toContain("甲人员"); expect(wrapper.text()).toContain("共 0 人"); expect(wrapper.get('[role="alert"]').text()).toContain("名单读取失败");
  await wrapper.get("form").trigger("submit"); await flushPromises();
  expect(wrapper.text()).toContain("乙人员"); expect(vi.mocked(apiRequest).mock.calls.at(-1)![0]).toContain("/activities/b/roster");
  wrapper.unmount();
});
