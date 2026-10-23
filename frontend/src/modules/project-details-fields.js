// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。
import "../styles/online/ProjectDetailsFields.css";

function shared_Q(l) {
  const a = (l.snapshot.typeName + " " + l.snapshot.typeCode).toLowerCase();
  return /培训|研修|课程|training|education/.test(a)
    ? "graduation"
    : /活动|对接|event|match/.test(a)
      ? "calendar"
      : /服务|咨询|service|trade/.test(a)
        ? "building"
        : "layers";
}
function shared_W(l) {
  return l ? l.slice(0, 16).replace("T", " ") : "待定";
}
const shared_w = { key: 0, class: "project-progress-empty" };
const shared_B = { key: 1, class: "project-progress" };
const shared_L = ["aria-label", "aria-valuenow"];
const shared_$ = { class: "identity-fields" };
const shared_q = ["disabled"];
const shared_O = ["value"];
const shared_A = { key: 0 };
const shared_R = ["min"];
const shared_z = { class: "full-width" };

export { shared_Q, shared_W, shared_w, shared_B, shared_L, shared_$, shared_q, shared_O, shared_A, shared_R, shared_z };
export { default as P } from "../components/projects/ProjectStatusBadge.vue";
export { default as _ } from "../components/projects/ProjectDetailsFields.vue";
export { default as a } from "../components/projects/ProjectProgress.vue";
export { shared_W as b };
export { shared_Q as p };
