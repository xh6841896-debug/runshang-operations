// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。
import "../styles/online/RaceDisplayView.css";

const shared_fe = ["data-screen", "aria-label"];
const shared_ye = { key: 0 };
const shared_ke = { class: "race-display-toolbar" };
const shared_ge = { key: 0, class: "race-display-checks", "aria-label": "播放端检查" };
const shared_Re = { class: "identity-actions" };
const shared_he = { key: 0, role: "status" };
const shared_Se = { class: "race-display-stage" };
const shared_Te = { key: 1, class: "race-display-status", role: "status" };

export { shared_fe, shared_ye, shared_ke, shared_ge, shared_Re, shared_he, shared_Se, shared_Te };
export { default as default } from "../views/RaceDisplayView.vue";
