// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。
import "../styles/online/RegistrationFieldInput.css";
import { apiRequest } from "./runtime.js";
const shared_M = {
  TEXT: "单行文本",
  TEXTAREA: "多行文本",
  PHONE: "手机号",
  EMAIL: "邮箱",
  NUMBER: "数字",
  SELECT: "下拉选择",
  RADIO: "单选",
  CHECKBOX: "多选",
  DATE: "日期",
};
const shared_F = new Set(["enterpriseName", "name", "phone", "position"]);
function shared_w() {
  const e = (t, a, n, r, o) => ({
    id: t,
    label: a,
    scope: n,
    type: r,
    required: o,
    placeholder: `请输入${a}`,
    options: [],
  });
  return {
    schemaVersion: 1,
    title: "",
    intro: "",
    notice: "报名资料仅用于本次活动，请填写准确的参会信息。",
    successMessage: "报名已提交，工作人员将核验参会资料。",
    primaryColor: "#1267a7",
    backgroundColor: "#f3f7fa",
    coverColor: "#eaf3fa",
    radius: 12,
    fontSize: 15,
    layout: "card",
    showLogo: !0,
    showEventInfo: !0,
    fields: [
      e("enterpriseName", "企业名称", "ENTERPRISE", "TEXT", !0),
      e("name", "姓名", "PERSON", "TEXT", !0),
      e("phone", "手机号", "PERSON", "PHONE", !0),
      e("position", "职务", "PERSON", "TEXT", !1),
    ],
  };
}
function shared_U(e) {
  return {
    "--form-primary": e.primaryColor,
    "--form-background": e.backgroundColor,
    "--form-cover": e.coverColor,
    "--form-radius": `${e.radius}px`,
    "--form-font": `${e.fontSize}px`,
  };
}
const shared_h = (e) => ({ body: JSON.stringify(e) });
const shared_c = (e, t) => `/projects/${e}/activities/${t}/registration-page`;
const shared_j = {
  get: (e, t) => apiRequest(shared_c(e, t)),
  save: (e, t, a, n) => apiRequest(shared_c(e, t), { method: "PUT", ...shared_h({ revision: a, definition: n }) }),
  publish: (e, t, a) => apiRequest(`${shared_c(e, t)}/publish`, { method: "POST", ...shared_h({ revision: a }) }),
  restore: (e, t, a, n) =>
    apiRequest(`${shared_c(e, t)}/restore`, { method: "POST", ...shared_h({ revision: a, version: n }) }),
  templates: () => apiRequest("/registration-page-templates"),
  template: (e, t, a, n) =>
    apiRequest(`${shared_c(e, t)}/templates`, { method: "POST", ...shared_h({ name: a, definition: n }) }),
};
const shared_V = { class: "registration-field" };
const shared_I = ["disabled"];
const shared_q = { key: 0, "aria-hidden": "true" };
const shared_P = ["type", "name", "value", "checked", "required", "onChange"];
const shared_S = ["for"];
const shared_x = { key: 0, "aria-hidden": "true" };
const shared_B = ["id", "name", "aria-label", "value", "required", "placeholder", "disabled"];
const shared_D = ["id", "name", "aria-label", "value", "required", "disabled"];
const shared_$ = ["value"];
const shared_p = [
  "id",
  "name",
  "aria-label",
  "type",
  "value",
  "placeholder",
  "required",
  "disabled",
  "maxlength",
  "pattern",
  "title",
  "step",
];

export {
  shared_M,
  shared_F,
  shared_w,
  shared_U,
  shared_h,
  shared_c,
  shared_j,
  shared_V,
  shared_I,
  shared_q,
  shared_P,
  shared_S,
  shared_x,
  shared_B,
  shared_D,
  shared_$,
  shared_p,
};
export { default as R } from "../components/online/RegistrationFieldInput.vue";
export { shared_j as a };
export { shared_F as c };
export { shared_w as d };
export { shared_M as f };
export { shared_U as r };
