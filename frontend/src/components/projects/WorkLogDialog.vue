<script>
/** WorkLogDialog 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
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
  onMounted,
  createBlock,
  withCtx,
  withDirectives,
  unref,
  withModifiers,
  createTextVNode,
  vModelText,
  useFormFeedback,
  resolveComponent,
  resolveDirective,
  createVNode,
  usePreferredPageSize,
} from "../../modules/runtime.js";
import { u as Te } from "../../modules/operation-message.js";
import { _ as ce } from "../../modules/page-state.js";
import { P as Ve } from "../../modules/pagination-control.js";
import { e as he } from "../../modules/execution-api.js";
import { shared_Ln, shared_qn, shared_zn, shared_Bn } from "../../modules/project-detail-view.js";
const WorkLogDialog = defineComponent({
  __name: "WorkLogDialog",
  props: { projectId: {}, work: {} },
  emits: ["close"],
  setup(i, { emit: h }) {
    const g = useFormFeedback(),
      f = i,
      p = h,
      a = ref(),
      n = ref(0),
      v = usePreferredPageSize(),
      y = ref(!1),
      I = ref(!1),
      E = ref(""),
      j = ref(""),
      d = Te();
    async function $() {
      ((y.value = !0), (E.value = ""), (a.value = void 0));
      try {
        a.value = await he.logs(f.projectId, f.work.id, n.value, v.value);
      } catch (k) {
        E.value = g.message(k, "过程日志加载失败。");
      } finally {
        y.value = !1;
      }
    }
    async function x() {
      if (!I.value) {
        ((I.value = !0), (E.value = ""));
        try {
          (await he.log(f.projectId, f.work.id, j.value),
            (j.value = ""),
            (d.value = "过程日志已追加。"),
            (n.value = 0),
            await $());
        } catch (k) {
          E.value = g.message(k, "日志提交失败。");
        } finally {
          I.value = !1;
        }
      }
    }
    onMounted($);
    function m(k, c) {
      ((n.value = k), (v.value = c), $());
    }
    return (k, c) => {
      const w = resolveComponent("el-dialog"),
        C = resolveDirective("field-errors");
      return (
        openBlock(),
        createBlock(
          w,
          {
            "model-value": !0,
            title: "过程日志",
            width: "min(680px, calc(100vw - 32px))",
            "close-on-click-modal": !1,
            "close-on-press-escape": !I.value,
            "show-close": !I.value,
            onClose: c[1] || (c[1] = (S) => p("close")),
          },
          {
            default: withCtx(() => [
              createElementVNode("p", null, toDisplayString(i.work.name), 1),
              E.value
                ? (openBlock(),
                  createElementBlock("p", shared_Ln, [
                    createTextVNode(toDisplayString(E.value) + " ", 1),
                    createElementVNode("button", { class: "identity-link", onClick: $ }, "重新读取"),
                  ]))
                : createCommentVNode("", !0),
              y.value
                ? (openBlock(), createBlock(ce, { key: 1, kind: "loading", title: "正在读取过程日志" }))
                : a.value
                  ? (openBlock(),
                    createElementBlock(
                      Fragment,
                      { key: 2 },
                      [
                        a.value.items.length
                          ? (openBlock(),
                            createElementBlock("ol", shared_zn, [
                              (openBlock(!0),
                              createElementBlock(
                                Fragment,
                                null,
                                renderList(
                                  a.value.items,
                                  (S) => (
                                    openBlock(),
                                    createElementBlock("li", { key: S.id }, [
                                      createElementVNode("p", null, toDisplayString(S.content), 1),
                                      createElementVNode(
                                        "small",
                                        null,
                                        toDisplayString(S.actorName) +
                                          " · " +
                                          toDisplayString(new Date(S.occurredAt).toLocaleString("zh-CN")),
                                        1,
                                      ),
                                    ])
                                  ),
                                ),
                                128,
                              )),
                            ]))
                          : (openBlock(), createElementBlock("p", shared_qn, "暂无过程日志。")),
                        createVNode(
                          Ve,
                          { page: n.value, "page-size": unref(v), total: a.value.total, busy: y.value, onChange: m },
                          null,
                          8,
                          ["page", "page-size", "total", "busy"],
                        ),
                      ],
                      64,
                    ))
                  : createCommentVNode("", !0),
              i.work.canExecute && !["COMPLETED", "CANCELLED"].includes(i.work.status)
                ? withDirectives(
                    (openBlock(),
                    createElementBlock(
                      "form",
                      { key: 3, class: "identity-form execution-log-form", onSubmit: withModifiers(x, ["prevent"]) },
                      [
                        createElementVNode("label", null, [
                          c[2] || (c[2] = createTextVNode("追加过程记录", -1)),
                          withDirectives(
                            createElementVNode(
                              "textarea",
                              {
                                name: "content",
                                "onUpdate:modelValue": c[0] || (c[0] = (S) => (j.value = S)),
                                required: "",
                                maxlength: "3000",
                                rows: "4",
                              },
                              null,
                              512,
                            ),
                            [[vModelText, j.value]],
                          ),
                        ]),
                        c[3] ||
                          (c[3] = createElementVNode(
                            "p",
                            { class: "identity-muted" },
                            "提交后保留原文；如需更正，请追加说明。",
                            -1,
                          )),
                        createElementVNode(
                          "button",
                          { class: "primary-action", disabled: I.value || y.value },
                          toDisplayString(I.value ? "提交中…" : "追加日志"),
                          9,
                          shared_Bn,
                        ),
                      ],
                      32,
                    )),
                    [[C, unref(g)]],
                  )
                : createCommentVNode("", !0),
            ]),
            _: 1,
          },
          8,
          ["close-on-press-escape", "show-close"],
        )
      );
    };
  },
});

export default WorkLogDialog;
</script>
