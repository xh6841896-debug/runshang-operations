import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiRequest } from "../src/api/http";
import type { ProjectDetail } from "../src/api/projects";
import ProjectClosurePanel from "../src/components/projects/ProjectClosurePanel.vue";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("vue-router", async original => ({ ...await original<typeof import("vue-router")>(), useRouter: () => ({ push }) }));
vi.mock("../src/api/http", async original => ({ ...await original<typeof import("../src/api/http")>(), apiRequest: vi.fn() }));
const project = { id: "close-project", revision: 9, canManage: true, status: "ACTIVE" } as ProjectDetail;
const overview = { risks: [{ id: "task", kind: "TASK", name: "待归档任务", risk: "未完成执行记录" }], confirmers: [{ id: "director", displayName: "部门总监" }], canConfirm: false };
const stubs = { ElDialog: { template: '<div data-dialog><slot /></div>' } };
const button = (wrapper: ReturnType<typeof mount>, name: string) => wrapper.findAll("button").find(item => item.text() === name)!;
const writes = () => vi.mocked(apiRequest).mock.calls.filter(([, input]) => input?.method === "POST");

/** 结项审批保留提交人与指定确认人的授权边界，仅移除重复界面确认与重复返回入口。 */
describe("项目结项交互", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(apiRequest).mockImplementation(async (_path, input) => input?.method === "POST" ? undefined : overview);
  });

  it("提交人核对风险后一次提交，不能自动执行确认人审批", async () => {
    const wrapper = mount(ProjectClosurePanel, { props: { project }, global: { stubs } }); await flushPromises();
    await button(wrapper, "检查并提交结项").trigger("click"); await flushPromises();
    await wrapper.get("select").setValue("director"); await wrapper.get("form").trigger("submit");
    expect(writes()).toHaveLength(0);
    await wrapper.get('input[type="checkbox"]').setValue(true); await wrapper.get("form").trigger("submit"); await flushPromises();
    expect(writes()).toHaveLength(1);
    expect(JSON.parse(writes()[0]![1]!.body as string)).toMatchObject({ action: "SUBMIT", revision: 9, confirmerId: "director", acknowledged: true });
    expect(wrapper.find("[data-dialog]").exists()).toBe(false); expect(wrapper.emitted("changed")).toHaveLength(1); wrapper.unmount();
  });

  it("兼具管理与确认权限时仅保留一个退回入口，并执行确认人退回", async () => {
    vi.mocked(apiRequest).mockImplementation(async (_path, input) => input?.method === "POST" ? undefined : { ...overview, canConfirm: true });
    const wrapper = mount(ProjectClosurePanel, { props: { project: { ...project, status: "PENDING_CLOSE" } }, global: { stubs } }); await flushPromises();
    expect(wrapper.findAll("button").map(item => item.text())).toEqual(["去处理", "确认结项", "退回执行"]);
    await button(wrapper, "退回执行").trigger("click"); await flushPromises();
    await wrapper.get('input[type="checkbox"]').setValue(true); await wrapper.get("form").trigger("submit"); await flushPromises();
    expect(JSON.parse(writes()[0]![1]!.body as string).action).toBe("RETURN"); wrapper.unmount();
  });

  it("管理者不是确认人时只能用原撤回权限退回执行", async () => {
    const wrapper = mount(ProjectClosurePanel, { props: { project: { ...project, status: "PENDING_CLOSE" } }, global: { stubs } }); await flushPromises();
    expect(wrapper.findAll("button").map(item => item.text())).toEqual(["退回执行"]);
    await button(wrapper, "退回执行").trigger("click"); await flushPromises();
    await wrapper.get('input[type="checkbox"]').setValue(true); await wrapper.get("form").trigger("submit"); await flushPromises();
    expect(JSON.parse(writes()[0]![1]!.body as string).action).toBe("WITHDRAW"); wrapper.unmount();
  });

  it("指定确认人看到风险后一次点击批准，不弹出重复核对窗口", async () => {
    vi.mocked(apiRequest).mockImplementation(async (_path, input) => input?.method === "POST" ? undefined : { ...overview, canConfirm: true });
    const wrapper = mount(ProjectClosurePanel, { props: { project: { ...project, canManage: false, status: "PENDING_CLOSE" } }, global: { stubs } }); await flushPromises();
    expect(wrapper.text()).toContain("待归档任务：未完成执行记录"); expect(writes()).toHaveLength(0);
    await button(wrapper, "确认结项").trigger("click"); await flushPromises();
    expect(writes()).toHaveLength(1); expect(JSON.parse(writes()[0]![1]!.body as string)).toMatchObject({ action: "CONFIRM", acknowledged: true, revision: 9 });
    expect(wrapper.find("[data-dialog]").exists()).toBe(false); expect(wrapper.emitted("changed")).toHaveLength(1); wrapper.unmount();
  });

  it("普通项目成员不获得结项审批或退回入口", async () => {
    const wrapper = mount(ProjectClosurePanel, { props: { project: { ...project, canManage: false, status: "PENDING_CLOSE" } }, global: { stubs } }); await flushPromises();
    expect(wrapper.findAll("button")).toHaveLength(0); expect(writes()).toHaveLength(0); wrapper.unmount();
  });

  it("非待结项状态即使收到过期审批权限也不显示审批入口", async () => {
    vi.mocked(apiRequest).mockResolvedValue({ ...overview, canConfirm: true });
    const wrapper = mount(ProjectClosurePanel, { props: { project }, global: { stubs } }); await flushPromises();
    expect(wrapper.findAll("button").map(item => item.text())).toEqual(["检查并提交结项"]); expect(writes()).toHaveLength(0); wrapper.unmount();
  });
  // 礼花只由真实确认成功触发：提交申请、退回、读取状态和失败响应均不能冒充完成。
  it('礼花仅在确认结项接口成功后触发一次，失败后允许安全重试',async()=>{
    let fail=true;const celebrate=vi.fn();window.addEventListener('runshang:project-closed',celebrate);
    vi.mocked(apiRequest).mockImplementation(async(_path,input)=>{if(input?.method==='POST'){if(fail)throw new Error('failed');return;}return {...overview,canConfirm:true};});
    const wrapper=mount(ProjectClosurePanel,{props:{project:{...project,status:'PENDING_CLOSE'}},global:{stubs}});await flushPromises();expect(celebrate).not.toHaveBeenCalled();
    await button(wrapper,'确认结项').trigger('click');await flushPromises();expect(celebrate).not.toHaveBeenCalled();expect(wrapper.emitted('changed')).toBeUndefined();
    fail=false;await button(wrapper,'确认结项').trigger('click');await flushPromises();expect(celebrate).toHaveBeenCalledTimes(1);expect(wrapper.emitted('changed')).toHaveLength(1);
    wrapper.unmount();window.removeEventListener('runshang:project-closed',celebrate);
  });
  it('提交申请与退回执行不播放礼花',async()=>{
    const celebrate=vi.fn();window.addEventListener('runshang:project-closed',celebrate);
    for(const status of ['ACTIVE','PENDING_CLOSE'] as const){
      const wrapper=mount(ProjectClosurePanel,{props:{project:{...project,status}},global:{stubs}});await flushPromises();await button(wrapper,status==='ACTIVE'?'检查并提交结项':'退回执行').trigger('click');await flushPromises();
      if(status==='ACTIVE')await wrapper.get('select').setValue('director');await wrapper.get('input[type="checkbox"]').setValue(true);await wrapper.get('form').trigger('submit');await flushPromises();expect(celebrate).not.toHaveBeenCalled();wrapper.unmount();
    }
    window.removeEventListener('runshang:project-closed',celebrate);
  });

});
