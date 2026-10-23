<script>
/** PasswordStrength 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../styles/online/PasswordStrength.css";
import {
  defineComponent,
  createElementBlock,
  normalizeClass,
  createElementVNode,
  Fragment,
  renderList,
  toDisplayString,
  createCommentVNode,
  computed,
  openBlock,
} from "../modules/runtime.js";
import { _ } from "../modules/component-options.js";
import { shared_f, shared_w } from "../modules/password-strength.js";
const PasswordStrengthDefinition = defineComponent({
  __name: "PasswordStrength",
  props: { password: {} },
  setup(s) {
    const t = s,
      e = computed(() => shared_f(t.password)),
      c = { weak: "弱", medium: "中", strong: "强" },
      i = { weak: 1, medium: 2, strong: 3 };
    return (v, b) =>
      s.password
        ? (openBlock(),
          createElementBlock(
            "div",
            { key: 0, class: normalizeClass(["password-strength", e.value]), role: "status", "aria-live": "polite" },
            [
              createElementVNode("span", shared_w, [
                (openBlock(),
                createElementBlock(
                  Fragment,
                  null,
                  renderList(3, (r) =>
                    createElementVNode("i", { key: r, class: normalizeClass({ filled: r <= i[e.value] }) }, null, 2),
                  ),
                  64,
                )),
              ]),
              createElementVNode("span", null, "强度：" + toDisplayString(c[e.value]), 1),
            ],
            2,
          ))
        : createCommentVNode("", !0);
  },
});
const PasswordStrength = _(PasswordStrengthDefinition, [["__scopeId", "data-v-3106b365"]]);

export default PasswordStrength;
</script>
