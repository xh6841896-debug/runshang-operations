import { createApp } from "vue";
import { ElButton, ElDialog, ElDrawer, ElPopover } from "element-plus";
import "element-plus/es/components/button/style/css";
import "element-plus/es/components/dialog/style/css";
import "element-plus/es/components/drawer/style/css";
import "element-plus/es/components/popover/style/css";
import App from "./App.vue";
import router from "./router";
import { pinia } from "./stores";
import { useAuthStore } from "./stores/auth";
import { SESSION_EXPIRED_EVENT } from "./api/http";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/shell.css";
import "./styles/login.css";
// 账号菜单、搜索和改密共用基础控件，直接访问这些路由时也必须有完整按钮样式。
import "./styles/identity.css";
// 业务视觉覆盖最后加载；保留原有类名和组件行为，登录门户继续使用自己的局部样式。
import "./styles/redesign.css";

const app = createApp(App);

// 管理员撤销会话后，任何业务接口发现 401 都统一回到登录页，避免各页面保留过期身份。
window.addEventListener(SESSION_EXPIRED_EVENT, () => {
  const auth = useAuthStore(pinia);
  if (!auth.authenticated) return;
  auth.clearSession();
  void router.replace({ name: "login", query: { reason: "expired" } });
});

// 只注册当前实际使用的 Element Plus 组件，避免整库打包进首屏资源。
app.component("ElButton", ElButton);
app.component("ElDialog", ElDialog);
app.component("ElDrawer", ElDrawer);
app.component("ElPopover", ElPopover);
// 状态容器必须先于路由安装，因为全局路由守卫需要读取登录状态。
app.use(pinia).use(router).mount("#app");
