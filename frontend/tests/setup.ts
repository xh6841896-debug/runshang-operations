import { afterEach, beforeEach } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { config } from "@vue/test-utils";
import { fieldErrorsDirective } from "../src/composables/useFormFeedback";

// 单测挂载业务表单时沿用正式入口的字段反馈，避免只测试到未注册指令的降级路径。
config.global.directives["field-errors"] = fieldErrorsDirective;

// 业务组件会读取账号隔离的外观偏好，每例使用独立状态容器，避免测试之间共享账号状态。
beforeEach(() => setActivePinia(createPinia()));

// 清除上一个组件挂载的 DOM，保证测试之间互不影响。
afterEach(() => {
  document.body.innerHTML = "";
});
