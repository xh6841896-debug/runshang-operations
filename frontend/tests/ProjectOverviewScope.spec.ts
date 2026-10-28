import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiRequest } from "../src/api/http";
import { executionApi, type Todo, type WorkRecord } from "../src/api/execution";
import { projectApi } from "../src/api/projects";
import WorkspaceTodosPanel from "../src/components/projects/WorkspaceTodosPanel.vue";
import ProjectStagesTimeline from "../src/components/projects/ProjectStagesTimeline.vue";

vi.mock("../src/api/http", async original => ({ ...await original<typeof import("../src/api/http")>(), apiRequest: vi.fn() }));
vi.mock("../src/api/execution", async original => ({ ...await original<typeof import("../src/api/execution")>(), executionApi: { workspace: vi.fn(), work: vi.fn() } }));
vi.mock("../src/api/projects", async original => ({ ...await original<typeof import("../src/api/projects")>(), projectApi: { list: vi.fn() } }));
const stubs = { RouterLink: { props: ["to"], template: "<a><slot /></a>" } };

/** 项目概览不得请求其他项目待办；阅读标记与业务完成分别提交，避免界面改造改变工作状态。 */
describe("项目概览的数据范围", () => {
  const todo = { id: "task-a", projectId: "project-a", projectName: "甲项目", name: "核对交付材料", kind: "TASK", status: "IN_PROGRESS", priority: "HIGH", risk: "TODO", dueDate: null, read: false } as Todo;
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(executionApi.workspace).mockResolvedValue({ counts: [], todos: { items: [todo], page: 0, total: 1 } });
    vi.mocked(projectApi.list).mockResolvedValue({items:[],page:0,total:0});
    vi.mocked(apiRequest).mockResolvedValue(null);
  });
  it("切换分类仍锁定当前项目，并且不获取全局项目目录", async () => {
    const wrapper = mount(WorkspaceTodosPanel, { props: { projectId: "project-a" }, global: { stubs } });
    await flushPromises();
    expect(projectApi.list).not.toHaveBeenCalled();
    expect(executionApi.workspace).toHaveBeenLastCalledWith(expect.objectContaining({ projectId: "project-a", status: "" }), 10);
    await wrapper.findAll("button").find(button => button.text() === "已阻塞")!.trigger("click");
    await flushPromises();
    expect(executionApi.workspace).toHaveBeenLastCalledWith(expect.objectContaining({ projectId: "project-a", status: "BLOCKED", page: 0 }), 10);
    wrapper.unmount();
  });
  it("标为已读只提交阅读状态，不提交任务完成状态", async () => {
    const wrapper = mount(WorkspaceTodosPanel, { props: { projectId: "project-a" }, global: { stubs } });
    await flushPromises();
    await wrapper.findAll("button").find(button => button.text() === "标为已读")!.trigger("click");
    await flushPromises();
    const [url, options] = vi.mocked(apiRequest).mock.calls[0]!;
    expect(url).toBe("/projects/notices");
    expect(options?.method).toBe("POST");
    const input = JSON.parse(String(options?.body));
    expect(input).toMatchObject({ projectId: "project-a", itemId: "task-a", kind: "TASK", read: true });
    expect(input).not.toHaveProperty("progress");
    expect(input.status).not.toBe("COMPLETED");
    wrapper.unmount();
  });
  it("首页可使用5条待办分页，条数控件准确显示并能恢复10条", async () => {
    const wrapper=mount(WorkspaceTodosPanel,{props:{initialPageSize:5},global:{stubs}}); await flushPromises();
    expect(executionApi.workspace).toHaveBeenLastCalledWith(expect.objectContaining({projectId:"",page:0}),5);
    const size=wrapper.get('.pagination-size .art-select-constraint'); expect((size.element as HTMLSelectElement).value).toBe("5");
    await size.setValue("10"); await flushPromises(); expect(executionApi.workspace).toHaveBeenLastCalledWith(expect.objectContaining({page:0}),10); wrapper.unmount();
  });
  it("切换项目后，迟到的阶段响应不能覆盖当前项目", async () => {
    let finishOld!: (value: { items: WorkRecord[]; total: number; page: number }) => void;
    vi.mocked(executionApi.work).mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve; }))
      .mockResolvedValueOnce({ items: [{ id: "stage-b", name: "乙项目阶段", status: "IN_PROGRESS" } as WorkRecord], total: 1, page: 0 });
    const wrapper = mount(ProjectStagesTimeline, { props: { projectId: "project-a", executionInitialized: true }, global: { stubs } });
    await wrapper.setProps({ projectId: "project-b" });
    await flushPromises();
    finishOld({ items: [{ id: "stage-a", name: "甲项目阶段", status: "COMPLETED" } as WorkRecord], total: 1, page: 0 });
    await flushPromises();
    expect(wrapper.text()).toContain("乙项目阶段");
    expect(wrapper.text()).not.toContain("甲项目阶段");
    wrapper.unmount();
  });
});
