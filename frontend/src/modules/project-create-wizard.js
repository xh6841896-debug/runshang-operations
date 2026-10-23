// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。
import "../styles/online/ProjectCreateWizard.css";

const shared_we = { class: "project-collection", "aria-label": "项目列表" };
const shared_$e = { class: "collection-project-icon" };
const shared_Te = { class: "collection-project-copy" };
const shared_je = { class: "collection-project-state" };
const shared_De = { class: "collection-project-owner" };
const shared_xe = ["aria-busy"];
const shared_Pe = ["disabled"];
const shared_Ee = { key: 0, class: "type-actions" };
const shared_Be = { class: "project-choices" };
const shared_Se = ["aria-pressed", "onClick"];
const shared_Ae = { key: 1, class: "identity-muted" };
const shared_Ne = { key: 2, role: "status" };
const shared_Ve = { key: 3, role: "status" };
const shared_ze = { key: 4, role: "alert", class: "identity-error" };
const shared_Fe = { class: "project-wizard-actions" };
const shared_Le = ["disabled"];
const shared_Me = ["disabled"];
const shared_Re = { key: 0, class: "identity-actions" };

export {
  shared_we,
  shared_$e,
  shared_Te,
  shared_je,
  shared_De,
  shared_xe,
  shared_Pe,
  shared_Ee,
  shared_Be,
  shared_Se,
  shared_Ae,
  shared_Ne,
  shared_Ve,
  shared_ze,
  shared_Fe,
  shared_Le,
  shared_Me,
  shared_Re,
};
export { default as P } from "../components/projects/ProjectCollection.vue";
export { default as a } from "../components/projects/ProjectCreateWizard.vue";
