<script>
/** EvaluationQuestionsEditor 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/ProjectDetailView.css";
import {
  defineComponent,
  openBlock,
  createElementBlock,
  Fragment,
  renderList,
  createElementVNode,
  toDisplayString,
  createCommentVNode,
  withDirectives,
  createTextVNode,
  vModelSelect,
  vModelText,
  vModelCheckbox,
  useModel,
  mergeModels,
} from "../../modules/runtime.js";
import {
  shared_cv,
  shared_pv,
  shared_mv,
  shared_yv,
  shared_fv,
  shared_kv,
  shared_bv,
  shared_gv,
  shared_$v,
  shared_jv,
  shared_Cv,
  shared_Iv,
} from "../../modules/project-detail-view.js";
const EvaluationQuestionsEditor = defineComponent({
  __name: "EvaluationQuestionsEditor",
  props: mergeModels({ fieldPrefix: { default: "questions" } }, { modelValue: { required: !0 }, modelModifiers: {} }),
  emits: ["update:modelValue"],
  setup(i) {
    const h = useModel(i, "modelValue");
    function g(p, a) {
      p.options = a.target.value
        .split(
          `
`,
        )
        .map((n) => n.trim())
        .filter(Boolean);
    }
    function f() {
      let p = h.value.length + 1;
      for (; h.value.some((a) => a.code === `Q${p}`); ) p++;
      h.value.push({ code: `Q${p}`, title: "", type: "SCORE", required: !0, options: [] });
    }
    return (p, a) => (
      openBlock(),
      createElementBlock("section", null, [
        createElementVNode("div", shared_cv, [
          a[0] || (a[0] = createElementVNode("h3", null, "评价题目", -1)),
          createElementVNode(
            "button",
            { type: "button", class: "secondary-action", disabled: h.value.length >= 50, onClick: f },
            "添加题目",
            8,
            shared_pv,
          ),
        ]),
        h.value.length
          ? createCommentVNode("", !0)
          : (openBlock(), createElementBlock("p", shared_mv, "暂无预设题目。")),
        (openBlock(!0),
        createElementBlock(
          Fragment,
          null,
          renderList(
            h.value,
            (n, v) => (
              openBlock(),
              createElementBlock("fieldset", { key: v, class: "project-preset-row" }, [
                createElementVNode("legend", null, "题目 " + toDisplayString(v + 1), 1),
                createElementVNode("div", shared_yv, [
                  createElementVNode("label", null, [
                    a[1] || (a[1] = createTextVNode("题目编码", -1)),
                    withDirectives(
                      createElementVNode(
                        "input",
                        {
                          name: `${i.fieldPrefix}[${v}].code`,
                          "onUpdate:modelValue": (y) => (n.code = y),
                          required: "",
                          maxlength: "32",
                          pattern: "[A-Za-z][A-Za-z0-9_-]{0,31}",
                        },
                        null,
                        8,
                        shared_fv,
                      ),
                      [[vModelText, n.code]],
                    ),
                  ]),
                  createElementVNode("label", null, [
                    a[3] || (a[3] = createTextVNode("题型", -1)),
                    withDirectives(
                      createElementVNode(
                        "select",
                        {
                          name: `${i.fieldPrefix}[${v}].type`,
                          "onUpdate:modelValue": (y) => (n.type = y),
                          onChange: (y) => (n.options = []),
                        },
                        [
                          ...(a[2] ||
                            (a[2] = [
                              createElementVNode("option", { value: "SCORE" }, "评分（1—5分）", -1),
                              createElementVNode("option", { value: "SINGLE" }, "单选", -1),
                              createElementVNode("option", { value: "MULTI" }, "多选", -1),
                              createElementVNode("option", { value: "TEXT" }, "文本", -1),
                            ])),
                        ],
                        40,
                        shared_kv,
                      ),
                      [[vModelSelect, n.type]],
                    ),
                  ]),
                ]),
                createElementVNode("label", null, [
                  a[4] || (a[4] = createTextVNode("题目", -1)),
                  withDirectives(
                    createElementVNode(
                      "input",
                      {
                        name: `${i.fieldPrefix}[${v}].title`,
                        "onUpdate:modelValue": (y) => (n.title = y),
                        required: "",
                        maxlength: "200",
                      },
                      null,
                      8,
                      shared_bv,
                    ),
                    [[vModelText, n.title]],
                  ),
                ]),
                ["SINGLE", "MULTI"].includes(n.type)
                  ? (openBlock(),
                    createElementBlock("label", shared_gv, [
                      a[5] || (a[5] = createTextVNode("选项（每行一项，最多20项）", -1)),
                      createElementVNode(
                        "textarea",
                        {
                          name: `${i.fieldPrefix}[${v}].options`,
                          value: n.options.join(`
`),
                          required: "",
                          rows: "4",
                          onChange: (y) => g(n, y),
                        },
                        null,
                        40,
                        shared_$v,
                      ),
                    ]))
                  : createCommentVNode("", !0),
                createElementVNode("label", shared_jv, [
                  withDirectives(
                    createElementVNode(
                      "input",
                      {
                        name: `${i.fieldPrefix}[${v}].required`,
                        "onUpdate:modelValue": (y) => (n.required = y),
                        type: "checkbox",
                      },
                      null,
                      8,
                      shared_Cv,
                    ),
                    [[vModelCheckbox, n.required]],
                  ),
                  a[6] || (a[6] = createTextVNode("必答", -1)),
                ]),
                createElementVNode(
                  "button",
                  { type: "button", class: "identity-link", onClick: (y) => h.value.splice(v, 1) },
                  "删除此题",
                  8,
                  shared_Iv,
                ),
              ])
            ),
          ),
          128,
        )),
      ])
    );
  },
});

export default EvaluationQuestionsEditor;
</script>
