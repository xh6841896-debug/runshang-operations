// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。
import "../styles/online/PasswordStrength.css";

function shared_f(s) {
  const t = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^\p{L}\p{N}\s]/u].filter((e) => e.test(s)).length;
  return s.length < 8 ? "weak" : t === 4 ? "strong" : t === 3 ? "medium" : "weak";
}
const shared_w = { class: "strength-bars", "aria-hidden": "true" };

export { shared_f, shared_w };
export { default as P } from "../components/PasswordStrength.vue";
export { shared_f as p };
