import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { executionApi } from "../src/api/execution";
import type { ProjectDetail } from "../src/api/projects";
import WorkEditorDialog from "../src/components/projects/WorkEditorDialog.vue";

vi.mock("../src/api/execution", async importOriginal => ({ ...await importOriginal<typeof import("../src/api/execution")>(), executionApi: { options: vi.fn(), saveWork: vi.fn() } }));

/** 验证任务编辑的真实字段绑定和可空提交；后端集成测试另行覆盖项目范围及授权。 */
describe("任务业务关联", () => {
  const project = { id: "project-a", enabledModules: ["activities"], members: [], snapshot: { definition: { executionTypes: [] } } } as unknown as ProjectDetail;
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(executionApi.options).mockResolvedValue({ stages: [], executions: [], activities: [{ id: "activity-a", name: "培训" }], materials: [{ id: "material-a", name: "总结" }] });
    vi.mocked(executionApi.saveWork).mockResolvedValue("task-a");
  });
  async function open() {
    const wrapper = mount(WorkEditorDialog, { props: { project, kind: "TASK" }, global: { stubs: {
      ElDialog: { template: "<div><slot /></div>" }, ResourcePicker: { props: ["modelValue"], emits: ["update:modelValue"], template: '<button type="button" @click="$emit(\'update:modelValue\', \'enterprise-a\')">选择测试企业</button>' },
    } } }); await flushPromises(); return wrapper;
  }
  it("提交活动、共享企业和材料项的选中标识", async () => {
    const wrapper = await open();
    await wrapper.findAll("label").find(item => item.text().startsWith("关联活动"))!.get("select").setValue("activity-a");
    await wrapper.findAll("label").find(item => item.text().startsWith("关联材料项"))!.get("select").setValue("material-a");
    await wrapper.findAll("button").find(item => item.text() === "选择测试企业")!.trigger("click");
    await wrapper.get("form").trigger("submit"); await flushPromises();
    expect(executionApi.saveWork).toHaveBeenCalledWith("project-a", undefined, expect.objectContaining({ activityId: "activity-a", enterpriseId: "enterprise-a", materialId: "material-a" }));
    wrapper.unmount();
  });
  it("未选择时提交空关联，支持既有无关联任务", async () => {
    const wrapper = await open(); await wrapper.get("form").trigger("submit"); await flushPromises();
    expect(executionApi.saveWork).toHaveBeenCalledWith("project-a", undefined, expect.objectContaining({ activityId: null, enterpriseId: null, materialId: null }));
    wrapper.unmount();
  });
});
