// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。

import { useAuthStore, watch, computed, reactive } from "./runtime.js";
const shared_f = () => ({ weather: !0, calendar: !0, updates: !0 });
const shared_o = new Map();
const shared_g = reactive(shared_f());
function shared_h(e) {
  if (!e) return shared_g;
  const r = shared_o.get(e);
  if (r) return r;
  const t = shared_f();
  try {
    const n = JSON.parse(localStorage.getItem("runshang.workspace-widgets.v1:" + e) || "null");
    if (n && typeof n == "object")
      for (const c of Object.keys(t)) {
        const a = n[c];
        typeof a == "boolean" && (t[c] = a);
      }
  } catch {}
  const s = reactive(t);
  return (shared_o.set(e, s), s);
}
function shared_w() {
  const e = useAuthStore(),
    r = computed(() => shared_h(e.user?.id));
  return (
    watch(
      r,
      (t) => {
        const s = e.user?.id;
        if (s)
          try {
            localStorage.setItem(
              "runshang.workspace-widgets.v1:" + s,
              JSON.stringify({ weather: t.weather, calendar: t.calendar, updates: t.updates }),
            );
          } catch {}
      },
      { deep: !0, flush: "sync" },
    ),
    r
  );
}

export { shared_f, shared_o, shared_g, shared_h, shared_w };
export { shared_w as u };
