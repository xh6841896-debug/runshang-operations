// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。
import "../styles/online/editors-MLQsspS-.css";
import { ref, onBeforeRouteLeave, onBeforeRouteUpdate, onMounted, onBeforeUnmount, computed } from "./runtime.js";
import { E as p } from "./message-box.js";
function shared_w(t) {
  const o = ref(JSON.stringify(t())),
    n = computed(() => JSON.stringify(t()) !== o.value);
  function i() {
    o.value = JSON.stringify(t());
  }
  async function r() {
    if (!n.value) return !0;
    try {
      return (
        await p.confirm("尚有未保存的修改，确定放弃吗？", "离开编辑器", {
          confirmButtonText: "放弃修改",
          cancelButtonText: "继续编辑",
          type: "warning",
        }),
        !0
      );
    } catch {
      return !1;
    }
  }
  (onBeforeRouteLeave(r), onBeforeRouteUpdate((e, u) => (e.path === u.path ? !0 : r())));
  function a(e) {
    n.value && (e.preventDefault(), (e.returnValue = ""));
  }
  return (
    onMounted(() => window.addEventListener("beforeunload", a)),
    onBeforeUnmount(() => window.removeEventListener("beforeunload", a)),
    { dirty: n, reset: i, confirmDiscard: r }
  );
}

export { shared_w };
export { shared_w as u };
