<script>
/** RegistrationFieldInput 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/RegistrationFieldInput.css";
import {
  defineComponent,
  openBlock,
  createElementBlock,
  createElementVNode,
  createTextVNode,
  toDisplayString,
  createCommentVNode,
  Fragment,
  renderList,
  computed,
} from "../../modules/runtime.js";
import { _ as C } from "../../modules/component-options.js";
import {
  shared_V,
  shared_I,
  shared_q,
  shared_P,
  shared_S,
  shared_x,
  shared_B,
  shared_D,
  shared_$,
  shared_p,
} from "../../modules/registration-field-input.js";
const RegistrationFieldInputDefinition = defineComponent({
  __name: "RegistrationFieldInput",
  props: { field: {}, modelValue: {}, name: {}, disabled: { type: Boolean } },
  emits: ["update:modelValue"],
  setup(e, { emit: t }) {
    const a = e,
      n = t,
      r = computed(() => a.name || `field-${a.field.id}`),
      o = computed(() => (typeof a.modelValue == "string" ? a.modelValue : ""));
    function v(s) {
      n("update:modelValue", s.target.value);
    }
    function R(s, f) {
      const l = Array.isArray(a.modelValue) ? a.modelValue : [];
      n("update:modelValue", f ? [...l, s] : l.filter((g) => g !== s));
    }
    const N = computed(
      () => ({ PHONE: "tel", EMAIL: "email", NUMBER: "number", DATE: "date" })[a.field.type] || "text",
    );
    return (s, f) => (
      openBlock(),
      createElementBlock("div", shared_V, [
        e.field.type === "RADIO" || e.field.type === "CHECKBOX"
          ? (openBlock(),
            createElementBlock(
              "fieldset",
              { key: 0, disabled: e.disabled },
              [
                createElementVNode("legend", null, [
                  createTextVNode(toDisplayString(e.field.label), 1),
                  e.field.required
                    ? (openBlock(), createElementBlock("span", shared_q, " *"))
                    : createCommentVNode("", !0),
                ]),
                (openBlock(!0),
                createElementBlock(
                  Fragment,
                  null,
                  renderList(
                    e.field.options,
                    (l) => (
                      openBlock(),
                      createElementBlock("label", { key: l, class: "registration-option" }, [
                        createElementVNode(
                          "input",
                          {
                            type: e.field.type === "RADIO" ? "radio" : "checkbox",
                            name: r.value,
                            value: l,
                            checked:
                              e.field.type === "RADIO"
                                ? o.value === l
                                : Array.isArray(e.modelValue) && e.modelValue.includes(l),
                            required:
                              e.field.required &&
                              (e.field.type === "RADIO" || !Array.isArray(e.modelValue) || !e.modelValue.length),
                            onChange: (g) =>
                              e.field.type === "RADIO" ? n("update:modelValue", l) : R(l, g.target.checked),
                          },
                          null,
                          40,
                          shared_P,
                        ),
                        createTextVNode(toDisplayString(l), 1),
                      ])
                    ),
                  ),
                  128,
                )),
              ],
              8,
              shared_I,
            ))
          : (openBlock(),
            createElementBlock(
              Fragment,
              { key: 1 },
              [
                createElementVNode(
                  "label",
                  { for: r.value },
                  [
                    createTextVNode(toDisplayString(e.field.label), 1),
                    e.field.required
                      ? (openBlock(), createElementBlock("span", shared_x, " *"))
                      : createCommentVNode("", !0),
                  ],
                  8,
                  shared_S,
                ),
                e.field.type === "TEXTAREA"
                  ? (openBlock(),
                    createElementBlock(
                      "textarea",
                      {
                        key: 0,
                        id: r.value,
                        name: r.value,
                        "aria-label": e.field.label,
                        value: o.value,
                        required: e.field.required,
                        placeholder: e.field.placeholder,
                        disabled: e.disabled,
                        maxlength: "1000",
                        rows: "3",
                        onInput: v,
                      },
                      null,
                      40,
                      shared_B,
                    ))
                  : e.field.type === "SELECT"
                    ? (openBlock(),
                      createElementBlock(
                        "select",
                        {
                          key: 1,
                          id: r.value,
                          name: r.value,
                          "aria-label": e.field.label,
                          value: o.value,
                          required: e.field.required,
                          disabled: e.disabled,
                          onChange: v,
                        },
                        [
                          f[0] || (f[0] = createElementVNode("option", { value: "" }, "请选择", -1)),
                          (openBlock(!0),
                          createElementBlock(
                            Fragment,
                            null,
                            renderList(
                              e.field.options,
                              (l) => (
                                openBlock(),
                                createElementBlock("option", { key: l, value: l }, toDisplayString(l), 9, shared_$)
                              ),
                            ),
                            128,
                          )),
                        ],
                        40,
                        shared_D,
                      ))
                    : (openBlock(),
                      createElementBlock(
                        "input",
                        {
                          key: 2,
                          id: r.value,
                          name: r.value,
                          "aria-label": e.field.label,
                          type: N.value,
                          value: o.value,
                          placeholder: e.field.placeholder,
                          required: e.field.required,
                          disabled: e.disabled,
                          maxlength:
                            e.field.id === "enterpriseName"
                              ? 160
                              : ["name", "position"].includes(e.field.id)
                                ? 100
                                : e.field.type === "PHONE"
                                  ? 11
                                  : 1e3,
                          pattern: e.field.type === "PHONE" ? "1[3-9][0-9]{9}" : void 0,
                          title: e.field.type === "PHONE" ? "请输入11位手机号" : void 0,
                          step: e.field.type === "NUMBER" ? "any" : void 0,
                          onInput: v,
                        },
                        null,
                        40,
                        shared_p,
                      )),
              ],
              64,
            )),
      ])
    );
  },
});
const RegistrationFieldInput = C(RegistrationFieldInputDefinition, [["__scopeId", "data-v-90e0b80a"]]);

export default RegistrationFieldInput;
</script>
