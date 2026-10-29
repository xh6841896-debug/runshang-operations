import { afterEach, beforeEach } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { config } from "@vue/test-utils";
import { fieldErrorsDirective } from "../src/composables/useFormFeedback";
import { translateUi, uiLanguage } from "../src/locales";
import ArtForm from "../src/components/art/ArtForm.vue";
import ArtDatePicker from "../src/components/art/ArtDatePicker.vue";
import ArtSelect from "../src/components/art/ArtSelect.vue";
import { ElButton, ElDialog, ElDrawer, ElPopover } from "element-plus";

// 单测挂载业务表单时沿用正式入口的字段反馈，避免只测试到未注册指令的降级路径。
config.global.directives["field-errors"] = fieldErrorsDirective;
// 共用正式入口的文案与表单组件，测试实际交互，不让缺失全局注册掩盖业务行为。
Object.assign(config.global.config,{globalProperties:{...config.global.config.globalProperties,$t:translateUi}});
// 按需注册原生表格适配，避免在用例 vi.mock 生效前提前加载账号偏好模块。
Object.assign(config.global.components,{ArtForm,ArtDatePicker,ArtSelect,ElButton,ElDialog,ElDrawer,ElPopover});

// 业务组件会读取账号隔离的外观偏好，每例使用独立状态容器，避免测试之间共享账号状态。
beforeEach(async () => {
  setActivePinia(createPinia());uiLanguage.value='zh';
  // 用例的 vi.mock 此时已经生效；预载真实表格让业务断言无需与异步模块加载竞争。
  config.global.components.ArtNativeTable=(await import('../src/components/art/ArtNativeTable.vue')).default;
});

// 清除上一个组件挂载的 DOM，保证测试之间互不影响。
afterEach(() => {
  document.body.innerHTML = "";
});
