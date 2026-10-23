// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。
import "../styles/online/WorkspacePageHeader.css";

const shared_d = { class: "workspace-page-heading" };
const shared_p = { class: "workspace-page-title" };
const shared__ = { key: 0 };
const shared_m = { key: 0, class: "workspace-page-actions" };

export { shared_d, shared_p, shared__, shared_m };
export { default as W } from "../components/workspace/WorkspacePageHeader.vue";
