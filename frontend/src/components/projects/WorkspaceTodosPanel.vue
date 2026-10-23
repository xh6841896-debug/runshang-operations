<script>
/** WorkspaceTodosPanel 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/execution.css";
import { u as F } from "../../modules/appearance.js";
import {
  defineComponent,
  onMounted,
  openBlock,
  createElementBlock,
  normalizeClass,
  createElementVNode,
  createVNode,
  createTextVNode,
  toDisplayString,
  createCommentVNode,
  Fragment,
  unref,
  renderList,
  ref,
  computed,
  apiRequest,
  ApiError,
  reactive,
  withModifiers,
  withDirectives,
  vModelText,
  vModelSelect,
  createBlock,
  withCtx,
  resolveComponent,
} from "../../modules/runtime.js";
import { _ as h } from "../../modules/app-icon.js";
import { _ as Z } from "../../modules/component-options.js";
import { P as ne } from "../../modules/pagination-control.js";
import { p as ie } from "../../modules/project-api.js";
import { w as V, r as Y, p as G, e as re } from "../../modules/execution-api.js";
import { _ as H } from "../../modules/page-state.js";
import {
  shared__e,
  shared_me,
  shared_Ie,
  shared_je,
  shared_he,
  shared_ge,
  shared_Ce,
  shared_Te,
  shared_we,
  shared_Oe,
  shared_Se,
  shared_Ne,
  shared_Ae,
  shared_Ee,
  shared_Pe,
  shared_Re,
  shared_ze,
  shared_Ve,
  shared_xe,
  shared_De,
  shared_Le,
  shared_$e,
  shared_qe,
  shared_Ue,
  shared_Me,
  shared_Be,
  shared_We,
  shared_Ye,
  shared_Ge,
  shared_He,
} from "../../modules/workspace-panels.js";
const WorkspaceTodosPanelDefinition = defineComponent({
  __name: "WorkspaceTodosPanel",
  props: { projectId: {}, initialPageSize: { default: 10 } },
  setup(f) {
    const C = f,
      S = ref(C.initialPageSize),
      b = F(),
      T = computed(() => b.value === "linear"),
      d = ref(),
      c = ref(!1),
      j = ref(""),
      i = reactive({ status: "", priority: "", deadline: "", projectId: C.projectId || "", page: 0 }),
      y = ref(""),
      _ = ref([]),
      s = ref(!1),
      E = ref(""),
      D = ref(0),
      ee = [
        { value: "", name: "待处理" },
        { value: "IN_PROGRESS", name: "进行中" },
        { value: "BLOCKED", name: "已阻塞" },
      ];
    let P = 0;
    async function w() {
      const r = ++P;
      ((c.value = !0), (j.value = ""), (d.value = void 0));
      try {
        const a = await re.workspace(i, S.value);
        P === r && (d.value = a);
      } catch (a) {
        P === r && (j.value = a instanceof ApiError ? a.message : "待办读取失败。");
      } finally {
        P === r && (c.value = !1);
      }
    }
    async function L() {
      if (!s.value) {
        ((s.value = !0), (E.value = ""));
        try {
          const r = await ie.list(y.value, "", 0);
          ((_.value = r.items), (D.value = r.total));
        } catch (r) {
          ((_.value = []), (E.value = r instanceof ApiError ? r.message : "项目搜索失败。"));
        } finally {
          s.value = !1;
        }
      }
    }
    async function $(r) {
      if (!c.value) {
        ((c.value = !0), (j.value = ""));
        try {
          (await apiRequest("/projects/notices", {
            method: "POST",
            body: JSON.stringify({ ...i, projectId: i.projectId || null, itemId: r.id, kind: r.kind, read: !r.read }),
          }),
            await w());
        } catch (a) {
          j.value = a instanceof ApiError ? a.message : "阅读状态更新失败。";
        } finally {
          c.value = !1;
        }
      }
    }
    function q() {
      ((i.page = 0), w());
    }
    function te(r, a) {
      ((i.page = r), (S.value = a), w());
    }
    function ae(r) {
      ((i.status = r), q());
    }
    function U(r) {
      return (
        {
          TASK: "check-square",
          EXECUTION: "briefcase",
          ISSUE: "alert",
          MATERIAL: "file",
          ACTIVITY: "calendar",
          CONFIRMATION: "shield",
          CLOSURE: "folder",
        }[r] || "check-square"
      );
    }
    return (
      onMounted(() => {
        (w(), C.projectId || L());
      }),
      (r, a) => {
        const R = resolveComponent("RouterLink");
        return (
          openBlock(),
          createElementBlock("section", shared__e, [
            createElementVNode("header", shared_me, [
              createElementVNode("h2", null, [
                createVNode(h, { name: "check-square", size: 17 }),
                a[5] || (a[5] = createTextVNode("我的待办", -1)),
              ]),
              createElementVNode("div", null, [
                d.value
                  ? (openBlock(),
                    createElementBlock("span", shared_Ie, toDisplayString(d.value.todos.total) + " 项", 1))
                  : createCommentVNode("", !0),
                createElementVNode(
                  "button",
                  { class: "identity-link", disabled: c.value, onClick: w },
                  "刷新",
                  8,
                  shared_je,
                ),
              ]),
            ]),
            createElementVNode("nav", shared_he, [
              (openBlock(),
              createElementBlock(
                Fragment,
                null,
                renderList(ee, (e) =>
                  createElementVNode(
                    "button",
                    {
                      key: e.value,
                      class: normalizeClass({ selected: i.status === e.value }),
                      "aria-pressed": i.status === e.value,
                      onClick: (M) => ae(e.value),
                    },
                    toDisplayString(e.name),
                    11,
                    shared_ge,
                  ),
                ),
                64,
              )),
            ]),
            createElementVNode("details", shared_Ce, [
              a[15] || (a[15] = createElementVNode("summary", null, "筛选待办", -1)),
              f.projectId
                ? createCommentVNode("", !0)
                : (openBlock(),
                  createElementBlock(
                    "form",
                    { key: 0, class: "identity-form execution-filters", onSubmit: withModifiers(L, ["prevent"]) },
                    [
                      createElementVNode("label", null, [
                        a[6] || (a[6] = createTextVNode("查找项目", -1)),
                        withDirectives(
                          createElementVNode(
                            "input",
                            {
                              "onUpdate:modelValue": a[0] || (a[0] = (e) => (y.value = e)),
                              placeholder: "项目名称或编号",
                              maxlength: "160",
                            },
                            null,
                            512,
                          ),
                          [[vModelText, y.value]],
                        ),
                      ]),
                      createElementVNode(
                        "button",
                        { class: "secondary-action", disabled: s.value },
                        toDisplayString(s.value ? "搜索中…" : "搜索项目"),
                        9,
                        shared_Te,
                      ),
                    ],
                    32,
                  )),
              E.value
                ? (openBlock(), createElementBlock("p", shared_we, toDisplayString(E.value), 1))
                : createCommentVNode("", !0),
              D.value > 25
                ? (openBlock(),
                  createElementBlock(
                    "p",
                    shared_Oe,
                    "匹配 " + toDisplayString(D.value) + " 个项目，显示前25个，请缩小搜索范围。",
                    1,
                  ))
                : createCommentVNode("", !0),
              createElementVNode(
                "form",
                { class: "identity-form execution-filters", onSubmit: withModifiers(q, ["prevent"]) },
                [
                  f.projectId
                    ? createCommentVNode("", !0)
                    : (openBlock(),
                      createElementBlock("label", shared_Se, [
                        a[8] || (a[8] = createTextVNode("项目范围", -1)),
                        withDirectives(
                          createElementVNode(
                            "select",
                            { "onUpdate:modelValue": a[1] || (a[1] = (e) => (i.projectId = e)) },
                            [
                              a[7] || (a[7] = createElementVNode("option", { value: "" }, "全部项目", -1)),
                              i.projectId && !_.value.some((e) => e.id === i.projectId)
                                ? (openBlock(),
                                  createElementBlock(
                                    "option",
                                    { key: 0, value: i.projectId },
                                    "已选择的项目",
                                    8,
                                    shared_Ne,
                                  ))
                                : createCommentVNode("", !0),
                              (openBlock(!0),
                              createElementBlock(
                                Fragment,
                                null,
                                renderList(
                                  _.value,
                                  (e) => (
                                    openBlock(),
                                    createElementBlock(
                                      "option",
                                      { key: e.id, value: e.id },
                                      toDisplayString(e.name),
                                      9,
                                      shared_Ae,
                                    )
                                  ),
                                ),
                                128,
                              )),
                            ],
                            512,
                          ),
                          [[vModelSelect, i.projectId]],
                        ),
                      ])),
                  createElementVNode("label", null, [
                    a[10] || (a[10] = createTextVNode("状态", -1)),
                    withDirectives(
                      createElementVNode(
                        "select",
                        { "onUpdate:modelValue": a[2] || (a[2] = (e) => (i.status = e)) },
                        [
                          ...(a[9] ||
                            (a[9] = [
                              createElementVNode("option", { value: "" }, "全部未完成状态", -1),
                              createElementVNode("option", { value: "NOT_STARTED" }, "未开始", -1),
                              createElementVNode("option", { value: "IN_PROGRESS" }, "进行中", -1),
                              createElementVNode("option", { value: "BLOCKED" }, "已阻塞", -1),
                            ])),
                        ],
                        512,
                      ),
                      [[vModelSelect, i.status]],
                    ),
                  ]),
                  createElementVNode("label", null, [
                    a[12] || (a[12] = createTextVNode("期限", -1)),
                    withDirectives(
                      createElementVNode(
                        "select",
                        { "onUpdate:modelValue": a[3] || (a[3] = (e) => (i.deadline = e)) },
                        [
                          ...(a[11] ||
                            (a[11] = [
                              createElementVNode("option", { value: "" }, "全部期限", -1),
                              createElementVNode("option", { value: "OVERDUE" }, "已逾期", -1),
                              createElementVNode("option", { value: "DUE_SOON" }, "3天内到期", -1),
                              createElementVNode("option", { value: "UNDATED" }, "未设截止日期", -1),
                            ])),
                        ],
                        512,
                      ),
                      [[vModelSelect, i.deadline]],
                    ),
                  ]),
                  createElementVNode("label", null, [
                    a[14] || (a[14] = createTextVNode("优先级", -1)),
                    withDirectives(
                      createElementVNode(
                        "select",
                        { "onUpdate:modelValue": a[4] || (a[4] = (e) => (i.priority = e)) },
                        [
                          ...(a[13] ||
                            (a[13] = [
                              createElementVNode("option", { value: "" }, "全部优先级", -1),
                              createElementVNode("option", { value: "LOW" }, "低", -1),
                              createElementVNode("option", { value: "NORMAL" }, "普通", -1),
                              createElementVNode("option", { value: "HIGH" }, "高", -1),
                            ])),
                        ],
                        512,
                      ),
                      [[vModelSelect, i.priority]],
                    ),
                  ]),
                  createElementVNode(
                    "button",
                    { class: "primary-action", disabled: c.value },
                    "应用筛选",
                    8,
                    shared_Ee,
                  ),
                ],
                32,
              ),
            ]),
            createElementVNode("div", shared_Pe, [
              c.value
                ? (openBlock(), createBlock(H, { key: 0, kind: "loading", title: "正在读取待办" }))
                : j.value
                  ? (openBlock(),
                    createBlock(
                      H,
                      { key: 1, kind: "error", title: "待办加载失败", description: j.value },
                      {
                        default: withCtx(() => [
                          createElementVNode("button", { class: "secondary-action", onClick: w }, "重试"),
                        ]),
                        _: 1,
                      },
                      8,
                      ["description"],
                    ))
                  : d.value
                    ? (openBlock(),
                      createElementBlock(
                        Fragment,
                        { key: 2 },
                        [
                          d.value.todos.items.length
                            ? T.value
                              ? (openBlock(),
                                createElementBlock("ul", shared_ze, [
                                  (openBlock(!0),
                                  createElementBlock(
                                    Fragment,
                                    null,
                                    renderList(
                                      d.value.todos.items,
                                      (e) => (
                                        openBlock(),
                                        createElementBlock(
                                          "li",
                                          {
                                            key: e.kind + "-" + e.id,
                                            class: normalizeClass(["task-row work-inbox-row", { "todo-read": e.read }]),
                                          },
                                          [
                                            createElementVNode("span", shared_Ve, [
                                              createVNode(h, { name: U(e.kind), size: 18 }, null, 8, ["name"]),
                                            ]),
                                            createElementVNode("div", shared_xe, [
                                              createVNode(
                                                R,
                                                {
                                                  class: "work-item-title",
                                                  to: {
                                                    path: "/projects/" + e.projectId,
                                                    query: {
                                                      tab: unref(V)(e.kind),
                                                      focus: e.id,
                                                      ...(e.kind === "ACTIVITY" ? { activity: e.id } : {}),
                                                    },
                                                  },
                                                },
                                                {
                                                  default: withCtx(() => [createTextVNode(toDisplayString(e.name), 1)]),
                                                  _: 2,
                                                },
                                                1032,
                                                ["to"],
                                              ),
                                              createElementVNode("span", null, [
                                                createTextVNode(toDisplayString(e.projectName), 1),
                                                e.risk !== "TODO"
                                                  ? (openBlock(),
                                                    createElementBlock(
                                                      "small",
                                                      shared_De,
                                                      toDisplayString(unref(Y)[e.risk]),
                                                      1,
                                                    ))
                                                  : createCommentVNode("", !0),
                                              ]),
                                            ]),
                                            createElementVNode("div", shared_Le, [
                                              createElementVNode(
                                                "span",
                                                { class: normalizeClass({ "work-item-high": e.priority === "HIGH" }) },
                                                toDisplayString(unref(G)[e.priority] || "普通"),
                                                3,
                                              ),
                                              createElementVNode(
                                                "time",
                                                null,
                                                toDisplayString(e.dueDate || "未设期限"),
                                                1,
                                              ),
                                            ]),
                                            createVNode(
                                              R,
                                              {
                                                class: "work-item-open",
                                                "aria-label": "处理" + e.name,
                                                to: {
                                                  path: "/projects/" + e.projectId,
                                                  query: {
                                                    tab: unref(V)(e.kind),
                                                    focus: e.id,
                                                    ...(e.kind === "ACTIVITY" ? { activity: e.id } : {}),
                                                  },
                                                },
                                              },
                                              {
                                                default: withCtx(() => [createVNode(h, { name: "arrow", size: 16 })]),
                                                _: 1,
                                              },
                                              8,
                                              ["aria-label", "to"],
                                            ),
                                            createElementVNode("details", shared_$e, [
                                              createElementVNode(
                                                "summary",
                                                { "aria-label": e.name + "的更多操作" },
                                                "⋯",
                                                8,
                                                shared_qe,
                                              ),
                                              createElementVNode(
                                                "button",
                                                {
                                                  type: "button",
                                                  class: "identity-link",
                                                  disabled: c.value,
                                                  onClick: (M) => $(e),
                                                },
                                                toDisplayString(e.read ? "标为未读" : "标为已读"),
                                                9,
                                                shared_Ue,
                                              ),
                                            ]),
                                          ],
                                          2,
                                        )
                                      ),
                                    ),
                                    128,
                                  )),
                                ]))
                              : (openBlock(),
                                createElementBlock("ul", shared_Me, [
                                  (openBlock(!0),
                                  createElementBlock(
                                    Fragment,
                                    null,
                                    renderList(
                                      d.value.todos.items,
                                      (e) => (
                                        openBlock(),
                                        createElementBlock(
                                          "li",
                                          {
                                            key: e.kind + "-" + e.id,
                                            class: normalizeClass(["task-row", { "todo-read": e.read }]),
                                          },
                                          [
                                            createElementVNode("span", shared_Be, [
                                              createVNode(h, { name: U(e.kind), size: 17 }, null, 8, ["name"]),
                                            ]),
                                            createElementVNode("div", shared_We, [
                                              createVNode(
                                                R,
                                                {
                                                  class: "task-title",
                                                  to: {
                                                    path: "/projects/" + e.projectId,
                                                    query: {
                                                      tab: unref(V)(e.kind),
                                                      focus: e.id,
                                                      ...(e.kind === "ACTIVITY" ? { activity: e.id } : {}),
                                                    },
                                                  },
                                                },
                                                {
                                                  default: withCtx(() => [createTextVNode(toDisplayString(e.name), 1)]),
                                                  _: 2,
                                                },
                                                1032,
                                                ["to"],
                                              ),
                                              createElementVNode("small", null, toDisplayString(e.projectName), 1),
                                              e.risk !== "TODO"
                                                ? (openBlock(),
                                                  createElementBlock(
                                                    "span",
                                                    shared_Ye,
                                                    toDisplayString(unref(Y)[e.risk]),
                                                    1,
                                                  ))
                                                : createCommentVNode("", !0),
                                            ]),
                                            createElementVNode("div", shared_Ge, [
                                              createElementVNode(
                                                "span",
                                                {
                                                  class: normalizeClass([
                                                    "task-priority",
                                                    (e.priority || "NORMAL").toLowerCase(),
                                                  ]),
                                                },
                                                toDisplayString(unref(G)[e.priority] || "普通") + "优先级",
                                                3,
                                              ),
                                              createElementVNode(
                                                "time",
                                                null,
                                                toDisplayString(e.dueDate || "未设截止日期"),
                                                1,
                                              ),
                                              createVNode(
                                                R,
                                                {
                                                  class: "identity-link",
                                                  to: {
                                                    path: "/projects/" + e.projectId,
                                                    query: {
                                                      tab: unref(V)(e.kind),
                                                      focus: e.id,
                                                      ...(e.kind === "ACTIVITY" ? { activity: e.id } : {}),
                                                    },
                                                  },
                                                },
                                                {
                                                  default: withCtx(() => [
                                                    ...(a[16] || (a[16] = [createTextVNode("去处理", -1)])),
                                                  ]),
                                                  _: 1,
                                                },
                                                8,
                                                ["to"],
                                              ),
                                              createElementVNode(
                                                "button",
                                                {
                                                  class: "identity-link task-read-action",
                                                  disabled: c.value,
                                                  onClick: (M) => $(e),
                                                },
                                                toDisplayString(e.read ? "标为未读" : "标为已读"),
                                                9,
                                                shared_He,
                                              ),
                                            ]),
                                          ],
                                          2,
                                        )
                                      ),
                                    ),
                                    128,
                                  )),
                                ]))
                            : (openBlock(), createElementBlock("p", shared_Re, "暂无待办")),
                          createVNode(
                            ne,
                            {
                              page: i.page,
                              "page-size": S.value,
                              total: d.value.todos.total,
                              busy: c.value,
                              onChange: te,
                            },
                            null,
                            8,
                            ["page", "page-size", "total", "busy"],
                          ),
                        ],
                        64,
                      ))
                    : createCommentVNode("", !0),
            ]),
          ])
        );
      }
    );
  },
});
const WorkspaceTodosPanel = Z(WorkspaceTodosPanelDefinition, [["__scopeId", "data-v-e1d1ca24"]]);

export default WorkspaceTodosPanel;
</script>
