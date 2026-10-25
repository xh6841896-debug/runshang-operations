<script>
/** ProjectsView 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../styles/online/ProjectsView.css";
import {
  defineComponent,
  useAuthStore,
  usePreferredPageSize,
  ref,
  watch,
  onMounted,
  createElementBlock,
  createBlock,
  withCtx,
  createElementVNode,
  unref,
  createVNode,
  createTextVNode,
  createCommentVNode,
  withModifiers,
  withDirectives,
  vModelText,
  vModelSelect,
  Fragment,
  renderList,
  toDisplayString,
  normalizeClass,
  computed,
  useRoute,
  ApiError,
  openBlock,
  resolveComponent,
  useRouter,
} from "../modules/runtime.js";
import { p as I } from "../modules/project-api.js";
import { p as L, P as R, a as F, b as T } from "../modules/project-details-fields.js";
import { u as re } from "../modules/appearance.js";
import { W as ue } from "../modules/workspace-page-header.js";
import { P as de, a as ce } from "../modules/project-create-wizard.js";
import { _ as c } from "../modules/app-icon.js";
import { _ as q } from "../modules/page-state.js";
import { P as pe } from "../modules/pagination-control.js";
import { O as W } from "../modules/owner-badge.js";
import { _ as me } from "../modules/component-options.js";
import {
  shared_ve,
  shared_ye,
  shared_ge,
  shared_fe,
  shared__e,
  shared_be,
  shared_he,
  shared_ke,
  shared_je,
  shared_we,
  shared_Ce,
  shared_Pe,
  shared_ze,
  shared_Ne,
  shared_xe,
  shared_Se,
  shared_Ve,
  shared_$e,
  shared_De,
  shared_Be,
  shared_qe,
  shared_Ae,
  shared_Ke,
  shared_Me,
  shared_Ee,
  shared_Ie,
  shared_Le,
  shared_Re,
  shared_Fe,
  shared_Te,
  shared_We,
  shared_Oe,
} from "../modules/projects-view.js";
const ProjectsViewDefinition = defineComponent({
  __name: "ProjectsView",
  setup(He) {
    const C = useAuthStore(),
      O = re(),
      x = computed(() => O.value === "linear"),
      U = useRouter(),
      S = useRoute(),
      p = ref({ items: [], total: 0, page: 0 }),
      A = ref({ types: [], versions: [] }),
      g = ref(!0),
      k = ref(""),
      j = ref(!1),
      P = ref(!1),
      m = ref("list"),
      V = usePreferredPageSize(),
      v = ref(typeof S.query.search == "string" ? S.query.search : ""),
      f = ref(typeof S.query.type === "string" ? S.query.type : ""),
      z = ref(Math.max(0, Number(S.query.page) || 0));
    // 筛选和页码跟随地址保存，进入详情后返回不丢失当前列表上下文。
    watch(
      () => [S.query.search, S.query.type, S.query.page],
      () => {
        v.value = typeof S.query.search === "string" ? S.query.search : "";
        f.value = typeof S.query.type === "string" ? S.query.type : "";
        z.value = Math.max(0, Number(S.query.page) || 0);
        h(false, true);
      },
    );
    let N = 0;
    async function h(o = !1, fromRoute = false) {
      o && (z.value = 0);
      if (!fromRoute) {
        const query = { ...(v.value ? { search: v.value } : {}), ...(f.value ? { type: f.value } : {}), ...(z.value ? { page: String(z.value) } : {}) };
        if (JSON.stringify(S.query) !== JSON.stringify(query)) { await U.replace({ path: S.path, query }); return; }
      }
      const s = ++N;
      ((g.value = !0), (k.value = ""), (j.value = !1));
      try {
        const [u, t] = await Promise.all([I.list(v.value, f.value, z.value, V.value), I.catalog()]);
        s === N && ((p.value = u), (A.value = t));
      } catch (u) {
        s === N &&
          ((j.value = u instanceof ApiError && u.status === 403),
          (k.value = u instanceof ApiError ? u.message : "项目加载失败，请重试。"));
      } finally {
        s === N && (g.value = !1);
      }
    }
    function K() {
      ((v.value = ""), (f.value = ""), h(!0));
    }
    function H(o, s) {
      ((z.value = o), (V.value = s), h());
    }
    function G(o, s) {
      o.defaultPrevented ||
        o.button !== 0 ||
        o.ctrlKey ||
        o.metaKey ||
        o.shiftKey ||
        o.altKey ||
        (o.target instanceof Element &&
          o.target.closest("a, button, input, select, textarea, label, [role='button']")) ||
        window.getSelection()?.toString() ||
        U.push({ name: "project-detail", params: { id: s } });
    }
    return (
      onMounted(() => h()),
      (o, s) => {
        const u = resolveComponent("RouterLink");
        return (
          openBlock(),
          createElementBlock(
            "div",
            { class: normalizeClass(["project-page", { "collection-page": x.value }]) },
            [
              x.value
                ? (openBlock(),
                  createBlock(
                    ue,
                    { key: 0, title: "项目管理" },
                    {
                      actions: withCtx(() => [
                        unref(C).can("project:manage") || unref(C).can("project:assigned-manage")
                          ? (openBlock(),
                            createElementBlock(
                              "button",
                              { key: 0, class: "primary-action", onClick: s[0] || (s[0] = (t) => (P.value = !0)) },
                              [
                                createVNode(c, { name: "plus", size: 16 }),
                                s[9] || (s[9] = createTextVNode("新建项目", -1)),
                              ],
                            ))
                          : createCommentVNode("", !0),
                      ]),
                      _: 1,
                    },
                  ))
                : (openBlock(),
                  createElementBlock("header", shared_ve, [
                    s[11] || (s[11] = createElementVNode("h1", null, "项目管理", -1)),
                    unref(C).can("project:manage") || unref(C).can("project:assigned-manage")
                      ? (openBlock(),
                        createElementBlock(
                          "button",
                          {
                            key: 0,
                            class: "primary-action project-create-action",
                            onClick: s[1] || (s[1] = (t) => (P.value = !0)),
                          },
                          [
                            createVNode(c, { name: "plus", size: 16 }),
                            s[10] || (s[10] = createTextVNode("新建项目", -1)),
                          ],
                        ))
                      : createCommentVNode("", !0),
                  ])),
              createElementVNode("section", shared_ye, [
                createElementVNode("div", shared_ge, [
                  createElementVNode(
                    "form",
                    {
                      class: "identity-toolbar project-list-toolbar",
                      onSubmit: s[6] || (s[6] = withModifiers((t) => h(!0), ["prevent"])),
                    },
                    [
                      createElementVNode("div", shared_fe, [
                        createElementVNode("label", shared__e, [
                          s[12] || (s[12] = createTextVNode("搜索项目", -1)),
                          createElementVNode("span", null, [
                            createVNode(c, { name: "search", size: 16 }),
                            withDirectives(
                              createElementVNode(
                                "input",
                                {
                                  "onUpdate:modelValue": s[2] || (s[2] = (t) => (v.value = t)),
                                  placeholder: "项目名称或编号",
                                  maxlength: "160",
                                },
                                null,
                                512,
                              ),
                              [[vModelText, v.value]],
                            ),
                          ]),
                        ]),
                        createElementVNode("label", null, [
                          s[14] || (s[14] = createTextVNode("项目类型", -1)),
                          withDirectives(
                            createElementVNode(
                              "select",
                              { "onUpdate:modelValue": s[3] || (s[3] = (t) => (f.value = t)) },
                              [
                                s[13] || (s[13] = createElementVNode("option", { value: "" }, "全部类型", -1)),
                                (openBlock(!0),
                                createElementBlock(
                                  Fragment,
                                  null,
                                  renderList(
                                    A.value.types,
                                    (t) => (
                                      openBlock(),
                                      createElementBlock(
                                        "option",
                                        { key: t.id, value: t.id },
                                        toDisplayString(t.name),
                                        9,
                                        shared_be,
                                      )
                                    ),
                                  ),
                                  128,
                                )),
                              ],
                              512,
                            ),
                            [[vModelSelect, f.value]],
                          ),
                        ]),
                        createElementVNode(
                          "button",
                          { class: "secondary-action", disabled: g.value },
                          toDisplayString(g.value ? "查询中…" : "查询"),
                          9,
                          shared_he,
                        ),
                        v.value || f.value
                          ? (openBlock(),
                            createElementBlock(
                              "button",
                              { key: 0, type: "button", class: "identity-link", disabled: g.value, onClick: K },
                              "清除",
                              8,
                              shared_ke,
                            ))
                          : createCommentVNode("", !0),
                      ]),
                      createElementVNode("div", shared_je, [
                        createElementVNode("span", shared_we, toDisplayString(p.value.total) + " 个项目", 1),
                        createElementVNode("div", shared_Ce, [
                          createElementVNode(
                            "button",
                            {
                              type: "button",
                              "aria-label": "列表视图",
                              "aria-pressed": m.value === "list",
                              class: normalizeClass({ active: m.value === "list" }),
                              onClick: s[4] || (s[4] = (t) => (m.value = "list")),
                            },
                            [createVNode(c, { name: "list", size: 16 })],
                            10,
                            shared_Pe,
                          ),
                          createElementVNode(
                            "button",
                            {
                              type: "button",
                              "aria-label": "卡片视图",
                              "aria-pressed": m.value === "grid",
                              class: normalizeClass({ active: m.value === "grid" }),
                              onClick: s[5] || (s[5] = (t) => (m.value = "grid")),
                            },
                            [createVNode(c, { name: "grid", size: 16 })],
                            10,
                            shared_ze,
                          ),
                        ]),
                      ]),
                    ],
                    32,
                  ),
                  g.value
                    ? (openBlock(), createBlock(q, { key: 0, kind: "loading", title: "正在读取项目" }))
                    : k.value
                      ? (openBlock(),
                        createBlock(
                          q,
                          {
                            key: 1,
                            kind: j.value ? "forbidden" : "error",
                            title: j.value ? "无项目访问权限" : "项目加载失败",
                            description: k.value,
                          },
                          {
                            default: withCtx(() => [
                              j.value
                                ? createCommentVNode("", !0)
                                : (openBlock(),
                                  createElementBlock(
                                    "button",
                                    { key: 0, class: "secondary-action", onClick: s[7] || (s[7] = (t) => h()) },
                                    "重试",
                                  )),
                            ]),
                            _: 1,
                          },
                          8,
                          ["kind", "title", "description"],
                        ))
                      : p.value.items.length
                        ? x.value && m.value === "list"
                          ? (openBlock(), createBlock(de, { key: 3, projects: p.value.items }, null, 8, ["projects"]))
                          : m.value === "list"
                            ? (openBlock(),
                              createElementBlock("div", shared_Ne, [
                                createElementVNode("table", shared_xe, [
                                  s[15] ||
                                    (s[15] = createElementVNode(
                                      "caption",
                                      { class: "visually-hidden" },
                                      "项目管理列表",
                                      -1,
                                    )),
                                  s[16] ||
                                    (s[16] = createElementVNode(
                                      "colgroup",
                                      null,
                                      [
                                        createElementVNode("col", { style: { width: "28%" } }),
                                        createElementVNode("col", { style: { width: "8%" } }),
                                        createElementVNode("col", { style: { width: "14%" } }),
                                        createElementVNode("col", { style: { width: "13%" } }),
                                        createElementVNode("col", { style: { width: "12%" } }),
                                        createElementVNode("col", { style: { width: "15%" } }),
                                        createElementVNode("col", { style: { width: "10%" } }),
                                      ],
                                      -1,
                                    )),
                                  s[17] ||
                                    (s[17] = createElementVNode(
                                      "thead",
                                      null,
                                      [
                                        createElementVNode("tr", null, [
                                          createElementVNode("th", { scope: "col" }, [
                                            createElementVNode("span", { class: "project-name-heading" }, "项目名称"),
                                          ]),
                                          createElementVNode("th", { scope: "col" }, "状态"),
                                          createElementVNode("th", { scope: "col" }, [
                                            createElementVNode("span", { class: "project-region-heading" }, "所属区域"),
                                          ]),
                                          createElementVNode("th", { scope: "col" }, [
                                            createElementVNode("span", { class: "project-owner-heading" }, "负责人"),
                                          ]),
                                          createElementVNode("th", { scope: "col" }, "完成进度"),
                                          createElementVNode("th", { scope: "col" }, "截止日期"),
                                          createElementVNode("th", { scope: "col" }, "项目类型"),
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
                                        p.value.items,
                                        (t) => (
                                          openBlock(),
                                          createElementBlock(
                                            "tr",
                                            { key: t.id, class: "project-open-row", onClick: (J) => G(J, t.id) },
                                            [
                                              createElementVNode("td", null, [
                                                createElementVNode("div", shared_Ve, [
                                                  createElementVNode("span", shared_$e, [
                                                    createVNode(c, { name: unref(L)(t), size: 17 }, null, 8, ["name"]),
                                                  ]),
                                                  createElementVNode("div", shared_De, [
                                                    createVNode(
                                                      u,
                                                      {
                                                        to: "/projects/" + t.id,
                                                        class: "project-name-link",
                                                        title: t.name,
                                                      },
                                                      {
                                                        default: withCtx(() => [
                                                          createElementVNode(
                                                            "strong",
                                                            null,
                                                            toDisplayString(t.name),
                                                            1,
                                                          ),
                                                        ]),
                                                        _: 2,
                                                      },
                                                      1032,
                                                      ["to", "title"],
                                                    ),
                                                    createElementVNode("small", null, toDisplayString(t.code), 1),
                                                  ]),
                                                ]),
                                              ]),
                                              createElementVNode("td", null, [
                                                createVNode(R, { status: t.status }, null, 8, ["status"]),
                                              ]),
                                              createElementVNode("td", null, [
                                                createElementVNode("span", shared_Be, [
                                                  createVNode(c, { name: "pin", size: 14 }),
                                                  createElementVNode(
                                                    "span",
                                                    null,
                                                    toDisplayString(t.region || "未设地区"),
                                                    1,
                                                  ),
                                                ]),
                                              ]),
                                              createElementVNode("td", null, [
                                                createElementVNode("div", shared_qe, [
                                                  createVNode(W, { name: t.managerName }, null, 8, ["name"]),
                                                  createElementVNode(
                                                    "small",
                                                    shared_Ae,
                                                    toDisplayString(t.departmentName),
                                                    1,
                                                  ),
                                                ]),
                                              ]),
                                              createElementVNode("td", null, [
                                                createVNode(F, { value: t.progress }, null, 8, ["value"]),
                                              ]),
                                              createElementVNode(
                                                "td",
                                                shared_Ke,
                                                toDisplayString(unref(T)(t.endDate)),
                                                1,
                                              ),
                                              createElementVNode("td", shared_Me, [
                                                createTextVNode(toDisplayString(t.snapshot.typeName), 1),
                                                t.snapshot.templateId
                                                  ? (openBlock(),
                                                    createElementBlock(
                                                      "small",
                                                      shared_Ee,
                                                      toDisplayString(t.snapshot.templateName) +
                                                        " · V" +
                                                        toDisplayString(t.snapshot.version),
                                                      1,
                                                    ))
                                                  : createCommentVNode("", !0),
                                              ]),
                                            ],
                                            8,
                                            shared_Se,
                                          )
                                        ),
                                      ),
                                      128,
                                    )),
                                  ]),
                                ]),
                              ]))
                            : (openBlock(),
                              createElementBlock("div", shared_Ie, [
                                (openBlock(!0),
                                createElementBlock(
                                  Fragment,
                                  null,
                                  renderList(
                                    p.value.items,
                                    (t) => (
                                      openBlock(),
                                      createElementBlock("article", { key: t.id, class: "project-preview-card" }, [
                                        createElementVNode("div", shared_Le, [
                                          createElementVNode("span", shared_Re, [
                                            createVNode(c, { name: unref(L)(t), size: 18 }, null, 8, ["name"]),
                                          ]),
                                          createVNode(R, { status: t.status }, null, 8, ["status"]),
                                        ]),
                                        createElementVNode("h2", null, [
                                          createVNode(
                                            u,
                                            { to: "/projects/" + t.id },
                                            {
                                              default: withCtx(() => [createTextVNode(toDisplayString(t.name), 1)]),
                                              _: 2,
                                            },
                                            1032,
                                            ["to"],
                                          ),
                                        ]),
                                        createElementVNode("p", shared_Fe, toDisplayString(t.code), 1),
                                        createElementVNode("p", shared_Te, [
                                          createVNode(c, { name: "pin", size: 14 }),
                                          createTextVNode(toDisplayString(t.region || "未设地区"), 1),
                                        ]),
                                        createElementVNode("div", shared_We, [
                                          createVNode(F, { value: t.progress }, null, 8, ["value"]),
                                        ]),
                                        createElementVNode("div", shared_Oe, [
                                          createVNode(W, { name: t.managerName }, null, 8, ["name"]),
                                          createElementVNode(
                                            "span",
                                            null,
                                            toDisplayString(t.endDate ? unref(T)(t.endDate) + " 截止" : "截止日期待定"),
                                            1,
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
                            q,
                            {
                              key: 2,
                              kind: "empty",
                              title: v.value || f.value ? "没有符合条件的项目" : "暂无可访问项目",
                            },
                            {
                              default: withCtx(() => [
                                v.value || f.value
                                  ? (openBlock(),
                                    createElementBlock(
                                      "button",
                                      { key: 0, class: "secondary-action", onClick: K },
                                      "清除筛选",
                                    ))
                                  : createCommentVNode("", !0),
                              ]),
                              _: 1,
                            },
                            8,
                            ["title"],
                          )),
                  !k.value && p.value.total > 0
                    ? (openBlock(),
                      createBlock(
                        pe,
                        {
                          key: 6,
                          "aria-label": "项目分页",
                          page: z.value,
                          "page-size": unref(V),
                          total: p.value.total,
                          busy: g.value,
                          onChange: H,
                        },
                        null,
                        8,
                        ["page", "page-size", "total", "busy"],
                      ))
                    : createCommentVNode("", !0),
                ]),
              ]),
              P.value
                ? (openBlock(), createBlock(ce, { key: 2, onClose: s[8] || (s[8] = (t) => (P.value = !1)) }))
                : createCommentVNode("", !0),
            ],
            2,
          )
        );
      }
    );
  },
});
const ProjectsView = me(ProjectsViewDefinition, [["__scopeId", "data-v-55b4227e"]]);

export default ProjectsView;
</script>
