<script>
/** WorkProgressDialog 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/ProjectDetailView.css";
import {
  ref,
  watch,
  defineComponent,
  openBlock,
  createElementBlock,
  Fragment,
  renderList,
  createElementVNode,
  toDisplayString,
  createCommentVNode,
  computed,
  createBlock,
  withCtx,
  withDirectives,
  unref,
  withModifiers,
  createTextVNode,
  vModelSelect,
  vModelText,
  vModelCheckbox,
  useFormFeedback,
  resolveComponent,
  resolveDirective,
} from "../../modules/runtime.js";
import { s as it, e as he } from "../../modules/execution-api.js";
import {
  shared_Nn,
  shared__n,
  shared_Dn,
  shared_Vn,
  shared_Un,
  shared_On,
  shared_Pn,
  shared_Rn,
} from "../../modules/project-detail-view.js";
const WorkProgressDialog = defineComponent({
  __name: "WorkProgressDialog",
  props: { projectId: {}, work: {}, canManage: { type: Boolean } },
  emits: ["close", "saved"],
  setup(i, { emit: h }) {
    const g = useFormFeedback(),
      f = i,
      p = h,
      a = ["COMPLETED", "CANCELLED"].includes(f.work.status),
      n = ref(a ? "NOT_STARTED" : f.work.status),
      v = ref(a ? 0 : f.work.progress),
      y = ref(f.work.result),
      I = ref(""),
      E = ref(!1),
      j = ref(""),
      d = ref(!1),
      $ = computed(() => a || n.value === "CANCELLED"),
      x = computed(() =>
        Object.keys(it).filter((k) =>
          a
            ? k === "NOT_STARTED"
            : (k !== "CANCELLED" || (f.canManage && f.work.kind === "EXECUTION")) &&
              (k !== "BLOCKED" || ["TASK", "ISSUE"].includes(f.work.kind)),
        ),
      );
    watch(n, (k) => {
      k === "COMPLETED" ? (v.value = 100) : k === "NOT_STARTED" ? (v.value = 0) : v.value === 100 && (v.value = 99);
    });
    async function m() {
      if (!(E.value || ($.value && !d.value))) {
        ((E.value = !0), (j.value = ""));
        try {
          (await he.progress(f.projectId, f.work.id, {
            revision: f.work.revision,
            status: n.value,
            progress: v.value,
            result: y.value,
            reason: I.value,
          }),
            p("saved"));
        } catch (k) {
          j.value = g.message(k, "进度提交失败，请刷新核对后重试。");
        } finally {
          E.value = !1;
        }
      }
    }
    return (k, c) => {
      const w = resolveComponent("el-dialog"),
        C = resolveDirective("field-errors");
      return (
        openBlock(),
        createBlock(
          w,
          {
            "model-value": !0,
            title: unref(a) ? "重新开启执行记录" : "更新执行进度",
            width: "min(560px, calc(100vw - 32px))",
            "close-on-click-modal": !1,
            "close-on-press-escape": !E.value,
            "show-close": !E.value,
            onClose: c[5] || (c[5] = (S) => p("close")),
          },
          {
            default: withCtx(() => [
              withDirectives(
                (openBlock(),
                createElementBlock(
                  "form",
                  { class: "identity-form", "aria-busy": E.value, onSubmit: withModifiers(m, ["prevent"]) },
                  [
                    createElementVNode("p", null, toDisplayString(i.work.name), 1),
                    j.value
                      ? (openBlock(), createElementBlock("p", shared__n, toDisplayString(j.value), 1))
                      : createCommentVNode("", !0),
                    createElementVNode("label", null, [
                      c[6] || (c[6] = createTextVNode("执行状态", -1)),
                      withDirectives(
                        createElementVNode(
                          "select",
                          { name: "status", "onUpdate:modelValue": c[0] || (c[0] = (S) => (n.value = S)) },
                          [
                            (openBlock(!0),
                            createElementBlock(
                              Fragment,
                              null,
                              renderList(
                                x.value,
                                (S) => (
                                  openBlock(),
                                  createElementBlock(
                                    "option",
                                    { key: S, value: S },
                                    toDisplayString(unref(it)[S]),
                                    9,
                                    shared_Dn,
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
                      c[7] || (c[7] = createTextVNode("进度（%）", -1)),
                      withDirectives(
                        createElementVNode(
                          "input",
                          {
                            name: "progress",
                            "onUpdate:modelValue": c[1] || (c[1] = (S) => (v.value = S)),
                            type: "number",
                            required: "",
                            min: "0",
                            max: ["IN_PROGRESS", "BLOCKED"].includes(n.value) ? 99 : 100,
                            step: "1",
                            readonly: ["NOT_STARTED", "COMPLETED"].includes(n.value),
                          },
                          null,
                          8,
                          shared_Vn,
                        ),
                        [[vModelText, v.value, void 0, { number: !0 }]],
                      ),
                    ]),
                    createElementVNode("label", null, [
                      c[8] || (c[8] = createTextVNode("执行结果", -1)),
                      withDirectives(
                        createElementVNode(
                          "textarea",
                          {
                            name: "result",
                            "onUpdate:modelValue": c[2] || (c[2] = (S) => (y.value = S)),
                            maxlength: "3000",
                            rows: "3",
                          },
                          null,
                          512,
                        ),
                        [[vModelText, y.value]],
                      ),
                    ]),
                    $.value
                      ? (openBlock(),
                        createElementBlock("label", shared_Un, [
                          withDirectives(
                            createElementVNode(
                              "input",
                              {
                                name: "confirmed",
                                "onUpdate:modelValue": c[3] || (c[3] = (S) => (d.value = S)),
                                required: "",
                                type: "checkbox",
                              },
                              null,
                              512,
                            ),
                            [[vModelCheckbox, d.value]],
                          ),
                          createTextVNode("确认" + toDisplayString(unref(a) ? "重新开启此记录" : "取消此事项"), 1),
                        ]))
                      : createCommentVNode("", !0),
                    createElementVNode("div", shared_On, [
                      createElementVNode(
                        "button",
                        {
                          type: "button",
                          class: "secondary-action",
                          disabled: E.value,
                          onClick: c[4] || (c[4] = (S) => p("close")),
                        },
                        "返回",
                        8,
                        shared_Pn,
                      ),
                      createElementVNode(
                        "button",
                        { class: "primary-action", disabled: E.value || ($.value && !d.value) },
                        toDisplayString(E.value ? "提交中…" : "保存进度"),
                        9,
                        shared_Rn,
                      ),
                    ]),
                  ],
                  40,
                  shared_Nn,
                )),
                [[C, unref(g)]],
              ),
            ]),
            _: 1,
          },
          8,
          ["title", "close-on-press-escape", "show-close"],
        )
      );
    };
  },
});

export default WorkProgressDialog;
</script>
