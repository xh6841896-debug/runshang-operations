import { createApp } from "vue";
import { ElButton, ElDialog, ElDrawer, ElPopover } from "element-plus";
import "element-plus/es/components/button/style/css";
import "element-plus/es/components/dialog/style/css";
import "element-plus/es/components/drawer/style/css";
import "element-plus/es/components/popover/style/css";
// 搜索选择和未保存提醒共用组件库样式，统一在应用入口加载。
import "element-plus/es/components/select/style/css";
import "element-plus/es/components/message-box/style/css";
// 操作反馈独立挂载到页面上层，路由和表单卸载后仍能完成过渡及自动收起。
import "element-plus/es/components/message/style/css";
import App from "./App.vue";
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
// 原系统基础版式继续提供表单、业务组件与交互反馈，不再加载黑白外观覆盖层。
import "./styles/redesign.css";
import "./styles/form-feedback.css";
// 交互规则只补充工作区状态反馈与窄屏适配，沿用当前配色和赛事独立播放逻辑。
import "./styles/workflow-interactions.css";
// 业务层级和模块内详情使用统一导航样式，两套外观继续继承同一组令牌。
import "./styles/workspace-navigation.css";
// 业务组件仅在后台工作区统一视觉；登录页和赛事舞台继续沿用各自原有样式。
import "./styles/business-system.css";


const app = createApp(App);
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
app.component("ElButton", ElButton);
app.component("ElDialog", ElDialog);
app.component("ElDrawer", ElDrawer);
app.component("ElPopover", ElPopover);
// 状态容器必须先于路由安装，因为全局路由守卫需要读取登录状态。
app.use(pinia).use(router).mount("#app");
