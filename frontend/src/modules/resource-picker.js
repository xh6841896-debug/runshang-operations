// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。
import "../styles/online/ResourcePicker.css";

const shared_ke = { class: "identity-fields" };
const shared_be = { key: 0 };
const shared_ge = { class: "resource-type-options" };
const shared_Ve = ["value"];
const shared_Ee = { key: 1 };
const shared_xe = { key: 2 };
const shared_Ce = ["required", "placeholder"];
const shared_Re = { key: 3 };
const shared_Ue = { class: "identity-fields" };
const shared_Te = { key: 0, class: "full-width" };
const shared_we = { class: "full-width" };
const shared_Ie = { key: 0, class: "project-check" };
const shared_qe = { class: "resource-picker" };
const shared_Se = { class: "resource-picker-control" };
const shared_Ae = ["disabled"];
const shared_Me = { key: 0, role: "alert", class: "identity-error" };
const shared_Pe = { key: 0, role: "alert", class: "identity-error" };
const shared_Fe = { class: "identity-actions" };
const shared_Le = ["disabled"];
const shared_je = ["disabled"];

export {
  shared_ke,
  shared_be,
  shared_ge,
  shared_Ve,
  shared_Ee,
  shared_xe,
  shared_Ce,
  shared_Re,
  shared_Ue,
  shared_Te,
  shared_we,
  shared_Ie,
  shared_qe,
  shared_Se,
  shared_Ae,
  shared_Me,
  shared_Pe,
  shared_Fe,
  shared_Le,
  shared_je,
};
export { default as R } from "../components/projects/ResourcePicker.vue";
export { default as a } from "../components/projects/ResourceFields.vue";
