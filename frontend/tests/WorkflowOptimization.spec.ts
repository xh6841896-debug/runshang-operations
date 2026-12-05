import { mount, flushPromises, type VueWrapper } from "@vue/test-utils";
import { defineComponent, h, ref, nextTick } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthStore } from "../src/stores/auth";
import { useFormDraft } from "../src/composables/useFormDraft";
import { ApiError } from "../src/api/http";
import { emptyProfile, type Resource } from "../src/api/resources";
import FormDraftNotice from "../src/components/FormDraftNotice.vue";
import LecturerProfile from "../src/components/projects/LecturerProfile.vue";
import AgendaCourseware from "../src/components/projects/AgendaCourseware.vue";
import ProjectDetailsFields from "../src/components/projects/ProjectDetailsFields.vue";
import ProjectDetailView from "../src/views/ProjectDetailView.vue";
import { createMemoryHistory, createRouter } from "vue-router";

// 定向验证草稿异步竞争和实际组件操作，不向本机后台创建、覆盖或删除业务数据。
const mocks = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("../src/api/http", async original => ({ ...(await original<typeof import("../src/api/http")>()), apiRequest: mocks.request }));
let wrapper: VueWrapper | undefined;
beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore().user = { id: "employee-1", departmentId: "dept-1", username: "staff", displayName: "员工", roles: [], permissions: ["resource:read", "project:read"], passwordChangeRequired: false };
});
afterEach(() => { wrapper?.unmount(); wrapper = undefined; vi.useRealTimers(); });

function draftForm() {
  const input = ref({ name: "" }); let draft!: ReturnType<typeof useFormDraft<typeof input.value>>;
  wrapper = mount(defineComponent({ setup() {
    draft = useFormDraft({ key: () => "project-create", value: () => input.value, apply: value => { input.value = value; } });
    return () => h(FormDraftNotice, { draft });
  } }));
  return { input, get draft() { return draft; } };
}

describe("员工草稿", () => {
  it("恢复前不替换输入，只有明确恢复才使用已有草稿", async () => {
    mocks.request.mockResolvedValue({ content: { name: "昨天填写的项目" }, revision: 2, updatedAt: "2026-10-25T08:00:00Z" });
    const form = draftForm(); await form.draft.load();
    expect(form.input.value.name).toBe(""); expect(wrapper!.text()).toContain("恢复填写");
    await wrapper!.findAll("button").find(button => button.text() === "恢复填写")!.trigger("click");
    expect(form.input.value.name).toBe("昨天填写的项目");
    expect(mocks.request).toHaveBeenCalledTimes(1);
  });
  it("自动保存串行写入修订号，正式保存后清理且不重新创建草稿", async () => {
    mocks.request.mockImplementation(async (_path: string, options?: RequestInit) => options?.method === "PUT"
      ? { content: JSON.parse(String(options.body)).content, revision: 1, updatedAt: "2026-10-25T08:00:00Z" }
      : { content: null, revision: 0, updatedAt: null });
    const form = draftForm(); await form.draft.load();
    form.input.value.name = "新项目"; await nextTick(); await form.draft.flush();
    expect(mocks.request).toHaveBeenCalledWith("/form-drafts/project-create", expect.objectContaining({ method: "PUT", body: JSON.stringify({ content: { name: "新项目" }, revision: 0 }) }));
    await form.draft.clear(); form.input.value.name = "已保存后的变化"; await nextTick(); await form.draft.flush();
    expect(mocks.request.mock.calls.filter(([, options]) => options?.method === "PUT")).toHaveLength(1);
    expect(mocks.request).toHaveBeenCalledWith("/form-drafts/project-create?revision=1", { method: "DELETE" });
  });
  it("另一个窗口冲突后停止写入，切换账号也不把旧输入写入新账号", async () => {
    mocks.request.mockImplementation(async (_path: string, options?: RequestInit) => {
      if (options?.method === "PUT") throw new ApiError(409, "DRAFT_CONFLICT", "另一个窗口已更新草稿");
      return { content: null, revision: 0, updatedAt: null };
    });
    const form = draftForm(); await form.draft.load(); form.input.value.name = "旧窗口输入";
    await nextTick(); await form.draft.flush(); expect(form.draft.status.value).toBe("conflict");
    await form.draft.flush(); expect(mocks.request.mock.calls.filter(([, options]) => options?.method === "PUT")).toHaveLength(1);
    useAuthStore().user = null; form.input.value.name = "退出后的输入"; await nextTick(); await form.draft.flush();
    expect(mocks.request.mock.calls.filter(([, options]) => options?.method === "PUT")).toHaveLength(1);
  });
});

describe("项目创建与讲师课件操作", () => {
  // 讲师资料与资源目录共用主档契约，夹具带上正常返回的状态和字段。
  const lecturer: Resource = {id:"l",kind:"LECTURER",name:"王老师",region:"福州",creditCode:null,profile:{...emptyProfile(),organization:"学院"},status:"ACTIVE",revision:0};
  it("项目四个分区反复切换不残留空白或破坏节点", async () => {
    const project = { id: "p", name: "测试项目", code: "P-1", status: "ACTIVE", canManage: false, executionInitialized: true, snapshot: { typeName: "培训", typeCode: "TRAINING", definition: {} }, enabledModules: ["activities", "lecturers"], revision: 0, departmentName: "部门", managerName: "员工", region: "福州" };
    mocks.request.mockResolvedValue(project);
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: "/projects/:id", component: ProjectDetailView }, { path: "/projects", component: { template: "<div />" } }] });
    await router.push("/projects/p?tab=overview"); await router.isReady();
    const failures: unknown[] = [];
    wrapper = mount(ProjectDetailView, { global: { plugins: [router], config: { errorHandler: error => failures.push(error) }, stubs: {
      ProjectOverviewPanel: { template: "<div>概览内容</div>" }, ProjectActivitySummary: { template: "<div>活动内容</div>" },
      ProjectMaterialsPanel: { template: "<div>材料内容</div>" }, ProjectWorkPanel: { template: "<div>任务内容</div>" },
      ProjectLifecyclePanel: true, ProjectIndicatorsPanel: true, ProjectClosurePanel: true, ElPopover: true,
    } } });
    await flushPromises();
    for (const tab of ["activities", "tasks", "materials", "overview", "activities"] as const) {
      await router.push({ query: { tab } }); await flushPromises();
      expect(wrapper!.text()).toContain({ activities: "活动内容", tasks: "任务内容", materials: "材料内容", overview: "概览内容" }[tab]);
      // 现行项目仅保留一层分区导航，切换不能恢复已移除的第二层导航。
      expect(wrapper!.get('nav[aria-label="项目分区"] a[aria-current="page"]').text()).toBe({activities:'活动',tasks:'任务',materials:'材料',overview:'概览'}[tab]);
    }
    expect(failures).toEqual([]);
  });
  it("沿用本机精简字段，必要资料直接填写且不恢复重建版本的冗余输入", () => {
    // 本机已经精简过字段，保留直接填写方式，草稿能力不要求重新引入折叠区。
    wrapper = mount(ProjectDetailsFields, {
      props: {
        modelValue: { name: "", departmentId: "d", managerId: "u", serviceUnit: "", region: "", targetAudience: "", startDate: null, endDate: null, objective: "" },
        options: { administrator: false, employeeId: "u", departmentId: "d", departments: [{ id: "d", name: "部门" }], employees: [{ id: "u", displayName: "员工", departmentId: "d", canManage: true }] },
      }, global: { stubs: { RegionPicker: true } },
    });
    expect(wrapper!.find("details").exists()).toBe(false);
    expect(wrapper!.find("input[name=serviceUnit]").exists()).toBe(true);
    expect(wrapper!.find("input[name=targetAudience]").exists()).toBe(false);
    expect(wrapper!.get("input[name=name]").attributes("required")).toBeDefined();
  });
  it("讲师活动记录显示活动、议程和授课状态，并保留直达链接", async () => {
    wrapper = mount(LecturerProfile, { props: { resource:lecturer,canEdit:false,files: [], history: [{ id: "u", projectId: "p", projectName: "培训项目", activityId: "a", activityName: "春季培训", agendaId: "g", agendaName: "专题课程", startsAt: "2035-06-01T01:00:00Z", activityStatus: "PLANNED", confirmedAt: null }] }, global: { stubs: { RouterLink: { props: ["to"], template: '<a :data-to="JSON.stringify(to)"><slot /></a>' } } } });
    await wrapper!.findAll("button").find(button => button.text() === "活动记录")!.trigger("click");
    expect(wrapper!.text()).toContain("春季培训"); expect(wrapper!.text()).toContain("培训项目"); expect(wrapper!.text()).toContain("授课未确认");
    expect(wrapper!.get("a").attributes("data-to")).toContain('/resources/l/activities/p/a');
  });
  it("同名课件按不可变版本分别显示使用统计，文件页保留照片管理入口", async () => {
    mocks.request.mockImplementation(async (path:string)=>path.endsWith("/summary") ? [{sourceId:"v1",usageCount:3,lastActivityName:"春季培训",lastUsedAt:"2035-06-01"}] : []);
    wrapper=mount(LecturerProfile,{props:{resource:lecturer,canEdit:false,files:[{id:"v1",name:"同名课程.pdf",category:"课件",version:1,uploaded_at:"2035-01-01"},{id:"v2",name:"同名课程.pdf",category:"课件",version:2,uploaded_at:"2035-02-01"}],history:[]},global:{stubs:{RouterLink:true}}});
    await wrapper.findAll("button").find(button=>button.text()==="课件与文件")!.trigger("click");await flushPromises();
    const rows=wrapper.findAll(".courseware-usage");expect(rows[0]!.text()).toContain("已关联 3 场活动");expect(rows[0]!.text()).toContain("春季培训");expect(rows[1]!.text()).toContain("已关联 0 场活动");
    expect(wrapper.text()).not.toContain("管理课件与照片");
    await wrapper.setProps({canEdit:true});expect(wrapper.text()).toContain("管理课件与照片");
  });
  it("在议程中选定课件版本，提交项目与议程上下文及当前修订号", async () => {
    const state = { material: { id: "m", revision: 7 }, versions: [], canLink: true, sharedFiles: [{ id: "file-v2", name: "课程", version: 2, uploadedAt: "2035-01-01T00:00:00Z" }] };
    mocks.request.mockImplementation(async (path: string) => path.includes("policy") ? { available: true, extensions: ["pdf"] } : state);
    wrapper = mount(AgendaCourseware, { props: { projectId: "p", activityId: "a", agendaId: "g", canEdit: true } });
    // 常显区域挂载后即加载课件；不再伪造已经移除的折叠事件。
    await flushPromises();
    expect(wrapper!.find("details").exists()).toBe(false);
    expect(mocks.request).toHaveBeenCalledWith("/projects/p/activities/a/agenda/g/courseware");
    await wrapper!.get("select").setValue("file-v2");
    await wrapper!.findAll("form")[0]!.trigger("submit"); await flushPromises();
    expect(mocks.request).toHaveBeenCalledWith("/projects/p/activities/a/agenda/g/courseware", expect.objectContaining({ method: "POST", body: JSON.stringify({ resourceFileId: "file-v2", revision: 7 }) }));
  });
});
