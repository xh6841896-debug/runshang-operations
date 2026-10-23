// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。
import "../styles/online/PublicWechatErrorView.css";

const shared_m = { class: "wechat-error", role: "alert" };
const shared_f = { key: 1, class: "wechat-error-help" };

export { shared_m, shared_f };
export { default as default } from "../views/PublicWechatErrorView.vue";
