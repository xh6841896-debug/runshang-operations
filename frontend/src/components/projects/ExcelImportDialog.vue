<script>
/** ExcelImportDialog 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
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
  createCommentVNode,
  createVNode,
  withCtx,
  withModifiers,
  vModelCheckbox,
  apiRequest,
  resolveComponent,
  createBlock,
  unref,
  useFormFeedback,
  downloadArchive,
  resolveDirective,
  computed,
} from "../../modules/runtime.js";
import SpreadsheetLayoutButton from "../online/SpreadsheetLayoutButton.vue";
import {
  shared_Te,
  shared_Fe,
  shared_Ne,
  shared_Be,
  shared_De,
  shared_Oe,
  shared_qe,
  shared_Ae,
  shared_Me,
  shared_Ke,
} from "../../modules/resource-files-dialog.js";
const ExcelImportDialog = defineComponent({
  __name: "ExcelImportDialog",
  props: { projectId: {}, activityId: {}, kind: {}, subjectId: {} },
  emits: ["close", "saved"],
  setup(I, { emit: $ }) {
    const b = useFormFeedback(),
      o = I,
      y = computed(() => (o.kind === "ENTERPRISE" ? "/resources/imports" : `/projects/${o.projectId}/imports`)),
      r = $,
      f = ref(),
      n = ref([]),
      d = ref(),
      s = ref(!1),
      u = ref(""),
      g = ref(!1),
      a = ref(""),
      w = ref();
    function E(m) {
      ((d.value = m.target.files?.[0]), (f.value = void 0), (w.value = void 0));
    }
    async function q() {
      if (!d.value || s.value) return;
      ((s.value = !0), (u.value = ""));
      const m = new FormData();
      (m.append("file", d.value),
        o.activityId && m.append("activityId", o.activityId),
        o.kind !== "ENTERPRISE" && m.append("kind", o.kind),
        o.subjectId && m.append("subjectId", o.subjectId));
      try {
        const c = await apiRequest(y.value, { method: "POST", body: m });
        ((f.value = c), (n.value = c.rows.filter((L) => !L.error && !L.warning).map((L) => L.row)));
      } catch (c) {
        u.value = b.message(c, "导入预览失败。");
      } finally {
        s.value = !1;
      }
    }
    async function V() {
      if (!(!f.value || s.value)) {
        ((s.value = !0), (u.value = ""));
        try {
          ((w.value = await apiRequest(`${y.value}/commit`, {
            method: "POST",
            body: JSON.stringify({
              batchId: f.value.batchId,
              rows: n.value,
              duplicatesConfirmed: g.value,
              reason: a.value,
            }),
          })),
            r("saved"));
        } catch (m) {
          u.value = b.message(m, "导入提交失败，已成功行不会重复写入。");
        } finally {
          s.value = !1;
        }
      }
    }
    async function A() {
      ((s.value = !0), (u.value = ""));
      try {
        await downloadArchive(
          o.kind === "ENTERPRISE"
            ? "/resources/imports/template"
            : `/projects/${o.projectId}/export?${new URLSearchParams({ kind: o.kind, activityId: o.activityId || "", template: "true", ...(o.subjectId ? { subjectId: o.subjectId } : {}) })}`,
          "导入模板.xlsx",
        );
      } catch (m) {
        u.value = b.message(m, "模板下载失败。");
      } finally {
        s.value = !1;
      }
    }
    return (m, c) => {
      const L = resolveComponent("el-dialog"),
        B = resolveDirective("field-errors");
      return (
        openBlock(),
        createBlock(
          L,
          {
            "model-value": !0,
            title: "Excel 导入预览与确认",
            width: "min(1000px, calc(100vw - 32px))",
            "close-on-click-modal": !1,
            "close-on-press-escape": !s.value,
            "show-close": !s.value,
            onClose: c[2] || (c[2] = (k) => r("close")),
          },
          {
            default: withCtx(() => [
              c[9] ||
                (c[9] = createElementVNode(
                  "p",
                  null,
                  "支持单表 XLSX，每次最多 500 行。手机号和ID请使用文本单元格；时间使用带时区的 ISO 格式，例如 2026-09-28T09:00:00+08:00。多选题用分号分隔。",
                  -1,
                )),
              u.value
                ? (openBlock(), createElementBlock("p", shared_Te, toDisplayString(u.value), 1))
                : createCommentVNode("", !0),
              createVNode(SpreadsheetLayoutButton, { kind: I.kind }, null, 8, ["kind"]),
              withDirectives(
                (openBlock(),
                createElementBlock(
                  "form",
                  { class: "identity-form", onSubmit: withModifiers(q, ["prevent"]) },
                  [
                    createElementVNode(
                      "button",
                      { type: "button", class: "secondary-action", disabled: s.value, onClick: A },
                      "下载当前导入模板",
                      8,
                      shared_Fe,
                    ),
                    createElementVNode("label", null, [
                      c[3] || (c[3] = createTextVNode("Excel 文件", -1)),
                      createElementVNode(
                        "input",
                        { name: "file", type: "file", accept: ".xlsx", required: "", disabled: s.value, onChange: E },
                        null,
                        40,
                        shared_Ne,
                      ),
                    ]),
                    createElementVNode(
                      "button",
                      { class: "primary-action", disabled: s.value || !d.value },
                      "扫描并生成预览",
                      8,
                      shared_Be,
                    ),
                  ],
                  32,
                )),
                [[B, unref(b)]],
              ),
              f.value
                ? (openBlock(),
                  createElementBlock(
                    Fragment,
                    { key: 1 },
                    [
                      createElementVNode(
                        "p",
                        null,
                        "预览 " +
                          toDisplayString(f.value.expiresInMinutes) +
                          " 分钟内有效；红色错误行须修改文件后重新预览。",
                        1,
                      ),
                      createElementVNode("div", shared_De, [
                        createElementVNode("table", shared_Oe, [
                          createElementVNode("thead", null, [
                            createElementVNode("tr", null, [
                              c[4] || (c[4] = createElementVNode("th", null, "选择", -1)),
                              c[5] || (c[5] = createElementVNode("th", null, "行号", -1)),
                              (openBlock(!0),
                              createElementBlock(
                                Fragment,
                                null,
                                renderList(
                                  f.value.headers,
                                  (k) => (openBlock(), createElementBlock("th", { key: k }, toDisplayString(k), 1)),
                                ),
                                128,
                              )),
                              c[6] || (c[6] = createElementVNode("th", null, "校验提示", -1)),
                            ]),
                          ]),
                          createElementVNode("tbody", null, [
                            (openBlock(!0),
                            createElementBlock(
                              Fragment,
                              null,
                              renderList(
                                f.value.rows,
                                (k) => (
                                  openBlock(),
                                  createElementBlock("tr", { key: k.row }, [
                                    createElementVNode("td", null, [
                                      withDirectives(
                                        createElementVNode(
                                          "input",
                                          {
                                            name: "selected",
                                            "onUpdate:modelValue": c[0] || (c[0] = (P) => (n.value = P)),
                                            type: "checkbox",
                                            value: k.row,
                                            disabled: !!k.error || s.value,
                                            "aria-label": `选择第${k.row}行`,
                                          },
                                          null,
                                          8,
                                          shared_qe,
                                        ),
                                        [[vModelCheckbox, n.value]],
                                      ),
                                    ]),
                                    createElementVNode("td", null, toDisplayString(k.row), 1),
                                    (openBlock(!0),
                                    createElementBlock(
                                      Fragment,
                                      null,
                                      renderList(
                                        f.value.headers,
                                        (P) => (
                                          openBlock(),
                                          createElementBlock("td", { key: P }, toDisplayString(k.data[P]), 1)
                                        ),
                                      ),
                                      128,
                                    )),
                                    createElementVNode(
                                      "td",
                                      null,
                                      toDisplayString(k.error || k.warning || "校验通过"),
                                      1,
                                    ),
                                  ])
                                ),
                              ),
                              128,
                            )),
                          ]),
                        ]),
                      ]),
                      withDirectives(
                        (openBlock(),
                        createElementBlock(
                          "form",
                          { class: "identity-form", onSubmit: withModifiers(V, ["prevent"]) },
                          [
                            createElementVNode("label", shared_Ae, [
                              withDirectives(
                                createElementVNode(
                                  "input",
                                  {
                                    name: "duplicates",
                                    "onUpdate:modelValue": c[1] || (c[1] = (k) => (g.value = k)),
                                    type: "checkbox",
                                  },
                                  null,
                                  512,
                                ),
                                [[vModelCheckbox, g.value]],
                              ),
                              c[7] || (c[7] = createTextVNode("已核对所选重复提示，确认保留", -1)),
                            ]),
                            createElementVNode(
                              "button",
                              { class: "primary-action", disabled: s.value || !n.value.length },
                              "确认导入所选 " + toDisplayString(n.value.length) + " 行",
                              9,
                              shared_Me,
                            ),
                          ],
                          32,
                        )),
                        [[B, unref(b)]],
                      ),
                    ],
                    64,
                  ))
                : createCommentVNode("", !0),
              w.value
                ? (openBlock(),
                  createElementBlock("section", shared_Ke, [
                    c[8] || (c[8] = createElementVNode("h3", null, "逐行导入结果", -1)),
                    createElementVNode(
                      "p",
                      null,
                      "成功 " +
                        toDisplayString(w.value.filter((k) => k.success).length) +
                        " 行；失败 " +
                        toDisplayString(w.value.filter((k) => !k.success).length) +
                        " 行。",
                      1,
                    ),
                    createElementVNode("ul", null, [
                      (openBlock(!0),
                      createElementBlock(
                        Fragment,
                        null,
                        renderList(
                          w.value,
                          (k) => (
                            openBlock(),
                            createElementBlock(
                              "li",
                              { key: k.row },
                              "第 " +
                                toDisplayString(k.row) +
                                " 行：" +
                                toDisplayString(k.success ? "已成功保存" : k.error),
                              1,
                            )
                          ),
                        ),
                        128,
                      )),
                    ]),
                  ]))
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

export default ExcelImportDialog;
</script>
