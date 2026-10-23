<script>
/** ProjectIndicatorsPanel 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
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
  computed,
  onMounted,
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
  normalizeClass,
  createVNode,
  usePreferredPageSize,
  downloadArchive,
} from "../../modules/runtime.js";
import { u as He } from "../../modules/appearance.js";
import { u as Te } from "../../modules/operation-message.js";
import { _ as ce } from "../../modules/page-state.js";
import { _ as be } from "../../modules/app-icon.js";
import { _ as Oe } from "../../modules/component-options.js";
import { P as Ve } from "../../modules/pagination-control.js";
import { e as he } from "../../modules/execution-api.js";
import { S as ut } from "../../modules/resource-files-dialog.js";
import {
  shared_yt,
  shared_rt,
  shared_bs,
  shared_gs,
  shared_$s,
  shared_js,
  shared_Cs,
  shared_Is,
  shared_Es,
  shared_ws,
  shared_xs,
  shared_Ss,
  shared_Ts,
  shared_As,
  shared_hs,
  shared_Ns,
  shared__s,
  shared_Ds,
  shared_Vs,
  shared_Us,
  shared_Os,
  shared_Ps,
  shared_Rs,
  shared_Ms,
  shared_Ls,
  shared_qs,
  shared_zs,
  shared_Bs,
  shared_Fs,
} from "../../modules/project-detail-view.js";
const ProjectIndicatorsPanelDefinition = defineComponent({
  __name: "ProjectIndicatorsPanel",
  props: { project: {} },
  setup(i) {
    const h = useFormFeedback(),
      g = i,
      f = He(),
      p = computed(() => f.value === "linear"),
      a = ref(),
      n = ref(0),
      v = usePreferredPageSize(),
      y = ref(!1),
      I = ref(""),
      E = Te(),
      j = ref(!1),
      d = ref(),
      $ = ref(!1),
      x = ref(""),
      m = () => ({
        revision: 0,
        name: "",
        unit: "",
        target: 0,
        actual: 0,
        calculation: "",
        explanation: "",
        reason: "",
      }),
      k = ref(m()),
      c = shared_rt(y);
    let w = !0;
    const C = computed(() => g.project.canManage && g.project.status === "ACTIVE");
    async function S() {
      ((y.value = !0), (I.value = ""), (a.value = void 0));
      try {
        const O = await shared_yt((A) => he.indicators(g.project.id, A, v.value), n.value, v.value, w ? c() : void 0);
        ((a.value = O.data), (n.value = O.page), (w = !1));
      } catch (O) {
        I.value = h.message(O, "指标加载失败。");
      } finally {
        y.value = !1;
      }
    }
    function R(O) {
      ((d.value = O),
        (k.value = O
          ? {
              revision: O.revision,
              name: O.name,
              unit: O.unit,
              target: O.target,
              actual: O.actual,
              calculation: O.calculation,
              explanation: O.explanation,
              reason: "",
            }
          : m()),
        (x.value = ""),
        (j.value = !0));
    }
    async function r() {
      if (!$.value) {
        (($.value = !0), (x.value = ""));
        try {
          (await he.indicator(g.project.id, d.value?.id, k.value),
            (j.value = !1),
            (E.value = "指标及填报依据已保存。"),
            await S());
        } catch (O) {
          x.value = h.message(O, "指标保存失败。");
        } finally {
          $.value = !1;
        }
      }
    }
    async function z() {
      ((y.value = !0), (I.value = ""));
      try {
        await downloadArchive(`/projects/${g.project.id}/export?kind=INDICATORS`, "项目指标.xlsx");
      } catch (O) {
        I.value = h.message(O, "指标导出失败。");
      } finally {
        y.value = !1;
      }
    }
    onMounted(S);
    function V(O, A) {
      ((n.value = O), (v.value = A), S());
    }
    return (O, A) => {
      const _ = resolveComponent("el-dialog"),
        K = resolveDirective("field-errors");
      return (
        openBlock(),
        createElementBlock(
          "section",
          { class: "execution-section project-module", "aria-busy": y.value },
          [
            createElementVNode("header", shared_gs, [
              createElementVNode("h2", shared_$s, [
                createVNode(be, { name: "chart", size: 20 }),
                A[10] || (A[10] = createTextVNode("项目指标", -1)),
              ]),
              createElementVNode("div", shared_js, [
                createVNode(ut, { kind: "INDICATORS" }),
                createElementVNode(
                  "button",
                  { class: "secondary-action", disabled: y.value, onClick: z },
                  "导出指标",
                  8,
                  shared_Cs,
                ),
                C.value
                  ? (openBlock(),
                    createElementBlock(
                      "button",
                      { key: 0, class: "primary-action", onClick: A[0] || (A[0] = (Z) => R()) },
                      "新增指标",
                    ))
                  : createCommentVNode("", !0),
              ]),
            ]),
            y.value
              ? (openBlock(), createBlock(ce, { key: 0, kind: "loading", title: "正在读取指标" }))
              : I.value
                ? (openBlock(),
                  createBlock(
                    ce,
                    { key: 1, kind: "error", title: "指标加载失败", description: I.value },
                    {
                      default: withCtx(() => [
                        createElementVNode("button", { class: "secondary-action", onClick: S }, "重试"),
                      ]),
                      _: 1,
                    },
                    8,
                    ["description"],
                  ))
                : a.value && !a.value.items.length
                  ? (openBlock(),
                    createBlock(
                      ce,
                      {
                        key: 2,
                        kind: "empty",
                        title: "暂无项目指标",
                        description: "明确目标值、统计口径和填报依据，便于对照实际完成情况。",
                      },
                      {
                        default: withCtx(() => [
                          C.value
                            ? (openBlock(),
                              createElementBlock(
                                "button",
                                { key: 0, class: "secondary-action", onClick: A[1] || (A[1] = (Z) => R()) },
                                "新增项目指标",
                              ))
                            : createCommentVNode("", !0),
                        ]),
                        _: 1,
                      },
                    ))
                  : a.value
                    ? (openBlock(),
                      createElementBlock(
                        Fragment,
                        { key: 3 },
                        [
                          p.value
                            ? (openBlock(),
                              createElementBlock("ul", shared_Is, [
                                (openBlock(!0),
                                createElementBlock(
                                  Fragment,
                                  null,
                                  renderList(
                                    a.value.items,
                                    (Z) => (
                                      openBlock(),
                                      createElementBlock(
                                        "li",
                                        {
                                          key: Z.id,
                                          id: "record-" + Z.id,
                                          class: normalizeClass({ "focused-record": unref(c)() === Z.id }),
                                        },
                                        [
                                          createElementVNode("div", shared_ws, [
                                            createElementVNode("strong", null, toDisplayString(Z.name), 1),
                                            createElementVNode("small", null, toDisplayString(Z.unit), 1),
                                            createElementVNode("details", null, [
                                              A[13] ||
                                                (A[13] = createElementVNode("summary", null, "统计口径与填报依据", -1)),
                                              createElementVNode("dl", null, [
                                                createElementVNode("div", null, [
                                                  A[11] || (A[11] = createElementVNode("dt", null, "统计口径", -1)),
                                                  createElementVNode("dd", null, toDisplayString(Z.calculation), 1),
                                                ]),
                                                createElementVNode("div", null, [
                                                  A[12] || (A[12] = createElementVNode("dt", null, "填报依据", -1)),
                                                  createElementVNode(
                                                    "dd",
                                                    null,
                                                    toDisplayString(Z.explanation || "尚未填报"),
                                                    1,
                                                  ),
                                                ]),
                                              ]),
                                            ]),
                                          ]),
                                          createElementVNode("div", shared_xs, [
                                            createElementVNode("div", null, [
                                              A[14] || (A[14] = createElementVNode("span", null, "完成值", -1)),
                                              createElementVNode("strong", null, toDisplayString(Z.actual), 1),
                                            ]),
                                            createElementVNode("div", null, [
                                              A[15] || (A[15] = createElementVNode("span", null, "目标值", -1)),
                                              createElementVNode("strong", null, toDisplayString(Z.target), 1),
                                            ]),
                                            Z.target > 0
                                              ? (openBlock(),
                                                createElementBlock("p", shared_Ss, [
                                                  createElementVNode(
                                                    "progress",
                                                    {
                                                      value: Z.actual,
                                                      max: Z.target,
                                                      "aria-label": Z.name + "完成进度",
                                                    },
                                                    null,
                                                    8,
                                                    shared_Ts,
                                                  ),
                                                  createElementVNode(
                                                    "span",
                                                    {
                                                      class: normalizeClass({ "execution-risk": Z.actual < Z.target }),
                                                    },
                                                    toDisplayString(((Z.actual / Z.target) * 100).toFixed(1)) + "%",
                                                    3,
                                                  ),
                                                ]))
                                              : (openBlock(), createElementBlock("p", shared_As, "无需计算完成率")),
                                          ]),
                                          C.value
                                            ? (openBlock(),
                                              createElementBlock(
                                                "button",
                                                { key: 0, class: "identity-link", onClick: (ie) => R(Z) },
                                                "维护指标",
                                                8,
                                                shared_hs,
                                              ))
                                            : createCommentVNode("", !0),
                                        ],
                                        10,
                                        shared_Es,
                                      )
                                    ),
                                  ),
                                  128,
                                )),
                              ]))
                            : (openBlock(),
                              createElementBlock("div", shared_Ns, [
                                createElementVNode("table", shared__s, [
                                  createElementVNode("thead", null, [
                                    createElementVNode("tr", null, [
                                      A[16] || (A[16] = createElementVNode("th", null, "指标 / 统计口径", -1)),
                                      A[17] || (A[17] = createElementVNode("th", null, "完成 / 目标", -1)),
                                      A[18] || (A[18] = createElementVNode("th", null, "填报依据", -1)),
                                      C.value
                                        ? (openBlock(), createElementBlock("th", shared_Ds, "操作"))
                                        : createCommentVNode("", !0),
                                    ]),
                                  ]),
                                  createElementVNode("tbody", null, [
                                    (openBlock(!0),
                                    createElementBlock(
                                      Fragment,
                                      null,
                                      renderList(
                                        a.value.items,
                                        (Z) => (
                                          openBlock(),
                                          createElementBlock(
                                            "tr",
                                            {
                                              key: Z.id,
                                              id: "record-" + Z.id,
                                              class: normalizeClass({ "focused-record": unref(c)() === Z.id }),
                                            },
                                            [
                                              createElementVNode("td", null, [
                                                createElementVNode("strong", null, toDisplayString(Z.name), 1),
                                                createElementVNode("small", null, toDisplayString(Z.calculation), 1),
                                              ]),
                                              createElementVNode("td", null, [
                                                createTextVNode(
                                                  toDisplayString(Z.actual) +
                                                    " / " +
                                                    toDisplayString(Z.target) +
                                                    " " +
                                                    toDisplayString(Z.unit),
                                                  1,
                                                ),
                                                createElementVNode(
                                                  "small",
                                                  null,
                                                  toDisplayString(
                                                    Z.target > 0
                                                      ? `${((Z.actual / Z.target) * 100).toFixed(1)}%`
                                                      : "无需计算完成率",
                                                  ),
                                                  1,
                                                ),
                                                Z.actual < Z.target
                                                  ? (openBlock(), createElementBlock("small", shared_Us, "指标未达标"))
                                                  : createCommentVNode("", !0),
                                              ]),
                                              createElementVNode(
                                                "td",
                                                shared_Os,
                                                toDisplayString(Z.explanation || "尚未填报"),
                                                1,
                                              ),
                                              C.value
                                                ? (openBlock(),
                                                  createElementBlock("td", shared_Ps, [
                                                    createElementVNode(
                                                      "button",
                                                      { class: "identity-link", onClick: (ie) => R(Z) },
                                                      "维护指标",
                                                      8,
                                                      shared_Rs,
                                                    ),
                                                  ]))
                                                : createCommentVNode("", !0),
                                            ],
                                            10,
                                            shared_Vs,
                                          )
                                        ),
                                      ),
                                      128,
                                    )),
                                  ]),
                                ]),
                              ])),
                          createVNode(
                            Ve,
                            { page: n.value, "page-size": unref(v), total: a.value.total, busy: y.value, onChange: V },
                            null,
                            8,
                            ["page", "page-size", "total", "busy"],
                          ),
                        ],
                        64,
                      ))
                    : createCommentVNode("", !0),
            j.value
              ? (openBlock(),
                createBlock(
                  _,
                  {
                    key: 4,
                    "model-value": !0,
                    title: d.value ? "维护项目指标" : "新增项目指标",
                    width: "min(640px, calc(100vw - 32px))",
                    "close-on-click-modal": !1,
                    "close-on-press-escape": !$.value,
                    "show-close": !$.value,
                    onClose: A[9] || (A[9] = (Z) => (j.value = !1)),
                  },
                  {
                    default: withCtx(() => [
                      withDirectives(
                        (openBlock(),
                        createElementBlock(
                          "form",
                          { class: "identity-form", onSubmit: withModifiers(r, ["prevent"]) },
                          [
                            x.value
                              ? (openBlock(), createElementBlock("p", shared_Ms, toDisplayString(x.value), 1))
                              : createCommentVNode("", !0),
                            createElementVNode("label", null, [
                              A[19] || (A[19] = createTextVNode("指标名称", -1)),
                              withDirectives(
                                createElementVNode(
                                  "input",
                                  {
                                    name: "name",
                                    "onUpdate:modelValue": A[2] || (A[2] = (Z) => (k.value.name = Z)),
                                    required: "",
                                    maxlength: "100",
                                  },
                                  null,
                                  512,
                                ),
                                [[vModelText, k.value.name]],
                              ),
                            ]),
                            createElementVNode("div", shared_Ls, [
                              createElementVNode("label", null, [
                                A[20] || (A[20] = createTextVNode("单位", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      name: "unit",
                                      "onUpdate:modelValue": A[3] || (A[3] = (Z) => (k.value.unit = Z)),
                                      required: "",
                                      maxlength: "30",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelText, k.value.unit]],
                                ),
                              ]),
                              createElementVNode("label", null, [
                                A[21] || (A[21] = createTextVNode("目标值", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      name: "target",
                                      "onUpdate:modelValue": A[4] || (A[4] = (Z) => (k.value.target = Z)),
                                      type: "number",
                                      required: "",
                                      min: "0",
                                      max: "999999999.999",
                                      step: "0.001",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelText, k.value.target, void 0, { number: !0 }]],
                                ),
                              ]),
                              createElementVNode("label", null, [
                                A[22] || (A[22] = createTextVNode("完成值", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      name: "actual",
                                      "onUpdate:modelValue": A[5] || (A[5] = (Z) => (k.value.actual = Z)),
                                      type: "number",
                                      required: "",
                                      min: "0",
                                      max: "999999999.999",
                                      step: "0.001",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelText, k.value.actual, void 0, { number: !0 }]],
                                ),
                              ]),
                            ]),
                            createElementVNode("label", null, [
                              A[23] || (A[23] = createTextVNode("统计口径", -1)),
                              withDirectives(
                                createElementVNode(
                                  "textarea",
                                  {
                                    name: "calculation",
                                    "onUpdate:modelValue": A[6] || (A[6] = (Z) => (k.value.calculation = Z)),
                                    required: "",
                                    maxlength: "1000",
                                    rows: "2",
                                  },
                                  null,
                                  512,
                                ),
                                [[vModelText, k.value.calculation]],
                              ),
                            ]),
                            createElementVNode("label", null, [
                              A[24] || (A[24] = createTextVNode("填报依据", -1)),
                              withDirectives(
                                createElementVNode(
                                  "textarea",
                                  {
                                    name: "explanation",
                                    "onUpdate:modelValue": A[7] || (A[7] = (Z) => (k.value.explanation = Z)),
                                    required: k.value.actual > 0,
                                    maxlength: "3000",
                                    rows: "3",
                                  },
                                  null,
                                  8,
                                  shared_qs,
                                ),
                                [[vModelText, k.value.explanation]],
                              ),
                            ]),
                            createElementVNode("div", shared_zs, [
                              createElementVNode(
                                "button",
                                {
                                  type: "button",
                                  class: "secondary-action",
                                  disabled: $.value,
                                  onClick: A[8] || (A[8] = (Z) => (j.value = !1)),
                                },
                                "取消",
                                8,
                                shared_Bs,
                              ),
                              createElementVNode(
                                "button",
                                { class: "primary-action", disabled: $.value },
                                toDisplayString($.value ? "保存中…" : "保存指标"),
                                9,
                                shared_Fs,
                              ),
                            ]),
                          ],
                          32,
                        )),
                        [[K, unref(h)]],
                      ),
                    ]),
                    _: 1,
                  },
                  8,
                  ["title", "close-on-press-escape", "show-close"],
                ))
              : createCommentVNode("", !0),
          ],
          8,
          shared_bs,
        )
      );
    };
  },
});
const ProjectIndicatorsPanel = Oe(ProjectIndicatorsPanelDefinition, [["__scopeId", "data-v-e641dd2f"]]);

export default ProjectIndicatorsPanel;
</script>
