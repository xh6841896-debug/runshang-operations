// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。
import "../styles/online/PublicParticipantView.css";

const shared_M = { key: 0, class: "participant-state", role: "status" };
const shared_q = { class: "participant-progress", "aria-label": "参与流程" };
const shared_H = ["aria-current"];
const shared_J = ["aria-current"];
const shared_Q = { id: "participant-event", class: "participant-event" };
const shared_X = { key: 0 };
const shared_Z = { key: 0, class: "participant-state", role: "status" };
const shared_$ = { key: 1, class: "participant-state" };
const shared_ee = { key: 1, class: "participant-state", role: "status" };
const shared_ae = { key: 2, class: "participant-details" };
const shared_te = ["disabled"];
const shared_ie = { key: 0 };
const shared_ne = { key: 1, class: "participant-details" };
const shared_se = ["disabled"];
const shared_le = { key: 2, class: "participant-state", role: "status" };
const shared_re = { key: 2, class: "participant-unavailable" };

export {
  shared_M,
  shared_q,
  shared_H,
  shared_J,
  shared_Q,
  shared_X,
  shared_Z,
  shared_$,
  shared_ee,
  shared_ae,
  shared_te,
  shared_ie,
  shared_ne,
  shared_se,
  shared_le,
  shared_re,
};
export { default as default } from "../views/PublicParticipantView.vue";
