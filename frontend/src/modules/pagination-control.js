// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。
import "../styles/online/PaginationControl.css";

const shared_x = { class: "identity-pagination", "aria-label": "列表分页" };
const shared_k = { class: "pagination-size" };
const shared_z = ["value", "disabled"];
const shared_C = ["value"];
const shared_B = { key: 0 };
const shared_N = { key: 1 };
const shared_P = { class: "pagination-buttons" };
const shared_D = ["disabled"];
const shared_F = ["disabled"];

export { shared_x, shared_k, shared_z, shared_C, shared_B, shared_N, shared_P, shared_D, shared_F };
export { default as P } from "../components/PaginationControl.vue";
