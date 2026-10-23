<script>
/** EmployeeBatchDialog 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/IdentityView.css";
import {
  defineComponent,
  createBlock,
  withCtx,
  ref,
  computed,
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
  Fragment,
  renderList,
  vModelSelect,
  vModelCheckbox,
  withModifiers,
  useFormFeedback,
  resolveDirective,
} from "../../modules/runtime.js";
import { i as Q } from "../../modules/identity-api.js";
import { p as Pe } from "../../modules/password-strength.js";
import { _ as re } from "../../modules/component-options.js";
import {
  shared_yt,
  shared_ft,
  shared_kt,
  shared_bt,
  shared_gt,
  shared_It,
  shared_$t,
  shared_wt,
  shared_Ct,
  shared__t,
  shared_Et,
  shared_ht,
  shared_At,
  shared_xt,
} from "../../modules/identity-view.js";
const EmployeeBatchDialogDefinition = defineComponent({
  __name: "EmployeeBatchDialog",
  props: { data: {} },
  emits: ["close", "saved"],
  setup(w, { emit: W }) {
    const S = useFormFeedback(),
      b = W,
      C = ref(""),
      u = ref(""),
      E = ref(""),
      T = ref(""),
      $ = ref(""),
      I = ref(!1),
      n = ref(!1),
      O = computed(() => {
        const f = { weak: 0, medium: 0, strong: 0 };
        for (const d of _.value) d[2] && f[Pe(d[2])]++;
        return f;
      }),
      _ = computed(() =>
        C.value
          .split(/\r?\n/)
          .filter((f) => f.trim().length > 0)
          .map((f) => f.split("	")),
      );
    async function A() {
      if ((($.value = ""), !_.value.length || _.value.length > 100 || _.value.some((d) => d.length !== 3))) {
        ((S.focus = !0),
          (S.errors.value = { rows: "每行需包含账号、姓名、临时密码三列，以制表符分隔；每批 1–100 人。" }));
        return;
      }
      const f = _.value.findIndex((d) => !d[2] || d[2].length < 8);
      if (f >= 0) {
        ((S.focus = !0), (S.errors.value = { rows: `第 ${f + 1} 行的临时密码至少需要 8 个字符。` }));
        return;
      }
      I.value = !0;
      try {
        (await Q.batch(
          _.value.map(([d, l, k]) => ({
            username: d?.trim(),
            displayName: l?.trim(),
            initialPassword: k,
            departmentId: u.value,
            roleIds: [E.value],
            status: "ACTIVE",
            revision: 0,
            reason: T.value,
          })),
        ),
          (C.value = ""),
          b("saved"));
      } catch (d) {
        $.value = S.message(d, "创建未完成，请检查连接后重试。");
      } finally {
        I.value = !1;
      }
    }
    return (f, d) => {
      const l = resolveComponent("el-dialog"),
        k = resolveDirective("field-errors");
      return (
        openBlock(),
        createBlock(
          l,
          {
            "model-value": !0,
            title: "批量创建内部员工",
            width: "min(640px, calc(100vw - 32px))",
            "close-on-click-modal": !1,
            "show-close": !I.value,
            "close-on-press-escape": !I.value,
            onClose: d[5] || (d[5] = (v) => b("close")),
          },
          {
            default: withCtx(() => [
              withDirectives(
                (openBlock(),
                createElementBlock(
                  "form",
                  { class: "identity-form", "aria-busy": I.value, onSubmit: withModifiers(A, ["prevent"]) },
                  [
                    d[12] ||
                      (d[12] = createElementVNode(
                        "p",
                        null,
                        "从表格粘贴三列：内部账号、姓名、临时密码。不含表头，每批最多 100 人；每人使用不同的临时密码，首次登录须修改。",
                        -1,
                      )),
                    $.value
                      ? (openBlock(), createElementBlock("p", shared_ft, toDisplayString($.value), 1))
                      : createCommentVNode("", !0),
                    createElementVNode("div", shared_kt, [
                      createElementVNode("label", null, [
                        d[7] || (d[7] = createTextVNode("统一所属部门", -1)),
                        withDirectives(
                          createElementVNode(
                            "select",
                            {
                              name: "departmentId",
                              "onUpdate:modelValue": d[0] || (d[0] = (v) => (u.value = v)),
                              required: "",
                            },
                            [
                              d[6] ||
                                (d[6] = createElementVNode("option", { value: "", disabled: "" }, "请选择部门", -1)),
                              (openBlock(!0),
                              createElementBlock(
                                Fragment,
                                null,
                                renderList(
                                  w.data.departments.filter((v) => v.status === "ACTIVE"),
                                  (v) => (
                                    openBlock(),
                                    createElementBlock(
                                      "option",
                                      { key: v.id, value: v.id },
                                      toDisplayString(v.name),
                                      9,
                                      shared_bt,
                                    )
                                  ),
                                ),
                                128,
                              )),
                            ],
                            512,
                          ),
                          [[vModelSelect, u.value]],
                        ),
                      ]),
                      createElementVNode("label", null, [
                        d[9] || (d[9] = createTextVNode("初始角色", -1)),
                        withDirectives(
                          createElementVNode(
                            "select",
                            {
                              name: "roleIds",
                              "onUpdate:modelValue": d[1] || (d[1] = (v) => (E.value = v)),
                              required: "",
                            },
                            [
                              d[8] ||
                                (d[8] = createElementVNode("option", { value: "", disabled: "" }, "请选择角色", -1)),
                              (openBlock(!0),
                              createElementBlock(
                                Fragment,
                                null,
                                renderList(
                                  w.data.roles.filter((v) => v.status === "ACTIVE"),
                                  (v) => (
                                    openBlock(),
                                    createElementBlock(
                                      "option",
                                      { key: v.id, value: v.id },
                                      toDisplayString(v.name),
                                      9,
                                      shared_gt,
                                    )
                                  ),
                                ),
                                128,
                              )),
                            ],
                            512,
                          ),
                          [[vModelSelect, E.value]],
                        ),
                      ]),
                    ]),
                    createElementVNode("label", null, [
                      d[10] || (d[10] = createTextVNode("员工数据", -1)),
                      withDirectives(
                        createElementVNode(
                          "textarea",
                          {
                            name: "rows",
                            "onUpdate:modelValue": d[2] || (d[2] = (v) => (C.value = v)),
                            required: "",
                            rows: "6",
                            autocomplete: "off",
                            spellcheck: "false",
                            "aria-describedby": "batchPrivacy",
                          },
                          null,
                          512,
                        ),
                        [[vModelText, C.value]],
                      ),
                    ]),
                    createElementVNode(
                      "small",
                      shared_It,
                      "此处临时密码明文可见，请在可信环境操作；关闭弹窗后清除。当前 " +
                        toDisplayString(_.value.length) +
                        " 行。",
                      1,
                    ),
                    _.value.length
                      ? (openBlock(),
                        createElementBlock("p", shared_$t, [
                          createElementVNode("span", shared_wt, "弱 " + toDisplayString(O.value.weak), 1),
                          createElementVNode("span", shared_Ct, "中 " + toDisplayString(O.value.medium), 1),
                          createElementVNode("span", shared__t, "强 " + toDisplayString(O.value.strong), 1),
                        ]))
                      : createCommentVNode("", !0),
                    createElementVNode("label", shared_Et, [
                      withDirectives(
                        createElementVNode(
                          "input",
                          {
                            name: "confirmed",
                            "onUpdate:modelValue": d[3] || (d[3] = (v) => (n.value = v)),
                            type: "checkbox",
                            required: "",
                          },
                          null,
                          512,
                        ),
                        [[vModelCheckbox, n.value]],
                      ),
                      d[11] || (d[11] = createTextVNode("已核对名单均为内部员工、部门及初始角色正确", -1)),
                    ]),
                    createElementVNode("div", shared_ht, [
                      createElementVNode(
                        "button",
                        {
                          class: "secondary-action",
                          type: "button",
                          disabled: I.value,
                          onClick: d[4] || (d[4] = (v) => b("close")),
                        },
                        "取消",
                        8,
                        shared_At,
                      ),
                      createElementVNode(
                        "button",
                        { class: "primary-action", disabled: I.value || !n.value },
                        toDisplayString(I.value ? "创建中…" : "确认批量创建"),
                        9,
                        shared_xt,
                      ),
                    ]),
                  ],
                  40,
                  shared_yt,
                )),
                [[k, unref(S)]],
              ),
            ]),
            _: 1,
          },
          8,
          ["show-close", "close-on-press-escape"],
        )
      );
    };
  },
});
const EmployeeBatchDialog = re(EmployeeBatchDialogDefinition, [["__scopeId", "data-v-dc1b72bf"]]);

export default EmployeeBatchDialog;
</script>
