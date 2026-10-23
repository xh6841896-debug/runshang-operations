<script>
/** MaterialCategoriesDialog 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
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
} from "../../modules/runtime.js";
import { u as Te } from "../../modules/operation-message.js";
import {
  shared_Le,
  shared_ho,
  shared_No,
  shared__o,
  shared_Do,
  shared_Vo,
  shared_Uo,
} from "../../modules/project-detail-view.js";
const MaterialCategoriesDialog = defineComponent({
  __name: "MaterialCategoriesDialog",
  emits: ["close"],
  setup(i, { emit: h }) {
    const g = Te(),
      f = useFormFeedback(),
      p = h,
      a = ref([]),
      n = ref(!1),
      v = ref(""),
      y = ref(),
      I = ref({ name: "", description: "", status: "ACTIVE", revision: 0, reason: "" });
    async function E() {
      n.value = !0;
      try {
        a.value = await shared_Le.categories();
      } catch ($) {
        v.value = f.message($, "类别读取失败。");
      } finally {
        n.value = !1;
      }
    }
    function j($) {
      ((y.value = $?.id),
        (I.value = {
          name: $?.name || "",
          description: $?.description || "",
          status: $?.status || "ACTIVE",
          revision: $?.revision || 0,
          reason: "",
        }));
    }
    async function d() {
      if (!n.value) {
        ((n.value = !0), (v.value = ""));
        try {
          (await shared_Le.category(y.value, I.value), (g.value = "材料类别已保存。"), j(), await E());
        } catch ($) {
          v.value = f.message($, "类别保存失败。");
        } finally {
          n.value = !1;
        }
      }
    }
    return (
      onMounted(E),
      ($, x) => {
        const m = resolveComponent("el-dialog"),
          k = resolveDirective("field-errors");
        return (
          openBlock(),
          createBlock(
            m,
            {
              "model-value": !0,
              title: "材料类别管理",
              width: "min(620px, calc(100vw - 32px))",
              "close-on-click-modal": !1,
              "close-on-press-escape": !n.value,
              "show-close": !n.value,
              onClose: x[4] || (x[4] = (c) => p("close")),
            },
            {
              default: withCtx(() => [
                n.value
                  ? (openBlock(), createElementBlock("p", shared_ho, "正在处理材料类别…"))
                  : createCommentVNode("", !0),
                v.value
                  ? (openBlock(), createElementBlock("p", shared_No, toDisplayString(v.value), 1))
                  : createCommentVNode("", !0),
                createElementVNode("div", shared__o, [
                  createElementVNode(
                    "button",
                    { class: "secondary-action", disabled: n.value, onClick: x[0] || (x[0] = (c) => j()) },
                    "新增类别",
                    8,
                    shared_Do,
                  ),
                  (openBlock(!0),
                  createElementBlock(
                    Fragment,
                    null,
                    renderList(
                      a.value,
                      (c) => (
                        openBlock(),
                        createElementBlock(
                          "button",
                          { key: c.id, class: "secondary-action", disabled: n.value, onClick: (w) => j(c) },
                          toDisplayString(c.name) + toDisplayString(c.status === "DISABLED" ? "（停用）" : ""),
                          9,
                          shared_Vo,
                        )
                      ),
                    ),
                    128,
                  )),
                ]),
                withDirectives(
                  (openBlock(),
                  createElementBlock(
                    "form",
                    { class: "identity-form", onSubmit: withModifiers(d, ["prevent"]) },
                    [
                      createElementVNode("label", null, [
                        x[5] || (x[5] = createTextVNode("类别名称", -1)),
                        withDirectives(
                          createElementVNode(
                            "input",
                            {
                              name: "name",
                              "onUpdate:modelValue": x[1] || (x[1] = (c) => (I.value.name = c)),
                              required: "",
                              maxlength: "100",
                            },
                            null,
                            512,
                          ),
                          [[vModelText, I.value.name]],
                        ),
                      ]),
                      createElementVNode("label", null, [
                        x[6] || (x[6] = createTextVNode("说明", -1)),
                        withDirectives(
                          createElementVNode(
                            "textarea",
                            {
                              name: "description",
                              "onUpdate:modelValue": x[2] || (x[2] = (c) => (I.value.description = c)),
                              maxlength: "1000",
                            },
                            null,
                            512,
                          ),
                          [[vModelText, I.value.description]],
                        ),
                      ]),
                      createElementVNode("label", null, [
                        x[8] || (x[8] = createTextVNode("状态", -1)),
                        withDirectives(
                          createElementVNode(
                            "select",
                            { name: "status", "onUpdate:modelValue": x[3] || (x[3] = (c) => (I.value.status = c)) },
                            [
                              ...(x[7] ||
                                (x[7] = [
                                  createElementVNode("option", { value: "ACTIVE" }, "启用", -1),
                                  createElementVNode("option", { value: "DISABLED" }, "停用", -1),
                                ])),
                            ],
                            512,
                          ),
                          [[vModelSelect, I.value.status]],
                        ),
                      ]),
                      createElementVNode(
                        "button",
                        { class: "primary-action", disabled: n.value },
                        "保存类别",
                        8,
                        shared_Uo,
                      ),
                    ],
                    32,
                  )),
                  [[k, unref(f)]],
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

export default MaterialCategoriesDialog;
</script>
