import { mount, flushPromises, type VueWrapper } from "@vue/test-utils";
import { defineComponent, h, nextTick } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { useAuthStore } from "../src/stores/auth";
import { useTablePreferences } from "../src/composables/useTablePreferences";
import { tableCsv } from "../src/utils/tableExport";
import { ApiError } from "../src/api/http";
import WorkflowTable from "../src/components/workspace/WorkflowTable.vue";
import { emptyDefinition } from "../src/api/projects";
import { project as fixtureProject } from "./fixtures/art-design-data";
import ProjectTable from "../src/components/projects/ProjectTable.vue";
import ActivityEditorDialog from "../src/components/projects/ActivityEditorDialog.vue";

// 仅验证本轮表格、批量提交和折叠表单；请求替身不会写入本机真实比赛、项目或人员记录。
const mocks = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("../src/api/http", async original => ({ ...(await original<typeof import("../src/api/http")>()), apiRequest: mocks.request }));
let wrapper: VueWrapper | undefined;
const user = (id: string) => ({ id, departmentId: "dept", username: id, displayName: "员工", roles: [], permissions: ["project:read"], passwordChangeRequired: false });
const row = (id: string, canExecute = true) => ({ id, projectId: "p", projectName: "培训项目", projectStatus: "ACTIVE", name: id === "t1" ? "筹备培训" : id === "t2" ? "核对材料" : "查看任务", status: "IN_PROGRESS", revision: 7, canExecute, canManage: false, kind: "TASK", progress: 25, result: "原办理记录" });
const Popover = { template: "<div><slot name='reference' /><slot /></div>" };
beforeEach(() => { mocks.request.mockReset(); localStorage.clear(); useAuthStore().user = user("polish-account"); });
afterEach(() => { wrapper?.unmount(); wrapper = undefined; });
async function mountTasks(items = [row("t1"), row("t2"), row("readonly", false)]) {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: "/tasks", component: { template: "<div />" } }] });
  await router.push("/tasks?status=OPEN"); await router.isReady();
  wrapper = mount(WorkflowTable, { props: { kind: "tasks", items }, global: { plugins: [router], stubs: { ElPopover: Popover } } });
  await flushPromises(); return wrapper;
}

describe("表格显示与清单", () => {
  it("必须列不能隐藏，显示设置按账号隔离且不保存行数据", async () => {
    let preferences!: ReturnType<typeof useTablePreferences>;
    wrapper = mount(defineComponent({ setup() { preferences = useTablePreferences("test", [{ id: "name", label: "名称", required: true }, { id: "owner", label: "负责人" }]); return () => h("div"); } }));
    preferences.toggle("name", false); expect(preferences.visible.value.map(x => x.id)).toContain("name");
    preferences.toggle("owner", false); preferences.value.density = "compact"; await nextTick();
    const stored = localStorage.getItem("runshang.table.v1:polish-account:test")!;
    expect(JSON.parse(stored)).toEqual({ columns: ["name"], density: "compact", stripe:false, border:false });
    useAuthStore().user = user("another-account"); await nextTick(); expect(preferences.visible.value).toHaveLength(2); expect(preferences.value.density).toBe("comfortable");
    useAuthStore().user = user("polish-account"); await nextTick(); expect(preferences.visible.value.map(x => x.id)).toEqual(["name"]);
  });
  it("清单支持中文、引号、换行，危险的公式文本按普通文字导出", () => {
    const result = tableCsv(["名称", "说明"], [["企业培训", '包含"引号"\n换行'], [" =HYPERLINK(1)", "@公式"], ["\t危险输入", "正常"]]);
    expect(result).toContain('"企业培训","包含""引号""\n换行"');
    expect(result).toContain('"\' =HYPERLINK(1)"'); expect(result).toContain('"\'@公式"'); expect(result).toContain('"\'\t危险输入"'); expect(result.startsWith("\uFEFF")).toBe(true);
    const report = tableCsv(["名称"], [["企业培训"]], { generatedAt: "2026-10-25 18:00", filters: "状态：待开展", range: "本页已授权记录" });
    expect(report).toContain('"筛选条件","状态：待开展"'); expect(report).toContain('"数据口径","本页已授权记录"');
  });
  it("调整显示列后表头和单元格一起变化，刷新组件仍保留设置", async () => {
    await mountTasks([row("t1")]);
    await wrapper!.findAll(".table-display-menu label").find(label => label.text() === "负责人")!.get("input").setValue(false);
    expect(wrapper!.find("td.business-column-owner").exists()).toBe(false); expect(wrapper!.findAll("th").some(th => th.text() === "负责人")).toBe(false);
    wrapper!.unmount(); wrapper = undefined; await mountTasks([row("t1")]); expect(wrapper!.find("td.business-column-owner").exists()).toBe(false);
  });
  it("项目进度未知时保留暂无任务，并携带筛选返回地址", async () => {
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: "/projects", component: { template: "<div />" } }, { path: "/projects/:id", component: { template: "<div />" } }] });
    await router.push("/projects?search=培训&type=x&page=2"); await router.isReady();
    wrapper = mount(ProjectTable, { props: { projects: [{ ...fixtureProject, id: "p", code: "P-1", name: "培训项目", status: "ACTIVE", progress: null, snapshot:{...fixtureProject.snapshot,source:"TYPE" as const,definition:emptyDefinition()} }] }, global: { plugins: [router], stubs: { ElPopover: Popover } } });
    expect(wrapper.text()).toContain("暂无任务"); const target = router.resolve(wrapper.get(".business-record-name").attributes("href")!);
    expect(target.query.returnTo).toBe("/projects?search=培训&type=x&page=2");
  });
});

describe("批量操作边界", () => {
  it("明确确认后只完成有权限的所选任务，并保留每一项冲突结果", async () => {
    mocks.request.mockImplementation(async (path: string) => { if (path.includes("/t2/")) throw new ApiError(409, "REVISION_CONFLICT", "记录已变更，请刷新"); return null; });
    await mountTasks(); await wrapper!.get("input[aria-label='选择本页全部记录']").setValue(true);
    await wrapper!.findAll("button").find(button => button.text() === "标记完成 2 项")!.trigger("click"); expect(mocks.request).not.toHaveBeenCalled();
    await wrapper!.findAll("button").find(button => button.text() === "确认完成")!.trigger("click"); await flushPromises();
    expect(mocks.request).toHaveBeenCalledTimes(2);
    expect(mocks.request).toHaveBeenCalledWith("/projects/p/work/t1/progress", { method: "POST", body: JSON.stringify({ revision: 7, status: "COMPLETED", progress: 100, result: "原办理记录", reason: "" }) });
    expect(wrapper!.text()).toContain("已完成 1 项"); expect(wrapper!.text()).toContain("1 项未完成"); expect(wrapper!.text()).toContain("核对材料：记录已变更，请刷新");
    expect(wrapper!.emitted("updated")).toHaveLength(1);
  });
  it("切换账号后停止尚未开始的任务提交，不重复执行已有成功项", async () => {
    let resolve!: (value: unknown) => void; mocks.request.mockImplementation(() => new Promise(done => { resolve = done; }));
    await mountTasks([row("t1"), row("t2")]); await wrapper!.get("input[aria-label='选择本页全部记录']").setValue(true);
    await wrapper!.findAll("button").find(button => button.text() === "标记完成 2 项")!.trigger("click");
    await wrapper!.findAll("button").find(button => button.text() === "确认完成")!.trigger("click");
    expect(mocks.request).toHaveBeenCalledTimes(1); useAuthStore().user = user("new-user"); resolve(null); await flushPromises(); expect(mocks.request).toHaveBeenCalledTimes(1);
  });
  it("离开页面后停止后续写入", async () => {
    let resolve!: (value: unknown) => void; mocks.request.mockImplementation(() => new Promise(done => { resolve = done; }));
    await mountTasks([row("t1"), row("t2")]); await wrapper!.get("input[aria-label='选择本页全部记录']").setValue(true);
    await wrapper!.findAll("button").find(button => button.text() === "标记完成 2 项")!.trigger("click");
    await wrapper!.findAll("button").find(button => button.text() === "确认完成")!.trigger("click"); wrapper!.unmount(); wrapper = undefined;
    resolve(null); await flushPromises(); expect(mocks.request).toHaveBeenCalledTimes(1);
  });
});

describe("活动表单", () => {
  it("活动时间、地点和报名限制直接填写，输入后原值保持", async () => {
    // 本机的报名限制已直接展示，移植草稿和复制优化不恢复额外折叠操作。
    // 常用文本接口保留真实对象结构，草稿接口继续返回独立版本快照。
    mocks.request.mockImplementation(async (path:string)=>path.startsWith('/common-text/')?{items:[],canShare:false}:{ content: null, revision: 0, updatedAt: null });
    wrapper = mount(ActivityEditorDialog, { props: { projectId: "p", defaultRegion: "福建省" }, global: { stubs: { ElDialog: { template: "<div><slot /></div>" }, RegionPicker: true, ResourcePicker: true } } }); await flushPromises();
    const form = wrapper.get("form"); expect(form.find("input[name=startsAt]").exists()).toBe(true); expect(form.find("input[name=venueDetails]").exists()).toBe(true);
    await form.get("input[name=capacity]").setValue(100); await nextTick();
    expect((form.get("input[name=capacity]").element as HTMLInputElement).value).toBe("100");
    expect(wrapper.find("details.activity-registration-options").exists()).toBe(false);
  });
});
