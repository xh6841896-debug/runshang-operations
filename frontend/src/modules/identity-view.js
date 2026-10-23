// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。
import "../styles/online/IdentityView.css";

const shared_Ue = ["aria-busy"];
const shared_Me = ["disabled"];
const shared_qe = { key: 0, class: "identity-fields" };
const shared_Be = ["value"];
const shared_Le = ["value"];
const shared_Fe = { key: 1, class: "identity-fields" };
const shared_We = ["value"];
const shared_je = { key: 0 };
const shared_Ye = { class: "identity-checks full-width" };
const shared_Ze = ["value"];
const shared_Ge = { key: 2, class: "identity-fields" };
const shared_Je = ["disabled"];
const shared_He = { class: "full-width" };
const shared_Ke = { class: "identity-checks full-width" };
const shared_Qe = ["value"];
const shared_Xe = { class: "identity-fields" };
const shared_et = { key: 0 };
const shared_tt = { key: 1 };
const shared_lt = { class: "identity-form-actions" };
const shared_st = ["disabled"];
const shared_at = ["disabled"];
const shared_ot = ["aria-busy"];
const shared_it = { class: "identity-notice" };
const shared_rt = { key: 0, class: "identity-error", role: "alert" };
const shared_dt = { key: 1 };
const shared_ut = { class: "identity-inline" };
const shared_vt = { class: "identity-form-actions" };
const shared_mt = ["disabled"];
const shared_pt = ["disabled"];
const shared_yt = ["aria-busy"];
const shared_ft = { key: 0, class: "identity-error", role: "alert" };
const shared_kt = { class: "identity-fields" };
const shared_bt = ["value"];
const shared_gt = ["value"];
const shared_It = { id: "batchPrivacy" };
const shared_$t = { key: 1, class: "batch-strength", role: "status" };
const shared_wt = { class: "weak" };
const shared_Ct = { class: "medium" };
const shared__t = { class: "strong" };
const shared_Et = { class: "identity-inline" };
const shared_ht = { class: "identity-form-actions" };
const shared_At = ["disabled"];
const shared_xt = ["disabled"];
const shared_Nt = { key: 0, class: "identity-audit-heading" };
const shared_Rt = ["disabled"];
const shared_Dt = {
  key: 1,
  class: "identity-table-scroll",
  tabindex: "0",
  role: "region",
  "aria-label": "身份操作记录，可横向滚动",
};
const shared_Tt = { class: "identity-table" };
const shared_zt = ["onClick", "aria-label"];
const shared_Ot = { key: 0 };
const shared_Pt = { key: 1 };
const shared_Ut = { class: "identity-muted" };
const shared_Bt = ["disabled"];
const shared_Lt = { key: 1, class: "page-heading" };
const shared_Ft = ["disabled"];
const shared_Wt = { key: 4, class: "identity-panel" };
const shared_jt = { class: "identity-tabs", "aria-label": "身份管理分类" };
const shared_Yt = ["aria-current", "onClick"];
const shared_Zt = { key: 0 };
const shared_Gt = { key: 0, class: "org-layout" };
const shared_Jt = { class: "org-department-aside" };
const shared_Ht = { class: "org-aside-heading" };
const shared_Kt = { class: "org-dept-tree", "aria-label": "部门层级" };
const shared_Qt = ["aria-current"];
const shared_Xt = { key: 0, class: "org-roster" };
const shared_el = { class: "identity-toolbar" };
const shared_tl = { class: "identity-filters" };
const shared_ll = { class: "org-search" };
const shared_sl = ["value"];
const shared_al = { class: "identity-actions" };
const shared_nl = { class: "org-list-heading" };
const shared_ol = { class: "org-view-group", role: "group", "aria-label": "名单显示方式" };
const shared_il = ["aria-pressed"];
const shared_rl = ["aria-pressed"];
const shared_dl = {
  key: 1,
  class: "identity-table-scroll",
  tabindex: "0",
  role: "region",
  "aria-label": "员工账号列表，可横向滚动",
};
const shared_ul = { class: "identity-table org-employee-table" };
const shared_vl = { class: "org-person" };
const shared_ml = { class: "team-avatar", "aria-hidden": "true" };
const shared_pl = { key: 0, class: "org-password-pending" };
const shared_cl = { class: "org-role-name" };
const shared_yl = { class: "identity-row-actions" };
const shared_fl = ["onClick"];
const shared_kl = ["aria-label"];
const shared_bl = { class: "employee-action-menu" };
const shared_gl = ["onClick"];
const shared_Il = ["onClick"];
const shared_$l = { key: 2, class: "team-grid" };
const shared_wl = { class: "team-avatar", "aria-hidden": "true" };
const shared_Cl = { class: "org-card-meta" };
const shared__l = { key: 0, class: "org-password-pending" };
const shared_El = ["onClick"];
const shared_hl = ["aria-label"];
const shared_Al = { class: "employee-action-menu" };
const shared_xl = ["onClick"];
const shared_Vl = ["onClick"];
const shared_Sl = { key: 1, class: "org-roster" };
const shared_Nl = { class: "org-section-heading" };
const shared_Rl = {
  key: 1,
  class: "identity-table-scroll",
  tabindex: "0",
  role: "region",
  "aria-label": "部门层级，可横向滚动",
};
const shared_Dl = { class: "identity-table" };
const shared_Tl = { class: "org-code" };
const shared_zl = ["aria-label", "onClick"];
const shared_Ol = { key: 1, class: "org-role-layout" };
const shared_Pl = { class: "org-role-aside" };
const shared_Ul = { class: "org-aside-heading" };
const shared_Ml = { class: "org-role-label" };
const shared_ql = { class: "org-role-list" };
const shared_Bl = ["aria-current", "onClick"];
const shared_Ll = { class: "org-role-icon" };
const shared_Fl = { key: 0, class: "org-role-detail" };
const shared_Wl = { class: "org-role-title" };
const shared_jl = { class: "org-inline-tags" };
const shared_Yl = { class: "org-role-type" };
const shared_Zl = { key: 0, class: "org-important" };
const shared_Gl = { key: 0 };
const shared_Jl = { class: "org-code" };
const shared_Hl = ["aria-label"];
const shared_Kl = { class: "org-permission-heading" };
const shared_Ql = { class: "org-permission-grid" };
const shared_Xl = { class: "org-permission-mark" };
const shared_es = { key: 1, "aria-hidden": "true" };
const shared_ts = { key: 2, class: "identity-panel-body" };

export {
  shared_Ue,
  shared_Me,
  shared_qe,
  shared_Be,
  shared_Le,
  shared_Fe,
  shared_We,
  shared_je,
  shared_Ye,
  shared_Ze,
  shared_Ge,
  shared_Je,
  shared_He,
  shared_Ke,
  shared_Qe,
  shared_Xe,
  shared_et,
  shared_tt,
  shared_lt,
  shared_st,
  shared_at,
  shared_ot,
  shared_it,
  shared_rt,
  shared_dt,
  shared_ut,
  shared_vt,
  shared_mt,
  shared_pt,
  shared_yt,
  shared_ft,
  shared_kt,
  shared_bt,
  shared_gt,
  shared_It,
  shared_$t,
  shared_wt,
  shared_Ct,
  shared__t,
  shared_Et,
  shared_ht,
  shared_At,
  shared_xt,
  shared_Nt,
  shared_Rt,
  shared_Dt,
  shared_Tt,
  shared_zt,
  shared_Ot,
  shared_Pt,
  shared_Ut,
  shared_Bt,
  shared_Lt,
  shared_Ft,
  shared_Wt,
  shared_jt,
  shared_Yt,
  shared_Zt,
  shared_Gt,
  shared_Jt,
  shared_Ht,
  shared_Kt,
  shared_Qt,
  shared_Xt,
  shared_el,
  shared_tl,
  shared_ll,
  shared_sl,
  shared_al,
  shared_nl,
  shared_ol,
  shared_il,
  shared_rl,
  shared_dl,
  shared_ul,
  shared_vl,
  shared_ml,
  shared_pl,
  shared_cl,
  shared_yl,
  shared_fl,
  shared_kl,
  shared_bl,
  shared_gl,
  shared_Il,
  shared_$l,
  shared_wl,
  shared_Cl,
  shared__l,
  shared_El,
  shared_hl,
  shared_Al,
  shared_xl,
  shared_Vl,
  shared_Sl,
  shared_Nl,
  shared_Rl,
  shared_Dl,
  shared_Tl,
  shared_zl,
  shared_Ol,
  shared_Pl,
  shared_Ul,
  shared_Ml,
  shared_ql,
  shared_Bl,
  shared_Ll,
  shared_Fl,
  shared_Wl,
  shared_jl,
  shared_Yl,
  shared_Zl,
  shared_Gl,
  shared_Jl,
  shared_Hl,
  shared_Kl,
  shared_Ql,
  shared_Xl,
  shared_es,
  shared_ts,
};
export { default as default } from "../views/IdentityView.vue";
