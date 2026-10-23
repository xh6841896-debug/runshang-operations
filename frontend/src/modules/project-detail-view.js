// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。
import "../styles/online/ProjectDetailView.css";
import { inject, ref, watch, routeLocationKey, nextTick, apiRequest } from "./runtime.js";
import { r as At } from "./pagination.js";
const shared_kt = Symbol("project-activity");
function shared_Rt(i, h) {
  const g = inject(shared_kt, ref(""));
  let f = !1;
  return (
    watch(i, (p) => {
      f && g.value !== p && (g.value = p);
    }),
    watch(g, (p) => {
      f && i.value !== p && ((i.value = p), h());
    }),
    (p) => {
      ((i.value = g.value ? (p.some((a) => a.id === g.value) ? g.value : "") : p[0]?.id || ""),
        (f = !0),
        i.value && (g.value = i.value));
    }
  );
}
const shared_il = { class: "project-preset-summary" };
const shared_ul = { key: 0, class: "project-empty-inline", role: "status" };
const shared_rl = { key: 1, class: "project-preset-list" };
const shared_dl = { key: 0 };
const shared_cl = ["aria-busy"];
const shared_pl = { key: 0, class: "identity-error", role: "alert" };
const shared_ml = { key: 1, class: "identity-notice" };
const shared_yl = { key: 2, role: "status" };
const shared_fl = { key: 0 };
const shared_kl = ["value"];
const shared_bl = ["disabled"];
const shared_gl = { class: "member-picker-summary" };
const shared_$l = { class: "project-check" };
const shared_jl = ["checked", "disabled"];
const shared_Cl = { "aria-live": "polite" };
const shared_Il = { class: "member-picker-list" };
const shared_El = ["value"];
const shared_wl = { key: 0, class: "identity-muted" };
const shared_xl = ["disabled"];
const shared_Sl = ["disabled"];
const shared_Tl = { class: "project-check" };
const shared_Al = ["disabled"];
const shared_hl = { class: "identity-form-actions" };
const shared_Nl = ["disabled"];
const shared__l = ["disabled"];
const shared_Ul = { class: "project-module-heading" };
const shared_Ol = { class: "project-module-title" };
const shared_Pl = { class: "identity-actions" };
const shared_Rl = { key: 0, class: "members-directory-toolbar" };
const shared_Ml = { class: "project-check" };
const shared_Ll = { key: 1, class: "project-check project-history-toggle" };
const shared_ql = { key: 3, class: "member-records", "aria-label": "项目成员列表" };
const shared_zl = { class: "member-person" };
const shared_Bl = { key: 0 };
const shared_Fl = { class: "member-duty" };
const shared_Gl = ["disabled", "onClick"];
const shared_Jl = ["onClick"];
const shared_Kl = { key: 1, class: "member-record-note" };
const shared_Wl = { key: 4, class: "identity-table-scroll" };
const shared_Xl = { class: "identity-table" };
const shared_Hl = { key: 0 };
const shared_Yl = { key: 0 };
const shared_Zl = ["data-state"];
const shared_Ql = { key: 0 };
const shared_ea = { key: 0 };
const shared_ta = { key: 0, class: "identity-row-actions" };
const shared_la = ["disabled", "onClick"];
const shared_aa = ["onClick"];
const shared_na = { key: 1, class: "identity-muted" };
const shared_ia = ["aria-busy"];
const shared_ua = { class: "project-module-heading" };
const shared_ra = { class: "project-module-title" };
const shared_da = { class: "identity-actions" };
const shared_va = ["disabled"];
const shared_ca = { class: "identity-table-scroll" };
const shared_pa = { class: "identity-table" };
const shared_ma = ["onClick"];
const shared_ya = { class: "identity-muted" };
const shared_fa = { class: "project-change-grid" };
const shared_ka = { class: "project-summary-fields" };
const shared_ga = ["aria-busy"];
const shared_$a = { key: 0, class: "identity-error", role: "alert" };
const shared_ja = { key: 1, role: "status" };
const shared_Ca = { key: 0, class: "project-check" };
const shared_Ia = { class: "identity-actions" };
const shared_Ea = ["disabled"];
const shared_wa = ["disabled"];
const shared_Sa = ["aria-busy"];
const shared_Ta = { key: 0, role: "status" };
const shared_Aa = { key: 1, class: "identity-error", role: "alert" };
const shared_ha = { key: 2, class: "identity-actions" };
const shared_Na = { key: 3, class: "identity-muted" };
const shared__a = { key: 4, class: "identity-muted" };
const shared_Da = { key: 0, class: "identity-error", role: "alert" };
const shared_Va = ["disabled"];
const shared_Ua = { key: 1 };
const shared_Oa = ["disabled"];
const shared_Pa = ["value"];
const shared_Ra = ["disabled"];
const shared_Ma = ["disabled"];
const shared_La = ["value"];
const shared_qa = { key: 0, class: "identity-muted" };
const shared_za = { class: "identity-actions" };
const shared_Ba = ["disabled"];
const shared_Fa = ["disabled"];
const shared_Ga = { key: 2 };
const shared_Ja = { key: 3 };
const shared_Ka = { class: "identity-form-actions" };
const shared_Wa = ["disabled"];
const shared_Xa = ["disabled"];
async function shared_yt(i, h, g, f) {
  const p = await i(h);
  if (!f || p.items.some((a) => a.id === f)) return { data: p, page: h };
  for (let a = 0; a < Math.ceil(p.total / g); a++) {
    if (a === h) continue;
    const n = await i(a);
    if (n.items.some((v) => v.id === f)) return { data: n, page: a };
    if (!n.items.length) break;
  }
  return { data: p, page: h };
}
function shared_rt(i) {
  const h = inject(routeLocationKey, void 0),
    g = () => (typeof h?.query.focus == "string" ? h.query.focus : void 0);
  return (
    watch(i, async (f) => {
      !f &&
        g() &&
        (await nextTick(),
        document.getElementById(`record-${g()}`)?.scrollIntoView({ block: "center", behavior: "smooth" }));
    }),
    g
  );
}
const shared_Za = ["aria-busy"];
const shared_Qa = { key: 0, class: "identity-error", role: "alert" };
const shared_en = { key: 1, role: "status" };
const shared_tn = { class: "execution-form-grid" };
const shared_ln = { class: "work-owner" };
const shared_an = ["value"];
const shared_nn = ["value"];
const shared_sn = ["min"];
const shared_on = { key: 0 };
const shared_un = ["value"];
const shared_rn = ["open"];
const shared_dn = { class: "execution-form-grid" };
const shared_vn = { key: 0 };
const shared_cn = ["value"];
const shared_pn = { key: 1 };
const shared_mn = ["value"];
const shared_yn = { key: 2 };
const shared_fn = ["value"];
const shared_kn = { key: 3 };
const shared_bn = ["value"];
const shared_gn = ["value"];
const shared_$n = { class: "execution-collaborators" };
const shared_jn = ["value"];
const shared_Cn = ["value"];
const shared_In = { key: 1 };
const shared_En = { key: 0 };
const shared_wn = { key: 2 };
const shared_xn = { class: "identity-actions" };
const shared_Sn = ["disabled"];
const shared_Tn = ["disabled"];
const shared_Nn = ["aria-busy"];
const shared__n = { key: 0, class: "identity-error", role: "alert" };
const shared_Dn = ["value"];
const shared_Vn = ["max", "readonly"];
const shared_Un = { key: 1, class: "project-check" };
const shared_On = { class: "identity-actions" };
const shared_Pn = ["disabled"];
const shared_Rn = ["disabled"];
const shared_Ln = { key: 0, role: "alert", class: "identity-error" };
const shared_qn = { key: 0, class: "project-empty-inline" };
const shared_zn = { key: 1, class: "execution-logs" };
const shared_Bn = ["disabled"];
const shared_Gn = ["aria-busy"];
const shared_Jn = { class: "project-module-heading" };
const shared_Kn = { class: "project-module-title" };
const shared_Wn = { class: "identity-actions" };
const shared_Xn = { class: "identity-table-scroll" };
const shared_Hn = { class: "identity-table" };
const shared_Yn = ["id"];
const shared_Zn = { key: 0 };
const shared_Qn = { key: 1 };
const shared_es = { key: 2 };
const shared_ts = { key: 3 };
const shared_ls = { key: 4 };
const shared_as = { key: 6 };
const shared_ns = { key: 7 };
const shared_ss = { key: 8 };
const shared_os = { key: 9 };
const shared_is = { key: 10 };
const shared_us = { class: "execution-text" };
const shared_rs = { key: 0 };
const shared_ds = ["data-state"];
const shared_vs = { key: 0, class: "execution-risk" };
const shared_cs = { key: 1, class: "execution-risk" };
const shared_ps = ["onClick"];
const shared_ms = ["disabled", "onClick"];
const shared_ys = ["onClick"];
const shared_fs = ["onClick"];
const shared_ks = ["onClick"];
const shared_bs = ["aria-busy"];
const shared_gs = { class: "project-module-heading" };
const shared_$s = { class: "project-module-title" };
const shared_js = { class: "identity-actions" };
const shared_Cs = ["disabled"];
const shared_Is = { key: 0, class: "indicator-records", "aria-label": "项目指标列表" };
const shared_Es = ["id"];
const shared_ws = { class: "indicator-description" };
const shared_xs = { class: "indicator-values" };
const shared_Ss = { key: 0 };
const shared_Ts = ["value", "max", "aria-label"];
const shared_As = { key: 1, class: "indicator-no-target" };
const shared_hs = ["onClick"];
const shared_Ns = { key: 1, class: "identity-table-scroll" };
const shared__s = { class: "identity-table" };
const shared_Ds = { key: 0 };
const shared_Vs = ["id"];
const shared_Us = { key: 0, class: "execution-risk" };
const shared_Os = { class: "execution-text" };
const shared_Ps = { key: 0 };
const shared_Rs = ["onClick"];
const shared_Ms = { key: 0, role: "alert", class: "identity-error" };
const shared_Ls = { class: "execution-form-grid" };
const shared_qs = ["required"];
const shared_zs = { class: "identity-actions" };
const shared_Bs = ["disabled"];
const shared_Fs = ["disabled"];
const shared_Ks = ["aria-busy"];
const shared_Ws = { key: 0, role: "status", class: "stage-empty" };
const shared_Xs = { key: 1, class: "stage-error", role: "alert" };
const shared_Hs = { key: 2, class: "stage-empty" };
const shared_Ys = { class: "project-stage-track" };
const shared_Zs = { class: "stage-mark", "aria-hidden": "true" };
const shared_Qs = ["datetime"];
const shared_eo = { key: 1 };
const shared_ao = { class: "execution-section" };
const shared_no = { class: "execution-metrics" };
const shared_so = { key: 0, class: "project-empty-inline" };
const shared_oo = { key: 1, class: "execution-risk-list" };
const shared_io = { class: "execution-risk" };
const shared_ro = { class: "project-overview-main" };
const shared_vo = { key: 0, class: "project-basic-panel project-start" };
const shared_co = { key: 1, class: "project-basic-panel project-start" };
const shared_po = { key: 3, class: "project-risk-panel" };
const shared_mo = { key: 4, class: "project-progress-panel" };
const shared_yo = { class: "project-overview-properties" };
const shared_fo = { class: "project-basic-panel", "aria-labelledby": "project-basic-title" };
const shared_ko = { class: "project-overview-heading" };
const shared_bo = { id: "project-basic-title" };
const shared_go = { class: "project-basic-body" };
const shared_$o = { class: "project-introduction" };
const shared_jo = { class: "project-definition-grid" };
const shared_Co = { class: "definition-full" };
const shared_Io = { key: 0 };
const shared_Eo = { key: 1 };
const shared_wo = { class: "definition-full" };
const shared_xo = { class: "project-module-tags" };
const shared_So = { key: 0 };
const shared_Mt = { MISSING: "未收集", UPLOADED: "已上传", PENDING: "待确认", COMPLETED: "已完成", EXEMPT: "已豁免" };
const shared_Le = {
  categories: () => apiRequest("/material-categories"),
  category: (i, h) =>
    apiRequest(`/material-categories${i ? `/${i}` : ""}`, { method: i ? "PUT" : "POST", body: JSON.stringify(h) }),
  list: (i, h, g = 25) => At(`/projects/${i}/materials`, h, g),
  save: (i, h, g) =>
    apiRequest(`/projects/${i}/materials${h ? `/${h}` : ""}`, { method: h ? "PUT" : "POST", body: JSON.stringify(g) }),
  exemption: (i, h, g, f) =>
    apiRequest(`/projects/${i}/materials/${h.id}/exemption?enabled=${g}`, {
      method: "POST",
      body: JSON.stringify({ revision: h.revision, reason: f }),
    }),
};
const shared_ho = { key: 0, role: "status" };
const shared_No = { key: 1, role: "alert", class: "identity-error" };
const shared__o = { class: "identity-actions" };
const shared_Do = ["disabled"];
const shared_Vo = ["disabled", "onClick"];
const shared_Uo = ["disabled"];
const shared_Po = { key: 0, role: "status" };
const shared_Ro = { key: 1, role: "alert", class: "identity-error" };
const shared_Mo = { key: 0, class: "identity-muted" };
const shared_Lo = { class: "identity-fields" };
const shared_qo = ["value"];
const shared_zo = ["disabled"];
const shared_Bo = ["disabled"];
const shared_Fo = ["disabled"];
const shared_Go = { key: 2 };
const shared_Jo = { key: 0 };
const shared_Ko = { class: "identity-actions" };
const shared_Wo = ["disabled", "onClick"];
const shared_Xo = ["disabled", "onClick"];
const shared_Ho = { key: 3 };
const shared_Yo = ["disabled"];
const shared_Zo = { key: 4 };
const shared_Qo = ["value"];
const shared_ei = ["required"];
const shared_ti = ["required"];
const shared_li = ["required"];
const shared_ai = ["disabled"];
const shared_ni = { key: 5 };
const shared_oi = { key: 0, role: "alert", class: "identity-error" };
const shared_ii = ["value"];
const shared_ui = ["disabled"];
const shared_di = ["aria-busy"];
const shared_vi = { class: "project-module-heading" };
const shared_ci = { class: "project-module-title" };
const shared_pi = ["disabled"];
const shared_mi = ["disabled"];
const shared_yi = { key: 0, role: "alert", class: "identity-error" };
const shared_fi = { key: 3, class: "identity-table-scroll" };
const shared_ki = { class: "identity-table" };
const shared_bi = ["id"];
const shared_gi = ["data-state"];
const shared_$i = { key: 0 };
const shared_ji = ["onClick"];
const shared_Ci = { key: 0, class: "identity-muted" };
const shared_Ii = ["onClick"];
const shared_Ei = ["onClick"];
const shared_wi = { key: 0, class: "identity-error", role: "alert" };
const shared_xi = { class: "identity-fields" };
const shared_Si = ["value"];
const shared_Ti = ["value"];
const shared_Ai = { key: 1, label: "活动" };
const shared_hi = ["value"];
const shared_Ni = { key: 2, label: "阶段与执行记录" };
const shared__i = ["value"];
const shared_Di = { key: 3, label: "企业服务" };
const shared_Vi = ["value"];
const shared_Ui = ["value"];
const shared_Oi = { class: "project-check" };
const shared_Pi = { class: "identity-actions" };
const shared_Ri = ["disabled"];
const shared_Mi = ["disabled"];
const shared_Li = ["disabled"];
const shared_qi = { key: 0, role: "alert", class: "identity-error" };
const shared_zi = ["disabled"];
const shared_Fi = { key: 0, class: "execution-lifecycle", "aria-label": "项目结项" };
const shared_Gi = { key: 0, role: "alert", class: "identity-error" };
const shared_Ji = { key: 1, class: "closure-review" };
const shared_Ki = { key: 0 };
const shared_Wi = ["onClick"];
const shared_Xi = { class: "identity-actions" };
const shared_Hi = ["disabled"];
const shared_Yi = ["disabled"];
const shared_Zi = ["disabled"];
const shared_Qi = { key: 0, role: "status" };
const shared_eu = { key: 1, role: "alert", class: "identity-error" };
const shared_tu = ["onClick"];
const shared_lu = { key: 0 };
const shared_au = { key: 1 };
const shared_nu = ["value"];
const shared_su = { class: "project-check" };
const shared_ou = ["disabled"];
const shared_uu = { key: 0, role: "alert", class: "identity-error" };
const shared_ru = { class: "identity-fields" };
const shared_du = ["value"];
const shared_vu = ["min"];
const shared_cu = { key: 1 };
const shared_pu = { class: "identity-form" };
const shared_mu = { class: "identity-fields" };
const shared_yu = ["max"];
const shared_fu = { key: 1 };
const shared_ku = { class: "identity-actions" };
const shared_bu = ["disabled"];
const shared_gu = ["disabled"];
const shared_ju = ["aria-busy"];
const shared_Cu = { class: "project-module-heading" };
const shared_Iu = { class: "project-module-title" };
const shared_Eu = { class: "identity-actions" };
const shared_wu = { key: 0, role: "alert", class: "identity-error" };
const shared_xu = { key: 3, class: "module-record-list" };
const shared_Su = ["onClick"];
const shared_Tu = { key: 0, role: "alert" };
const shared_Au = ["value"];
const shared_hu = ["disabled"];
const shared__u = ["aria-busy"];
const shared_Du = { class: "project-module-heading" };
const shared_Vu = { class: "project-module-title" };
const shared_Uu = { class: "identity-actions" };
const shared_Ou = { key: 0, role: "alert", class: "identity-error" };
const shared_Pu = { key: 3, class: "module-record-list agenda-record-list" };
const shared_Ru = { class: "agenda-row-title" };
const shared_Mu = { key: 0 };
const shared_Lu = { key: 1 };
const shared_qu = ["onClick"];
const shared_zu = ["onClick"];
const shared_Bu = ["onClick"];
const shared_Fu = { key: 4 };
const shared_Gu = { key: 0, role: "alert", class: "identity-error" };
const shared_Ju = { class: "identity-fields" };
const shared_Ku = ["value"];
const shared_Wu = { key: 2, class: "project-check" };
const shared_Xu = ["disabled"];
const shared_Hu = { key: 0, role: "alert" };
const shared_Yu = ["disabled"];
const shared_Zu = { key: 0, role: "alert" };
const shared_Qu = ["disabled"];
const shared_tr = ["aria-busy"];
const shared_lr = { class: "registration-code-meta" };
const shared_ar = { key: 0 };
const shared_nr = { key: 1, role: "alert", class: "identity-error" };
const shared_sr = { key: 2, role: "status" };
const shared_or = { key: 0, role: "status" };
const shared_ir = ["src"];
const shared_ur = { class: "registration-code-link" };
const shared_rr = ["value"];
const shared_dr = { key: 2, class: "registration-code-actions" };
const shared_vr = { key: 3, class: "registration-code-confirm" };
const shared_cr = { class: "registration-code-actions" };
const shared_yr = ["aria-busy"];
const shared_fr = { class: "project-module-heading" };
const shared_kr = { class: "project-module-title" };
const shared_br = { class: "identity-actions" };
const shared_gr = ["disabled"];
const shared_$r = { key: 0, class: "identity-error", role: "alert" };
const shared_jr = { key: 3, class: "identity-table-scroll" };
const shared_Cr = { class: "identity-table" };
const shared_Ir = { key: 0 };
const shared_Er = ["data-state"];
const shared_wr = { key: 0 };
const shared_xr = ["onClick"];
const shared_Sr = { key: 0, role: "alert" };
const shared_Tr = ["disabled"];
const shared_Ar = ["value"];
const shared_hr = ["disabled"];
const shared__r = ["aria-busy"];
const shared_Dr = { key: 0, class: "identity-error", role: "alert" };
const shared_Vr = { key: 1, role: "status" };
const shared_Ur = { key: 0, role: "status" };
const shared_Or = ["disabled"];
const shared_Pr = ["disabled"];
const shared_Rr = ["disabled"];
const shared_Mr = ["src"];
const shared_Lr = { class: "checkin-url" };
const shared_qr = ["value"];
const shared_zr = { key: 2, class: "checkin-actions" };
const shared_Br = { key: 3, class: "checkin-reset" };
const shared_Fr = { class: "checkin-actions" };
const shared_Kr = ["aria-busy"];
const shared_Wr = { key: 0, role: "status" };
const shared_Xr = { key: 1, class: "identity-error", role: "alert" };
const shared_Hr = ["value"];
const shared_Yr = { key: 0, class: "wechat-binding-reset" };
const shared_ed = { key: 0, role: "alert", class: "identity-error" };
const shared_td = ["disabled"];
const shared_ld = ["value"];
const shared_ad = { key: 1 };
const shared_nd = ["disabled"];
const shared_od = ["aria-busy"];
const shared_id = { class: "project-module-heading" };
const shared_ud = { key: 0, class: "project-module-title" };
const shared_rd = { class: "identity-actions" };
const shared_dd = ["disabled"];
const shared_vd = ["disabled"];
const shared_cd = ["disabled"];
const shared_pd = { class: "secondary-action", "aria-label": "名单与签到更多工具" };
const shared_md = { class: "roster-tool-menu" };
const shared_yd = ["disabled"];
const shared_fd = ["disabled"];
const shared_kd = ["disabled"];
const shared_bd = { key: 0 };
const shared_gd = ["disabled"];
const shared_$d = ["value"];
const shared_jd = { class: "module-search" };
const shared_Cd = ["value"];
const shared_Id = ["disabled"];
const shared_Ed = { key: 0, role: "alert", class: "identity-error" };
const shared_wd = { class: "module-node-toolbar" };
const shared_xd = ["disabled"];
const shared_Sd = ["value"];
const shared_Td = ["disabled"];
const shared_Ad = ["disabled"];
const shared_hd = { key: 0, class: "module-attendance-summary", "aria-label": "当前签到节点统计" };
const shared_Nd = { key: 5, class: "identity-table-scroll" };
const shared__d = { class: "identity-table" };
const shared_Dd = { key: 0 };
const shared_Vd = { key: 1 };
const shared_Ud = { key: 2 };
const shared_Od = { key: 0 };
const shared_Pd = ["value", "aria-label", "disabled"];
const shared_Rd = { key: 0 };
const shared_Md = ["onClick"];
const shared_Ld = ["data-state"];
const shared_qd = { key: 0 };
const shared_zd = { key: 1 };
const shared_Bd = ["data-state"];
const shared_Fd = { key: 0 };
const shared_Gd = { key: 2 };
const shared_Jd = ["onClick"];
const shared_Kd = ["onClick"];
const shared_Wd = ["onClick"];
const shared_Xd = { key: 1, class: "identity-muted" };
const shared_Hd = { class: "registration-answer-list" };
const shared_Yd = { key: 0, role: "alert", class: "identity-error" };
const shared_Zd = { key: 1 };
const shared_Qd = { key: 2, class: "project-check" };
const shared_ev = ["disabled"];
const shared_tv = { key: 0, role: "alert", class: "identity-error" };
const shared_lv = ["value"];
const shared_av = ["disabled"];
const shared_nv = { key: 0, role: "alert" };
const shared_sv = ["disabled"];
const shared_ov = { key: 0, role: "alert", class: "identity-error" };
const shared_iv = ["value"];
const shared_uv = { class: "project-check" };
const shared_rv = ["disabled"];
const shared_cv = { class: "project-section-heading" };
const shared_pv = ["disabled"];
const shared_mv = { key: 0 };
const shared_yv = { class: "identity-fields" };
const shared_fv = ["name", "onUpdate:modelValue"];
const shared_kv = ["name", "onUpdate:modelValue", "onChange"];
const shared_bv = ["name", "onUpdate:modelValue"];
const shared_gv = { key: 0 };
const shared_$v = ["name", "value", "onChange"];
const shared_jv = { class: "project-check" };
const shared_Cv = ["name", "onUpdate:modelValue"];
const shared_Iv = ["onClick"];
const shared_wv = { key: 0, role: "alert" };
const shared_xv = ["disabled"];
const shared_Tv = ["aria-busy"];
const shared_Av = { class: "project-module-heading" };
const shared_hv = { key: 0, class: "project-module-title" };
const shared_Nv = { class: "identity-actions" };
const shared__v = { key: 0, class: "identity-filters project-module-filters" };
const shared_Dv = ["disabled"];
const shared_Vv = ["value"];
const shared_Uv = { key: 1, role: "alert", class: "identity-error" };
const shared_Ov = ["data-state"];
const shared_Pv = ["onClick"];
const shared_Rv = ["onClick"];
const shared_Mv = ["disabled", "onClick"];
const shared_Lv = ["onClick"];
const shared_qv = ["onClick"];
const shared_zv = ["onClick"];
const shared_Bv = ["onClick"];
const shared_Fv = { key: 0, role: "alert" };
const shared_Gv = { key: 0, value: "LECTURER" };
const shared_Jv = { key: 1 };
const shared_Kv = ["value"];
const shared_Wv = { class: "project-check" };
const shared_Xv = ["disabled"];
const shared_Hv = { key: 0, role: "alert" };
const shared_Yv = { key: 1, class: "project-preset-row" };
const shared_Zv = { class: "identity-actions" };
const shared_Qv = ["disabled"];
const shared_ec = ["disabled"];
const shared_tc = ["value"];
const shared_lc = ["value"];
const shared_ac = { key: 2 };
const shared_nc = { key: 3 };
const shared_sc = { key: 0 };
const shared_oc = ["name", "onUpdate:modelValue", "required"];
const shared_ic = { key: 1 };
const shared_uc = ["name", "onUpdate:modelValue", "required"];
const shared_rc = { key: 2 };
const shared_dc = ["name", "onUpdate:modelValue", "required"];
const shared_vc = ["value"];
const shared_cc = ["name", "onUpdate:modelValue", "value"];
const shared_pc = { class: "project-check" };
const shared_mc = ["disabled"];
const shared_fc = ["aria-busy"];
const shared_kc = { key: 0, role: "alert", class: "identity-error" };
const shared_bc = { class: "activity-workspace-heading" };
const shared_gc = { class: "activity-heading-copy" };
const shared_$c = { class: "activity-eyebrow" };
const shared_jc = ["data-state"];
const shared_Cc = { key: 0 };
const shared_Ic = { class: "activity-main-actions" };
const shared_Ec = { class: "secondary-action", "aria-label": "活动更多操作" };
const shared_wc = { class: "activity-menu" };
const shared_xc = { class: "activity-section-nav", "aria-label": "当前活动分区" };
const shared_Sc = { class: "activity-workspace-content" };
const shared_Tc = { class: "activity-list-heading" };
const shared_Ac = { key: 0, class: "activity-scope-notice", role: "status" };
const shared_hc = { key: 1, class: "activity-scope-notice", role: "status" };
const shared_Nc = { key: 2, class: "activity-list-toolbar" };
const shared__c = { key: 5, class: "identity-table-scroll" };
const shared_Dc = { class: "identity-table activity-list" };
const shared_Vc = ["id"];
const shared_Uc = ["onClick"];
const shared_Oc = ["data-state"];
const shared_Pc = { class: "activity-row-actions" };
const shared_Rc = ["onClick"];
const shared_Mc = ["aria-label"];
const shared_Lc = { class: "activity-menu" };
const shared_qc = ["onClick"];
const shared_zc = ["onClick"];
const shared_Bc = ["onClick"];
const shared_Fc = ["onClick"];
const shared_Gc = { key: 0, class: "identity-error", role: "alert" };
const shared_Jc = ["value"];
const shared_Kc = ["disabled"];
const shared_Hc = ["aria-busy"];
const shared_Yc = { class: "project-module-heading" };
const shared_Zc = { class: "project-module-title" };
const shared_Qc = ["disabled"];
const shared_ep = ["disabled"];
const shared_tp = { key: 0, role: "alert", class: "identity-error" };
const shared_lp = ["id"];
const shared_ap = ["data-state"];
const shared_np = { class: "project-summary-fields" };
const shared_sp = { key: 0, class: "identity-actions" };
const shared_op = ["onClick"];
const shared_ip = ["onClick"];
const shared_up = { key: 0, role: "alert", class: "identity-error" };
const shared_rp = ["disabled"];
const shared_dp = ["disabled"];
const shared_vp = ["name", "onUpdate:modelValue"];
const shared_cp = ["value"];
const shared_pp = ["disabled"];
const shared_mp = { key: 0, role: "alert" };
const shared_yp = ["disabled"];
const shared_kp = ["aria-busy"];
const shared_bp = { class: "project-module-heading" };
const shared_gp = { class: "project-module-title" };
const shared_$p = { key: 0, role: "alert", class: "identity-error" };
const shared_jp = { key: 3, class: "resource-usage-records" };
const shared_Cp = ["datetime"];
const shared_Ip = { class: "usage-review" };
const shared_Ep = { class: "identity-actions" };
const shared_wp = ["onClick"];
const shared_xp = ["onClick"];
const shared_Sp = { class: "identity-actions" };
const shared_Tp = ["onClick"];
const shared_Ap = ["onClick"];
const shared_hp = { key: 0, role: "alert" };
const shared_Np = ["disabled"];
const shared_Dp = ["aria-busy"];
const shared_Vp = { class: "project-module-heading" };
const shared_Up = { class: "project-module-title" };
const shared_Op = { class: "identity-actions" };
const shared_Pp = { key: 0, role: "alert", class: "identity-error" };
const shared_Rp = { key: 3, class: "communication-history" };
const shared_Mp = ["datetime"];
const shared_Lp = { key: 0, class: "communication-note" };
const shared_qp = { key: 0, role: "alert" };
const shared_zp = ["disabled"];
const shared_Fp = { key: 0, role: "alert" };
const shared_Gp = ["value"];
const shared_Jp = ["disabled"];
const shared_Wp = { class: "project-detail-summary" };
const shared_Xp = { class: "detail-summary-top" };
const shared_Hp = { class: "detail-title-row" };
const shared_Yp = { class: "detail-code" };
const shared_Zp = { class: "identity-actions project-summary-actions" };
const shared_Qp = { class: "secondary-action project-overflow", "aria-label": "项目更多操作" };
const shared_em = { class: "project-action-menu" };
const shared_tm = ["disabled"];
const shared_lm = ["disabled"];
const shared_am = ["disabled"];
const shared_nm = ["disabled"];
const shared_sm = { class: "detail-meta" };
const shared_om = { class: "project-feature-nav", "aria-label": "项目分区" };
const shared_im = { class: "project-feature-more-wrap" };
const shared_um = ["aria-expanded"];
const shared_rm = { key: 0 };
const shared_dm = { class: "project-detail-content" };

export {
  shared_kt,
  shared_Rt,
  shared_il,
  shared_ul,
  shared_rl,
  shared_dl,
  shared_cl,
  shared_pl,
  shared_ml,
  shared_yl,
  shared_fl,
  shared_kl,
  shared_bl,
  shared_gl,
  shared_$l,
  shared_jl,
  shared_Cl,
  shared_Il,
  shared_El,
  shared_wl,
  shared_xl,
  shared_Sl,
  shared_Tl,
  shared_Al,
  shared_hl,
  shared_Nl,
  shared__l,
  shared_Ul,
  shared_Ol,
  shared_Pl,
  shared_Rl,
  shared_Ml,
  shared_Ll,
  shared_ql,
  shared_zl,
  shared_Bl,
  shared_Fl,
  shared_Gl,
  shared_Jl,
  shared_Kl,
  shared_Wl,
  shared_Xl,
  shared_Hl,
  shared_Yl,
  shared_Zl,
  shared_Ql,
  shared_ea,
  shared_ta,
  shared_la,
  shared_aa,
  shared_na,
  shared_ia,
  shared_ua,
  shared_ra,
  shared_da,
  shared_va,
  shared_ca,
  shared_pa,
  shared_ma,
  shared_ya,
  shared_fa,
  shared_ka,
  shared_ga,
  shared_$a,
  shared_ja,
  shared_Ca,
  shared_Ia,
  shared_Ea,
  shared_wa,
  shared_Sa,
  shared_Ta,
  shared_Aa,
  shared_ha,
  shared_Na,
  shared__a,
  shared_Da,
  shared_Va,
  shared_Ua,
  shared_Oa,
  shared_Pa,
  shared_Ra,
  shared_Ma,
  shared_La,
  shared_qa,
  shared_za,
  shared_Ba,
  shared_Fa,
  shared_Ga,
  shared_Ja,
  shared_Ka,
  shared_Wa,
  shared_Xa,
  shared_yt,
  shared_rt,
  shared_Za,
  shared_Qa,
  shared_en,
  shared_tn,
  shared_ln,
  shared_an,
  shared_nn,
  shared_sn,
  shared_on,
  shared_un,
  shared_rn,
  shared_dn,
  shared_vn,
  shared_cn,
  shared_pn,
  shared_mn,
  shared_yn,
  shared_fn,
  shared_kn,
  shared_bn,
  shared_gn,
  shared_$n,
  shared_jn,
  shared_Cn,
  shared_In,
  shared_En,
  shared_wn,
  shared_xn,
  shared_Sn,
  shared_Tn,
  shared_Nn,
  shared__n,
  shared_Dn,
  shared_Vn,
  shared_Un,
  shared_On,
  shared_Pn,
  shared_Rn,
  shared_Ln,
  shared_qn,
  shared_zn,
  shared_Bn,
  shared_Gn,
  shared_Jn,
  shared_Kn,
  shared_Wn,
  shared_Xn,
  shared_Hn,
  shared_Yn,
  shared_Zn,
  shared_Qn,
  shared_es,
  shared_ts,
  shared_ls,
  shared_as,
  shared_ns,
  shared_ss,
  shared_os,
  shared_is,
  shared_us,
  shared_rs,
  shared_ds,
  shared_vs,
  shared_cs,
  shared_ps,
  shared_ms,
  shared_ys,
  shared_fs,
  shared_ks,
  shared_bs,
  shared_gs,
  shared_$s,
  shared_js,
  shared_Cs,
  shared_Is,
  shared_Es,
  shared_ws,
  shared_xs,
  shared_Ss,
  shared_Ts,
  shared_As,
  shared_hs,
  shared_Ns,
  shared__s,
  shared_Ds,
  shared_Vs,
  shared_Us,
  shared_Os,
  shared_Ps,
  shared_Rs,
  shared_Ms,
  shared_Ls,
  shared_qs,
  shared_zs,
  shared_Bs,
  shared_Fs,
  shared_Ks,
  shared_Ws,
  shared_Xs,
  shared_Hs,
  shared_Ys,
  shared_Zs,
  shared_Qs,
  shared_eo,
  shared_ao,
  shared_no,
  shared_so,
  shared_oo,
  shared_io,
  shared_ro,
  shared_vo,
  shared_co,
  shared_po,
  shared_mo,
  shared_yo,
  shared_fo,
  shared_ko,
  shared_bo,
  shared_go,
  shared_$o,
  shared_jo,
  shared_Co,
  shared_Io,
  shared_Eo,
  shared_wo,
  shared_xo,
  shared_So,
  shared_Mt,
  shared_Le,
  shared_ho,
  shared_No,
  shared__o,
  shared_Do,
  shared_Vo,
  shared_Uo,
  shared_Po,
  shared_Ro,
  shared_Mo,
  shared_Lo,
  shared_qo,
  shared_zo,
  shared_Bo,
  shared_Fo,
  shared_Go,
  shared_Jo,
  shared_Ko,
  shared_Wo,
  shared_Xo,
  shared_Ho,
  shared_Yo,
  shared_Zo,
  shared_Qo,
  shared_ei,
  shared_ti,
  shared_li,
  shared_ai,
  shared_ni,
  shared_oi,
  shared_ii,
  shared_ui,
  shared_di,
  shared_vi,
  shared_ci,
  shared_pi,
  shared_mi,
  shared_yi,
  shared_fi,
  shared_ki,
  shared_bi,
  shared_gi,
  shared_$i,
  shared_ji,
  shared_Ci,
  shared_Ii,
  shared_Ei,
  shared_wi,
  shared_xi,
  shared_Si,
  shared_Ti,
  shared_Ai,
  shared_hi,
  shared_Ni,
  shared__i,
  shared_Di,
  shared_Vi,
  shared_Ui,
  shared_Oi,
  shared_Pi,
  shared_Ri,
  shared_Mi,
  shared_Li,
  shared_qi,
  shared_zi,
  shared_Fi,
  shared_Gi,
  shared_Ji,
  shared_Ki,
  shared_Wi,
  shared_Xi,
  shared_Hi,
  shared_Yi,
  shared_Zi,
  shared_Qi,
  shared_eu,
  shared_tu,
  shared_lu,
  shared_au,
  shared_nu,
  shared_su,
  shared_ou,
  shared_uu,
  shared_ru,
  shared_du,
  shared_vu,
  shared_cu,
  shared_pu,
  shared_mu,
  shared_yu,
  shared_fu,
  shared_ku,
  shared_bu,
  shared_gu,
  shared_ju,
  shared_Cu,
  shared_Iu,
  shared_Eu,
  shared_wu,
  shared_xu,
  shared_Su,
  shared_Tu,
  shared_Au,
  shared_hu,
  shared__u,
  shared_Du,
  shared_Vu,
  shared_Uu,
  shared_Ou,
  shared_Pu,
  shared_Ru,
  shared_Mu,
  shared_Lu,
  shared_qu,
  shared_zu,
  shared_Bu,
  shared_Fu,
  shared_Gu,
  shared_Ju,
  shared_Ku,
  shared_Wu,
  shared_Xu,
  shared_Hu,
  shared_Yu,
  shared_Zu,
  shared_Qu,
  shared_tr,
  shared_lr,
  shared_ar,
  shared_nr,
  shared_sr,
  shared_or,
  shared_ir,
  shared_ur,
  shared_rr,
  shared_dr,
  shared_vr,
  shared_cr,
  shared_yr,
  shared_fr,
  shared_kr,
  shared_br,
  shared_gr,
  shared_$r,
  shared_jr,
  shared_Cr,
  shared_Ir,
  shared_Er,
  shared_wr,
  shared_xr,
  shared_Sr,
  shared_Tr,
  shared_Ar,
  shared_hr,
  shared__r,
  shared_Dr,
  shared_Vr,
  shared_Ur,
  shared_Or,
  shared_Pr,
  shared_Rr,
  shared_Mr,
  shared_Lr,
  shared_qr,
  shared_zr,
  shared_Br,
  shared_Fr,
  shared_Kr,
  shared_Wr,
  shared_Xr,
  shared_Hr,
  shared_Yr,
  shared_ed,
  shared_td,
  shared_ld,
  shared_ad,
  shared_nd,
  shared_od,
  shared_id,
  shared_ud,
  shared_rd,
  shared_dd,
  shared_vd,
  shared_cd,
  shared_pd,
  shared_md,
  shared_yd,
  shared_fd,
  shared_kd,
  shared_bd,
  shared_gd,
  shared_$d,
  shared_jd,
  shared_Cd,
  shared_Id,
  shared_Ed,
  shared_wd,
  shared_xd,
  shared_Sd,
  shared_Td,
  shared_Ad,
  shared_hd,
  shared_Nd,
  shared__d,
  shared_Dd,
  shared_Vd,
  shared_Ud,
  shared_Od,
  shared_Pd,
  shared_Rd,
  shared_Md,
  shared_Ld,
  shared_qd,
  shared_zd,
  shared_Bd,
  shared_Fd,
  shared_Gd,
  shared_Jd,
  shared_Kd,
  shared_Wd,
  shared_Xd,
  shared_Hd,
  shared_Yd,
  shared_Zd,
  shared_Qd,
  shared_ev,
  shared_tv,
  shared_lv,
  shared_av,
  shared_nv,
  shared_sv,
  shared_ov,
  shared_iv,
  shared_uv,
  shared_rv,
  shared_cv,
  shared_pv,
  shared_mv,
  shared_yv,
  shared_fv,
  shared_kv,
  shared_bv,
  shared_gv,
  shared_$v,
  shared_jv,
  shared_Cv,
  shared_Iv,
  shared_wv,
  shared_xv,
  shared_Tv,
  shared_Av,
  shared_hv,
  shared_Nv,
  shared__v,
  shared_Dv,
  shared_Vv,
  shared_Uv,
  shared_Ov,
  shared_Pv,
  shared_Rv,
  shared_Mv,
  shared_Lv,
  shared_qv,
  shared_zv,
  shared_Bv,
  shared_Fv,
  shared_Gv,
  shared_Jv,
  shared_Kv,
  shared_Wv,
  shared_Xv,
  shared_Hv,
  shared_Yv,
  shared_Zv,
  shared_Qv,
  shared_ec,
  shared_tc,
  shared_lc,
  shared_ac,
  shared_nc,
  shared_sc,
  shared_oc,
  shared_ic,
  shared_uc,
  shared_rc,
  shared_dc,
  shared_vc,
  shared_cc,
  shared_pc,
  shared_mc,
  shared_fc,
  shared_kc,
  shared_bc,
  shared_gc,
  shared_$c,
  shared_jc,
  shared_Cc,
  shared_Ic,
  shared_Ec,
  shared_wc,
  shared_xc,
  shared_Sc,
  shared_Tc,
  shared_Ac,
  shared_hc,
  shared_Nc,
  shared__c,
  shared_Dc,
  shared_Vc,
  shared_Uc,
  shared_Oc,
  shared_Pc,
  shared_Rc,
  shared_Mc,
  shared_Lc,
  shared_qc,
  shared_zc,
  shared_Bc,
  shared_Fc,
  shared_Gc,
  shared_Jc,
  shared_Kc,
  shared_Hc,
  shared_Yc,
  shared_Zc,
  shared_Qc,
  shared_ep,
  shared_tp,
  shared_lp,
  shared_ap,
  shared_np,
  shared_sp,
  shared_op,
  shared_ip,
  shared_up,
  shared_rp,
  shared_dp,
  shared_vp,
  shared_cp,
  shared_pp,
  shared_mp,
  shared_yp,
  shared_kp,
  shared_bp,
  shared_gp,
  shared_$p,
  shared_jp,
  shared_Cp,
  shared_Ip,
  shared_Ep,
  shared_wp,
  shared_xp,
  shared_Sp,
  shared_Tp,
  shared_Ap,
  shared_hp,
  shared_Np,
  shared_Dp,
  shared_Vp,
  shared_Up,
  shared_Op,
  shared_Pp,
  shared_Rp,
  shared_Mp,
  shared_Lp,
  shared_qp,
  shared_zp,
  shared_Fp,
  shared_Gp,
  shared_Jp,
  shared_Wp,
  shared_Xp,
  shared_Hp,
  shared_Yp,
  shared_Zp,
  shared_Qp,
  shared_em,
  shared_tm,
  shared_lm,
  shared_am,
  shared_nm,
  shared_sm,
  shared_om,
  shared_im,
  shared_um,
  shared_rm,
  shared_dm,
};
export { default as default } from "../views/ProjectDetailView.vue";
