<script>
/** ProjectTypeEditor 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/TemplatesView-Owi0ZxG-.css";
import {
  defineComponent,
  watch,
  createBlock,
  resolveDynamicComponent,
  unref,
  ElDialog,
  withCtx,
  reactive,
  ref,
  openBlock,
  createElementBlock,
  toDisplayString,
  createCommentVNode,
  withDirectives,
  createElementVNode,
  createTextVNode,
  vModelText,
  Fragment,
  renderList,
  vModelCheckbox,
  vModelSelect,
  withModifiers,
  useFormFeedback,
  nextTick,
  resolveDirective,
} from "../../modules/runtime.js";
import { m as N, c as P, t as H } from "../../modules/project-api.js";
import { u as re } from "../../modules/form-exit.js";
import {
  shared_ve,
  shared_me,
  shared_pe,
  shared_ye,
  shared_be,
  shared_fe,
  shared__e,
  shared_ke,
  shared_Ce,
  shared_he,
} from "../../modules/templates-view.js";
const ProjectTypeEditor = defineComponent({
  __name: "ProjectTypeEditor",
  props: { record: {}, embedded: { type: Boolean } },
  emits: ["close", "saved"],
  setup(b, { emit: R }) {
    const T = useFormFeedback(),
      x = b,
      w = R,
      n = reactive({
        code: "",
        name: "",
        description: "",
        status: "ACTIVE",
        sortOrder: 0,
        revision: void 0,
        modules: [],
        confirmationRole: "SYSTEM_ADMIN",
      });
    x.record && Object.assign(n, x.record, { modules: [...(x.record.modules || [])] });
    const { requestClose: C } = re(
        () => n,
        () => w("close"),
      ),
      c = ref(!1),
      f = ref(""),
      _ = ref();
    watch(
      () => [...n.modules],
      (i, l) => {
        l.includes("activities") && !i.includes("activities")
          ? (n.modules = i.filter((u) => u === "enterpriseService"))
          : l.includes("roster") && !i.includes("roster")
            ? (n.modules = i.filter((u) => u !== "attendance"))
            : (i.some((u) => ["lecturers", "roster", "attendance", "evaluation"].includes(u)) &&
                !i.includes("activities") &&
                n.modules.push("activities"),
              i.includes("attendance") && !i.includes("roster") && n.modules.push("roster"));
      },
    );
    async function V() {
      if (!c.value) {
        ((c.value = !0), (f.value = ""));
        try {
          const i = await H.saveType(x.record?.id, { ...n, reason: "" });
          w("saved", i);
        } catch (i) {
          ((f.value = T.message(i, "保存失败，请重试。")),
            await nextTick(),
            Object.keys(T.errors.value).length || _.value?.focus());
        } finally {
          c.value = !1;
        }
      }
    }
    return (i, l) => {
      const u = resolveDirective("field-errors");
      return (
        openBlock(),
        createBlock(
          resolveDynamicComponent(b.embedded ? "section" : unref(ElDialog)),
          {
            "before-close": unref(C),
            "append-to-body": "",
            "model-value": !0,
            title: b.record ? "编辑项目类型" : "新建项目类型",
            width: "min(620px, calc(100vw - 32px))",
            "close-on-click-modal": !1,
            "close-on-press-escape": !c.value,
            "show-close": !c.value,
            onClose: l[5] || (l[5] = (d) => w("close")),
          },
          {
            default: withCtx(() => [
              b.embedded
                ? (openBlock(),
                  createElementBlock("h3", shared_ve, toDisplayString(b.record ? "编辑项目类型" : "新建项目类型"), 1))
                : createCommentVNode("", !0),
              withDirectives(
                (openBlock(),
                createElementBlock(
                  "form",
                  { class: "identity-form", "aria-busy": c.value, onSubmit: withModifiers(V, ["prevent"]) },
                  [
                    f.value
                      ? (openBlock(),
                        createElementBlock(
                          "p",
                          {
                            key: 0,
                            ref_key: "errorBox",
                            ref: _,
                            role: "alert",
                            tabindex: "-1",
                            class: "identity-error",
                          },
                          toDisplayString(f.value),
                          513,
                        ))
                      : createCommentVNode("", !0),
                    createElementVNode("label", null, [
                      l[6] || (l[6] = createTextVNode("类型名称", -1)),
                      withDirectives(
                        createElementVNode(
                          "input",
                          {
                            name: "name",
                            "onUpdate:modelValue": l[0] || (l[0] = (d) => (n.name = d)),
                            required: "",
                            maxlength: "100",
                          },
                          null,
                          512,
                        ),
                        [[vModelText, n.name]],
                      ),
                    ]),
                    createElementVNode("fieldset", shared_pe, [
                      l[7] || (l[7] = createElementVNode("legend", null, "默认模块", -1)),
                      (openBlock(!0),
                      createElementBlock(
                        Fragment,
                        null,
                        renderList(
                          unref(N),
                          (d, h) => (
                            openBlock(),
                            createElementBlock("label", { key: h, class: "project-check" }, [
                              withDirectives(
                                createElementVNode(
                                  "input",
                                  {
                                    name: "modules",
                                    "onUpdate:modelValue": l[1] || (l[1] = (g) => (n.modules = g)),
                                    type: "checkbox",
                                    value: h,
                                  },
                                  null,
                                  8,
                                  shared_ye,
                                ),
                                [[vModelCheckbox, n.modules]],
                              ),
                              createTextVNode(toDisplayString(d), 1),
                            ])
                          ),
                        ),
                        128,
                      )),
                    ]),
                    createElementVNode("label", null, [
                      l[8] || (l[8] = createTextVNode("默认确认角色", -1)),
                      withDirectives(
                        createElementVNode(
                          "select",
                          {
                            name: "confirmationRole",
                            "onUpdate:modelValue": l[2] || (l[2] = (d) => (n.confirmationRole = d)),
                          },
                          [
                            (openBlock(!0),
                            createElementBlock(
                              Fragment,
                              null,
                              renderList(
                                unref(P),
                                (d, h) => (
                                  openBlock(),
                                  createElementBlock("option", { key: h, value: h }, toDisplayString(d), 9, shared_be)
                                ),
                              ),
                              128,
                            )),
                          ],
                          512,
                        ),
                        [[vModelSelect, n.confirmationRole]],
                      ),
                    ]),
                    createElementVNode("div", null, [
                      createElementVNode("div", shared_fe, [
                        createElementVNode("label", null, [
                          l[10] || (l[10] = createTextVNode("使用状态", -1)),
                          withDirectives(
                            createElementVNode(
                              "select",
                              { name: "status", "onUpdate:modelValue": l[3] || (l[3] = (d) => (n.status = d)) },
                              [
                                ...(l[9] ||
                                  (l[9] = [
                                    createElementVNode("option", { value: "ACTIVE" }, "启用", -1),
                                    createElementVNode("option", { value: "DISABLED" }, "停用", -1),
                                  ])),
                              ],
                              512,
                            ),
                            [[vModelSelect, n.status]],
                          ),
                        ]),
                      ]),
                    ]),
                    b.record && n.status === "DISABLED"
                      ? (openBlock(), createElementBlock("p", shared__e, "停用后不能用于新建项目，已有项目保持不变。"))
                      : createCommentVNode("", !0),
                    createElementVNode("div", shared_ke, [
                      createElementVNode(
                        "button",
                        {
                          type: "button",
                          class: "secondary-action",
                          disabled: c.value,
                          onClick: l[4] || (l[4] = (...d) => unref(C) && unref(C)(...d)),
                        },
                        "取消",
                        8,
                        shared_Ce,
                      ),
                      createElementVNode(
                        "button",
                        { class: "primary-action", disabled: c.value },
                        toDisplayString(c.value ? "保存中…" : "保存类型"),
                        9,
                        shared_he,
                      ),
                    ]),
                  ],
                  40,
                  shared_me,
                )),
                [[u, unref(T)]],
              ),
            ]),
            _: 1,
          },
          40,
          ["before-close", "title", "close-on-press-escape", "show-close"],
        )
      );
    };
  },
});

export default ProjectTypeEditor;
</script>
