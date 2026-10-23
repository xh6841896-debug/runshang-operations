// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。
import "../styles/online/SettingsView.css";

const shared_ne = { class: "personal-sessions" };
const shared_ae = { class: "identity-actions" };
const shared_oe = ["disabled"];
const shared_ie = { key: 0, role: "status" };
const shared_le = { key: 1, role: "alert", class: "identity-error" };
const shared_re = { key: 2, role: "status" };
const shared_ue = { key: 0 };
const shared_ce = ["disabled", "onClick"];
const shared_ve = { class: "settings-page page-wrap" };
const shared_me = { class: "settings-card", "aria-label": "系统设置" };
const shared__e = { class: "settings-page-heading" };
const shared_ye = { class: "settings-card-account" };
const shared_fe = { class: "settings-account" };
const shared_ge = { class: "settings-layout" };
const shared_be = { class: "settings-nav", "aria-label": "设置分类" };
const shared_ke = ["aria-label"];
const shared_he = { key: 0, class: "settings-section-heading" };
const shared_Ee = { key: 1, class: "settings-fields" };
const shared_Se = { key: 0, value: "/projects" };
const shared_Te = { key: 1, value: "/races" };
const shared_Ie = ["value"];
const shared_Ve = { key: 2, class: "settings-widget-options" };
const shared_Ce = ["onUpdate:modelValue", "aria-label"];
const shared_we = { class: "settings-checkbox" };
const shared_Ae = { class: "settings-notices" };
const shared_Ne = ["value"];
const shared_xe = { key: 6, class: "settings-embedded" };
const shared_Re = { key: 7, class: "settings-help" };
const shared_$e = { key: 8, class: "settings-save-status", role: "status" };

export {
  shared_ne,
  shared_ae,
  shared_oe,
  shared_ie,
  shared_le,
  shared_re,
  shared_ue,
  shared_ce,
  shared_ve,
  shared_me,
  shared__e,
  shared_ye,
  shared_fe,
  shared_ge,
  shared_be,
  shared_ke,
  shared_he,
  shared_Ee,
  shared_Se,
  shared_Te,
  shared_Ie,
  shared_Ve,
  shared_Ce,
  shared_we,
  shared_Ae,
  shared_Ne,
  shared_xe,
  shared_Re,
  shared_$e,
};
export { default as default } from "../views/SettingsView.vue";
