// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。

import { readonly, ref } from "./runtime.js";
const shared_e = readonly(ref(!0));
function shared_t() {
  return { motionEnabled: shared_e };
}

export { shared_e, shared_t };
export { shared_t as u };
