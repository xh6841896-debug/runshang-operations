import { flushPromises, mount } from "@vue/test-utils";
import { defineComponent, ref } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../src/api/http";
import { fieldErrorsDirective, useFormFeedback } from "../src/composables/useFormFeedback";

/** 使用真实表单事件验证字段提示与焦点，不依赖后端、账号或当前业务数据。 */
describe("表单字段反馈", () => {
  const wrappers: ReturnType<typeof mount>[] = [];
  function prepare() {
    const component = defineComponent({
      setup() { return { feedback: useFormFeedback(), error:ref("") }; },
      template: `<div><p v-if="error" role="alert">{{error}}</p><form v-field-errors="feedback" @submit.prevent><label>名称<input name="name" required /></label><details><summary>更多资料</summary><label>结束时间<input name="endDate" /></label></details><fieldset><legend>角色</legend><label><input name="roleIds" type="checkbox" value="a" />甲</label><label><input name="roleIds" type="checkbox" value="b" />乙</label></fieldset><button>保存</button></form><form v-field-errors="feedback" @submit.prevent><input name="name" /></form></div>`,
    });
    const wrapper = mount(component, { attachTo: document.body, global: { directives: { "field-errors": fieldErrorsDirective } } });
    wrappers.push(wrapper);
    return wrapper;
  }
  afterEach(() => { wrappers.forEach(wrapper => wrapper.unmount()); wrappers.length = 0; vi.restoreAllMocks(); });

  it("缺失项在输入框下提示，修正时清除，其他表单不受影响", async () => {
    const wrapper = prepare(), input = wrapper.get<HTMLInputElement>('form input[name="name"]');
    await input.trigger("invalid"); await flushPromises();
    expect(input.attributes("aria-invalid")).toBe("true");
    expect(wrapper.get(".field-error-message").text()).toBe("请填写此项");
    expect(document.activeElement).toBe(input.element);
    expect(wrapper.find(".form-feedback-summary").exists()).toBe(false);
    expect(wrapper.findAll("form")[1]!.find(".field-error-message").exists()).toBe(false);
    await input.setValue("已填写");
    expect(input.attributes("aria-invalid")).toBeUndefined();
    expect(wrapper.find(".field-error-message").exists()).toBe(false);
  });

  it("服务端嵌套字段错误定位到真实控件，并展开更多资料", async () => {
    const wrapper = prepare();
    await wrapper.get("form").trigger("submit");
    const message = wrapper.vm.feedback.message(new ApiError(400, "VALIDATION_FAILED", "请检查输入内容", undefined, { "details.endDate": "结束时间不能早于开始时间" }), "保存失败");
    await flushPromises();
    expect(message).toBe("");
    expect(wrapper.get("details").attributes("open")).toBeDefined();
    expect(wrapper.get('input[name="endDate"]').attributes("aria-invalid")).toBe("true");
    expect(wrapper.get(".field-error-message").text()).toBe("结束时间不能早于开始时间");
  });

  it("系统错误和无法对应控件的错误仍保留可见反馈", async () => {
    const wrapper = prepare();
    await wrapper.get("form").trigger("submit");
    expect(wrapper.vm.feedback.message(new ApiError(403, "ACCESS_DENIED", "当前账号无权操作"), "保存失败")).toBe("当前账号无权操作");
    expect(wrapper.vm.feedback.message(new ApiError(400, "VALIDATION_FAILED", "请检查输入内容", undefined, { hidden: "需要补齐隐藏资料" }), "保存失败")).toBe("需要补齐隐藏资料");
    expect(wrapper.vm.feedback.message(new Error("内部堆栈"), "连接失败，请重试")).toBe("连接失败，请重试");
    await flushPromises();
    // 调用页面保留一次通用错误，字段指令不再生成底部副本或定位按钮。
    wrapper.vm.error=wrapper.vm.feedback.message(new Error("内部堆栈"),"连接失败，请重试");
    await flushPromises();
    expect(wrapper.get('p[role="alert"]').text()).toBe("连接失败，请重试");
    expect(wrapper.find(".form-feedback-summary").exists()).toBe(false);

  });

  it("更正一项时不跳到其他错误；选择复选框组第二项也能清除组提示", async () => {
    const wrapper = prepare(); await wrapper.get("form").trigger("submit");
    wrapper.vm.feedback.message(new ApiError(400, "VALIDATION_FAILED", "请检查", undefined, { name: "名称不能为空", endDate: "结束日期错误" }), "保存失败");
    await flushPromises();
    const name = wrapper.get<HTMLInputElement>('input[name="name"]');
    await name.setValue("正确名称"); await flushPromises();
    expect(document.activeElement).toBe(name.element);
    wrapper.vm.feedback.message(new ApiError(400, "VALIDATION_FAILED", "请检查", undefined, { roleIds: "请至少选择一个角色" }), "保存失败");
    await flushPromises();
    expect(wrapper.get("fieldset").classes()).toContain("has-field-error");
    await wrapper.findAll('input[name="roleIds"]')[1]!.setValue(true); await flushPromises();
    expect(wrapper.find(".field-error-message").exists()).toBe(false);
  });

  it("重复行路径不回退到主名称，避免标错字段", async () => {
    const wrapper = prepare(); await wrapper.get("form").trigger("submit");
    const message = wrapper.vm.feedback.message(new ApiError(400, "VALIDATION_FAILED", "请检查", undefined, { "definition.tasks[1].name": "第二条任务名称必填" }), "保存失败");
    await flushPromises();
    expect(message).toBe("第二条任务名称必填");
    expect(wrapper.get('input[name="name"]').attributes("aria-invalid")).toBeUndefined();
  });

  it("集合元素错误合并到同一个控件，修正后不残留提示和读屏关联", async () => {
    const wrapper = prepare(), input = wrapper.get<HTMLInputElement>('input[name="endDate"]');
    input.element.name = "questions[0].options";
    await wrapper.get("form").trigger("submit");
    wrapper.vm.feedback.message(new ApiError(400, "VALIDATION_FAILED", "请检查", undefined, {
      "questions[0].options[0]": "第一项不能为空", "questions[0].options[1]": "第二项不能为空",
    }), "保存失败");
    await flushPromises();
    expect(wrapper.findAll(".field-error-message")).toHaveLength(1);
    expect(wrapper.get(".field-error-message").text()).toBe("第一项不能为空；第二项不能为空");
    await input.setValue("甲\n乙"); await flushPromises();
    expect(wrapper.find(".field-error-message").exists()).toBe(false);
    expect(input.attributes("aria-describedby")).toBeUndefined();
    expect(input.attributes("aria-invalid")).toBeUndefined();
    expect(input.classes()).not.toContain("has-field-error");
  });
});
