<script>
/** ProjectCommunicationsPanel 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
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
  vModelText,
  useFormFeedback,
  resolveComponent,
  resolveDirective,
  createVNode,
  usePreferredPageSize,
  apiRequest,
} from "../../modules/runtime.js";
import { u as He } from "../../modules/appearance.js";
import { u as Te } from "../../modules/operation-message.js";
import { _ as ce } from "../../modules/page-state.js";
import { _ as be } from "../../modules/app-icon.js";
import { P as Ve } from "../../modules/pagination-control.js";
import { b as Pt } from "../../modules/pagination.js";
import {
  shared_Dp,
  shared_Vp,
  shared_Up,
  shared_Op,
  shared_Pp,
  shared_Rp,
  shared_Mp,
  shared_Lp,
  shared_qp,
  shared_zp,
} from "../../modules/project-detail-view.js";
const ProjectCommunicationsPanel = defineComponent({
  __name: "ProjectCommunicationsPanel",
  props: { project: {} },
  setup(i) {
    const h = Te(),
      g = useFormFeedback(),
      f = i,
      p = ref([]),
      a = ref(!1),
      n = ref(""),
      v = ref(0),
      y = usePreferredPageSize(),
      I = ref(!1),
      E = ref(!1),
      j = ref({ recipient: "", channel: "", occurredAt: "", result: "", notes: "", reason: "" }),
      d = He(),
      $ = computed(() => d.value === "linear"),
      x = computed(() => f.project.canManage && f.project.status === "ACTIVE");
    async function m() {
      ((a.value = !0), (n.value = ""));
      try {
        const w = await Pt((C) => apiRequest(`/projects/${f.project.id}/communications?page=${C}`), v.value, y.value);
        ((p.value = w.items), (I.value = w.hasNext));
      } catch (w) {
        n.value = g.message(w, "沟通记录读取失败。");
      } finally {
        a.value = !1;
      }
    }
    async function k() {
      if (!a.value) {
        ((a.value = !0), (n.value = ""));
        try {
          (await apiRequest(`/projects/${f.project.id}/communications`, {
            method: "POST",
            body: JSON.stringify({ ...j.value, occurredAt: new Date(j.value.occurredAt).toISOString() }),
          }),
            (E.value = !1),
            (h.value = "沟通记录已保存。"),
            await m());
        } catch (w) {
          n.value = g.message(w, "沟通记录保存失败。");
        } finally {
          a.value = !1;
        }
      }
    }
    function c(w, C) {
      ((v.value = w), (y.value = C), m());
    }
    return (
      onMounted(m),
      (w, C) => {
        const S = resolveComponent("el-dialog"),
          R = resolveDirective("field-errors");
        return (
          openBlock(),
          createElementBlock(
            "section",
            { class: "project-module", "aria-busy": a.value },
            [
              createElementVNode("header", shared_Vp, [
                createElementVNode("h2", shared_Up, [
                  createVNode(be, { name: "message", size: 20 }),
                  C[7] || (C[7] = createTextVNode("线下沟通记录", -1)),
                ]),
                createElementVNode("div", shared_Op, [
                  x.value
                    ? (openBlock(),
                      createElementBlock(
                        "button",
                        {
                          key: 0,
                          class: "primary-action",
                          onClick:
                            C[0] ||
                            (C[0] = (r) => {
                              ((E.value = !0),
                                (j.value = {
                                  recipient: "",
                                  channel: "",
                                  occurredAt: "",
                                  result: "",
                                  notes: "",
                                  reason: "",
                                }));
                            }),
                        },
                        "登记沟通",
                      ))
                    : createCommentVNode("", !0),
                ]),
              ]),
              n.value
                ? (openBlock(), createElementBlock("p", shared_Pp, toDisplayString(n.value), 1))
                : createCommentVNode("", !0),
              a.value
                ? (openBlock(), createBlock(ce, { key: 1, kind: "loading", title: "正在读取沟通记录" }))
                : !p.value.length && !n.value
                  ? (openBlock(), createBlock(ce, { key: 2, kind: "empty", title: "暂无沟通记录" }))
                  : createCommentVNode("", !0),
              $.value
                ? (openBlock(),
                  createElementBlock("ol", shared_Rp, [
                    (openBlock(!0),
                    createElementBlock(
                      Fragment,
                      null,
                      renderList(
                        p.value,
                        (r) => (
                          openBlock(),
                          createElementBlock("li", { key: r.id }, [
                            createElementVNode(
                              "time",
                              { datetime: r.occurred_at },
                              [
                                createTextVNode(toDisplayString(new Date(r.occurred_at).toLocaleString("zh-CN")), 1),
                                createElementVNode("small", null, toDisplayString(r.actor_name), 1),
                              ],
                              8,
                              shared_Mp,
                            ),
                            createElementVNode("div", null, [
                              createElementVNode("h3", null, [
                                createTextVNode(toDisplayString(r.recipient), 1),
                                createElementVNode("span", null, toDisplayString(r.channel), 1),
                              ]),
                              createElementVNode("p", null, toDisplayString(r.result), 1),
                              r.notes
                                ? (openBlock(), createElementBlock("p", shared_Lp, toDisplayString(r.notes), 1))
                                : createCommentVNode("", !0),
                            ]),
                          ])
                        ),
                      ),
                      128,
                    )),
                  ]))
                : (openBlock(!0),
                  createElementBlock(
                    Fragment,
                    { key: 4 },
                    renderList(
                      p.value,
                      (r) => (
                        openBlock(),
                        createElementBlock("article", { key: r.id, class: "project-preset-row" }, [
                          createElementVNode(
                            "h3",
                            null,
                            toDisplayString(r.recipient) + " · " + toDisplayString(r.channel),
                            1,
                          ),
                          createElementVNode(
                            "p",
                            null,
                            toDisplayString(new Date(r.occurred_at).toLocaleString("zh-CN")) +
                              " · " +
                              toDisplayString(r.actor_name),
                            1,
                          ),
                          createElementVNode("p", null, toDisplayString(r.result), 1),
                          createElementVNode("p", null, toDisplayString(r.notes), 1),
                        ])
                      ),
                    ),
                    128,
                  )),
              createVNode(
                Ve,
                { page: v.value, "page-size": unref(y), "has-next": I.value, busy: a.value, onChange: c },
                null,
                8,
                ["page", "page-size", "has-next", "busy"],
              ),
              E.value
                ? (openBlock(),
                  createBlock(
                    S,
                    {
                      key: 5,
                      "model-value": !0,
                      title: "登记线下沟通",
                      width: "min(600px, calc(100vw - 32px))",
                      "close-on-click-modal": !1,
                      "close-on-press-escape": !a.value,
                      "show-close": !a.value,
                      onClose: C[6] || (C[6] = (r) => (E.value = !1)),
                    },
                    {
                      default: withCtx(() => [
                        withDirectives(
                          (openBlock(),
                          createElementBlock(
                            "form",
                            { class: "identity-form", onSubmit: withModifiers(k, ["prevent"]) },
                            [
                              n.value
                                ? (openBlock(), createElementBlock("p", shared_qp, toDisplayString(n.value), 1))
                                : createCommentVNode("", !0),
                              createElementVNode("label", null, [
                                C[8] || (C[8] = createTextVNode("通知对象", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      name: "recipient",
                                      "onUpdate:modelValue": C[1] || (C[1] = (r) => (j.value.recipient = r)),
                                      required: "",
                                      maxlength: "200",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelText, j.value.recipient]],
                                ),
                              ]),
                              createElementVNode("label", null, [
                                C[9] || (C[9] = createTextVNode("渠道", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      name: "channel",
                                      "onUpdate:modelValue": C[2] || (C[2] = (r) => (j.value.channel = r)),
                                      required: "",
                                      maxlength: "100",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelText, j.value.channel]],
                                ),
                              ]),
                              createElementVNode("label", null, [
                                C[10] || (C[10] = createTextVNode("发生时间", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      name: "occurredAt",
                                      "onUpdate:modelValue": C[3] || (C[3] = (r) => (j.value.occurredAt = r)),
                                      type: "datetime-local",
                                      required: "",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelText, j.value.occurredAt]],
                                ),
                              ]),
                              createElementVNode("label", null, [
                                C[11] || (C[11] = createTextVNode("沟通结果", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "textarea",
                                    {
                                      name: "result",
                                      "onUpdate:modelValue": C[4] || (C[4] = (r) => (j.value.result = r)),
                                      required: "",
                                      maxlength: "2000",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelText, j.value.result]],
                                ),
                              ]),
                              createElementVNode("label", null, [
                                C[12] || (C[12] = createTextVNode("备注", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "textarea",
                                    {
                                      name: "notes",
                                      "onUpdate:modelValue": C[5] || (C[5] = (r) => (j.value.notes = r)),
                                      maxlength: "2000",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelText, j.value.notes]],
                                ),
                              ]),
                              createElementVNode(
                                "button",
                                { class: "primary-action", disabled: a.value },
                                "保存记录",
                                8,
                                shared_zp,
                              ),
                            ],
                            32,
                          )),
                          [[R, unref(g)]],
                        ),
                      ]),
                      _: 1,
                    },
                    8,
                    ["close-on-press-escape", "show-close"],
                  ))
                : createCommentVNode("", !0),
            ],
            8,
            shared_Dp,
          )
        );
      }
    );
  },
});

export default ProjectCommunicationsPanel;
</script>
