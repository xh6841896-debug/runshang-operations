// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。
import "../styles/online/RaceOutput.css";
import { watch, onBeforeUnmount, ApiError, ref } from "./runtime.js";
import { r as _ } from "./race-api.js";
function shared_P(o) {
  const r = ref(),
    l = ref(""),
    e = ref(!1),
    a = ref(!0),
    t = ref(!1),
    n = ref();
  let u = !1,
    s = 0,
    v,
    f;
  function m(c) {
    c.id !== o.value ||
      u ||
      (!r.value || c.revision > r.value.revision
        ? (r.value = c)
        : c.revision === r.value.revision &&
          ((r.value.canManage = c.canManage), (r.value.canManageViewers = c.canManageViewers)));
  }
  async function p() {
    const c = s,
      b = o.value;
    (f?.abort(), (f = new AbortController()));
    try {
      const g = await _.detail(b, f.signal);
      if (c !== s || u) return;
      (m(g), (e.value = !0), (n.value = Date.now()), (l.value = ""));
    } catch (g) {
      if (c !== s || u || (g instanceof DOMException && g.name === "AbortError")) return;
      ((e.value = !1),
        (l.value = g instanceof ApiError ? g.message : "连接中断，正在重连"),
        g instanceof ApiError && [401, 403, 404].includes(g.status) && (r.value = void 0));
    } finally {
      c === s && !u && (a.value = !1);
    }
  }
  async function i() {
    const c = s;
    (await p(), !u && c === s && (v = setTimeout(i, e.value ? 500 : 3e3)));
  }
  async function y(c) {
    if (!(!r.value || t.value || !e.value)) {
      t.value = !0;
      try {
        m(await _.command(o.value, r.value.revision, c));
      } catch (b) {
        throw (await p(), b);
      } finally {
        t.value = !1;
      }
    }
  }
  return (
    watch(
      o,
      () => {
        (s++, clearTimeout(v), f?.abort(), (r.value = void 0), (e.value = !1), (n.value = void 0), (a.value = !0), i());
      },
      { immediate: !0 },
    ),
    onBeforeUnmount(() => {
      ((u = !0), s++, clearTimeout(v), f?.abort());
    }),
    { session: r, connected: e, loading: a, busy: t, error: l, lastSyncedAt: n, refresh: p, command: y, accept: m }
  );
}
function shared_U(o) {
  const r = ref({ left: "", right: "" }),
    l = ref("");
  let e = 0,
    a = !1,
    t;
  return (
    watch(
      [() => o.value?.id, () => o.value?.state.leftBackground, () => o.value?.state.rightBackground],
      async () => {
        const n = ++e;
        (clearTimeout(t), (r.value = { left: "", right: "" }), (l.value = ""));
        async function u() {
          const s = o.value;
          if (!s || a || n !== e) return;
          let v = 60,
            f = !1;
          for (const m of ["left", "right"]) {
            const p = m === "left" ? s.state.leftBackground : s.state.rightBackground;
            if (p)
              try {
                const i = await _.preview(s.id, p);
                if (a || n !== e) return;
                ((r.value[m] = i.url), (v = Math.min(v, i.expiresIn)));
              } catch {
                f = !0;
              }
          }
          !a &&
            n === e &&
            ((l.value = f ? "背景暂时无法加载，正在重试" : ""),
            (t = setTimeout(u, f ? 3e3 : Math.max(1e3, (v - 5) * 1e3))));
        }
        await u();
      },
      { immediate: !0 },
    ),
    onBeforeUnmount(() => {
      ((a = !0), e++, clearTimeout(t));
    }),
    { backgrounds: r, backgroundError: l }
  );
}
const shared_V = ["data-screen", "aria-label"];
const shared_W = ["src"];
const shared_L = { key: 1, class: "race-wall-empty" };
const shared_z = { key: 2, class: "race-engine-error", role: "alert" };
const shared_Y = ["data-output"];

export { shared_P, shared_U, shared_V, shared_W, shared_L, shared_z, shared_Y };
export { default as R } from "../components/online/RaceOutput.vue";
export { default as _ } from "../components/races/RaceWall.vue";
export { shared_U as a };
export { shared_P as u };
