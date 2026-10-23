<script>
/** OperationReason 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../styles/online/ResourceFilesDialog.css";
import {
  defineComponent,
  useModel,
  ref,
  watch,
  openBlock,
  createElementBlock,
  createElementVNode,
  createTextVNode,
  withDirectives,
  Fragment,
  renderList,
  toDisplayString,
  vModelSelect,
  vModelText,
  createCommentVNode,
  mergeModels,
} from "../modules/runtime.js";
import { _ as z } from "../modules/component-options.js";
import { shared_be, shared_ge } from "../modules/resource-files-dialog.js";
const OperationReasonDefinition = defineComponent({
  __name: "OperationReason",
  props: mergeModels({ options: {} }, { modelValue: { required: !0 }, modelModifiers: {} }),
  emits: ["update:modelValue"],
  setup(I) {
    const $ = useModel(I, "modelValue"),
      o = I.options.find((f) => $.value === f || $.value.startsWith(`${f}；`)),
      y = ref(o || ($.value ? "其他" : "")),
      r = ref(o ? $.value.slice(o.length).replace(/^；/, "") : $.value);
    return (
      watch([y, r], () => {
        $.value = y.value ? [y.value === "其他" ? "" : y.value, r.value.trim()].filter(Boolean).join("；") : "";
      }),
      (f, n) => (
        openBlock(),
        createElementBlock("div", shared_be, [
          createElementVNode("label", null, [
            n[4] || (n[4] = createTextVNode("变更原因（选填）", -1)),
            withDirectives(
              createElementVNode(
                "select",
                { "onUpdate:modelValue": n[0] || (n[0] = (d) => (y.value = d)) },
                [
                  n[2] || (n[2] = createElementVNode("option", { value: "" }, "不填写", -1)),
                  (openBlock(!0),
                  createElementBlock(
                    Fragment,
                    null,
                    renderList(
                      I.options,
                      (d) => (openBlock(), createElementBlock("option", { key: d }, toDisplayString(d), 1)),
                    ),
                    128,
                  )),
                  n[3] || (n[3] = createElementVNode("option", null, "其他", -1)),
                ],
                512,
              ),
              [[vModelSelect, y.value]],
            ),
          ]),
          y.value
            ? (openBlock(),
              createElementBlock("label", shared_ge, [
                n[5] || (n[5] = createTextVNode("补充说明（选填）", -1)),
                withDirectives(
                  createElementVNode(
                    "input",
                    { "onUpdate:modelValue": n[1] || (n[1] = (d) => (r.value = d)), maxlength: "500" },
                    null,
                    512,
                  ),
                  [[vModelText, r.value]],
                ),
              ]))
            : createCommentVNode("", !0),
        ])
      )
    );
  },
});
const OperationReason = z(OperationReasonDefinition, [["__scopeId", "data-v-316a358c"]]);

export default OperationReason;
</script>
