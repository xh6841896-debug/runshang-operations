// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。

import { r as t } from "./pagination.js";
const shared_a = { ENTERPRISE: "企业", LECTURER: "讲师", PARTNER: "合作单位", VENUE: "场地" };
function shared_c(s) {
  const e = s.profile;
  return (s.kind === "ENTERPRISE" ? e.industry || e.resourceType : e.resourceType || e.industry) || shared_a[s.kind];
}
const shared_p = {
  list: (s, e = "", r = 0, o = 25) => t(`/resources?${new URLSearchParams({ kind: s, search: e })}`, r, o),
  projectOptions: (s, e, r = "", o = 0, i = 25) =>
    t(`/projects/${s}/resource-options?${new URLSearchParams({ kind: e, search: r })}`, o, i),
};
const shared_u = () => ({
  contact: "",
  phone: "",
  address: "",
  industry: "",
  businessStatus: "",
  expertise: "",
  organization: "",
  resourceType: "",
  capacity: 0,
  facilities: "",
  logistics: "",
  notes: "",
});

export { shared_a, shared_c, shared_p, shared_u };
export { shared_p as a };
export { shared_c as b };
export { shared_u as e };
export { shared_a as r };
