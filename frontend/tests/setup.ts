import { afterEach } from "vitest";
import { config } from "@vue/test-utils";
import { fieldErrorsDirective } from "../src/composables/useFormFeedback";

// 单测挂载业务表单时沿用正式入口的字段反馈，避免只测试到未注册指令的降级路径。
config.global.directives["field-errors"] = fieldErrorsDirective;

// 清除上一个组件挂载的 DOM，保证测试之间互不影响。
afterEach(() => {
  document.body.innerHTML = "";
});
