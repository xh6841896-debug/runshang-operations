<script>
/** EvaluationFeedbackDialog 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/ProjectDetailView.css";
import {
  ref,
  defineComponent,
  openBlock,
  createElementBlock,
  createElementVNode,
  toDisplayString,
  createCommentVNode,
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
  apiRequest,
} from "../../modules/runtime.js";
import { shared_wv, shared_xv } from "../../modules/project-detail-view.js";
const EvaluationFeedbackDialog = defineComponent({
  __name: "EvaluationFeedbackDialog",
  props: { projectId: {}, activityId: {}, surveyId: {} },
  emits: ["close", "saved"],
  setup(i, { emit: h }) {
    const g = useFormFeedback(),
      f = i,
      p = h,
      a = ref({ feedbackDate: "", channel: "", notes: "", reason: "" }),
      n = ref(!1),
      v = ref("");
    async function y() {
      if (!n.value) {
        ((n.value = !0), (v.value = ""));
        try {
          (await apiRequest(`/projects/${f.projectId}/activities/${f.activityId}/surveys/${f.surveyId}/feedback`, {
            method: "POST",
            body: JSON.stringify(a.value),
          }),
            p("saved"));
        } catch (I) {
          v.value = g.message(I, "反馈记录保存失败。");
        } finally {
          n.value = !1;
        }
      }
    }
    return (I, E) => {
      const j = resolveComponent("el-dialog"),
        d = resolveDirective("field-errors");
      return (
        openBlock(),
        createBlock(
          j,
          {
            "model-value": !0,
            title: "登记评价线下反馈",
            width: "min(550px, calc(100vw - 32px))",
            "close-on-click-modal": !1,
            "close-on-press-escape": !n.value,
            "show-close": !n.value,
            onClose: E[3] || (E[3] = ($) => p("close")),
          },
          {
            default: withCtx(() => [
              withDirectives(
                (openBlock(),
                createElementBlock(
                  "form",
                  { class: "identity-form", onSubmit: withModifiers(y, ["prevent"]) },
                  [
                    v.value
                      ? (openBlock(), createElementBlock("p", shared_wv, toDisplayString(v.value), 1))
                      : createCommentVNode("", !0),
                    createElementVNode("label", null, [
                      E[4] || (E[4] = createTextVNode("反馈日期", -1)),
                      withDirectives(
                        createElementVNode(
                          "input",
                          {
                            name: "feedbackDate",
                            "onUpdate:modelValue": E[0] || (E[0] = ($) => (a.value.feedbackDate = $)),
                            type: "date",
                            required: "",
                          },
                          null,
                          512,
                        ),
                        [[vModelText, a.value.feedbackDate]],
                      ),
                    ]),
                    createElementVNode("label", null, [
                      E[5] || (E[5] = createTextVNode("反馈方式", -1)),
                      withDirectives(
                        createElementVNode(
                          "input",
                          {
                            name: "channel",
                            "onUpdate:modelValue": E[1] || (E[1] = ($) => (a.value.channel = $)),
                            maxlength: "100",
                            required: "",
                          },
                          null,
                          512,
                        ),
                        [[vModelText, a.value.channel]],
                      ),
                    ]),
                    createElementVNode("label", null, [
                      E[6] || (E[6] = createTextVNode("反馈对象及内容", -1)),
                      withDirectives(
                        createElementVNode(
                          "textarea",
                          {
                            name: "notes",
                            "onUpdate:modelValue": E[2] || (E[2] = ($) => (a.value.notes = $)),
                            maxlength: "2000",
                            required: "",
                          },
                          null,
                          512,
                        ),
                        [[vModelText, a.value.notes]],
                      ),
                    ]),
                    createElementVNode(
                      "button",
                      { class: "primary-action", disabled: n.value },
                      "保存反馈记录",
                      8,
                      shared_xv,
                    ),
                  ],
                  32,
                )),
                [[d, unref(g)]],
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

export default EvaluationFeedbackDialog;
</script>
