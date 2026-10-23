// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。

import { apiRequest } from "./runtime.js";
import { b as d } from "./pagination.js";
const shared_y = {
  overview: () => apiRequest("/admin/identity"),
  save: (i, t, a) =>
    apiRequest(`/admin/identity/${i}${t ? `/${t}` : ""}`, { method: t ? "PUT" : "POST", body: JSON.stringify(a) }),
  batch: (i) =>
    apiRequest("/admin/identity/employees/batch", { method: "POST", body: JSON.stringify({ employees: i }) }),
  action: (i, t, a) => apiRequest(`/admin/identity/employees/${i}/${t}`, { method: "POST", body: JSON.stringify(a) }),
  logPage: (i, t) => d((a) => apiRequest(`/admin/identity/audit?page=${a}`), i, t, 50),
  logs: (i) => apiRequest(`/admin/identity/audit?page=${i}`),
};

export { shared_y };
export { shared_y as i };
