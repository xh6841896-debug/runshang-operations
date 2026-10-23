<script>
/** TemplatesView 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../styles/online/TemplatesView-Owi0ZxG-.css";
import {
  defineComponent,
  watch,
  createBlock,
  unref,
  withCtx,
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
  vModelSelect,
  onMounted,
  createVNode,
  normalizeClass,
  computed,
  ApiError,
  resolveComponent,
} from "../modules/runtime.js";
import { W as ne } from "../modules/workspace-page-header.js";
import { _ as M } from "../modules/app-icon.js";
import { u as ie } from "../modules/appearance.js";
import { u as de } from "../modules/operation-message.js";
import { m as N, c as P, t as H } from "../modules/project-api.js";
import { _ as ue } from "../modules/recycle-action.js";
import { _ as L } from "../modules/page-state.js";
import { _ as ce } from "../modules/component-options.js";
import ProjectTypeEditor from "../components/projects/ProjectTypeEditor.vue";
import {
  shared_$e,
  shared_Te,
  shared_we,
  shared_Ee,
  shared_xe,
  shared_Ve,
  shared_Se,
  shared_Ae,
  shared_De,
  shared_Ie,
  shared_Me,
  shared_Be,
  shared_je,
  shared_Le,
  shared_Re,
  shared_ze,
  shared_Ne,
  shared_Pe,
  shared_Ue,
  shared_Fe,
  shared_Oe,
  shared_qe,
  shared_Ye,
  shared_We,
  shared_He,
  shared_Je,
  shared_Ge,
  shared_Ke,
  shared_Qe,
  shared_Xe,
  shared_Ze,
} from "../modules/templates-view.js";
const TemplatesViewDefinition = defineComponent({
  __name: "TemplatesView",
  props: { embedded: { type: Boolean } },
  emits: ["changed", "editingChange"],
  setup(b, { emit: R }) {
    const T = R,
      x = ie(),
      w = computed(() => x.value === "linear"),
      n = ref(""),
      C = ref(""),
      c = computed(() =>
        f.value.types.filter(
          (v) =>
            (!C.value || v.status === C.value) &&
            (v.name + " " + (v.description || "")).toLowerCase().includes(n.value.trim().toLowerCase()),
        ),
      ),
      f = ref({ types: [], templates: [] }),
      _ = ref(!0),
      V = ref(""),
      i = ref(!1),
      l = de(),
      u = ref(),
      d = ref(!1),
      h = ref();
    watch(d, (v) => T("editingChange", v));
    async function g() {
      ((_.value = !0), (V.value = ""), (i.value = !1));
      try {
        f.value = await H.overview();
      } catch (v) {
        ((i.value = v instanceof ApiError && v.status === 403),
          (V.value = v instanceof ApiError ? v.message : "无法读取项目类型，请重试。"));
      } finally {
        _.value = !1;
      }
    }
    function I(v) {
      ((h.value = v), (d.value = !0));
    }
    async function J() {
      ((d.value = !1), (l.value = "项目类型已保存。"), T("changed"), await g());
    }
    return (
      onMounted(g),
      (v, a) => {
        const G = resolveComponent("el-popover");
        return (
          openBlock(),
          createElementBlock(
            "div",
            { class: normalizeClass(["project-page", { "type-directory": w.value }]) },
            [
              w.value && !b.embedded && !d.value
                ? (openBlock(),
                  createBlock(
                    ne,
                    { key: 0, title: "项目类型", subtitle: "定义新项目采用的模块与确认规则。" },
                    {
                      actions: withCtx(() => [
                        createElementVNode(
                          "button",
                          { class: "secondary-action", disabled: _.value, onClick: g },
                          [createVNode(M, { name: "refresh", size: 16 }), a[7] || (a[7] = createTextVNode("刷新", -1))],
                          8,
                          shared_$e,
                        ),
                        createElementVNode(
                          "button",
                          {
                            class: "primary-action",
                            disabled: _.value || i.value,
                            onClick: a[0] || (a[0] = (t) => I()),
                          },
                          [
                            createVNode(M, { name: "plus", size: 16 }),
                            a[8] || (a[8] = createTextVNode("新建项目类型", -1)),
                          ],
                          8,
                          shared_Te,
                        ),
                      ]),
                      _: 1,
                    },
                  ))
                : d.value
                  ? createCommentVNode("", !0)
                  : (openBlock(),
                    createElementBlock("header", shared_we, [
                      b.embedded
                        ? createCommentVNode("", !0)
                        : (openBlock(),
                          createElementBlock("div", shared_Ee, [
                            ...(a[9] || (a[9] = [createElementVNode("h1", null, "项目类型", -1)])),
                          ])),
                      createElementVNode("div", shared_xe, [
                        createElementVNode(
                          "button",
                          {
                            class: "primary-action",
                            disabled: _.value || i.value,
                            onClick: a[1] || (a[1] = (t) => I()),
                          },
                          "新建项目类型",
                          8,
                          shared_Ve,
                        ),
                        createElementVNode(
                          "button",
                          { class: "secondary-action", disabled: _.value, onClick: g },
                          "刷新",
                          8,
                          shared_Se,
                        ),
                      ]),
                    ])),
              _.value
                ? (openBlock(), createBlock(L, { key: 2, kind: "loading", title: "正在读取项目类型" }))
                : V.value
                  ? (openBlock(),
                    createBlock(
                      L,
                      {
                        key: 3,
                        kind: i.value ? "forbidden" : "error",
                        title: i.value ? "无项目类型管理权限" : "配置加载失败",
                        description: V.value,
                      },
                      {
                        default: withCtx(() => [
                          i.value
                            ? createCommentVNode("", !0)
                            : (openBlock(),
                              createElementBlock("button", { key: 0, class: "secondary-action", onClick: g }, "重试")),
                        ]),
                        _: 1,
                      },
                      8,
                      ["kind", "title", "description"],
                    ))
                  : d.value
                    ? createCommentVNode("", !0)
                    : (openBlock(),
                      createElementBlock("section", shared_Ae, [
                        w.value
                          ? (openBlock(),
                            createElementBlock(
                              Fragment,
                              { key: 0 },
                              [
                                createElementVNode("div", shared_De, [
                                  createElementVNode("label", shared_Ie, [
                                    createVNode(M, { name: "search", size: 16 }),
                                    withDirectives(
                                      createElementVNode(
                                        "input",
                                        {
                                          "onUpdate:modelValue": a[2] || (a[2] = (t) => (n.value = t)),
                                          type: "search",
                                          placeholder: "查找项目类型",
                                          "aria-label": "查找项目类型",
                                          maxlength: "160",
                                        },
                                        null,
                                        512,
                                      ),
                                      [[vModelText, n.value]],
                                    ),
                                  ]),
                                  createElementVNode("label", shared_Me, [
                                    a[11] || (a[11] = createElementVNode("span", null, "状态", -1)),
                                    withDirectives(
                                      createElementVNode(
                                        "select",
                                        {
                                          "onUpdate:modelValue": a[3] || (a[3] = (t) => (C.value = t)),
                                          "aria-label": "项目类型状态",
                                        },
                                        [
                                          ...(a[10] ||
                                            (a[10] = [
                                              createElementVNode("option", { value: "" }, "全部状态", -1),
                                              createElementVNode("option", { value: "ACTIVE" }, "启用", -1),
                                              createElementVNode("option", { value: "DISABLED" }, "停用", -1),
                                            ])),
                                        ],
                                        512,
                                      ),
                                      [[vModelSelect, C.value]],
                                    ),
                                  ]),
                                  createElementVNode("span", shared_Be, toDisplayString(c.value.length) + " 个类型", 1),
                                ]),
                                c.value.length
                                  ? (openBlock(),
                                    createElementBlock("ul", shared_je, [
                                      (openBlock(!0),
                                      createElementBlock(
                                        Fragment,
                                        null,
                                        renderList(
                                          c.value,
                                          (t) => (
                                            openBlock(),
                                            createElementBlock("li", { key: t.id }, [
                                              createElementVNode("span", shared_Le, [
                                                createVNode(M, { name: "layers", size: 20 }),
                                              ]),
                                              createElementVNode("div", shared_Re, [
                                                createElementVNode("div", shared_ze, [
                                                  createElementVNode(
                                                    "button",
                                                    { onClick: (k) => I(t) },
                                                    toDisplayString(t.name),
                                                    9,
                                                    shared_Ne,
                                                  ),
                                                  createElementVNode(
                                                    "span",
                                                    {
                                                      class: normalizeClass([
                                                        "identity-status",
                                                        { disabled: t.status !== "ACTIVE" },
                                                      ]),
                                                    },
                                                    toDisplayString(t.status === "ACTIVE" ? "启用" : "停用"),
                                                    3,
                                                  ),
                                                ]),
                                                t.description
                                                  ? (openBlock(),
                                                    createElementBlock(
                                                      "p",
                                                      shared_Pe,
                                                      toDisplayString(t.description),
                                                      1,
                                                    ))
                                                  : createCommentVNode("", !0),
                                                createElementVNode("div", shared_Ue, [
                                                  (openBlock(!0),
                                                  createElementBlock(
                                                    Fragment,
                                                    null,
                                                    renderList(
                                                      t.modules || [],
                                                      (k) => (
                                                        openBlock(),
                                                        createElementBlock(
                                                          "span",
                                                          { key: k },
                                                          toDisplayString(unref(N)[k]),
                                                          1,
                                                        )
                                                      ),
                                                    ),
                                                    128,
                                                  )),
                                                  t.modules?.length
                                                    ? createCommentVNode("", !0)
                                                    : (openBlock(), createElementBlock("span", shared_Fe, "通用项目")),
                                                ]),
                                              ]),
                                              createElementVNode("div", shared_Oe, [
                                                a[12] ||
                                                  (a[12] = createElementVNode("small", null, "默认确认角色", -1)),
                                                createElementVNode(
                                                  "span",
                                                  null,
                                                  toDisplayString(unref(P)[t.confirmationRole || "SYSTEM_ADMIN"]),
                                                  1,
                                                ),
                                              ]),
                                              createElementVNode("div", shared_qe, [
                                                createElementVNode(
                                                  "button",
                                                  {
                                                    class: "identity-link",
                                                    "aria-label": "编辑" + t.name,
                                                    onClick: (k) => I(t),
                                                  },
                                                  "编辑",
                                                  8,
                                                  shared_Ye,
                                                ),
                                                createVNode(
                                                  G,
                                                  { placement: "bottom-end", trigger: "click", width: 160 },
                                                  {
                                                    reference: withCtx(() => [
                                                      createElementVNode(
                                                        "button",
                                                        {
                                                          class: "secondary-action type-more",
                                                          "aria-label": t.name + "的更多操作",
                                                        },
                                                        [createVNode(M, { name: "more", size: 16 })],
                                                        8,
                                                        shared_We,
                                                      ),
                                                    ]),
                                                    default: withCtx(() => [
                                                      createElementVNode(
                                                        "button",
                                                        { class: "identity-link", onClick: (k) => (u.value = t) },
                                                        "移入回收站",
                                                        8,
                                                        shared_He,
                                                      ),
                                                    ]),
                                                    _: 2,
                                                  },
                                                  1024,
                                                ),
                                              ]),
                                            ])
                                          ),
                                        ),
                                        128,
                                      )),
                                    ]))
                                  : (openBlock(),
                                    createBlock(
                                      L,
                                      {
                                        key: 0,
                                        kind: "empty",
                                        title: f.value.types.length ? "没有匹配的项目类型" : "暂无项目类型",
                                        compact: "",
                                      },
                                      null,
                                      8,
                                      ["title"],
                                    )),
                              ],
                              64,
                            ))
                          : f.value.types.length
                            ? (openBlock(),
                              createElementBlock("div", shared_Je, [
                                createElementVNode("table", shared_Ge, [
                                  a[13] ||
                                    (a[13] = createElementVNode(
                                      "thead",
                                      null,
                                      [
                                        createElementVNode("tr", null, [
                                          createElementVNode("th", null, "类型"),
                                          createElementVNode("th", null, "默认模块"),
                                          createElementVNode("th", null, "默认确认角色"),
                                          createElementVNode("th", null, "状态"),
                                          createElementVNode("th", null, "操作"),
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
                                        f.value.types,
                                        (t) => (
                                          openBlock(),
                                          createElementBlock("tr", { key: t.id }, [
                                            createElementVNode("td", null, [
                                              createElementVNode("strong", null, toDisplayString(t.name), 1),
                                              t.description
                                                ? (openBlock(),
                                                  createElementBlock(
                                                    "small",
                                                    shared_Ke,
                                                    toDisplayString(t.description),
                                                    1,
                                                  ))
                                                : createCommentVNode("", !0),
                                            ]),
                                            createElementVNode(
                                              "td",
                                              null,
                                              toDisplayString(
                                                (t.modules || []).map((k) => unref(N)[k]).join("、") || "通用项目",
                                              ),
                                              1,
                                            ),
                                            createElementVNode(
                                              "td",
                                              null,
                                              toDisplayString(unref(P)[t.confirmationRole || "SYSTEM_ADMIN"]),
                                              1,
                                            ),
                                            createElementVNode(
                                              "td",
                                              null,
                                              toDisplayString(t.status === "ACTIVE" ? "启用" : "停用"),
                                              1,
                                            ),
                                            createElementVNode("td", null, [
                                              createElementVNode("div", shared_Qe, [
                                                createElementVNode(
                                                  "button",
                                                  { class: "identity-link", onClick: (k) => I(t) },
                                                  "编辑类型",
                                                  8,
                                                  shared_Xe,
                                                ),
                                                createElementVNode(
                                                  "button",
                                                  { class: "identity-link", onClick: (k) => (u.value = t) },
                                                  "删除类型",
                                                  8,
                                                  shared_Ze,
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
                              ]))
                            : (openBlock(), createBlock(L, { key: 1, kind: "empty", title: "暂无项目类型" })),
                      ])),
              u.value
                ? (openBlock(),
                  createBlock(
                    ue,
                    {
                      key: 5,
                      kind: "PROJECT_TYPE",
                      id: u.value.id,
                      name: u.value.name,
                      revision: u.value.revision,
                      onClose: a[4] || (a[4] = (t) => (u.value = void 0)),
                      onSaved:
                        a[5] ||
                        (a[5] = (t) => {
                          ((u.value = void 0), (l.value = "项目类型已移入回收站。"), T("changed"), g());
                        }),
                    },
                    null,
                    8,
                    ["id", "name", "revision"],
                  ))
                : createCommentVNode("", !0),
              d.value
                ? (openBlock(),
                  createBlock(
                    ProjectTypeEditor,
                    {
                      key: 6,
                      record: h.value,
                      embedded: b.embedded,
                      onClose: a[6] || (a[6] = (t) => (d.value = !1)),
                      onSaved: J,
                    },
                    null,
                    8,
                    ["record", "embedded"],
                  ))
                : createCommentVNode("", !0),
            ],
            2,
          )
        );
      }
    );
  },
});
const TemplatesView = ce(TemplatesViewDefinition, [["__scopeId", "data-v-9d30e60c"]]);

export default TemplatesView;
</script>
