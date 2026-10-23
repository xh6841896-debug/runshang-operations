<script>
/** ActivityPartnersPanel 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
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
  apiRequest,
} from "../../modules/runtime.js";
import { u as Te } from "../../modules/operation-message.js";
import { _ as ce } from "../../modules/page-state.js";
import { _ as be } from "../../modules/app-icon.js";
import { R as Xe } from "../../modules/resource-picker.js";
import {
  shared_ju,
  shared_Cu,
  shared_Iu,
  shared_Eu,
  shared_wu,
  shared_xu,
  shared_Su,
  shared_Tu,
  shared_Au,
  shared_hu,
} from "../../modules/project-detail-view.js";
const ActivityPartnersPanel = defineComponent({
  __name: "ActivityPartnersPanel",
  props: { projectId: {}, activityId: {}, canEdit: { type: Boolean } },
  setup(i) {
    const h = Te(),
      g = useFormFeedback(),
      f = i,
      p = ref([]),
      a = ref(!1),
      n = ref(""),
      v = ref(!1),
      y = ref(),
      I = ref({ resourceId: null, role: "HOST", duties: "", source: "", revision: 0, reason: "" }),
      E = { HOST: "主办", ORGANIZER: "承办", COORGANIZER: "协办", SUPPORT: "支持" },
      j = `/projects/${f.projectId}/activities/${f.activityId}/partners`;
    async function d() {
      ((a.value = !0), (n.value = ""));
      try {
        p.value = await apiRequest(j);
      } catch (k) {
        n.value = g.message(k, "组织单位读取失败。");
      } finally {
        a.value = !1;
      }
    }
    function $(k) {
      ((y.value = k?.id),
        (I.value = {
          resourceId: k?.resource_id || null,
          role: k?.role || "HOST",
          duties: k?.duties || "",
          source: k?.source || "",
          revision: k?.revision || 0,
          reason: "",
        }),
        (v.value = !0));
    }
    async function x() {
      if (!(a.value || !I.value.resourceId)) {
        ((a.value = !0), (n.value = ""));
        try {
          (await apiRequest(j + (y.value ? `/${y.value}` : ""), {
            method: y.value ? "PUT" : "POST",
            body: JSON.stringify(I.value),
          }),
            (v.value = !1),
            (h.value = "组织单位已保存。"),
            await d());
        } catch (k) {
          n.value = g.message(k, "组织单位保存失败。");
        } finally {
          a.value = !1;
        }
      }
    }
    function m(k) {
      const c = JSON.parse(k);
      return `${c.name} · ${c.profile.contact} ${c.profile.phone}`;
    }
    return (
      onMounted(d),
      (k, c) => {
        const w = resolveComponent("el-dialog"),
          C = resolveDirective("field-errors");
        return (
          openBlock(),
          createElementBlock(
            "section",
            { class: "project-module project-module-subsection", "aria-busy": a.value },
            [
              createElementVNode("header", shared_Cu, [
                createElementVNode("h3", shared_Iu, [
                  createVNode(be, { name: "building", size: 19 }),
                  c[6] || (c[6] = createTextVNode("组织单位", -1)),
                ]),
                createElementVNode("div", shared_Eu, [
                  i.canEdit
                    ? (openBlock(),
                      createElementBlock(
                        "button",
                        { key: 0, class: "secondary-action", onClick: c[0] || (c[0] = (S) => $()) },
                        "关联组织单位",
                      ))
                    : createCommentVNode("", !0),
                ]),
              ]),
              n.value
                ? (openBlock(), createElementBlock("p", shared_wu, toDisplayString(n.value), 1))
                : createCommentVNode("", !0),
              a.value
                ? (openBlock(), createBlock(ce, { key: 1, compact: "", kind: "loading", title: "正在读取组织单位" }))
                : !p.value.length && !n.value
                  ? (openBlock(), createBlock(ce, { key: 2, compact: "", kind: "empty", title: "尚未关联组织单位" }))
                  : createCommentVNode("", !0),
              p.value.length
                ? (openBlock(),
                  createElementBlock("ul", shared_xu, [
                    (openBlock(!0),
                    createElementBlock(
                      Fragment,
                      null,
                      renderList(
                        p.value,
                        (S) => (
                          openBlock(),
                          createElementBlock("li", { key: S.id }, [
                            createTextVNode(toDisplayString(E[S.role]) + "：" + toDisplayString(m(S.snapshot)), 1),
                            createElementVNode(
                              "p",
                              null,
                              "职责：" +
                                toDisplayString(S.duties || "未填写") +
                                " · 名单来源：" +
                                toDisplayString(S.source || "未填写"),
                              1,
                            ),
                            i.canEdit
                              ? (openBlock(),
                                createElementBlock(
                                  "button",
                                  { key: 0, class: "identity-link", onClick: (R) => $(S) },
                                  "维护职责",
                                  8,
                                  shared_Su,
                                ))
                              : createCommentVNode("", !0),
                          ])
                        ),
                      ),
                      128,
                    )),
                  ]))
                : createCommentVNode("", !0),
              v.value
                ? (openBlock(),
                  createBlock(
                    w,
                    {
                      key: 4,
                      "model-value": !0,
                      title: "活动组织单位",
                      width: "min(600px, calc(100vw - 32px))",
                      "close-on-click-modal": !1,
                      "close-on-press-escape": !a.value,
                      "show-close": !a.value,
                      onClose: c[5] || (c[5] = (S) => (v.value = !1)),
                    },
                    {
                      default: withCtx(() => [
                        withDirectives(
                          (openBlock(),
                          createElementBlock(
                            "form",
                            { class: "identity-form", onSubmit: withModifiers(x, ["prevent"]) },
                            [
                              n.value
                                ? (openBlock(), createElementBlock("p", shared_Tu, toDisplayString(n.value), 1))
                                : createCommentVNode("", !0),
                              y.value
                                ? createCommentVNode("", !0)
                                : (openBlock(),
                                  createBlock(
                                    Xe,
                                    {
                                      key: 1,
                                      name: "resourceId",
                                      "project-id": i.projectId,
                                      modelValue: I.value.resourceId,
                                      "onUpdate:modelValue": c[1] || (c[1] = (S) => (I.value.resourceId = S)),
                                      kind: "PARTNER",
                                      label: "合作单位",
                                    },
                                    null,
                                    8,
                                    ["project-id", "modelValue"],
                                  )),
                              createElementVNode("label", null, [
                                c[7] || (c[7] = createTextVNode("组织职责", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "select",
                                    { name: "role", "onUpdate:modelValue": c[2] || (c[2] = (S) => (I.value.role = S)) },
                                    [
                                      (openBlock(),
                                      createElementBlock(
                                        Fragment,
                                        null,
                                        renderList(E, (S, R) =>
                                          createElementVNode(
                                            "option",
                                            { key: R, value: R },
                                            toDisplayString(S),
                                            9,
                                            shared_Au,
                                          ),
                                        ),
                                        64,
                                      )),
                                    ],
                                    512,
                                  ),
                                  [[vModelSelect, I.value.role]],
                                ),
                              ]),
                              createElementVNode("label", null, [
                                c[8] || (c[8] = createTextVNode("具体职责", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "textarea",
                                    {
                                      name: "duties",
                                      "onUpdate:modelValue": c[3] || (c[3] = (S) => (I.value.duties = S)),
                                      maxlength: "1000",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelText, I.value.duties]],
                                ),
                              ]),
                              createElementVNode("label", null, [
                                c[9] || (c[9] = createTextVNode("名单来源名称", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      name: "source",
                                      "onUpdate:modelValue": c[4] || (c[4] = (S) => (I.value.source = S)),
                                      maxlength: "100",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelText, I.value.source]],
                                ),
                              ]),
                              createElementVNode(
                                "button",
                                { class: "primary-action", disabled: a.value || !I.value.resourceId },
                                "保存关联",
                                8,
                                shared_hu,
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
                  ))
                : createCommentVNode("", !0),
            ],
            8,
            shared_ju,
          )
        );
      }
    );
  },
});

export default ActivityPartnersPanel;
</script>
