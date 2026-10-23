<script>
/** GeneratedMaterialDialog 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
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
  vModelSelect,
  vModelText,
  useFormFeedback,
  resolveComponent,
  resolveDirective,
  createVNode,
  usePreferredPageSize,
  apiRequest,
} from "../../modules/runtime.js";
import { P as Ve } from "../../modules/pagination-control.js";
import { shared_Le, shared_ed, shared_td, shared_ld, shared_ad, shared_nd } from "../../modules/project-detail-view.js";
const GeneratedMaterialDialog = defineComponent({
  __name: "GeneratedMaterialDialog",
  props: { projectId: {}, activityId: {}, activityName: {}, kind: {}, subjectId: {}, search: {}, status: {} },
  emits: ["close", "saved"],
  setup(i, { emit: h }) {
    const g = useFormFeedback(),
      f = i,
      p = h,
      a = ref(`${f.activityName}·${f.kind === "ROSTER" ? "活动名单" : "签到表"}`.slice(0, 160)),
      n = ref(""),
      v = ref([]),
      y = ref(0),
      I = usePreferredPageSize(),
      E = ref(0),
      j = ref(!1),
      d = ref("");
    async function $() {
      ((j.value = !0), (d.value = ""));
      try {
        const k = await shared_Le.list(f.projectId, y.value, I.value);
        ((v.value = k.items), (E.value = k.total));
      } catch (k) {
        d.value = g.message(k, "材料清单读取失败。");
      } finally {
        j.value = !1;
      }
    }
    function x(k, c) {
      ((y.value = k), (I.value = c), (n.value = ""), $());
    }
    async function m() {
      if (!j.value) {
        ((j.value = !0), (d.value = ""));
        try {
          const k = v.value.find((c) => c.id === n.value);
          (await apiRequest(`/projects/${f.projectId}/generated-materials`, {
            method: "POST",
            body: JSON.stringify({
              kind: f.kind,
              activityId: f.activityId,
              subjectId: f.subjectId || null,
              search: f.search,
              status: f.status,
              name: k?.name || a.value,
              materialId: k?.id || null,
              revision: k?.revision ?? null,
            }),
          }),
            p("saved"));
        } catch (k) {
          d.value = g.message(k, "归档失败，请重试。");
        } finally {
          j.value = !1;
        }
      }
    }
    return (
      onMounted($),
      (k, c) => {
        const w = resolveComponent("el-dialog"),
          C = resolveDirective("field-errors");
        return (
          openBlock(),
          createBlock(
            w,
            {
              "model-value": !0,
              title: "归档到项目材料",
              width: "min(580px, calc(100vw - 32px))",
              "close-on-click-modal": !1,
              "close-on-press-escape": !j.value,
              "show-close": !j.value,
              onClose: c[2] || (c[2] = (S) => p("close")),
            },
            {
              default: withCtx(() => [
                withDirectives(
                  (openBlock(),
                  createElementBlock(
                    "form",
                    { class: "identity-form", onSubmit: withModifiers(m, ["prevent"]) },
                    [
                      d.value
                        ? (openBlock(), createElementBlock("p", shared_ed, toDisplayString(d.value), 1))
                        : createCommentVNode("", !0),
                      createElementVNode("label", null, [
                        c[4] || (c[4] = createTextVNode("归档到", -1)),
                        withDirectives(
                          createElementVNode(
                            "select",
                            {
                              name: "materialId",
                              "onUpdate:modelValue": c[0] || (c[0] = (S) => (n.value = S)),
                              disabled: j.value,
                            },
                            [
                              c[3] || (c[3] = createElementVNode("option", { value: "" }, "新增材料", -1)),
                              (openBlock(!0),
                              createElementBlock(
                                Fragment,
                                null,
                                renderList(
                                  v.value.filter(
                                    (S) =>
                                      !S.supplementary &&
                                      !["COMPLETED", "EXEMPT"].includes(S.status) &&
                                      !!S.categoryId &&
                                      (!S.activityId || S.activityId === i.activityId),
                                  ),
                                  (S) => (
                                    openBlock(),
                                    createElementBlock(
                                      "option",
                                      { key: S.id, value: S.id },
                                      toDisplayString(S.name),
                                      9,
                                      shared_ld,
                                    )
                                  ),
                                ),
                                128,
                              )),
                            ],
                            8,
                            shared_td,
                          ),
                          [[vModelSelect, n.value]],
                        ),
                      ]),
                      createVNode(
                        Ve,
                        { page: y.value, "page-size": unref(I), total: E.value, busy: j.value, onChange: x },
                        null,
                        8,
                        ["page", "page-size", "total", "busy"],
                      ),
                      n.value
                        ? createCommentVNode("", !0)
                        : (openBlock(),
                          createElementBlock("label", shared_ad, [
                            c[5] || (c[5] = createTextVNode("材料名称", -1)),
                            withDirectives(
                              createElementVNode(
                                "input",
                                {
                                  name: "name",
                                  "onUpdate:modelValue": c[1] || (c[1] = (S) => (a.value = S)),
                                  required: "",
                                  maxlength: "160",
                                },
                                null,
                                512,
                              ),
                              [[vModelText, a.value]],
                            ),
                          ])),
                      createElementVNode(
                        "button",
                        { class: "primary-action", disabled: j.value },
                        toDisplayString(j.value ? "归档中…" : "生成并归档"),
                        9,
                        shared_nd,
                      ),
                    ],
                    32,
                  )),
                  [[C, unref(g)]],
                ),
              ]),
              _: 1,
            },
            8,
            ["close-on-press-escape", "show-close"],
          )
        );
      }
    );
  },
});

export default GeneratedMaterialDialog;
</script>
