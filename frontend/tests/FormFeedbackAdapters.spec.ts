import { flushPromises, mount } from "@vue/test-utils";
import { defineComponent, ref } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiRequest, ApiError } from "../src/api/http";
import { identityApi, type IdentityOverview } from "../src/api/identity";
import { participantApi } from "../src/api/participants";
import { materialApi } from "../src/api/materials";
import { emptyDefinition } from "../src/api/projects";
import { fieldErrorsDirective, useFormFeedback } from "../src/composables/useFormFeedback";
import AttendanceCheckInDialog from "../src/components/projects/AttendanceCheckInDialog.vue";
import EmployeeBatchDialog from "../src/components/identity/EmployeeBatchDialog.vue";
import SupplementMaterialDialog from "../src/components/projects/SupplementMaterialDialog.vue";
import TemplatePlanEditor from "../src/components/projects/TemplatePlanEditor.vue";
import TemplateRequirementsEditor from "../src/components/projects/TemplateRequirementsEditor.vue";
import EvaluationQuestionsEditor from "../src/components/projects/EvaluationQuestionsEditor.vue";

vi.mock("../src/api/http", async original => ({ ...await original<typeof import("../src/api/http")>(), apiRequest: vi.fn() }));
vi.mock("../src/api/identity", async original => ({ ...await original<typeof import("../src/api/identity")>(), identityApi: { batch: vi.fn() } }));
vi.mock("../src/api/participants", async original => ({ ...await original<typeof import("../src/api/participants")>(), participantApi: { checkinLink: vi.fn(), manageCheckin: vi.fn() } }));
vi.mock("../src/api/materials", async original => ({ ...await original<typeof import("../src/api/materials")>(), materialApi: { categories: vi.fn() } }));

/** 验证真实业务表单和重复行适配，避免只有通用指令测试通过而实际字段无法定位。 */
describe("业务表单字段反馈适配", () => {
  const wrappers: ReturnType<typeof mount>[] = [];
  const global = { directives: { "field-errors": fieldErrorsDirective }, stubs: { ElDialog: { template: "<div><slot /></div>" } } };
  beforeEach(() => {
    vi.clearAllMocks(); vi.mocked(materialApi.categories).mockResolvedValue([]);
    vi.mocked(participantApi.checkinLink).mockResolvedValue({ enabled: false, configured: true, startsAt: "2026-10-10T08:00:00+08:00", endsAt: "2026-10-10T09:00:00+08:00", url: "", qrDataUrl: "" });
  });
  afterEach(() => { wrappers.forEach(wrapper => wrapper.unmount()); wrappers.length = 0; });

  it("签到结束不晚于开始时直接标记结束时间，且不发送无效请求", async () => {
    const wrapper = mount(AttendanceCheckInDialog, { attachTo: document.body, global, props: { projectId: "project-a", activityId: "activity-a", canManage: true, node: { id: "node-a", name: "入场", occurs_at: "2026-10-10T08:00:00+08:00" } } }); wrappers.push(wrapper);
    await flushPromises();
    await wrapper.get('input[name="endsAt"]').setValue(wrapper.get<HTMLInputElement>('input[name="startsAt"]').element.value);
    await wrapper.get("form").trigger("submit"); await flushPromises();
    expect(wrapper.get('input[name="endsAt"]').attributes("aria-invalid")).toBe("true");
    expect(wrapper.get(".field-error-message").text()).toBe("结束时间必须晚于开始时间");
    expect(wrapper.find(".identity-error").exists()).toBe(false); expect(participantApi.manageCheckin).not.toHaveBeenCalled();
  });

  it("批量员工的短密码错误显示在粘贴区域，提示不回显密码", async () => {
    const wrapper = mount(EmployeeBatchDialog, { attachTo: document.body, global, props: { data: { departments: [], roles: [] } as unknown as IdentityOverview } }); wrappers.push(wrapper);
    await wrapper.get('textarea[name="rows"]').setValue("user\t测试员工\t123");
    await wrapper.get("form").trigger("submit"); await flushPromises();
    expect(wrapper.get('textarea[name="rows"]').attributes("aria-invalid")).toBe("true");
    expect(wrapper.get(".field-error-message").text()).toBe("第 1 行的临时密码至少需要 8 个字符。");
    expect(wrapper.find(".identity-error").exists()).toBe(false); expect(identityApi.batch).not.toHaveBeenCalled();
  });

  it("保存期间保留签到表单，异步服务端时间错误仍定位到原控件", async () => {
    let reject!: (reason: unknown) => void;
    vi.mocked(participantApi.manageCheckin).mockImplementation(() => new Promise((_, fail) => { reject = fail; }));
    const wrapper = mount(AttendanceCheckInDialog, { attachTo: document.body, global, props: { projectId: "project-a", activityId: "activity-a", canManage: true, node: { id: "node-a", name: "入场", occurs_at: "2026-10-10T08:00:00+08:00" } } }); wrappers.push(wrapper);
    await flushPromises(); const end = wrapper.get('input[name="endsAt"]').element;
    await wrapper.get("form").trigger("submit");
    expect(wrapper.get('input[name="endsAt"]').element).toBe(end);
    reject(new ApiError(400, "VALIDATION_FAILED", "请检查输入内容", undefined, { endsAt: "结束时间超出活动范围" })); await flushPromises();
    expect(wrapper.get('input[name="endsAt"]').element).toBe(end);
    expect(wrapper.get('input[name="endsAt"]').attributes("aria-invalid")).toBe("true");
    expect(wrapper.get(".field-error-message").text()).toBe("结束时间超出活动范围");
    expect(wrapper.find(".identity-error").exists()).toBe(false);
  });

  it("补充归档日期和类别按 API 字段名显示服务端错误", async () => {
    vi.mocked(apiRequest).mockRejectedValue(new ApiError(400, "VALIDATION_FAILED", "请检查输入内容", undefined, { categoryId: "请选择可用类别", materialDate: "请选择有效材料日期" }));
    const wrapper = mount(SupplementMaterialDialog, { attachTo: document.body, global, props: { projectId: "project-a", categories: [] } }); wrappers.push(wrapper);
    const input = wrapper.get<HTMLInputElement>('input[name="file"]');
    Object.defineProperty(input.element, "files", { configurable: true, value: [new File(["%PDF-1.4"], "report.pdf", { type: "application/pdf" })] });
    await input.trigger("change"); await wrapper.get("form").trigger("submit"); await flushPromises();
    expect(wrapper.get('[name="categoryId"]').attributes("aria-invalid")).toBe("true");
    expect(wrapper.get('[name="materialDate"]').attributes("aria-invalid")).toBe("true");
    expect(wrapper.find(".identity-error").exists()).toBe(false);
  });

  it("模板第二行、嵌套材料和题目错误不会误标模板名称或第一行", async () => {
    const host = defineComponent({
      components: { TemplatePlanEditor, TemplateRequirementsEditor },
      setup() {
        const definition = ref(emptyDefinition()); definition.value.modules = ["evaluation"];
        definition.value.tasks = [{ name: "任务甲", stageCode: "", description: "" }, { name: "任务乙", stageCode: "", description: "" }];
        definition.value.executionTypes = [{ name: "类型甲", description: "", fields: [], materials: [{ name: "材料甲", description: "", required: true }] }];
        definition.value.evaluationQuestions = [{ code: "Q1", title: "问题甲", type: "TEXT", required: true, options: [] }, { code: "Q2", title: "问题乙", type: "TEXT", required: true, options: [] }];
        return { definition, feedback: useFormFeedback() };
      },
      template: '<form v-field-errors="feedback" @submit.prevent><input name="name" value="模板名称" /><TemplatePlanEditor v-model="definition" /><TemplateRequirementsEditor v-model="definition" /><button>保存</button></form>',
    });
    const wrapper = mount(host, { attachTo: document.body, global }); wrappers.push(wrapper); await flushPromises(); await wrapper.get("form").trigger("submit");
    const fields = { "definition.tasks[1].name": "请修改第二个任务", "definition.executionTypes[0].materials[0].name": "请修改事项材料", "definition.evaluationQuestions[1].title": "请修改第二个题目" };
    expect(wrapper.vm.feedback.message(new ApiError(400, "VALIDATION_FAILED", "请检查输入内容", undefined, fields), "保存失败")).toBe(""); await flushPromises();
    for (const name of Object.keys(fields)) expect(wrapper.get(`[name="${name}"]`).attributes("aria-invalid")).toBe("true");
    expect(wrapper.get('[name="name"]').attributes("aria-invalid")).toBeUndefined();
    expect(wrapper.get('[name="definition.tasks[0].name"]').attributes("aria-invalid")).toBeUndefined();
    const questions = mount(EvaluationQuestionsEditor, { props: { modelValue: [{ code: "Q1", title: "问卷题目", type: "SINGLE", required: true, options: ["甲", "乙"] }] } }); wrappers.push(questions);
    expect(questions.find('[name="questions[0].options"]').exists()).toBe(true);
  });
});
