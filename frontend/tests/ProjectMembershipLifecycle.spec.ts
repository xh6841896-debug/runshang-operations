import ArtDatePicker from "../src/components/art/ArtDatePicker.vue";
import { createPinia, setActivePinia } from "pinia";
import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { projectApi, type ProjectDetail, type ProjectOptions } from "../src/api/projects";
import { executionApi } from "../src/api/execution";
import { projectDateTime } from "../src/api/project-presentation";
import ProjectMemberDialog from "../src/components/projects/ProjectMemberDialog.vue";
import ProjectLifecyclePanel from "../src/components/projects/ProjectLifecyclePanel.vue";
import ProjectCreateWizard from "../src/components/projects/ProjectCreateWizard.vue";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("vue-router", async original => ({ ...await original<typeof import("vue-router")>(), useRouter: () => ({ push }) }));
vi.mock("../src/api/projects", async original => ({ ...await original<typeof import("../src/api/projects")>(), projectApi: { options: vi.fn(), member: vi.fn(), members: vi.fn(), remove: vi.fn(), detail: vi.fn(), catalog: vi.fn(), create: vi.fn(), update: vi.fn() } }));
vi.mock("../src/api/execution", async original => ({ ...await original<typeof import("../src/api/execution")>(), executionApi: { confirmation: vi.fn(), confirmer: vi.fn(), transition: vi.fn() } }));
const project = { id: "project-a", name: "培训项目", departmentId: "one", managerId: "owner", serviceUnit: "", region: "", targetAudience: "", objective: "", startDate: null, endDate: null, revision: 7, canManage: true, status: "DRAFT", members: [{ employeeId: "owner", leftAt: null }], snapshot: { definition: { confirmationRole: "DEPARTMENT_MANAGER" } } } as ProjectDetail;
const options = { administrator: true, employeeId: "owner", departmentId: "one", employees: [{ id: "owner", displayName: "负责人", departmentId: "one", canManage: true }, { id: "a", displayName: "甲员工", departmentId: "one", canManage: true }, { id: "b", displayName: "乙员工", departmentId: "two", canManage: false }], departments: [{ id: "one", name: "运营部" }, { id: "two", name: "设计部" }] } as ProjectOptions;
const candidate = { id: "director", displayName: "部门总监甲", departmentId: "one", departmentName: "运营部" };
const stubs = { ElDialog: { template: '<div data-dialog><slot /></div>' }, RegionPicker: true };
const button = (wrapper: ReturnType<typeof mount>, text: string) => wrapper.findAll("button").find(item => item.text() === text)!;

/** 真实控件交互验证批量授权、立项选人和分钟时间契约；所有请求隔离真实业务数据。 */
describe("项目成员与立项交互", () => {
  beforeEach(() => {
    vi.clearAllMocks(); setActivePinia(createPinia());
    vi.mocked(projectApi.options).mockResolvedValue(options);
    vi.mocked(projectApi.members).mockResolvedValue(undefined);
    vi.mocked(executionApi.confirmation).mockReset().mockResolvedValueOnce({ confirmers: [], eligibleEmployees: [candidate], canConfirm: false }).mockResolvedValue({ confirmers: [candidate], eligibleEmployees: [candidate], canConfirm: false });
    vi.mocked(executionApi.confirmer).mockResolvedValue(undefined);
    vi.mocked(executionApi.transition).mockResolvedValue(undefined);
    vi.mocked(projectApi.detail).mockResolvedValue({ ...project, revision: 8 });
    vi.mocked(projectApi.catalog).mockResolvedValue({ types: [{ id: "type-a", code: "A", name: "培训", description: "" }], versions: [] });
    vi.mocked(projectApi.create).mockResolvedValue("project-a");
  });
  it("跨搜索保留全选结果，只提交一次批量请求且不覆盖原有成员", async () => {
    const wrapper = mount(ProjectMemberDialog, { props: { project }, global: { stubs } }); await flushPromises();
    expect(wrapper.findAll(".member-picker-option")).toHaveLength(2);
    await wrapper.get('input[type="search"]').setValue("运营部"); await wrapper.get(".member-picker-summary input").setValue(true);
    await wrapper.get('input[type="search"]').setValue("设计部"); await wrapper.get(".member-picker-summary input").setValue(true);
    expect(wrapper.text()).toContain("已选 2 人"); expect(wrapper.get('select option[value="MANAGER"]').attributes("disabled")).toBeDefined();
    await wrapper.findAll("label").find(label => label.text() === "已核对员工身份及授权影响")!.get("input").setValue(true);
    await wrapper.get("form").trigger("submit"); await flushPromises();
    expect(projectApi.members).toHaveBeenCalledExactlyOnceWith("project-a", { employeeIds: ["a", "b"], responsibility: "MEMBER", duties: "", reason: "", revision: 7 });
    expect(projectApi.member).not.toHaveBeenCalled(); expect(wrapper.emitted("saved")).toHaveLength(1); wrapper.unmount();
  });
  it("未选择员工时不提交空授权", async () => {
    const wrapper = mount(ProjectMemberDialog, { props: { project }, global: { stubs } }); await flushPromises(); await wrapper.get("form").trigger("submit");
    expect(projectApi.members).not.toHaveBeenCalled(); wrapper.unmount();
  });
  it("弹窗内添加确认人后自动选中，并使用最新修订号提交立项", async () => {
    const wrapper = mount(ProjectLifecyclePanel, { props: { project }, global: { stubs } }); await flushPromises();
    await button(wrapper, "提交立项").trigger("click"); await button(wrapper, "添加确认人").trigger("click"); await wrapper.get(".confirmation-picker select").setValue("director");
    await button(wrapper, "添加并选中").trigger("click"); await flushPromises();
    expect(executionApi.confirmer).toHaveBeenCalledWith("project-a", "director", 7);
    expect(wrapper.get('[name="confirmerId"]').element).toHaveProperty("value", "director"); expect(wrapper.emitted("changed")).toBeUndefined();
    await wrapper.get("form").trigger("submit"); await flushPromises();
    expect(executionApi.transition).toHaveBeenCalledWith("project-a", { revision: 8, action: "SUBMIT", confirmerId: "director", reason: "" });
    expect(wrapper.emitted("changed")).toHaveLength(1); wrapper.unmount();
  });
  // 草稿补充与立项是顺序写入，保存失败不能继续提交旧版本。
  it.each([false,true])("立项补充资料保存失败=%s 时遵循版本顺序", async failure => {
    vi.mocked(executionApi.confirmation).mockReset().mockResolvedValue({confirmers:[candidate],canConfirm:false});
    if(failure) vi.mocked(projectApi.update).mockRejectedValueOnce(new Error("save failed"));
    else vi.mocked(projectApi.update).mockResolvedValueOnce(undefined);
    const wrapper=mount(ProjectLifecyclePanel,{props:{project},global:{stubs}});await flushPromises();
    await button(wrapper,"提交立项").trigger("click");await flushPromises();
    await wrapper.get('input[name="name"]').setValue("补充后的项目名称");
    await wrapper.get("form").trigger("submit");await flushPromises();
    expect(projectApi.update).toHaveBeenCalledWith("project-a",expect.objectContaining({name:"补充后的项目名称"}),7,"");
    if(failure){expect(executionApi.transition).not.toHaveBeenCalled();expect(wrapper.get('input[name="name"]').element).toHaveProperty("value","补充后的项目名称");}
    else expect(executionApi.transition).toHaveBeenCalledWith("project-a",expect.objectContaining({revision:8,action:"SUBMIT"}));
    wrapper.unmount();
  });
  // 两种身份可能属于同一人；合并入口后仍按确认人与管理者各自的后端动作执行，不能扩大权限。
  it.each([
    { name: "项目管理者", canManage: true, canConfirm: false, action: "WITHDRAW" },
    { name: "指定确认人", canManage: false, canConfirm: true, action: "RETURN" },
    { name: "兼具两种身份", canManage: true, canConfirm: true, action: "RETURN" },
    { name: "普通项目成员", canManage: false, canConfirm: false, action: undefined },
  ])("$name 只看到一个有权限的退回草稿入口", async ({ canManage, canConfirm, action }) => {
    vi.mocked(executionApi.confirmation).mockReset().mockResolvedValue({ confirmers: [], canConfirm });
    const wrapper = mount(ProjectLifecyclePanel, { props: { project: { ...project, status: "PENDING_CONFIRMATION", canManage } }, global: { stubs } }); await flushPromises();
    const names = wrapper.findAll("button").map(item => item.text());
    expect(names).not.toContain("撤回提交");
    expect(names.filter(name => name === "退回草稿")).toHaveLength(action ? 1 : 0);
    if (action) {
      await button(wrapper, "退回草稿").trigger("click"); await wrapper.get("form").trigger("submit"); await flushPromises();
      expect(executionApi.transition).toHaveBeenCalledExactlyOnceWith("project-a", { revision: 7, action, reason: "" });
      expect(wrapper.emitted("changed")).toHaveLength(1);
    } else expect(executionApi.transition).not.toHaveBeenCalled();
    wrapper.unmount();
  });
  it("创建项目提交所选开始和结束时分", async () => {
    const wrapper = mount(ProjectCreateWizard, { global: { stubs } }); await flushPromises(); await wrapper.get(".project-choice").trigger("click");
    await wrapper.get('input[name="name"]').setValue("培训项目");
    const dates = wrapper.findAllComponents(ArtDatePicker); expect(dates).toHaveLength(2);
    await dates[0]!.get("input.el-input__inner").setValue("2026-10-11 09:35"); await dates[1]!.get("input.el-input__inner").setValue("2026-10-11 17:45"); await wrapper.get("form").trigger("submit"); await flushPromises();
    expect(projectApi.create).toHaveBeenCalledWith(expect.objectContaining({ details: expect.objectContaining({ startDate: "2026-10-11T09:35", endDate: "2026-10-11T17:45" }) })); wrapper.unmount();
  });
  it("显示本地时分并兼容旧日期和未计划值", () => {
    expect(projectDateTime("2026-10-11T09:35:00")).toBe("2026-10-11 09:35"); expect(projectDateTime("2026-10-11")).toBe("2026-10-11"); expect(projectDateTime(null)).toBe("待定");
  });
});
