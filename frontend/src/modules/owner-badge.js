// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。
import "../styles/online/OwnerBadge.css";

const shared_f = { class: "owner-badge" };
const shared_u = { class: "owner-avatar", "aria-hidden": "true" };

export { shared_f, shared_u };
export { default as O } from "../components/projects/OwnerBadge.vue";
