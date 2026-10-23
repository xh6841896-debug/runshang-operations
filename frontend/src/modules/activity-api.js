// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。

import { apiRequest } from "./runtime.js";
const shared_s = { TRAINING: "集中培训", VISIT: "上门辅导", ONLINE: "线上培训", HYBRID: "混合培训" };
const shared_n = { OFFLINE: "线下", ONLINE: "线上", HYBRID: "线上与线下" };
function shared_E(t) {
  return shared_s[t] || t;
}
function shared_c(t) {
  return t?.delivery_mode || (["ONLINE", "HYBRID"].includes(t?.kind || "") ? t.kind : "OFFLINE");
}
const shared_o = { PLANNED: "计划中", COMPLETED: "已完成", CANCELLED: "已取消" };
const shared_r = { PENDING: "待核验", FORMAL: "正式", WAITLIST: "候补", REJECTED: "拒绝", CANCELLED: "取消" };
const shared_N = { PRESENT: "正常", LATE: "迟到", EARLY: "早退", LEAVE: "请假", ABSENT: "缺席", MAKEUP: "补签" };
const shared_I = { list: (t) => apiRequest(`/projects/${t}/activities`) };
function shared_L(t) {
  if (!t) return "";
  const e = new Date(t);
  return new Date(e.getTime() - e.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
}

export { shared_s, shared_n, shared_E, shared_c, shared_o, shared_r, shared_N, shared_I, shared_L };
export { shared_N as a };
export { shared_c as b };
export { shared_E as c };
export { shared_n as d };
export { shared_I as e };
export { shared_o as f };
export { shared_L as l };
export { shared_r as r };
