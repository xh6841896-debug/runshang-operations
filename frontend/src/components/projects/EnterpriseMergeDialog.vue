<script>
/** EnterpriseMergeDialog 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/ResourcesView.css";
import {
  defineComponent,
  openBlock,
  createElementBlock,
  createElementVNode,
  unref,
  Fragment,
  renderList,
  toDisplayString,
  createBlock,
  withCtx,
  ref,
  resolveComponent,
  createVNode,
  createCommentVNode,
  createTextVNode,
  apiRequest,
  withDirectives,
  vModelCheckbox,
  withModifiers,
  useFormFeedback,
  resolveDirective,
} from "../../modules/runtime.js";
import { O as je } from "../../modules/resource-files-dialog.js";
import { R as Je } from "../../modules/resource-picker.js";
import { shared_As, shared_Bs, shared_qs, shared_Ls } from "../../modules/resources-view.js";
const EnterpriseMergeDialog = defineComponent({
  __name: "EnterpriseMergeDialog",
  props: { source: {} },
  emits: ["close", "saved"],
  setup(n, { emit: q }) {
    const p = useFormFeedback(),
      m = n,
      E = q,
      x = ref(null),
      b = ref(),
      k = ref(!1),
      $ = ref(""),
      _ = ref(""),
      f = ref(!1);
    async function I() {
      if (!(!x.value || k.value)) {
        ((k.value = !0), ($.value = ""), (f.value = !1));
        try {
          b.value = await apiRequest(`/resources/${m.source.id}/merge-preview?targetId=${x.value}`);
        } catch (L) {
          $.value = p.message(L, "合并预览失败。");
        } finally {
          k.value = !1;
        }
      }
    }
    async function R() {
      if (!(!b.value || k.value || !f.value)) {
        ((k.value = !0), ($.value = ""));
        try {
          (await apiRequest(`/resources/${m.source.id}/merge`, {
            method: "POST",
            body: JSON.stringify({
              targetId: b.value.target.id,
              sourceRevision: b.value.source.revision,
              targetRevision: b.value.target.revision,
              expectedUsageCount: b.value.usageCount,
              reason: _.value,
              confirmed: f.value,
            }),
          }),
            E("saved"));
        } catch (L) {
          $.value = p.message(L, "企业合并失败。");
        } finally {
          k.value = !1;
        }
      }
    }
    return (L, w) => {
      const j = resolveComponent("el-dialog"),
        h = resolveDirective("field-errors");
      return (
        openBlock(),
        createBlock(
          j,
          {
            "model-value": !0,
            title: "企业合并影响确认",
            width: "min(700px, calc(100vw - 32px))",
            "close-on-click-modal": !1,
            "close-on-press-escape": !k.value,
            "show-close": !k.value,
            onClose: w[4] || (w[4] = (y) => E("close")),
          },
          {
            default: withCtx(() => [
              createElementVNode("p", null, "来源：" + toDisplayString(n.source.name) + "。合并后保留历史记录。", 1),
              $.value
                ? (openBlock(), createElementBlock("p", shared_As, toDisplayString($.value), 1))
                : createCommentVNode("", !0),
              createVNode(
                Je,
                {
                  modelValue: x.value,
                  "onUpdate:modelValue": [
                    w[0] || (w[0] = (y) => (x.value = y)),
                    w[1] ||
                      (w[1] = (y) => {
                        ((b.value = void 0), (f.value = !1));
                      }),
                  ],
                  kind: "ENTERPRISE",
                  label: "目标企业",
                },
                null,
                8,
                ["modelValue"],
              ),
              createElementVNode(
                "button",
                { class: "secondary-action", disabled: k.value || !x.value || x.value === n.source.id, onClick: I },
                "预览影响范围",
                8,
                shared_Bs,
              ),
              b.value
                ? withDirectives(
                    (openBlock(),
                    createElementBlock(
                      "form",
                      { key: 1, class: "identity-form", onSubmit: withModifiers(R, ["prevent"]) },
                      [
                        createElementVNode(
                          "p",
                          null,
                          "合并到 " +
                            toDisplayString(b.value.target.name) +
                            "，影响 " +
                            toDisplayString(b.value.usageCount) +
                            " 条使用记录。",
                          1,
                        ),
                        createElementVNode("ul", null, [
                          (openBlock(!0),
                          createElementBlock(
                            Fragment,
                            null,
                            renderList(
                              b.value.projects,
                              (y) => (
                                openBlock(),
                                createElementBlock(
                                  "li",
                                  { key: y.id },
                                  toDisplayString(y.name) + "：" + toDisplayString(y.usages) + " 条",
                                  1,
                                )
                              ),
                            ),
                            128,
                          )),
                        ]),
                        createVNode(
                          je,
                          {
                            modelValue: _.value,
                            "onUpdate:modelValue": w[2] || (w[2] = (y) => (_.value = y)),
                            options: ["重复企业档案", "名称变更", "人工核实合并"],
                          },
                          null,
                          8,
                          ["modelValue"],
                        ),
                        createElementVNode("label", shared_qs, [
                          withDirectives(
                            createElementVNode(
                              "input",
                              {
                                name: "confirmed",
                                "onUpdate:modelValue": w[3] || (w[3] = (y) => (f.value = y)),
                                required: "",
                                type: "checkbox",
                              },
                              null,
                              512,
                            ),
                            [[vModelCheckbox, f.value]],
                          ),
                          w[5] || (w[5] = createTextVNode("已核对来源、目标及影响项目，确认合并", -1)),
                        ]),
                        createElementVNode(
                          "button",
                          { class: "primary-action", disabled: k.value || !f.value },
                          "确认合并",
                          8,
                          shared_Ls,
                        ),
                      ],
                      32,
                    )),
                    [[h, unref(p)]],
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

export default EnterpriseMergeDialog;
</script>
