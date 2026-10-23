<script>
/** SupplementMaterialDialog 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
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
  apiRequest,
} from "../../modules/runtime.js";
import { shared_oi, shared_ii, shared_ui } from "../../modules/project-detail-view.js";
const SupplementMaterialDialog = defineComponent({
  __name: "SupplementMaterialDialog",
  props: { projectId: {}, categories: {} },
  emits: ["close", "saved"],
  setup(i, { emit: h }) {
    const g = useFormFeedback(),
      f = i,
      p = h,
      a = ref(""),
      n = ref(
        f.categories.find((x) => x.status === "ACTIVE" && x.name === "过程记录")?.id ||
          f.categories.find((x) => x.status === "ACTIVE")?.id ||
          "",
      ),
      v = ref(new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" })),
      y = ref(""),
      I = ref(),
      E = ref(!1),
      j = ref("");
    function d(x) {
      I.value = x.target.files?.[0];
    }
    async function $() {
      if (!I.value || E.value) return;
      ((E.value = !0), (j.value = ""));
      const x = new FormData();
      (x.append("file", I.value),
        x.append("name", a.value),
        x.append("categoryId", n.value),
        x.append("materialDate", v.value),
        x.append("reason", y.value));
      try {
        (await apiRequest(`/projects/${f.projectId}/supplementary-materials`, { method: "POST", body: x }), p("saved"));
      } catch (m) {
        j.value = g.message(m, "补充归档失败。");
      } finally {
        E.value = !1;
      }
    }
    return (x, m) => {
      const k = resolveComponent("el-dialog"),
        c = resolveDirective("field-errors");
      return (
        openBlock(),
        createBlock(
          k,
          {
            "model-value": !0,
            title: "关闭后补充归档",
            width: "min(600px, calc(100vw - 32px))",
            "close-on-click-modal": !1,
            "close-on-press-escape": !E.value,
            "show-close": !E.value,
            onClose: m[3] || (m[3] = (w) => p("close")),
          },
          {
            default: withCtx(() => [
              withDirectives(
                (openBlock(),
                createElementBlock(
                  "form",
                  { class: "identity-form", onSubmit: withModifiers($, ["prevent"]) },
                  [
                    j.value
                      ? (openBlock(), createElementBlock("p", shared_oi, toDisplayString(j.value), 1))
                      : createCommentVNode("", !0),
                    createElementVNode("label", null, [
                      m[4] || (m[4] = createTextVNode("材料名称", -1)),
                      withDirectives(
                        createElementVNode(
                          "input",
                          {
                            name: "name",
                            "onUpdate:modelValue": m[0] || (m[0] = (w) => (a.value = w)),
                            required: "",
                            maxlength: "160",
                          },
                          null,
                          512,
                        ),
                        [[vModelText, a.value]],
                      ),
                    ]),
                    createElementVNode("label", null, [
                      m[6] || (m[6] = createTextVNode("类别", -1)),
                      withDirectives(
                        createElementVNode(
                          "select",
                          {
                            name: "categoryId",
                            "onUpdate:modelValue": m[1] || (m[1] = (w) => (n.value = w)),
                            required: "",
                          },
                          [
                            m[5] ||
                              (m[5] = createElementVNode("option", { value: "", disabled: "" }, "请选择类别", -1)),
                            (openBlock(!0),
                            createElementBlock(
                              Fragment,
                              null,
                              renderList(
                                i.categories.filter((w) => w.status === "ACTIVE"),
                                (w) => (
                                  openBlock(),
                                  createElementBlock(
                                    "option",
                                    { key: w.id, value: w.id },
                                    toDisplayString(w.name),
                                    9,
                                    shared_ii,
                                  )
                                ),
                              ),
                              128,
                            )),
                          ],
                          512,
                        ),
                        [[vModelSelect, n.value]],
                      ),
                    ]),
                    createElementVNode("label", null, [
                      m[7] || (m[7] = createTextVNode("材料日期", -1)),
                      withDirectives(
                        createElementVNode(
                          "input",
                          {
                            name: "materialDate",
                            "onUpdate:modelValue": m[2] || (m[2] = (w) => (v.value = w)),
                            type: "date",
                            required: "",
                          },
                          null,
                          512,
                        ),
                        [[vModelText, v.value]],
                      ),
                    ]),
                    createElementVNode("label", null, [
                      m[8] || (m[8] = createTextVNode("文件", -1)),
                      createElementVNode("input", { name: "file", type: "file", required: "", onChange: d }, null, 32),
                    ]),
                    createElementVNode(
                      "button",
                      { class: "primary-action", disabled: E.value },
                      toDisplayString(E.value ? "归档中…" : "扫描并追加归档"),
                      9,
                      shared_ui,
                    ),
                  ],
                  32,
                )),
                [[c, unref(g)]],
              ),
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

export default SupplementMaterialDialog;
</script>
