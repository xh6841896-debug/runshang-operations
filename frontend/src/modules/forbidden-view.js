// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。
import "../styles/online/ForbiddenView.css";

const shared_k = { key: 0, class: "permission-page" };
const shared_b = { class: "permission-message", "aria-labelledby": "permission-title" };
const shared_w = { key: 1, class: "page-wrap narrow-page" };
const shared_x = { class: "content-panel standalone-state" };

export { shared_k, shared_b, shared_w, shared_x };
export { default as default } from "../views/ForbiddenView.vue";
