import { createApp } from "vue";
import { ElButton, ElDialog, ElDrawer, ElPopover } from "element-plus";
import "element-plus/es/components/button/style/css";
import "element-plus/es/components/dialog/style/css";
import "element-plus/es/components/drawer/style/css";
import "element-plus/es/components/popover/style/css";
// Element 暗色令牌补齐选择浮层、禁用态和其他内置组件，Art 语义色仍由后加载的主题管理。
import "element-plus/theme-chalk/dark/css-vars.css";
// 搜索选择和未保存提醒共用组件库样式，统一在应用入口加载。
import "element-plus/es/components/select/style/css";
// 可输入预设框需要完整候选列表样式，避免建议项退化为浏览器项目符号列表。
import "element-plus/es/components/autocomplete/style/css";
import "element-plus/es/components/message-box/style/css";
// 操作反馈独立挂载到页面上层，路由和表单卸载后仍能完成过渡及自动收起。
import "element-plus/es/components/message/style/css";
import App from "./App.vue";
import ArtForm from "./components/art/ArtForm.vue";
import ArtNativeTable from "./components/art/ArtNativeTable.vue";
import ArtDatePicker from "./components/art/ArtDatePicker.vue";
import ArtSelect from "./components/art/ArtSelect.vue";
import { prepareEnglishUi, translateUi, uiLanguage } from "./locales";
import router from "./router";
import { pinia } from "./stores";
import { useAuthStore } from "./stores/auth";
import { SESSION_EXPIRED_EVENT } from "./api/http";
import { fieldErrorsDirective } from "./composables/useFormFeedback";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/shell.css";
import "./styles/login.css";
// 账号菜单、搜索和改密共用基础控件，直接访问这些路由时也必须有完整按钮样式。
import "./styles/identity.css";
// 共享业务布局提供表单与列表结构，视觉由 DESIGN.md 对应的 Art 规范统一管理。
import "./styles/redesign.css";
import "./styles/form-feedback.css";
// 交互规则保留状态反馈与窄屏适配，赛事独立播放不依赖后台路由动画。
import "./styles/workflow-interactions.css";
// 业务层级和模块内详情使用统一导航样式。
import "./styles/workspace-navigation.css";
// 表格、批量操作和表单沿用已有功能结构，避免视觉改版改变写入和授权边界。
import "./styles/business-system.css";
// Art 的语义令牌覆盖后台框架；报名主题、拼图画布与赛事素材仍由业务配置决定。
import "./styles/art-workspace.css";
// Art 正文、组合输入和微动效统一覆盖旧页面规则，避免内部输入框重复绘制边框。
import "./styles/art-refinement.css";
// 控件细节最后统一：Element 下拉、连续列表表面、菜单过渡和主题滚动条。
import "./styles/art-controls.css";


const app = createApp(App);
// 页面、弹窗和公共组件使用同一字典，保持业务输入与接口参数原文。
app.config.globalProperties.$t=translateUi;
// 业务表单显式启用字段反馈；请求和授权逻辑保持在原有接口层，不通过全局网络拦截猜测表单。
app.directive("field-errors", fieldErrorsDirective);

// 管理员撤销会话后，任何业务接口发现 401 都统一回到登录页，避免各页面保留过期身份。
window.addEventListener(SESSION_EXPIRED_EVENT, () => {
  const auth = useAuthStore(pinia);
  if (!auth.authenticated) return;
  auth.clearSession();
  void router.replace({ name: "login", query: { reason: "expired", redirect: router.currentRoute.value.fullPath } });
});

// 只注册当前实际使用的 Element Plus 组件，避免整库打包进首屏资源。
app.component("ArtForm", ArtForm);
// 全站日期控件共享 Art 面板与原生字段校验桥接，提交值沿用现有接口格式。
app.component("ArtDatePicker", ArtDatePicker);
// 所有业务下拉保留原值和校验，统一使用 Art 的可访问浮层，避免调用系统原生矩形菜单。
app.component("ArtSelect", ArtSelect);
app.component("ArtNativeTable", ArtNativeTable);
app.component("ElButton", ElButton);
app.component("ElDialog", ElDialog);
app.component("ElDrawer", ElDrawer);
app.component("ElPopover", ElPopover);
// 状态容器必须先于路由安装，因为全局路由守卫需要读取登录状态。
const mount=()=>app.use(pinia).use(router).mount("#app");
// 持久化英语偏好在首帧前加载词库，默认中文界面直接挂载。
if(uiLanguage.value==="en") void prepareEnglishUi().then(mount,mount);
else mount();
