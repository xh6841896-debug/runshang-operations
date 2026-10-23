// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。

import { readonly, ref } from "./runtime.js";
const shared_a = readonly(ref("classic"));
function shared_s() {
  return shared_a;
}

export { shared_a, shared_s };
export { shared_s as u };
