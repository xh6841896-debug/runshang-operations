// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。
import "../styles/online/VenueLayoutView.css";
import { apiRequest } from "./runtime.js";
const shared_Le = (i) => ({ body: JSON.stringify(i) });
const shared_ae = {
  get: (i) => apiRequest(`/resources/${i}/layout`),
  save: (i, a, r) =>
    apiRequest(`/resources/${i}/layout`, { method: "PUT", ...shared_Le({ revision: a, document: r }) }),
  template: (i, a, r) =>
    apiRequest(`/resources/${i}/layout/templates`, { method: "POST", ...shared_Le({ name: a, document: r }) }),
  activity: (i, a, r) =>
    apiRequest(`/projects/${i}/activities/${a}/venue-layout${r ? `?venueId=${encodeURIComponent(r)}` : ""}`),
  saveActivity: (i, a, r, v, s) =>
    apiRequest(`/projects/${i}/activities/${a}/venue-layout`, {
      method: "PUT",
      ...shared_Le({ venueId: r, revision: v, document: s }),
    }),
};
const shared_ee = {
  TABLE: { label: "长桌", width: 1.8, length: 0.6, height: 0.75, color: "#b8a48a", seats: 0 },
  ROUND_TABLE: { label: "圆桌", width: 1.8, length: 1.8, height: 0.75, color: "#b8a48a", seats: 0 },
  CHAIR: { label: "椅子", width: 0.45, length: 0.45, height: 0.85, color: "#5f829b", seats: 1 },
  STAGE: { label: "舞台", width: 6, length: 2.5, height: 0.5, color: "#62748b", seats: 0 },
  LECTERN: { label: "讲台", width: 0.7, length: 0.5, height: 1.1, color: "#91775a", seats: 0 },
  SCREEN: { label: "屏幕", width: 4, length: 0.15, height: 2.3, color: "#34455d", seats: 0 },
  BOOTH: { label: "展位", width: 3, length: 3, height: 2.5, color: "#93b3a1", seats: 0 },
  CHECKIN: { label: "签到台", width: 2, length: 0.7, height: 0.75, color: "#c39169", seats: 0 },
  NAMEPLATE: { label: "桌签", width: 0.25, length: 0.1, height: 0.12, color: "#e1bb62", seats: 0 },
  OBSTACLE: { label: "固定柱 / 障碍", width: 0.6, length: 0.6, height: 3, color: "#abb2ba", seats: 0 },
  DOOR: { label: "出入口", width: 1.2, length: 0.12, height: 2.2, color: "#63a18f", seats: 0 },
  EXIT: { label: "安全出口", width: 1.5, length: 0.3, height: 0.15, color: "#3b9064", seats: 0 },
};
const shared_de = () => `v_${crypto.getRandomValues(new Uint32Array(3)).join("_")}`;
function shared_Yt() {
  return {
    schemaVersion: 1,
    name: "场地布置",
    room: { width: 12, length: 18, height: 3.5, estimated: !0, grid: 0.1 },
    objects: [],
  };
}
function shared_Ee(i, a, r, v = {}) {
  return {
    ...shared_ee[i],
    id: shared_de(),
    type: i,
    x: a,
    y: r,
    rotation: 0,
    locked: i === "OBSTACLE" || i === "DOOR",
    groupId: "",
    ...v,
  };
}
const shared_$e = (i) => JSON.parse(JSON.stringify(i));
const shared_j = (i) => Math.round(i * 1e3) / 1e3;
function shared_Ce(i) {
  const a = (i.rotation * Math.PI) / 180,
    r = Math.cos(a),
    v = Math.sin(a);
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([s, E]) => [
    i.x + ((s * i.width) / 2) * r - ((E * i.length) / 2) * v,
    i.y + ((s * i.width) / 2) * v + ((E * i.length) / 2) * r,
  ]);
}
function shared_at(i, a) {
  return shared_Ce(i).some(
    ([r, v]) => r < -0.001 || v < -0.001 || r > a.room.width + 0.001 || v > a.room.length + 0.001,
  );
}
function shared_zt(i, a) {
  const r = shared_Ce(i),
    v = shared_Ce(a);
  for (const s of [r, v])
    for (let E = 0; E < 2; E++) {
      const T = s[E],
        U = s[E + 1],
        o = [-(U[1] - T[1]), U[0] - T[0]],
        f = r.map((b) => b[0] * o[0] + b[1] * o[1]),
        g = v.map((b) => b[0] * o[0] + b[1] * o[1]);
      if (Math.max(...f) <= Math.min(...g) + 1e-5 || Math.max(...g) <= Math.min(...f) + 1e-5) return !1;
    }
  return !0;
}
function shared_qt(i) {
  if (
    ![i.room.width, i.room.length, i.room.height, i.room.grid].every((s) => Number.isFinite(s) && s > 0) ||
    i.room.width > 300 ||
    i.room.length > 300 ||
    i.room.height > 50
  )
    return [{ id: "", message: "请填写有效的场地长宽高和网格间距", blocking: !0 }];
  const a = [],
    r = new Map(),
    v = new Set();
  for (const s of i.objects) {
    if (
      ![s.x, s.y, s.width, s.length, s.height, s.rotation].every(Number.isFinite) ||
      s.width < 0.02 ||
      s.length < 0.02 ||
      s.height < 0.01 ||
      s.width > 300 ||
      s.length > 300 ||
      Math.abs(s.x) > 300 ||
      Math.abs(s.y) > 300
    ) {
      a.push({ id: s.id, message: `${s.label}：尺寸无效`, blocking: !0 });
      continue;
    }
    if (shared_at(s, i)) {
      a.push({ id: s.id, message: `${s.label}：超出场地边界`, blocking: !0 });
      continue;
    }
    if (
      (s.height > i.room.height && a.push({ id: s.id, message: `${s.label}：超过场地层高`, blocking: !0 }),
      ["NAMEPLATE", "SCREEN"].includes(s.type))
    )
      continue;
    const E = shared_Ce(s),
      T = Math.floor(Math.min(...E.map((g) => g[0])) / 2),
      U = Math.floor(Math.max(...E.map((g) => g[0])) / 2),
      o = Math.floor(Math.min(...E.map((g) => g[1])) / 2),
      f = Math.floor(Math.max(...E.map((g) => g[1])) / 2);
    for (let g = T; g <= U; g++)
      for (let b = o; b <= f; b++) {
        const S = `${g}:${b}`,
          C = r.get(S) || [];
        for (const I of C) {
          const x = [s.id, I.id].sort().join(":");
          v.has(x) ||
            (v.add(x),
            shared_zt(s, I) &&
              a.length < 120 &&
              a.push({
                id: s.id,
                other: I.id,
                message: `${s.label} 与 ${I.label} ${[s.type, I.type].some((y) => y === "DOOR" || y === "EXIT") ? "遮挡出入口" : "可能重叠"}`,
                blocking: !1,
              }));
        }
        (C.push(s), r.set(S, C));
      }
  }
  return a;
}
const shared_Kt = {
  CLASSROOM: "课桌培训",
  THEATER: "剧院座席",
  ROUND: "圆桌宴会",
  U: "U形会议",
  BOARD: "回字会议",
  EXPO: "展位排列",
};
function shared_Jt(i) {
  const a = i,
    r = [];
  if (
    ![a.rows, a.columns, a.chairs].every(Number.isInteger) ||
    a.rows < 1 ||
    a.columns < 1 ||
    a.rows * a.columns > 300 ||
    a.chairs < 0 ||
    a.chairs > 16 ||
    ![a.startX, a.startY, a.gapX, a.gapY, a.width, a.length, a.height].every(Number.isFinite) ||
    Math.min(a.width, a.length, a.height) < 0.02 ||
    a.gapX < 0 ||
    a.gapY < 0
  )
    throw new Error("请填写有效尺寸，最多300组、每组最多16把椅子");
  for (let v = 0; v < a.rows; v++)
    for (let s = 0; s < a.columns; s++) {
      if (
        (a.pattern === "U" || a.pattern === "BOARD") &&
        v > 0 &&
        (a.pattern === "U" || v < a.rows - 1) &&
        s > 0 &&
        s < a.columns - 1
      )
        continue;
      const E = a.startX + s * (a.width + a.gapX),
        T = a.startY + v * (a.length + a.gapY),
        U = shared_de(),
        o = `${v + 1}排${s + 1}组`,
        f =
          a.pattern === "THEATER"
            ? "CHAIR"
            : a.pattern === "ROUND"
              ? "ROUND_TABLE"
              : a.pattern === "EXPO"
                ? "BOOTH"
                : "TABLE",
        g =
          a.pattern === "U" || a.pattern === "BOARD"
            ? v === 0
              ? 180
              : s === 0
                ? 90
                : s === a.columns - 1
                  ? -90
                  : 0
            : 0;
      if (
        (r.push(
          shared_Ee(f, E, T, {
            width: a.width,
            length: a.pattern === "ROUND" ? a.width : a.length,
            height: a.height,
            rotation: g,
            groupId: U,
            label: o,
            seats: f === "CHAIR" ? 1 : 0,
          }),
        ),
        !["THEATER", "EXPO"].includes(a.pattern))
      )
        for (let b = 0; b < a.chairs; b++) {
          let S,
            C,
            I = 0;
          if (a.pattern === "ROUND") {
            const x = (b * Math.PI * 2) / a.chairs,
              y = a.width / 2 + 0.4;
            ((S = E + Math.cos(x) * y), (C = T + Math.sin(x) * y), (I = (x * 180) / Math.PI - 90));
          } else {
            const x = ((b + 0.5) / a.chairs - 0.5) * a.width,
              y = a.length / 2 + 0.38,
              d = (g * Math.PI) / 180;
            ((S = E + x * Math.cos(d) - y * Math.sin(d)), (C = T + x * Math.sin(d) + y * Math.cos(d)), (I = g));
          }
          r.push(
            shared_Ee("CHAIR", shared_j(S), shared_j(C), {
              groupId: U,
              rotation: shared_j(I),
              label: `${o}-${b + 1}号`,
            }),
          );
        }
    }
  if (r.length > 2e3) throw new Error("本次生成超过2000个物品，请减少排数或数量");
  return r;
}
function shared_Gt(i) {
  const a = new Map();
  for (const r of i.objects) {
    const v = [r.type, r.width, r.length, r.height].join(":"),
      s = a.get(v) || {
        type: r.type,
        label: shared_ee[r.type].label,
        width: r.width,
        length: r.length,
        height: r.height,
        quantity: 0,
      };
    (s.quantity++, a.set(v, s));
  }
  return [...a.values()];
}
function shared__e(i) {
  return i.replace(/[&<>"']/g, (a) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[a]);
}
function shared_et(i) {
  const { width: a, length: r } = i.room;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 ${a + 2} ${r + 2}" width="${(a + 2) * 80}" height="${(r + 2) * 80}"><rect x="0" y="0" width="${a}" height="${r}" fill="#fff" stroke="#6d7c8e" stroke-width=".04"/>${i.objects.map((v) => `<g transform="translate(${v.x} ${v.y}) rotate(${v.rotation})"><${v.type === "ROUND_TABLE" ? `ellipse cx="0" cy="0" rx="${v.width / 2}" ry="${v.length / 2}"` : `rect x="${-v.width / 2}" y="${-v.length / 2}" width="${v.width}" height="${v.length}"`} fill="${/^#[0-9a-f]{6}$/i.test(v.color) ? v.color : "#aaaaaa"}" stroke="#465366" stroke-width=".02"/><text x="0" y=".04" text-anchor="middle" font-family="sans-serif" font-size="${Math.min(0.18, v.width / Math.max(2, v.label.length))}" fill="#1f2c3c">${shared__e(v.label)}</text></g>`).join("")}<text x="0" y="-.4" font-family="sans-serif" font-size=".25">${shared__e(i.name)} · ${a}m × ${r}m${i.room.estimated ? " · 估算底图" : ""}</text></svg>`;
}
function shared_Me(i, a) {
  const r = URL.createObjectURL(a),
    v = document.createElement("a");
  ((v.href = r), (v.download = i), v.click(), setTimeout(() => URL.revokeObjectURL(r), 1e3));
}
function shared_tt(i) {
  const a = String(i);
  return `"${(/^(?:[\s\uFEFF]*[=+\-@]|[\t\r])/.test(a) ? "'" : "") + a.replace(/"/g, '""')}"`;
}
const shared_Wt = { class: "venue-plan" };
const shared_Zt = { class: "plan-tools" };
const shared_Qt = ["viewBox"];
const shared_el = ["width", "height"];
const shared_tl = ["width", "height"];
const shared_ll = ["x"];
const shared_nl = ["y", "transform"];
const shared_al = ["transform", "onPointerdown"];
const shared_ol = ["rx", "ry", "fill"];
const shared_il = ["x", "y", "width", "height", "rx", "fill"];
const shared_sl = ["d"];
const shared_ul = ["x", "y", "width", "height"];
const shared_rl = ["font-size"];
const shared_cl = { class: "editor-heading" };
const shared_ml = { class: "editor-badge" };
const shared_hl = { class: "editor-actions" };
const shared_pl = { key: 0 };
const shared_gl = ["disabled"];
const shared_bl = ["aria-pressed"];
const shared_fl = ["disabled"];
const shared_yl = ["disabled"];
const shared_wl = { key: 0, class: "editor-error", role: "alert" };
const shared_xl = { key: 1, class: "editor-message", role: "status" };
const shared_kl = { key: 2, class: "editor-hint" };
const shared_$l = { key: 3, class: "editor-loading" };
const shared_Ml = { key: 0, class: "venue-selector" };
const shared_El = ["disabled"];
const shared_Cl = { key: 1, class: "editor-workspace venue-workspace" };
const shared_Al = { class: "editor-pane" };
const shared_Ul = ["disabled"];
const shared_Nl = { class: "editor-palette" };
const shared_Ol = ["aria-pressed", "onClick"];
const shared_Il = { class: "venue-input-grid" };
const shared_Rl = { class: "editor-label" };
const shared_Vl = { class: "editor-label" };
const shared_Tl = ["disabled"];
const shared_Bl = { class: "editor-label" };
const shared_jl = { class: "editor-label" };
const shared_Ll = { class: "editor-label" };
const shared_Sl = ["disabled"];
const shared__l = ["value"];
const shared_Dl = { key: 0, class: "editor-hint" };
const shared_Pl = { class: "venue-object-list" };
const shared_Fl = ["onClick"];
const shared_Xl = { key: 0 };
const shared_Hl = { class: "venue-center" };
const shared_Yl = { class: "venue-toolbar" };
const shared_zl = ["disabled"];
const shared_ql = ["disabled"];
const shared_Kl = { class: "editor-check" };
const shared_Jl = { class: "editor-check" };
const shared_Gl = { class: "editor-pane" };
const shared_Wl = { class: "editor-tabs venue-tabs", "aria-label": "场地编辑属性" };
const shared_Zl = ["aria-pressed", "onClick"];
const shared_Ql = ["disabled"];
const shared_en = { class: "editor-label" };
const shared_tn = { class: "venue-input-grid" };
const shared_ln = { class: "editor-label" };
const shared_nn = { class: "editor-label" };
const shared_an = { class: "editor-label" };
const shared_on = { class: "editor-label" };
const shared_sn = ["value"];
const shared_un = { class: "editor-check" };
const shared_rn = { class: "editor-label" };
const shared_dn = { class: "editor-label" };
const shared_vn = ["disabled"];
const shared_cn = { class: "editor-label" };
const shared_mn = { class: "venue-input-grid" };
const shared_hn = ["onUpdate:modelValue", "step", "min", "max"];
const shared_pn = { class: "editor-label" };
const shared_gn = { class: "editor-check" };
const shared_bn = { class: "venue-operation-grid" };
const shared_fn = ["disabled"];
const shared_yn = ["disabled"];
const shared_wn = ["disabled"];
const shared_xn = { key: 2, class: "editor-hint" };
const shared_kn = ["disabled"];
const shared_$n = { class: "editor-label" };
const shared_Mn = ["value"];
const shared_En = { class: "venue-input-grid" };
const shared_Cn = ["onUpdate:modelValue", "step"];
const shared_An = ["disabled"];
const shared_Un = { class: "editor-label" };
const shared_Nn = { class: "venue-input-grid" };
const shared_On = { class: "editor-label" };
const shared_In = { class: "editor-label" };
const shared_Rn = { class: "editor-label" };
const shared_Vn = { class: "editor-label" };
const shared_Tn = { class: "editor-label" };
const shared_Bn = { class: "editor-label" };
const shared_jn = { key: 5 };
const shared_Ln = { class: "editor-hint" };
const shared_Sn = { class: "venue-operation-grid" };
const shared__n = ["disabled"];
const shared_Dn = ["disabled"];
const shared_Pn = { key: 0, class: "editor-hint" };
const shared_Fn = ["onClick"];
const shared_Xn = { key: 7, class: "venue-estimate" };
const shared_Hn = { key: 2, class: "editor-loading" };

export {
  shared_Le,
  shared_ae,
  shared_ee,
  shared_de,
  shared_Yt,
  shared_Ee,
  shared_$e,
  shared_j,
  shared_Ce,
  shared_at,
  shared_zt,
  shared_qt,
  shared_Kt,
  shared_Jt,
  shared_Gt,
  shared__e,
  shared_et,
  shared_Me,
  shared_tt,
  shared_Wt,
  shared_Zt,
  shared_Qt,
  shared_el,
  shared_tl,
  shared_ll,
  shared_nl,
  shared_al,
  shared_ol,
  shared_il,
  shared_sl,
  shared_ul,
  shared_rl,
  shared_cl,
  shared_ml,
  shared_hl,
  shared_pl,
  shared_gl,
  shared_bl,
  shared_fl,
  shared_yl,
  shared_wl,
  shared_xl,
  shared_kl,
  shared_$l,
  shared_Ml,
  shared_El,
  shared_Cl,
  shared_Al,
  shared_Ul,
  shared_Nl,
  shared_Ol,
  shared_Il,
  shared_Rl,
  shared_Vl,
  shared_Tl,
  shared_Bl,
  shared_jl,
  shared_Ll,
  shared_Sl,
  shared__l,
  shared_Dl,
  shared_Pl,
  shared_Fl,
  shared_Xl,
  shared_Hl,
  shared_Yl,
  shared_zl,
  shared_ql,
  shared_Kl,
  shared_Jl,
  shared_Gl,
  shared_Wl,
  shared_Zl,
  shared_Ql,
  shared_en,
  shared_tn,
  shared_ln,
  shared_nn,
  shared_an,
  shared_on,
  shared_sn,
  shared_un,
  shared_rn,
  shared_dn,
  shared_vn,
  shared_cn,
  shared_mn,
  shared_hn,
  shared_pn,
  shared_gn,
  shared_bn,
  shared_fn,
  shared_yn,
  shared_wn,
  shared_xn,
  shared_kn,
  shared_$n,
  shared_Mn,
  shared_En,
  shared_Cn,
  shared_An,
  shared_Un,
  shared_Nn,
  shared_On,
  shared_In,
  shared_Rn,
  shared_Vn,
  shared_Tn,
  shared_Bn,
  shared_jn,
  shared_Ln,
  shared_Sn,
  shared__n,
  shared_Dn,
  shared_Pn,
  shared_Fn,
  shared_Xn,
  shared_Hn,
};
export { default as V } from "../views/VenueLayoutView.vue";
export { shared_Me as d };
