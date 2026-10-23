// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。

import { apiRequest } from "./runtime.js";
const shared_o = {
  list: (e, r, i) => apiRequest(`/recycle-bin?kind=${e}&page=${r}&pageSize=${i}`),
  trash: (e, r, i) =>
    apiRequest(`/recycle-bin/${e}/${r}/trash`, { method: "POST", body: JSON.stringify({ revision: i }) }),
  restore: (e, r, i) =>
    apiRequest(`/recycle-bin/${e}/${r}/restore`, { method: "POST", body: JSON.stringify({ revision: i }) }),
};

export { shared_o };
export { shared_o as r };
