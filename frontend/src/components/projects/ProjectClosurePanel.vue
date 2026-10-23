<script>
/** ProjectClosurePanel 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/ProjectDetailView.css";
import {
  ref,
  defineComponent,
  openBlock,
  createElementBlock,
  Fragment,
  renderList,
  createElementVNode,
  toDisplayString,
  createCommentVNode,
  computed,
  onMounted,
  createBlock,
  withCtx,
  withDirectives,
  unref,
  withModifiers,
  createTextVNode,
  vModelSelect,
  vModelCheckbox,
  useFormFeedback,
  resolveComponent,
  resolveDirective,
  normalizeClass,
  apiRequest,
  useRouter,
} from "../../modules/runtime.js";
import { w as Ut } from "../../modules/execution-api.js";
import { O as Je } from "../../modules/resource-files-dialog.js";
import {
  shared_Fi,
  shared_Gi,
  shared_Ji,
  shared_Ki,
  shared_Wi,
  shared_Xi,
  shared_Hi,
  shared_Yi,
  shared_Zi,
  shared_Qi,
  shared_eu,
  shared_tu,
  shared_lu,
  shared_au,
  shared_nu,
  shared_su,
  shared_ou,
} from "../../modules/project-detail-view.js";
const ProjectClosurePanel = defineComponent({
  __name: "ProjectClosurePanel",
  props: { project: {}, compact: { type: Boolean } },
  emits: ["changed"],
  setup(i, { expose: h, emit: g }) {
    const f = useFormFeedback(),
      p = i,
      a = useRouter(),
      n = g,
      v = ref(),
      y = ref(!1),
      I = ref(""),
      E = ref(!1),
      j = ref("SUBMIT"),
      d = ref(""),
      $ = ref(""),
      x = ref(!1),
      m = { SUBMIT: "提交结项", CONFIRM: "确认结项", RETURN: "退回执行", WITHDRAW: "退回执行" },
      k = computed(() => p.project.status === "PENDING_CLOSE" && !!v.value?.canConfirm),
      c = computed(() =>
        p.project.status === "PENDING_CLOSE"
          ? k.value
            ? "RETURN"
            : p.project.canManage
              ? "WITHDRAW"
              : void 0
          : void 0,
      );
    async function w() {
      ((y.value = !0), (I.value = ""), (v.value = void 0));
      try {
        v.value = await apiRequest(`/projects/${p.project.id}/closure`);
      } catch (z) {
        I.value = f.message(z, "结项检查读取失败。");
      } finally {
        y.value = !1;
      }
    }
    async function C(z) {
      ((j.value = z), (d.value = ""), ($.value = ""), (x.value = !1), (E.value = !0), await w());
    }
    async function S() {
      y.value || !k.value || ((j.value = "CONFIRM"), (d.value = ""), ($.value = ""), (x.value = !0), await R());
    }
    async function R() {
      if (!(y.value || !x.value || !v.value)) {
        ((y.value = !0), (I.value = ""));
        try {
          (await apiRequest(`/projects/${p.project.id}/closure`, {
            method: "POST",
            body: JSON.stringify({
              action: j.value,
              revision: p.project.revision,
              reason: d.value,
              confirmerId: $.value || null,
              acknowledged: x.value,
            }),
          }),
            (E.value = !1),
            n("changed"));
        } catch (z) {
          I.value = f.message(z, "结项操作失败，请刷新核对。");
        } finally {
          y.value = !1;
        }
      }
    }
    function r(z) {
      ((E.value = !1),
        a.push({
          query: {
            tab: Ut(z.kind),
            focus: z.id,
            returnToClosure: "1",
            ...(z.kind === "ACTIVITY" ? { activity: z.id } : {}),
            ...(z.kind === "ENTERPRISE_SERVICE" ? { service: z.id } : {}),
          },
        }));
    }
    return (
      h({
        open: C,
        returnAction: c,
        busy: y,
        review: () => C(p.project.status === "PENDING_CLOSE" ? "CONFIRM" : "SUBMIT"),
      }),
      onMounted(w),
      (z, V) => {
        const O = resolveComponent("el-dialog"),
          A = resolveDirective("field-errors");
        return (i.project.canManage && i.project.status === "ACTIVE") ||
          k.value ||
          c.value ||
          (I.value && ["ACTIVE", "PENDING_CLOSE", "CLOSED"].includes(i.project.status))
          ? (openBlock(),
            createElementBlock("section", shared_Fi, [
              I.value && !E.value
                ? (openBlock(),
                  createElementBlock("p", shared_Gi, [
                    createTextVNode(toDisplayString(I.value) + " ", 1),
                    createElementVNode("button", { class: "identity-link", onClick: w }, "重试"),
                  ]))
                : createCommentVNode("", !0),
              !i.compact && k.value && v.value
                ? (openBlock(),
                  createElementBlock("details", shared_Ji, [
                    createElementVNode(
                      "summary",
                      null,
                      "查看结项风险（" + toDisplayString(v.value.risks.length) + "）",
                      1,
                    ),
                    createElementVNode(
                      "p",
                      null,
                      "结项检查：" +
                        toDisplayString(v.value.risks.length ? `${v.value.risks.length} 项未完成` : "无未完成项"),
                      1,
                    ),
                    v.value.risks.length
                      ? (openBlock(),
                        createElementBlock("ul", shared_Ki, [
                          (openBlock(!0),
                          createElementBlock(
                            Fragment,
                            null,
                            renderList(
                              v.value.risks,
                              (_) => (
                                openBlock(),
                                createElementBlock("li", { key: `${_.kind}-${_.id}` }, [
                                  createTextVNode(toDisplayString(_.name) + "：" + toDisplayString(_.risk) + " ", 1),
                                  createElementVNode(
                                    "button",
                                    { type: "button", class: "identity-link", onClick: (K) => r(_) },
                                    "去处理",
                                    8,
                                    shared_Wi,
                                  ),
                                ])
                              ),
                            ),
                            128,
                          )),
                        ]))
                      : createCommentVNode("", !0),
                    V[7] ||
                      (V[7] = createElementVNode("p", { class: "identity-muted" }, "确认结项后普通业务数据只读。", -1)),
                  ]))
                : createCommentVNode("", !0),
              createElementVNode("div", shared_Xi, [
                i.project.canManage && i.project.status === "ACTIVE"
                  ? (openBlock(),
                    createElementBlock(
                      "button",
                      {
                        key: 0,
                        class: normalizeClass(i.compact ? "primary-action" : "secondary-action"),
                        disabled: y.value,
                        onClick: V[0] || (V[0] = (_) => C("SUBMIT")),
                      },
                      "检查并提交结项",
                      10,
                      shared_Hi,
                    ))
                  : createCommentVNode("", !0),
                k.value
                  ? (openBlock(),
                    createElementBlock(
                      "button",
                      {
                        key: 1,
                        class: "primary-action",
                        disabled: y.value,
                        onClick: V[1] || (V[1] = (_) => (i.compact ? C("CONFIRM") : S())),
                      },
                      "确认结项",
                      8,
                      shared_Yi,
                    ))
                  : createCommentVNode("", !0),
                !i.compact && c.value
                  ? (openBlock(),
                    createElementBlock(
                      "button",
                      {
                        key: 2,
                        class: "secondary-action",
                        disabled: y.value,
                        onClick: V[2] || (V[2] = (_) => C(c.value)),
                      },
                      "退回执行",
                      8,
                      shared_Zi,
                    ))
                  : createCommentVNode("", !0),
              ]),
              E.value
                ? (openBlock(),
                  createBlock(
                    O,
                    {
                      key: 2,
                      "model-value": !0,
                      title: m[j.value],
                      width: "min(720px, calc(100vw - 32px))",
                      "close-on-click-modal": !1,
                      "close-on-press-escape": !y.value,
                      "show-close": !y.value,
                      onClose: V[6] || (V[6] = (_) => (E.value = !1)),
                    },
                    {
                      default: withCtx(() => [
                        y.value
                          ? (openBlock(), createElementBlock("p", shared_Qi, "正在处理结项检查…"))
                          : createCommentVNode("", !0),
                        I.value
                          ? (openBlock(), createElementBlock("p", shared_eu, toDisplayString(I.value), 1))
                          : createCommentVNode("", !0),
                        v.value
                          ? withDirectives(
                              (openBlock(),
                              createElementBlock(
                                "form",
                                { key: 2, class: "identity-form", onSubmit: withModifiers(R, ["prevent"]) },
                                [
                                  createElementVNode(
                                    "p",
                                    null,
                                    "当前共 " +
                                      toDisplayString(v.value.risks.length) +
                                      " 项风险。结项后普通业务数据只读。",
                                    1,
                                  ),
                                  createElementVNode("ul", null, [
                                    (openBlock(!0),
                                    createElementBlock(
                                      Fragment,
                                      null,
                                      renderList(
                                        v.value.risks,
                                        (_) => (
                                          openBlock(),
                                          createElementBlock("li", { key: `${_.kind}-${_.id}` }, [
                                            createTextVNode(
                                              toDisplayString(_.name) + "：" + toDisplayString(_.risk) + " ",
                                              1,
                                            ),
                                            createElementVNode(
                                              "button",
                                              { type: "button", class: "identity-link", onClick: (K) => r(_) },
                                              "去处理",
                                              8,
                                              shared_tu,
                                            ),
                                          ])
                                        ),
                                      ),
                                      128,
                                    )),
                                  ]),
                                  v.value.risks.length
                                    ? createCommentVNode("", !0)
                                    : (openBlock(), createElementBlock("p", shared_lu, "当前检查未发现未完成项。")),
                                  j.value === "SUBMIT"
                                    ? (openBlock(),
                                      createElementBlock("label", shared_au, [
                                        V[9] || (V[9] = createTextVNode("结项确认人", -1)),
                                        withDirectives(
                                          createElementVNode(
                                            "select",
                                            {
                                              name: "confirmerId",
                                              "onUpdate:modelValue": V[3] || (V[3] = (_) => ($.value = _)),
                                              required: "",
                                            },
                                            [
                                              V[8] ||
                                                (V[8] = createElementVNode(
                                                  "option",
                                                  { value: "", disabled: "" },
                                                  "请选择项目确认人",
                                                  -1,
                                                )),
                                              (openBlock(!0),
                                              createElementBlock(
                                                Fragment,
                                                null,
                                                renderList(
                                                  v.value.confirmers,
                                                  (_) => (
                                                    openBlock(),
                                                    createElementBlock(
                                                      "option",
                                                      { key: _.id, value: _.id },
                                                      toDisplayString(_.displayName),
                                                      9,
                                                      shared_nu,
                                                    )
                                                  ),
                                                ),
                                                128,
                                              )),
                                            ],
                                            512,
                                          ),
                                          [[vModelSelect, $.value]],
                                        ),
                                      ]))
                                    : createCommentVNode("", !0),
                                  ["RETURN", "WITHDRAW"].includes(j.value)
                                    ? (openBlock(),
                                      createBlock(
                                        Je,
                                        {
                                          key: 2,
                                          modelValue: d.value,
                                          "onUpdate:modelValue": V[4] || (V[4] = (_) => (d.value = _)),
                                          options: ["需要补充资料", "继续处理未完成事项", "确认人调整"],
                                        },
                                        null,
                                        8,
                                        ["modelValue"],
                                      ))
                                    : createCommentVNode("", !0),
                                  createElementVNode("label", shared_su, [
                                    withDirectives(
                                      createElementVNode(
                                        "input",
                                        {
                                          name: "acknowledged",
                                          "onUpdate:modelValue": V[5] || (V[5] = (_) => (x.value = _)),
                                          required: "",
                                          type: "checkbox",
                                        },
                                        null,
                                        512,
                                      ),
                                      [[vModelCheckbox, x.value]],
                                    ),
                                    V[10] || (V[10] = createTextVNode("已核对全部风险及本次操作影响", -1)),
                                  ]),
                                  createElementVNode(
                                    "button",
                                    {
                                      class: "primary-action",
                                      disabled: y.value || !x.value || (j.value === "SUBMIT" && !$.value),
                                    },
                                    toDisplayString(m[j.value]),
                                    9,
                                    shared_ou,
                                  ),
                                ],
                                32,
                              )),
                              [[A, unref(f)]],
                            )
                          : createCommentVNode("", !0),
                      ]),
                      _: 1,
                    },
                    8,
                    ["title", "close-on-press-escape", "show-close"],
                  ))
                : createCommentVNode("", !0),
            ]))
          : createCommentVNode("", !0);
      }
    );
  },
});

export default ProjectClosurePanel;
</script>
