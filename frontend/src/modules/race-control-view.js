// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。
import "../styles/online/RaceControlView.css";

const shared_Ue = { class: "race-score-panel" };
const shared_Le = { key: 0, class: "race-team-empty" };
const shared_Ae = ["disabled"];
const shared_Ee = { key: 1, class: "race-score-list", "aria-label": "按队号排列的现场计分" };
const shared_xe = ["data-team"];
const shared_Te = { class: "race-score-number" };
const shared_Ie = { class: "race-score-team" };
const shared_Ve = { class: "race-score-value" };
const shared_De = { class: "race-score-buttons" };
const shared_Me = ["aria-label", "disabled", "onClick"];
const shared_Oe = { key: 2, class: "race-help" };
const shared_Pe = { class: "race-screen-manager", "aria-label": "独立屏幕管理" };
const shared_Fe = { key: 0, role: "alert", class: "identity-error" };
const shared_qe = { key: 1, role: "status", class: "race-notice" };
const shared_je = { class: "race-output-grid" };
const shared_ze = { class: "screen-address" };
const shared_We = ["value"];
const shared_Ye = { class: "identity-actions" };
const shared_Qe = ["onClick"];
const shared_Ge = ["href"];
const shared_Xe = ["href"];
const shared_He = ["disabled"];
const shared_Je = ["onUpdate:modelValue"];
const shared_Ke = ["onUpdate:modelValue"];
const shared_Ze = ["onUpdate:modelValue"];
const shared_es = ["onUpdate:modelValue"];
const shared_ss = ["onUpdate:modelValue"];
const shared_as = ["onUpdate:modelValue"];
const shared_ts = { key: 0, class: "identity-actions" };
const shared_ns = { key: 0, role: "status" };
const shared_ls = ["disabled"];
const shared_os = ["disabled"];
const shared_rs = { class: "race-playback-status", "aria-label": "播放电脑状态" };
const shared_ds = { class: "race-section-heading" };
const shared_cs = { key: 0, role: "status" };
const shared_vs = { key: 1, class: "race-help" };
const shared_ps = { key: 2 };
const shared_fs = { class: "race-background-panel" };
const shared_bs = { key: 0, role: "alert", class: "identity-error" };
const shared_ks = { key: 1, role: "status", class: "race-help" };
const shared_ms = { class: "race-background-grid" };
const shared_hs = { class: "race-background-preview" };
const shared_gs = ["src", "alt"];
const shared__s = { key: 1 };
const shared_$s = { class: "race-background-file" };
const shared_Rs = ["disabled", "onChange"];
const shared_ws = { class: "race-help" };
const shared_Ss = { class: "identity-actions" };
const shared_Cs = ["disabled", "onClick"];
const shared_Ns = ["disabled", "onClick"];
const shared_Us = { key: 2, class: "race-help" };
const shared_As = { key: 0, class: "race-help" };
const shared_Es = { key: 1, class: "identity-error", role: "alert" };
const shared_xs = ["disabled"];
const shared_Ts = { key: 2, role: "status" };
const shared_Is = ["disabled"];
const shared_Vs = { class: "race-viewer-list" };
const shared_Ds = ["value", "disabled"];
const shared_Ms = { key: 0 };
const shared_Os = { key: 0, class: "race-help" };
const shared_Bs = { class: "identity-actions" };
const shared_Ps = ["disabled"];
const shared_Fs = ["disabled"];
const shared_zs = { class: "race-page race-console" };
const shared_Ws = { class: "race-page-heading" };
const shared_Ys = { key: 0 };
const shared_Qs = { class: "module-status" };
const shared_Gs = ["disabled"];
const shared_Xs = ["disabled"];
const shared_Hs = ["disabled"];
const shared_Js = { key: 0, class: "race-help" };
const shared_Ks = { key: 1, role: "alert", class: "identity-error" };
const shared_Zs = { key: 2, role: "status", class: "race-notice" };
const shared_ea = { key: 3, role: "status", class: "identity-error" };
const shared_sa = { class: "race-console-tabs", "aria-label": "比赛控制分区" };
const shared_aa = { class: "race-round-controls" };
const shared_ta = { key: 0 };
const shared_na = { key: 1 };
const shared_la = { key: 2 };
const shared_oa = { key: 3 };
const shared_ia = ["disabled"];
const shared_ua = ["disabled"];
const shared_ra = { class: "race-control-workspace" };
const shared_da = { class: "race-control-sidebar" };
const shared_ca = { class: "race-standing-card" };
const shared_va = { key: 0, class: "identity-error" };
const shared_pa = { key: 6, class: "race-setup-panel" };
const shared_ya = { class: "race-section-heading" };
const shared_fa = { class: "race-help" };
const shared_ba = { class: "race-setup-actions" };
const shared_ka = ["disabled"];
const shared_ma = ["disabled"];
const shared_ha = ["disabled"];
const shared_ga = { key: 7, class: "race-history" };
const shared__a = { key: 0, role: "status" };
const shared_$a = { key: 1, class: "race-help" };
const shared_Ra = { key: 2 };
const shared_wa = { key: 0 };

export {
  shared_Ue,
  shared_Le,
  shared_Ae,
  shared_Ee,
  shared_xe,
  shared_Te,
  shared_Ie,
  shared_Ve,
  shared_De,
  shared_Me,
  shared_Oe,
  shared_Pe,
  shared_Fe,
  shared_qe,
  shared_je,
  shared_ze,
  shared_We,
  shared_Ye,
  shared_Qe,
  shared_Ge,
  shared_Xe,
  shared_He,
  shared_Je,
  shared_Ke,
  shared_Ze,
  shared_es,
  shared_ss,
  shared_as,
  shared_ts,
  shared_ns,
  shared_ls,
  shared_os,
  shared_rs,
  shared_ds,
  shared_cs,
  shared_vs,
  shared_ps,
  shared_fs,
  shared_bs,
  shared_ks,
  shared_ms,
  shared_hs,
  shared_gs,
  shared__s,
  shared_$s,
  shared_Rs,
  shared_ws,
  shared_Ss,
  shared_Cs,
  shared_Ns,
  shared_Us,
  shared_As,
  shared_Es,
  shared_xs,
  shared_Ts,
  shared_Is,
  shared_Vs,
  shared_Ds,
  shared_Ms,
  shared_Os,
  shared_Bs,
  shared_Ps,
  shared_Fs,
  shared_zs,
  shared_Ws,
  shared_Ys,
  shared_Qs,
  shared_Gs,
  shared_Xs,
  shared_Hs,
  shared_Js,
  shared_Ks,
  shared_Zs,
  shared_ea,
  shared_sa,
  shared_aa,
  shared_ta,
  shared_na,
  shared_la,
  shared_oa,
  shared_ia,
  shared_ua,
  shared_ra,
  shared_da,
  shared_ca,
  shared_va,
  shared_pa,
  shared_ya,
  shared_fa,
  shared_ba,
  shared_ka,
  shared_ma,
  shared_ha,
  shared_ga,
  shared__a,
  shared_$a,
  shared_Ra,
  shared_wa,
};
export { default as default } from "../views/RaceControlView.vue";
