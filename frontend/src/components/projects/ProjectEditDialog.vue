<script>
/** ProjectEditDialog 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/ProjectDetailView.css";
import {
  ref,
  defineComponent,
  openBlock,
  createElementBlock,
  Fragment,
  createElementVNode,
  toDisplayString,
  createCommentVNode,
  computed,
  onMounted,
  createBlock,
  withCtx,
  withDirectives,
  unref,
  withModifiers,
  createTextVNode,
  vModelCheckbox,
  useFormFeedback,
  resolveComponent,
  resolveDirective,
  createVNode,
} from "../../modules/runtime.js";
import { _ as Vt } from "../../modules/project-details-fields.js";
import { p as Ue } from "../../modules/project-api.js";
import { u as Be } from "../../modules/form-exit.js";
import {
  shared_ga,
  shared_$a,
  shared_ja,
  shared_Ca,
  shared_Ia,
  shared_Ea,
  shared_wa,
} from "../../modules/project-detail-view.js";
const ProjectEditDialog = defineComponent({
  __name: "ProjectEditDialog",
  props: { project: {} },
  emits: ["close", "saved"],
  setup(i, { emit: h }) {
    const g = useFormFeedback(),
      f = i,
      p = h,
      a = f.project,
      n = ref({
        name: a.name,
        departmentId: a.departmentId,
        managerId: a.managerId,
        serviceUnit: a.serviceUnit,
        region: a.region,
        targetAudience: a.targetAudience,
        objective: a.objective,
        startDate: a.startDate?.length === 10 ? a.startDate + "T00:00" : a.startDate?.slice(0, 16) || null,
        endDate: a.endDate?.length === 10 ? a.endDate + "T00:00" : a.endDate?.slice(0, 16) || null,
      }),
      v = ref(),
      y = ref(!1),
      I = ref(""),
      E = ref(""),
      j = ref(!1),
      d = computed(() => n.value.managerId !== a.managerId);
    async function $() {
      ((I.value = ""), (y.value = !0));
      try {
        v.value = await Ue.options(a.id);
      } catch (k) {
        I.value = g.message(k, "负责人目录加载失败。");
      } finally {
        y.value = !1;
      }
    }
    const { requestClose: x } = Be(
      () => n.value,
      () => p("close"),
    );
    async function m() {
      if (!y.value) {
        ((I.value = ""), (y.value = !0));
        try {
          (await Ue.update(
            a.id,
            { ...n.value, startDate: n.value.startDate || null, endDate: n.value.endDate || null },
            a.revision,
            E.value,
          ),
            p("saved"));
        } catch (k) {
          I.value = g.message(k, "保存失败，请核对后重试。");
        } finally {
          y.value = !1;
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
              "before-close": unref(x),
              "model-value": !0,
              title: "编辑项目草稿",
              width: "min(760px, calc(100vw - 32px))",
              "close-on-click-modal": !1,
              "close-on-press-escape": !y.value,
              "show-close": !y.value,
              onClose: c[3] || (c[3] = (S) => p("close")),
            },
            {
              default: withCtx(() => [
                withDirectives(
                  (openBlock(),
                  createElementBlock(
                    "form",
                    { class: "identity-form", "aria-busy": y.value, onSubmit: withModifiers(m, ["prevent"]) },
                    [
                      I.value
                        ? (openBlock(),
                          createElementBlock("p", shared_$a, [
                            createTextVNode(toDisplayString(I.value) + " ", 1),
                            v.value
                              ? createCommentVNode("", !0)
                              : (openBlock(),
                                createElementBlock(
                                  "button",
                                  { key: 0, type: "button", class: "identity-link", onClick: $ },
                                  "重试",
                                )),
                          ]))
                        : createCommentVNode("", !0),
                      !v.value && y.value
                        ? (openBlock(), createElementBlock("p", shared_ja, "正在读取负责人目录…"))
                        : createCommentVNode("", !0),
                      v.value
                        ? (openBlock(),
                          createElementBlock(
                            Fragment,
                            { key: 2 },
                            [
                              createVNode(
                                Vt,
                                {
                                  modelValue: n.value,
                                  "onUpdate:modelValue": c[0] || (c[0] = (S) => (n.value = S)),
                                  options: v.value,
                                  editing: "",
                                },
                                null,
                                8,
                                ["modelValue", "options"],
                              ),
                              d.value
                                ? (openBlock(),
                                  createElementBlock("label", shared_Ca, [
                                    withDirectives(
                                      createElementVNode(
                                        "input",
                                        {
                                          name: "confirmed",
                                          "onUpdate:modelValue": c[1] || (c[1] = (S) => (j.value = S)),
                                          type: "checkbox",
                                          required: "",
                                        },
                                        null,
                                        512,
                                      ),
                                      [[vModelCheckbox, j.value]],
                                    ),
                                    c[4] || (c[4] = createTextVNode("确认转交项目负责人", -1)),
                                  ]))
                                : createCommentVNode("", !0),
                              createElementVNode("div", shared_Ia, [
                                createElementVNode(
                                  "button",
                                  {
                                    type: "button",
                                    class: "secondary-action",
                                    disabled: y.value,
                                    onClick: c[2] || (c[2] = (...S) => unref(x) && unref(x)(...S)),
                                  },
                                  "取消",
                                  8,
                                  shared_Ea,
                                ),
                                createElementVNode(
                                  "button",
                                  { class: "primary-action", disabled: y.value || (d.value && !j.value) },
                                  toDisplayString(y.value ? "保存中…" : "保存项目"),
                                  9,
                                  shared_wa,
                                ),
                              ]),
                            ],
                            64,
                          ))
                        : createCommentVNode("", !0),
                    ],
                    40,
                    shared_ga,
                  )),
                  [[C, unref(g)]],
                ),
              ]),
              _: 1,
            },
            8,
            ["before-close", "close-on-press-escape", "show-close"],
          )
        );
      }
    );
  },
});

export default ProjectEditDialog;
</script>
