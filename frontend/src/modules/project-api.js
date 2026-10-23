// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。
import "../styles/online/projects.css";
import { apiRequest } from "./runtime.js";
import { r as m } from "./pagination.js";
const shared_i = {
  activities: "活动",
  lecturers: "讲师",
  roster: "名单",
  attendance: "签到",
  evaluation: "评价",
  enterpriseService: "企业服务",
};
const shared_n = { SYSTEM_ADMIN: "系统管理员", COMPANY_LEADER: "董事长 / 总经理", DEPARTMENT_MANAGER: "部门总监" };
const shared_r = (e) => ({ body: JSON.stringify(e) });
const shared_l = {
  overview: () => apiRequest("/admin/project-templates"),
  saveType: (e, t) =>
    apiRequest(`/admin/project-templates/types${e ? `/${e}` : ""}`, { method: e ? "PUT" : "POST", ...shared_r(t) }),
  save: (e, t) =>
    apiRequest(`/admin/project-templates/templates${e ? `/${e}` : ""}`, { method: e ? "PUT" : "POST", ...shared_r(t) }),
  publish: (e, t, s) =>
    apiRequest(`/admin/project-templates/templates/${e}/publish`, {
      method: "POST",
      ...shared_r({ revision: t, reason: s }),
    }),
  versions: (e) => apiRequest(`/admin/project-templates/templates/${e}/versions`),
};
const shared_d = {
  list: (e, t, s, a = 25) => m(`/projects?${new URLSearchParams({ search: e, ...(t ? { typeId: t } : {}) })}`, s, a),
  catalog: () => apiRequest("/projects/catalog"),
  options: (e) => apiRequest(`/projects/options${e ? `?projectId=${encodeURIComponent(e)}` : ""}`),
  detail: (e) => apiRequest(`/projects/${e}`),
  create: (e) => apiRequest("/projects", { method: "POST", ...shared_r(e) }),
  update: (e, t, s, a) =>
    apiRequest(`/projects/${e}`, { method: "PUT", ...shared_r({ details: t, revision: s, reason: a }) }),
  member: (e, t) => apiRequest(`/projects/${e}/members`, { method: "POST", ...shared_r(t) }),
  members: (e, t) => apiRequest(`/projects/${e}/members/batch`, { method: "POST", ...shared_r(t) }),
  remove: (e, t, s, a) =>
    apiRequest(`/projects/${e}/members/${t}/remove`, { method: "POST", ...shared_r({ revision: s, reason: a }) }),
  logs: (e, t, s = 25) => m(`/projects/${e}/audit`, t, s),
};

export { shared_i, shared_n, shared_r, shared_l, shared_d };
export { shared_n as c };
export { shared_i as m };
export { shared_d as p };
export { shared_l as t };
