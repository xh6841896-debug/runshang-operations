// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。
import "../styles/online/execution.css";

const shared_ue = { class: "project-section-heading" };
const shared_de = ["disabled"];
const shared_ce = { key: 0, class: "identity-error", role: "alert" };
const shared_pe = { key: 1, class: "report-loading", role: "status" };
const shared_ve = { key: 0, class: "workspace-insights", "aria-label": "项目运营指标" };
const shared_ke = { key: 1, class: "report-hero", "aria-label": "项目运营指标" };
const shared_ye = { class: "metric-label" };
const shared_fe = { key: 2, class: "detail-stat-grid" };
const shared__e = { class: "content-panel execution-section" };
const shared_me = { class: "todo-panel-heading" };
const shared_Ie = { key: 0, class: "todo-total" };
const shared_je = ["disabled"];
const shared_he = { class: "todo-tabs", "aria-label": "待办分类" };
const shared_ge = ["aria-pressed", "onClick"];
const shared_Ce = { class: "todo-filters" };
const shared_Te = ["disabled"];
const shared_we = { key: 1, class: "identity-error", role: "alert" };
const shared_Oe = { key: 2, class: "identity-muted" };
const shared_Se = { key: 0 };
const shared_Ne = ["value"];
const shared_Ae = ["value"];
const shared_Ee = ["disabled"];
const shared_Pe = { class: "todo-content" };
const shared_Re = { key: 0, class: "project-empty-inline" };
const shared_ze = { key: 1, class: "work-inbox" };
const shared_Ve = { class: "work-item-kind" };
const shared_xe = { class: "work-item-copy" };
const shared_De = { key: 0 };
const shared_Le = { class: "work-item-meta" };
const shared_$e = { class: "work-item-more" };
const shared_qe = ["aria-label"];
const shared_Ue = ["disabled", "onClick"];
const shared_Me = { key: 2, class: "todo-list" };
const shared_Be = { class: "task-kind", "aria-hidden": "true" };
const shared_We = { class: "task-copy" };
const shared_Ye = { key: 0, class: "task-risk" };
const shared_Ge = { class: "task-meta" };
const shared_He = ["disabled", "onClick"];

export {
  shared_ue,
  shared_de,
  shared_ce,
  shared_pe,
  shared_ve,
  shared_ke,
  shared_ye,
  shared_fe,
  shared__e,
  shared_me,
  shared_Ie,
  shared_je,
  shared_he,
  shared_ge,
  shared_Ce,
  shared_Te,
  shared_we,
  shared_Oe,
  shared_Se,
  shared_Ne,
  shared_Ae,
  shared_Ee,
  shared_Pe,
  shared_Re,
  shared_ze,
  shared_Ve,
  shared_xe,
  shared_De,
  shared_Le,
  shared_$e,
  shared_qe,
  shared_Ue,
  shared_Me,
  shared_Be,
  shared_We,
  shared_Ye,
  shared_Ge,
  shared_He,
};
export { default as P } from "../components/projects/ProjectReportPanel.vue";
export { default as W } from "../components/projects/WorkspaceTodosPanel.vue";
