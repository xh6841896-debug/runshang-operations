// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。

import { apiRequest } from "./runtime.js";
const shared_s = {
  link: (i, t) => apiRequest(`/projects/${i}/activities/${t}/registration`),
  manage: (i, t, o) =>
    apiRequest(`/projects/${i}/activities/${t}/registration`, { method: "POST", body: JSON.stringify({ action: o }) }),
  activity: (i) => apiRequest(`/public/registrations/${encodeURIComponent(i)}`),
  submit: (i, t) =>
    apiRequest(`/public/registrations/${encodeURIComponent(i)}`, { method: "POST", body: JSON.stringify(t) }),
};

export { shared_s };
export { shared_s as r };
