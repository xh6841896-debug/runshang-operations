<script>
/** EmployeeActionDialog 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/IdentityView.css";
import {
  defineComponent,
  createBlock,
  withCtx,
  ref,
  resolveComponent,
  openBlock,
  withDirectives,
  unref,
  createElementBlock,
  toDisplayString,
  createCommentVNode,
  createElementVNode,
  createTextVNode,
  vModelText,
  createVNode,
  vModelCheckbox,
  withModifiers,
  useFormFeedback,
  resolveDirective,
} from "../../modules/runtime.js";
import { i as Q } from "../../modules/identity-api.js";
import { P as Ie } from "../../modules/password-strength.js";
import {
  shared_ot,
  shared_it,
  shared_rt,
  shared_dt,
  shared_ut,
  shared_vt,
  shared_mt,
  shared_pt,
} from "../../modules/identity-view.js";
const EmployeeActionDialog = defineComponent({
  __name: "EmployeeActionDialog",
  props: { employee: {}, action: {} },
  emits: ["close", "saved"],
  setup(w, { emit: W }) {
    const S = useFormFeedback(),
      b = w,
      C = W,
      u = ref(""),
      E = ref(""),
      T = ref(""),
      $ = ref(!1),
      I = ref(!1),
      n = { password: "重置密码", "sessions/revoke": "撤销会话", "mfa/reset": "重置验证器" };
    async function O() {
      (($.value = !0), (T.value = ""));
      try {
        (await Q.action(b.employee.id, b.action, {
          revision: b.employee.revision,
          reason: u.value,
          ...(b.action === "password" ? { password: E.value } : {}),
        }),
          (E.value = ""),
          C("saved"));
      } catch (_) {
        T.value = S.message(_, "操作未完成，请检查连接后重试。");
      } finally {
        $.value = !1;
      }
    }
    return (_, A) => {
      const f = resolveComponent("el-dialog"),
        d = resolveDirective("field-errors");
      return (
        openBlock(),
        createBlock(
          f,
          {
            "model-value": !0,
            title: n[w.action],
            width: "min(500px, calc(100vw - 32px))",
            "close-on-click-modal": !1,
            "show-close": !$.value,
            "close-on-press-escape": !$.value,
            onClose: A[3] || (A[3] = (l) => C("close")),
          },
          {
            default: withCtx(() => [
              withDirectives(
                (openBlock(),
                createElementBlock(
                  "form",
                  { class: "identity-form", "aria-busy": $.value, onSubmit: withModifiers(O, ["prevent"]) },
                  [
                    createElementVNode("p", null, [
                      A[4] || (A[4] = createTextVNode("操作员工：", -1)),
                      createElementVNode(
                        "strong",
                        null,
                        toDisplayString(w.employee.displayName) + "（" + toDisplayString(w.employee.username) + "）",
                        1,
                      ),
                    ]),
                    createElementVNode(
                      "p",
                      shared_it,
                      "该员工的现有会话将失效。" +
                        toDisplayString(
                          w.action === "password"
                            ? "新密码为临时密码，下次登录必须修改。"
                            : w.action === "mfa/reset"
                              ? "请先通过公司内部渠道核验本人身份。原验证器和恢复码将失效，下次登录需重新绑定。"
                              : "员工需要重新验证身份后才能继续操作。",
                        ),
                      1,
                    ),
                    T.value
                      ? (openBlock(), createElementBlock("p", shared_rt, toDisplayString(T.value), 1))
                      : createCommentVNode("", !0),
                    w.action === "password"
                      ? (openBlock(),
                        createElementBlock("label", shared_dt, [
                          A[5] || (A[5] = createTextVNode("新临时密码", -1)),
                          withDirectives(
                            createElementVNode(
                              "input",
                              {
                                name: "password",
                                "onUpdate:modelValue": A[0] || (A[0] = (l) => (E.value = l)),
                                type: "password",
                                minlength: "8",
                                maxlength: "72",
                                required: "",
                                autocomplete: "new-password",
                              },
                              null,
                              512,
                            ),
                            [[vModelText, E.value]],
                          ),
                          createVNode(Ie, { password: E.value }, null, 8, ["password"]),
                        ]))
                      : createCommentVNode("", !0),
                    createElementVNode("label", shared_ut, [
                      withDirectives(
                        createElementVNode(
                          "input",
                          {
                            name: "confirmed",
                            "onUpdate:modelValue": A[1] || (A[1] = (l) => (I.value = l)),
                            type: "checkbox",
                            required: "",
                          },
                          null,
                          512,
                        ),
                        [[vModelCheckbox, I.value]],
                      ),
                      A[6] || (A[6] = createTextVNode("我已核对员工身份及本次操作的影响", -1)),
                    ]),
                    createElementVNode("div", shared_vt, [
                      createElementVNode(
                        "button",
                        {
                          class: "secondary-action",
                          type: "button",
                          disabled: $.value,
                          onClick: A[2] || (A[2] = (l) => C("close")),
                        },
                        "取消",
                        8,
                        shared_mt,
                      ),
                      createElementVNode(
                        "button",
                        { class: "primary-action", disabled: $.value || !I.value },
                        toDisplayString($.value ? "处理中…" : `确认${n[w.action]}`),
                        9,
                        shared_pt,
                      ),
                    ]),
                  ],
                  40,
                  shared_ot,
                )),
                [[d, unref(S)]],
              ),
            ]),
            _: 1,
          },
          8,
          ["title", "show-close", "close-on-press-escape"],
        )
      );
    };
  },
});

export default EmployeeActionDialog;
</script>
