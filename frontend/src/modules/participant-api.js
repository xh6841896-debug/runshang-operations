// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。

import { appPath, apiRequest } from "./runtime.js";
const shared_d = {
  binding: (e) => apiRequest(`/public/participant-bindings/${encodeURIComponent(e)}`),
  bind: (e) =>
    apiRequest(`/public/participant-bindings/${encodeURIComponent(e)}`, {
      method: "POST",
      body: JSON.stringify({ confirmed: !0 }),
    }),
  checkin: (e) => apiRequest(`/public/check-ins/${encodeURIComponent(e)}`),
  confirm: (e) =>
    apiRequest(`/public/check-ins/${encodeURIComponent(e)}`, {
      method: "POST",
      body: JSON.stringify({ confirmed: !0 }),
    }),
  bindingLink: (e, t, i, c) =>
    apiRequest(`/projects/${e}/activities/${t}/roster/${i}/wechat-link`, {
      method: "POST",
      body: JSON.stringify({
        action: c,
        reason: c === "ROTATE" ? "重置参会人微信并更换绑定链接" : "生成参会人微信绑定链接",
      }),
    }),
  checkinLink: (e, t, i) => apiRequest(`/projects/${e}/activities/${t}/attendance/${i}/check-in`),
  manageCheckin: (e, t, i, c, a, r) =>
    apiRequest(`/projects/${e}/activities/${t}/attendance/${i}/check-in`, {
      method: "POST",
      body: JSON.stringify({ action: c, startsAt: a, endsAt: r }),
    }),
};
function shared_h() {
  return /MicroMessenger/i.test(navigator.userAgent);
}
function shared_p(e, t) {
  try {
    sessionStorage.setItem("runshang-wechat-redirected", "1");
  } catch {}
  window.location.replace(appPath(`api/v1/public/wechat/start?${new URLSearchParams({ kind: e, token: t })}`));
}
function shared_u() {
  try {
    return sessionStorage.getItem("runshang-wechat-redirected") !== "1";
  } catch {
    return !1;
  }
}
function shared_m() {
  try {
    sessionStorage.removeItem("runshang-wechat-redirected");
  } catch {}
}

export { shared_d, shared_h, shared_p, shared_u, shared_m };
export { shared_m as a };
export { shared_p as b };
export { shared_h as i };
export { shared_u as m };
export { shared_d as p };
