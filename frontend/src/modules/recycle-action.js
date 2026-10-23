// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。
import "../styles/online/projects.css";

const shared_w = { key: 0, class: "identity-error", role: "alert" };
const shared_x = { class: "identity-actions" };
const shared_A = ["disabled"];
const shared_B = ["disabled"];

export { shared_w, shared_x, shared_A, shared_B };
export { default as _ } from "../components/RecycleActionDialog.vue";
