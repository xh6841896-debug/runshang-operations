<script>
/** SpreadsheetLayoutButton 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/ResourceFilesDialog.css";
import {
  defineComponent,
  ref,
  openBlock,
  createElementBlock,
  createElementVNode,
  createTextVNode,
  withDirectives,
  Fragment,
  renderList,
  toDisplayString,
  vModelText,
  createCommentVNode,
  createVNode,
  withCtx,
  withModifiers,
  vModelCheckbox,
  apiRequest,
  resolveComponent,
} from "../../modules/runtime.js";
import { _ as z } from "../../modules/component-options.js";
import {
  shared__e,
  shared_he,
  shared_$e,
  shared_Ie,
  shared_we,
  shared_xe,
  shared_Ee,
  shared_Re,
  shared_Ce,
  shared_Ue,
  shared_Le,
  shared_Se,
  shared_je,
} from "../../modules/resource-files-dialog.js";
const SpreadsheetLayoutButtonDefinition = defineComponent({
  __name: "SpreadsheetLayoutButton",
  props: { kind: {} },
  setup(I) {
    const $ = I,
      b = ref(!1),
      o = ref(!1),
      y = ref(""),
      r = ref();
    async function f() {
      ((b.value = !0), (o.value = !0), (y.value = ""));
      try {
        const s = await apiRequest(`/spreadsheet-layouts/${$.kind}`),
          u = new Map(s.configuration.columns.map((g) => [g.key, g]));
        ((s.configuration.columns = [
          ...s.configuration.columns.filter((g) => s.fields.includes(g.key)),
          ...s.fields.filter((g) => !u.has(g)).map((g) => ({ key: g, label: g, width: 24, enabled: !0 })),
        ]),
          (r.value = s));
      } catch (s) {
        y.value = s instanceof Error ? s.message : "配置读取失败";
      } finally {
        o.value = !1;
      }
    }
    function n(s, u) {
      const g = r.value.configuration.columns,
        a = s + u;
      a < 0 || a >= g.length || ([g[s], g[a]] = [g[a], g[s]]);
    }
    async function d() {
      if (!(!r.value || o.value)) {
        ((o.value = !0), (y.value = ""));
        try {
          (await apiRequest(`/spreadsheet-layouts/${$.kind}`, {
            method: "PUT",
            body: JSON.stringify({ revision: r.value.revision, configuration: r.value.configuration }),
          }),
            (b.value = !1));
        } catch (s) {
          y.value = s instanceof Error ? s.message : "保存失败";
        } finally {
          o.value = !1;
        }
      }
    }
    return (s, u) => {
      const g = resolveComponent("el-dialog");
      return (
        openBlock(),
        createElementBlock(
          Fragment,
          null,
          [
            createElementVNode("button", { type: "button", class: "secondary-action", onClick: f }, "配置表格模板"),
            createVNode(
              g,
              {
                modelValue: b.value,
                "onUpdate:modelValue": u[3] || (u[3] = (a) => (b.value = a)),
                title: "导入与导出模板",
                width: "min(860px, calc(100vw - 24px))",
                "close-on-click-modal": !1,
                "show-close": !o.value,
              },
              {
                default: withCtx(() => [
                  u[8] ||
                    (u[8] = createElementVNode(
                      "p",
                      null,
                      "调整列名、顺序、显示和尺寸，保存后应用于本账号同类模板及导出。必需列不能隐藏；下载新模板后再填写。",
                      -1,
                    )),
                  y.value
                    ? (openBlock(), createElementBlock("p", shared__e, toDisplayString(y.value), 1))
                    : createCommentVNode("", !0),
                  r.value
                    ? (openBlock(),
                      createElementBlock(
                        "form",
                        { key: 1, class: "spreadsheet-layout", onSubmit: withModifiers(d, ["prevent"]) },
                        [
                          createElementVNode("div", shared_he, [
                            createElementVNode("label", null, [
                              u[4] || (u[4] = createTextVNode("正文行高（磅）", -1)),
                              withDirectives(
                                createElementVNode(
                                  "input",
                                  {
                                    "onUpdate:modelValue":
                                      u[0] || (u[0] = (a) => (r.value.configuration.rowHeight = a)),
                                    type: "number",
                                    min: "22",
                                    max: "80",
                                    required: "",
                                  },
                                  null,
                                  512,
                                ),
                                [[vModelText, r.value.configuration.rowHeight, void 0, { number: !0 }]],
                              ),
                            ]),
                            createElementVNode("label", null, [
                              u[5] || (u[5] = createTextVNode("表头行高（磅）", -1)),
                              withDirectives(
                                createElementVNode(
                                  "input",
                                  {
                                    "onUpdate:modelValue":
                                      u[1] || (u[1] = (a) => (r.value.configuration.headerHeight = a)),
                                    type: "number",
                                    min: "26",
                                    max: "80",
                                    required: "",
                                  },
                                  null,
                                  512,
                                ),
                                [[vModelText, r.value.configuration.headerHeight, void 0, { number: !0 }]],
                              ),
                            ]),
                          ]),
                          createElementVNode("div", shared_$e, [
                            createElementVNode("table", shared_Ie, [
                              u[6] ||
                                (u[6] = createElementVNode(
                                  "thead",
                                  null,
                                  [
                                    createElementVNode("tr", null, [
                                      createElementVNode("th", null, "显示"),
                                      createElementVNode("th", null, "字段"),
                                      createElementVNode("th", null, "列标题"),
                                      createElementVNode("th", null, "列宽"),
                                      createElementVNode("th", null, "顺序"),
                                    ]),
                                  ],
                                  -1,
                                )),
                              createElementVNode("tbody", null, [
                                (openBlock(!0),
                                createElementBlock(
                                  Fragment,
                                  null,
                                  renderList(
                                    r.value.configuration.columns,
                                    (a, w) => (
                                      openBlock(),
                                      createElementBlock("tr", { key: a.key }, [
                                        createElementVNode("td", null, [
                                          withDirectives(
                                            createElementVNode(
                                              "input",
                                              {
                                                "onUpdate:modelValue": (E) => (a.enabled = E),
                                                type: "checkbox",
                                                disabled: r.value.required.includes(a.key),
                                                "aria-label": `显示${a.key}`,
                                              },
                                              null,
                                              8,
                                              shared_we,
                                            ),
                                            [[vModelCheckbox, a.enabled]],
                                          ),
                                        ]),
                                        createElementVNode(
                                          "td",
                                          null,
                                          toDisplayString(a.key) +
                                            toDisplayString(r.value.required.includes(a.key) ? " *" : ""),
                                          1,
                                        ),
                                        createElementVNode("td", null, [
                                          withDirectives(
                                            createElementVNode(
                                              "input",
                                              {
                                                "onUpdate:modelValue": (E) => (a.label = E),
                                                required: "",
                                                maxlength: "100",
                                                "aria-label": `${a.key}列标题`,
                                              },
                                              null,
                                              8,
                                              shared_xe,
                                            ),
                                            [[vModelText, a.label]],
                                          ),
                                        ]),
                                        createElementVNode("td", null, [
                                          withDirectives(
                                            createElementVNode(
                                              "input",
                                              {
                                                "onUpdate:modelValue": (E) => (a.width = E),
                                                type: "number",
                                                min: "8",
                                                max: "80",
                                                required: "",
                                                "aria-label": `${a.key}列宽`,
                                              },
                                              null,
                                              8,
                                              shared_Ee,
                                            ),
                                            [[vModelText, a.width, void 0, { number: !0 }]],
                                          ),
                                        ]),
                                        createElementVNode("td", null, [
                                          createElementVNode("div", shared_Re, [
                                            createElementVNode(
                                              "button",
                                              {
                                                type: "button",
                                                class: "identity-link",
                                                disabled: w === 0,
                                                onClick: (E) => n(w, -1),
                                              },
                                              "上移",
                                              8,
                                              shared_Ce,
                                            ),
                                            createElementVNode(
                                              "button",
                                              {
                                                type: "button",
                                                class: "identity-link",
                                                disabled: w === r.value.configuration.columns.length - 1,
                                                onClick: (E) => n(w, 1),
                                              },
                                              "下移",
                                              8,
                                              shared_Ue,
                                            ),
                                          ]),
                                        ]),
                                      ])
                                    ),
                                  ),
                                  128,
                                )),
                              ]),
                            ]),
                          ]),
                          u[7] ||
                            (u[7] = createElementVNode(
                              "p",
                              null,
                              "长内容自动换行并增高行高；手机号和编号按文本保存。问卷题目列随具体问卷生成。",
                              -1,
                            )),
                          createElementVNode("div", shared_Le, [
                            createElementVNode(
                              "button",
                              {
                                type: "button",
                                class: "secondary-action",
                                disabled: o.value,
                                onClick: u[2] || (u[2] = (a) => (b.value = !1)),
                              },
                              "取消",
                              8,
                              shared_Se,
                            ),
                            createElementVNode(
                              "button",
                              { class: "primary-action", disabled: o.value },
                              toDisplayString(o.value ? "正在保存…" : "保存模板"),
                              9,
                              shared_je,
                            ),
                          ]),
                        ],
                        32,
                      ))
                    : createCommentVNode("", !0),
                ]),
                _: 1,
              },
              8,
              ["modelValue", "show-close"],
            ),
          ],
          64,
        )
      );
    };
  },
});
const SpreadsheetLayoutButton = z(SpreadsheetLayoutButtonDefinition, [["__scopeId", "data-v-d718dff2"]]);

export default SpreadsheetLayoutButton;
</script>
