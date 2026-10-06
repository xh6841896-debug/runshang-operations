import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiRequest } from "../src/api/http";
import { activityApi } from "../src/api/activities";
import type { ProjectDetail, ProjectModule } from "../src/api/projects";
import ProjectEvaluationPanel from "../src/components/projects/ProjectEvaluationPanel.vue";

vi.mock("../src/api/http", async importOriginal => ({ ...await importOriginal<typeof import("../src/api/http")>(), apiRequest: vi.fn() }));
vi.mock("../src/api/activities", async importOriginal => ({ ...await importOriginal<typeof import("../src/api/activities")>(), activityApi: { list: vi.fn() } }));

/** 从实际表单交互验证名单选择、分页保留和匿名提交，防止页面再次固定发送空关联。 */
describe("评价名单关联", () => {
  const survey = { id: "survey-a", name: "满意度", target_kind: "ACTIVITY", agenda_id: null, enabled: true, revision: 0,
    questions: [{ code: "score", title: "评分", type: "SCORE", required: true, options: [] }] };
  function project(modules: ProjectModule[]) { return { id: "project-a", canManage: true, status: "ACTIVE", enabledModules: modules,
    snapshot: { definition: { evaluationQuestions: [] } } } as unknown as ProjectDetail; }
  const button = (wrapper: ReturnType<typeof mount>, text: string) => wrapper.findAll("button").find(item => item.text() === text)!;
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(activityApi.list).mockResolvedValue([{ id: "activity-a", name: "场次甲" }, { id: "activity-b", name: "场次乙" }] as Awaited<ReturnType<typeof activityApi.list>>);
    vi.mocked(apiRequest).mockImplementation(async (url, init) => {
      if (init?.method === "POST") return "response-a";
      if (url.includes("/roster?")) return { items: url.includes("page=1") ? [{ id: "person-b", name: "名单乙", enterprise_name: "乙企业", position: "" }]
        : [{ id: "person-a", name: "名单甲", enterprise_name: "甲企业", position: "负责人" }], total: 26, page: 0 };
      if (url.endsWith("/surveys")) return { items: [survey] };
      return { agenda: [] };
    });
  });
  async function open(modules: ProjectModule[]) {
    const wrapper = mount(ProjectEvaluationPanel, { props: { project: project(modules) }, global: { stubs: { ElDialog: { template: "<div><slot /></div>" } } } });
    await flushPromises(); await button(wrapper, "录入一份评价").trigger("click"); return wrapper;
  }
  it("保留跨页已选人员并把标识提交到当前活动问卷", async () => {
    const wrapper = await open(["activities", "evaluation", "roster"]);
    await button(wrapper, "搜索名单").trigger("click"); await flushPromises();
    const select = wrapper.findAll("select")[1]!; await select.setValue("person-a");
    await button(wrapper, "下一页").trigger("click"); await flushPromises();
    expect(select.element.value).toBe("person-a"); expect(select.text()).toContain("名单甲");
    await wrapper.get('input[type="number"]').setValue(5); await wrapper.get("textarea").setValue("核对后录入");
    await wrapper.get("form").trigger("submit"); await flushPromises();
    const call = vi.mocked(apiRequest).mock.calls.find(([, init]) => init?.method === "POST")!;
    expect(call[0]).toBe("/projects/project-a/activities/activity-a/surveys/survey-a/responses");
    expect(JSON.parse(call[1]!.body as string)).toMatchObject({ rosterId: "person-a", respondentName: "", phone: "", answers: { score: 5 } });
    wrapper.unmount();
  });
  it("换活动清空上次名单选择，默认保持匿名路径", async () => {
    const wrapper = await open(["activities", "evaluation", "roster"]);
    await button(wrapper, "搜索名单").trigger("click"); await flushPromises(); await wrapper.findAll("select")[1]!.setValue("person-a");
    await wrapper.findAll("select")[0]!.setValue("activity-b"); await flushPromises();
    expect(wrapper.find("form").exists()).toBe(false);
    await button(wrapper, "录入一份评价").trigger("click");
    await wrapper.get('input[type="number"]').setValue(5); await wrapper.get("textarea").setValue("匿名录入");
    await wrapper.get("form").trigger("submit"); await flushPromises();
    const call = vi.mocked(apiRequest).mock.calls.find(([, init]) => init?.method === "POST")!;
    expect(call[0]).toContain("/activities/activity-b/"); expect(JSON.parse(call[1]!.body as string).rosterId).toBeNull();
    wrapper.unmount();
  });
  it("名单模块关闭时仍可匿名提交且不读取名单", async () => {
    const wrapper = await open(["activities", "evaluation"]);
    expect(wrapper.text()).not.toContain("对应名单人员");
    await wrapper.get('input[type="number"]').setValue(5); await wrapper.get("textarea").setValue("匿名录入");
    await wrapper.get("form").trigger("submit"); await flushPromises();
    const call = vi.mocked(apiRequest).mock.calls.find(([, init]) => init?.method === "POST")!;
    expect(JSON.parse(call[1]!.body as string).rosterId).toBeNull();
    expect(vi.mocked(apiRequest).mock.calls.some(([url]) => url.includes("/roster"))).toBe(false);
    wrapper.unmount();
  });
});
