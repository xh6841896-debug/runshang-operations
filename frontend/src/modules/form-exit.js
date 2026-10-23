// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。

import { E as f } from "./message-box.js";
function shared_c(t, r) {
  let i = JSON.stringify(t()),
    n = !1;
  function e() {
    i = JSON.stringify(t());
  }
  async function s() {
    if (!n) {
      if (i !== JSON.stringify(t())) {
        n = !0;
        try {
          await f.confirm("有尚未保存的内容，确定放弃吗？", "放弃修改", {
            confirmButtonText: "放弃修改",
            cancelButtonText: "继续填写",
            type: "warning",
          });
        } catch {
          return;
        } finally {
          n = !1;
        }
      }
      r();
    }
  }
  return { requestClose: s, reset: e };
}

export { shared_c };
export { shared_c as u };
