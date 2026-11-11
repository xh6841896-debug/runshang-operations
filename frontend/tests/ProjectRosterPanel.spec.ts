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
  // 表单字段反馈另有隐藏告警区域，此处核对名单主区域的可见失败信息。
  expect(wrapper.text()).not.toContain("甲人员"); expect(wrapper.text()).toContain("共 0 条"); expect(wrapper.get('p[role="alert"]').text()).toContain("名单读取失败");
  await wrapper.get("form").trigger("submit"); await flushPromises();
  expect(wrapper.text()).toContain("乙人员"); expect(vi.mocked(apiRequest).mock.calls.at(-1)![0]).toContain("/activities/b/roster");
  wrapper.unmount();
});

/** 签到记录是稀疏数组；显示页跨越服务端25条边界时按人员标识合并，不能按记录下标切页。 */
it("签到显示20条跨服务端页后保留对应记录并清空上页勾选", async () => {
  vi.clearAllMocks();
  const people = Array.from({ length: 40 }, (_, index) => ({ id: `person-${index}`, name: `人员${index}`, status: "FORMAL", phone: "", enterprise_name: "", revision: 0 }));
  vi.mocked(activityApi.list).mockResolvedValue([{ id: "a", name: "甲", status: "PLANNED" }] as Awaited<ReturnType<typeof activityApi.list>>);
  vi.mocked(apiRequest).mockImplementation(async path => {
    const url = new URL(String(path), "http://local"), page = Number(url.searchParams.get("page") || 0);
    if (url.pathname.endsWith("/roster")) return { items: people.slice(page * 25, (page + 1) * 25), total: people.length, page };
    if (url.pathname.endsWith("/attendance")) return { nodes: [{ id: "node", name: "上午", occurs_at: "2026-10-10T09:00:00Z" }], counts: [] };
    if (url.pathname.endsWith("/records")) return [{ roster_id: `person-${page === 0 ? 22 : 32}`, status: page === 0 ? "LATE" : "PRESENT", reason: "", updated_at: "2026-10-10T09:00:00Z" }];
    throw new Error(`未声明测试接口 ${path}`);
  });
  const wrapper = mount(ProjectRosterPanel, { props: { project: { id: "p", canManage: true, status: "ACTIVE" } as ProjectDetail, attendanceMode: true } });
  try {
    await flushPromises();
    await wrapper.get('.pagination-size .art-select-constraint').setValue("20"); await flushPromises();
    await wrapper.get('[aria-label="选择人员0"]').setValue(true);
    await wrapper.findAll("button").find(button => button.text() === "下一页")!.trigger("click"); await flushPromises();
    const rows = wrapper.findAll("tbody tr");
    expect(rows).toHaveLength(20); expect(rows[0]!.text()).toContain("人员20");
    expect(rows[2]!.text()).toContain("迟到"); expect(rows[12]!.text()).toContain("正常"); expect(rows[0]!.text()).toContain("未登记");
    expect(wrapper.findAll<HTMLInputElement>(".module-person-select").every(input => !input.element.checked)).toBe(true);
    expect(wrapper.findAll("button").find(button => button.text() === "下一页")!.attributes("disabled")).toBeDefined();
  } finally { wrapper.unmount(); }
});
