<script>
/** DashboardView 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../styles/online/DashboardView.css";
import { W as Q } from "../modules/workspace-page-header.js";
import { P as X, a as V } from "../modules/project-create-wizard.js";
import { u as Z } from "../modules/appearance.js";
import { u as ee } from "../modules/workspace-widgets.js";
import { W as T, P as q } from "../modules/workspace-panels.js";
import { _ as w } from "../modules/app-icon.js";
import {
  defineComponent,
  ref,
  createElementBlock,
  createElementVNode,
  createVNode,
  createTextVNode,
  toDisplayString,
  Fragment,
  renderList,
  createCommentVNode,
  computed,
  openBlock,
  normalizeClass,
  unref,
  createBlock,
  withCtx,
  resolveComponent,
  onMounted,
  useAuthStore,
  ApiError,
} from "../modules/runtime.js";
import { _ as I } from "../modules/component-options.js";
import { _ as L } from "../modules/page-state.js";
import { w as oe, u as H } from "../modules/workspace-api.js";
import { p as ne, P as le, a as re } from "../modules/project-details-fields.js";
import { O as ie } from "../modules/owner-badge.js";
import WorkspaceCalendar from "../components/workspace/WorkspaceCalendar.vue";
import WeatherWidget from "../components/workspace/WeatherWidget.vue";
import WorkspaceActionPanel from "../components/workspace/WorkspaceActionPanel.vue";
import {
  shared_We,
  shared_Se,
  shared_Ae,
  shared_Ye,
  shared_xe,
  shared_Be,
  shared_Ie,
  shared_Re,
  shared_Ee,
  shared_Ve,
  shared_Te,
  shared_qe,
  shared_He,
  shared_Oe,
  shared_Ue,
  shared_Ge,
  shared_Je,
  shared_Ke,
  shared_Qe,
  shared_Xe,
  shared_Ze,
  shared_et,
  shared_tt,
  shared_at,
  shared_st,
  shared_ot,
  shared_nt,
  shared_lt,
  shared_rt,
  shared_it,
  shared_ut,
  shared_dt,
  shared_ct,
  shared_pt,
  shared_vt,
  shared_mt,
} from "../modules/dashboard-view.js";
const DashboardViewDefinition = defineComponent({
  __name: "DashboardView",
  setup(C) {
    const h = useAuthStore(),
      c = ref(),
      y = ref(!1),
      l = ref(""),
      n = ref(!1),
      p = ee(),
      m = Z(),
      S = computed(() => m.value === "linear"),
      j = new Date(),
      P = new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "long", day: "numeric", weekday: "long" }).format(
        j,
      ),
      z = computed(() => (j.getHours() < 12 ? "上午好" : j.getHours() < 18 ? "下午好" : "晚上好"));
    async function k() {
      ((y.value = !0), (l.value = ""), (c.value = void 0));
      try {
        c.value = await oe();
      } catch (u) {
        l.value = u instanceof ApiError ? u.message : "工作台加载失败。";
      } finally {
        y.value = !1;
      }
    }
    return (
      onMounted(() => {
        h.can("project:read") && k();
      }),
      (u, t) => {
        const _ = resolveComponent("RouterLink");
        return S.value
          ? (openBlock(),
            createElementBlock("div", shared_We, [
              createVNode(
                Q,
                { title: "工作台", subtitle: z.value + "，" + unref(h).user?.displayName + " · " + unref(P) },
                {
                  actions: withCtx(() => [
                    unref(p).weather
                      ? (openBlock(), createBlock(WeatherWidget, { key: 0 }))
                      : createCommentVNode("", !0),
                    unref(h).can("project:manage") || unref(h).can("project:assigned-manage")
                      ? (openBlock(),
                        createElementBlock(
                          "button",
                          { key: 1, class: "primary-action", onClick: t[0] || (t[0] = (s) => (n.value = !0)) },
                          [
                            createVNode(w, { name: "plus", size: 16 }),
                            t[4] || (t[4] = createTextVNode("新建项目", -1)),
                          ],
                        ))
                      : createCommentVNode("", !0),
                  ]),
                  _: 1,
                },
                8,
                ["subtitle"],
              ),
              unref(h).can("project:read")
                ? (openBlock(),
                  createElementBlock("div", shared_Se, [
                    createElementVNode("div", shared_Ae, [
                      createVNode(WorkspaceActionPanel),
                      createVNode(T, { "initial-page-size": 5 }),
                      createElementVNode("section", shared_Ye, [
                        createElementVNode("header", null, [
                          t[6] || (t[6] = createElementVNode("h2", null, "近期项目", -1)),
                          createVNode(
                            _,
                            { to: "/projects", class: "identity-link" },
                            {
                              default: withCtx(() => [
                                t[5] || (t[5] = createTextVNode("全部项目", -1)),
                                createVNode(w, { name: "chevron", size: 14 }),
                              ]),
                              _: 1,
                            },
                          ),
                        ]),
                        y.value
                          ? (openBlock(), createBlock(L, { key: 0, kind: "loading", title: "正在读取项目" }))
                          : l.value
                            ? (openBlock(),
                              createBlock(
                                L,
                                { key: 1, kind: "error", title: "未能读取项目", description: l.value },
                                {
                                  default: withCtx(() => [
                                    createElementVNode("button", { class: "secondary-action", onClick: k }, "重试"),
                                  ]),
                                  _: 1,
                                },
                                8,
                                ["description"],
                              ))
                            : c.value?.projects.length
                              ? (openBlock(),
                                createBlock(X, { key: 3, projects: c.value.projects.slice(0, 3) }, null, 8, [
                                  "projects",
                                ]))
                              : (openBlock(), createElementBlock("p", shared_xe, "暂无可查看的项目")),
                      ]),
                    ]),
                    createElementVNode("aside", shared_Be, [
                      createVNode(q),
                      unref(p).calendar
                        ? (openBlock(),
                          createBlock(
                            WorkspaceCalendar,
                            {
                              key: 0,
                              events: c.value?.events || [],
                              busy: y.value,
                              error: l.value,
                              partial: c.value?.calendarPartial,
                              onRetry: k,
                            },
                            null,
                            8,
                            ["events", "busy", "error", "partial"],
                          ))
                        : createCommentVNode("", !0),
                      unref(p).updates
                        ? (openBlock(),
                          createElementBlock("section", shared_Ie, [
                            createElementVNode("header", null, [
                              t[7] || (t[7] = createElementVNode("h2", null, "项目动态", -1)),
                              createElementVNode(
                                "button",
                                { class: "identity-link", disabled: y.value, onClick: k },
                                "刷新",
                                8,
                                shared_Re,
                              ),
                            ]),
                            y.value
                              ? (openBlock(), createElementBlock("p", shared_Ee, "正在读取动态…"))
                              : l.value
                                ? (openBlock(), createElementBlock("p", shared_Ve, toDisplayString(l.value), 1))
                                : c.value?.updates.length
                                  ? (openBlock(),
                                    createElementBlock("ol", shared_qe, [
                                      (openBlock(!0),
                                      createElementBlock(
                                        Fragment,
                                        null,
                                        renderList(
                                          c.value.updates.slice(0, 5),
                                          (s) => (
                                            openBlock(),
                                            createElementBlock("li", { key: s.id }, [
                                              createVNode(
                                                _,
                                                { to: { path: "/projects/" + s.projectId, query: { tab: "audit" } } },
                                                {
                                                  default: withCtx(() => [
                                                    createElementVNode(
                                                      "strong",
                                                      null,
                                                      toDisplayString(s.actorName || "系统"),
                                                      1,
                                                    ),
                                                    createTextVNode(" " + toDisplayString(unref(H)(s.action)), 1),
                                                    createElementVNode(
                                                      "small",
                                                      null,
                                                      toDisplayString(
                                                        new Date(s.occurredAt).toLocaleString("zh-CN", {
                                                          month: "numeric",
                                                          day: "numeric",
                                                          hour: "2-digit",
                                                          minute: "2-digit",
                                                          hour12: !1,
                                                        }),
                                                      ) +
                                                        " · " +
                                                        toDisplayString(s.projectName),
                                                      1,
                                                    ),
                                                  ]),
                                                  _: 2,
                                                },
                                                1032,
                                                ["to"],
                                              ),
                                            ])
                                          ),
                                        ),
                                        128,
                                      )),
                                    ]))
                                  : (openBlock(), createElementBlock("p", shared_Te, "暂无项目动态")),
                            c.value?.updatesPartial
                              ? (openBlock(),
                                createElementBlock("p", shared_He, [
                                  t[8] || (t[8] = createTextVNode("部分动态未能读取 ", -1)),
                                  createElementVNode("button", { class: "identity-link", onClick: k }, "重试"),
                                ]))
                              : createCommentVNode("", !0),
                          ]))
                        : createCommentVNode("", !0),
                    ]),
                  ]))
                : (openBlock(),
                  createBlock(
                    L,
                    { key: 1, kind: "empty", title: "暂无可查看的项目" },
                    {
                      default: withCtx(() => [
                        createVNode(
                          _,
                          { to: "/settings/security", class: "secondary-action" },
                          { default: withCtx(() => [...(t[9] || (t[9] = [createTextVNode("账号与密码", -1)]))]), _: 1 },
                        ),
                      ]),
                      _: 1,
                    },
                  )),
              n.value
                ? (openBlock(), createBlock(V, { key: 2, onClose: t[1] || (t[1] = (s) => (n.value = !1)) }))
                : createCommentVNode("", !0),
            ]))
          : (openBlock(),
            createElementBlock("div", shared_Oe, [
              createElementVNode("header", shared_Ue, [
                createElementVNode("div", null, [
                  createElementVNode("p", shared_Ge, toDisplayString(unref(P)), 1),
                  createElementVNode(
                    "h1",
                    null,
                    toDisplayString(z.value) + "，" + toDisplayString(unref(h).user?.displayName) + "。",
                    1,
                  ),
                ]),
                createElementVNode("div", shared_Je, [
                  unref(h).can("project:manage") || unref(h).can("project:assigned-manage")
                    ? (openBlock(),
                      createElementBlock(
                        "button",
                        { key: 0, class: "primary-action", onClick: t[2] || (t[2] = (s) => (n.value = !0)) },
                        "新建项目",
                      ))
                    : createCommentVNode("", !0),
                  unref(p).weather ? (openBlock(), createBlock(WeatherWidget, { key: 1 })) : createCommentVNode("", !0),
                ]),
              ]),
              unref(h).can("project:read")
                ? (openBlock(),
                  createElementBlock(
                    Fragment,
                    { key: 0 },
                    [
                      createVNode(q),
                      createElementVNode(
                        "div",
                        {
                          class: normalizeClass([
                            "dashboard-grid",
                            { "dashboard-without-aside": !unref(p).calendar && !unref(p).updates },
                          ]),
                        },
                        [
                          createElementVNode("div", shared_Ke, [
                            createVNode(WorkspaceActionPanel),
                            createVNode(T, { "initial-page-size": 5 }),
                            createElementVNode("section", shared_Qe, [
                              createElementVNode("header", shared_Xe, [
                                createElementVNode("h2", null, [
                                  createVNode(w, { name: "folder", size: 17 }),
                                  t[10] || (t[10] = createTextVNode("近期项目", -1)),
                                ]),
                                createVNode(
                                  _,
                                  { class: "identity-link", to: "/projects" },
                                  {
                                    default: withCtx(() => [
                                      ...(t[11] || (t[11] = [createTextVNode("查看全部 →", -1)])),
                                    ]),
                                    _: 1,
                                  },
                                ),
                              ]),
                              y.value
                                ? (openBlock(),
                                  createBlock(L, { key: 0, kind: "loading", title: "正在读取项目", compact: "" }))
                                : l.value
                                  ? (openBlock(),
                                    createBlock(
                                      L,
                                      {
                                        key: 1,
                                        kind: "error",
                                        title: "未能读取项目",
                                        description: l.value,
                                        compact: "",
                                      },
                                      {
                                        default: withCtx(() => [
                                          createElementVNode(
                                            "button",
                                            { class: "secondary-action", onClick: k },
                                            "重试",
                                          ),
                                        ]),
                                        _: 1,
                                      },
                                      8,
                                      ["description"],
                                    ))
                                  : c.value?.projects.length
                                    ? (openBlock(),
                                      createElementBlock("div", shared_et, [
                                        createElementVNode("table", shared_tt, [
                                          t[12] ||
                                            (t[12] = createElementVNode(
                                              "thead",
                                              null,
                                              [
                                                createElementVNode("tr", null, [
                                                  createElementVNode("th", null, "项目"),
                                                  createElementVNode("th", null, "状态"),
                                                  createElementVNode("th", null, "完成进度"),
                                                  createElementVNode("th", null, "负责人"),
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
                                                c.value.projects.slice(0, 3),
                                                (s) => (
                                                  openBlock(),
                                                  createElementBlock("tr", { key: s.id }, [
                                                    createElementVNode("td", null, [
                                                      createVNode(
                                                        _,
                                                        { class: "project-name-link", to: "/projects/" + s.id },
                                                        {
                                                          default: withCtx(() => [
                                                            createElementVNode("span", shared_at, [
                                                              createVNode(
                                                                w,
                                                                { name: unref(ne)(s), size: 18 },
                                                                null,
                                                                8,
                                                                ["name"],
                                                              ),
                                                            ]),
                                                            createElementVNode("span", null, [
                                                              createElementVNode(
                                                                "strong",
                                                                null,
                                                                toDisplayString(s.name),
                                                                1,
                                                              ),
                                                              createElementVNode(
                                                                "small",
                                                                null,
                                                                toDisplayString(s.code) +
                                                                  " · " +
                                                                  toDisplayString(s.snapshot.typeName),
                                                                1,
                                                              ),
                                                            ]),
                                                          ]),
                                                          _: 2,
                                                        },
                                                        1032,
                                                        ["to"],
                                                      ),
                                                    ]),
                                                    createElementVNode("td", null, [
                                                      createVNode(le, { status: s.status }, null, 8, ["status"]),
                                                    ]),
                                                    createElementVNode("td", shared_st, [
                                                      createVNode(re, { value: s.progress }, null, 8, ["value"]),
                                                    ]),
                                                    createElementVNode("td", null, [
                                                      createVNode(ie, { name: s.managerName }, null, 8, ["name"]),
                                                    ]),
                                                  ])
                                                ),
                                              ),
                                              128,
                                            )),
                                          ]),
                                        ]),
                                      ]))
                                    : (openBlock(), createElementBlock("p", shared_Ze, "暂无可查看的项目")),
                            ]),
                          ]),
                          unref(p).calendar || unref(p).updates
                            ? (openBlock(),
                              createElementBlock("aside", shared_ot, [
                                unref(p).calendar
                                  ? (openBlock(),
                                    createBlock(
                                      WorkspaceCalendar,
                                      {
                                        key: 0,
                                        events: c.value?.events || [],
                                        busy: y.value,
                                        error: l.value,
                                        partial: c.value?.calendarPartial,
                                        onRetry: k,
                                      },
                                      null,
                                      8,
                                      ["events", "busy", "error", "partial"],
                                    ))
                                  : createCommentVNode("", !0),
                                unref(p).updates
                                  ? (openBlock(),
                                    createElementBlock("section", shared_nt, [
                                      createElementVNode("header", shared_lt, [
                                        createElementVNode("h2", null, [
                                          createVNode(w, { name: "clock", size: 17 }),
                                          t[13] || (t[13] = createTextVNode("项目动态", -1)),
                                        ]),
                                        createElementVNode(
                                          "button",
                                          { class: "identity-link", disabled: y.value, onClick: k },
                                          "刷新",
                                          8,
                                          shared_rt,
                                        ),
                                      ]),
                                      createElementVNode("div", shared_it, [
                                        y.value
                                          ? (openBlock(), createElementBlock("p", shared_ut, "正在读取动态…"))
                                          : l.value
                                            ? (openBlock(),
                                              createElementBlock("p", shared_dt, toDisplayString(l.value), 1))
                                            : c.value?.updates.length
                                              ? (openBlock(),
                                                createElementBlock("ol", shared_pt, [
                                                  (openBlock(!0),
                                                  createElementBlock(
                                                    Fragment,
                                                    null,
                                                    renderList(
                                                      c.value.updates.slice(0, 5),
                                                      (s) => (
                                                        openBlock(),
                                                        createElementBlock("li", { key: s.id }, [
                                                          createVNode(
                                                            _,
                                                            {
                                                              to: {
                                                                path: "/projects/" + s.projectId,
                                                                query: { tab: "audit" },
                                                              },
                                                            },
                                                            {
                                                              default: withCtx(() => [
                                                                createElementVNode(
                                                                  "strong",
                                                                  null,
                                                                  toDisplayString(s.actorName || "系统"),
                                                                  1,
                                                                ),
                                                                createTextVNode(
                                                                  " " + toDisplayString(unref(H)(s.action)),
                                                                  1,
                                                                ),
                                                                createElementVNode(
                                                                  "small",
                                                                  null,
                                                                  toDisplayString(
                                                                    new Date(s.occurredAt).toLocaleString("zh-CN", {
                                                                      month: "numeric",
                                                                      day: "numeric",
                                                                      hour: "2-digit",
                                                                      minute: "2-digit",
                                                                      hour12: !1,
                                                                    }),
                                                                  ) +
                                                                    " · " +
                                                                    toDisplayString(s.projectName),
                                                                  1,
                                                                ),
                                                              ]),
                                                              _: 2,
                                                            },
                                                            1032,
                                                            ["to"],
                                                          ),
                                                        ])
                                                      ),
                                                    ),
                                                    128,
                                                  )),
                                                ]))
                                              : (openBlock(), createElementBlock("p", shared_ct, "暂无项目动态")),
                                        c.value?.updatesPartial
                                          ? (openBlock(),
                                            createElementBlock("p", shared_vt, [
                                              t[14] || (t[14] = createTextVNode("部分动态未能读取 ", -1)),
                                              createElementVNode(
                                                "button",
                                                { class: "identity-link", onClick: k },
                                                "重试",
                                              ),
                                            ]))
                                          : createCommentVNode("", !0),
                                      ]),
                                    ]))
                                  : createCommentVNode("", !0),
                              ]))
                            : createCommentVNode("", !0),
                        ],
                        2,
                      ),
                    ],
                    64,
                  ))
                : (openBlock(),
                  createElementBlock("section", shared_mt, [
                    createVNode(
                      L,
                      { kind: "empty", title: "暂无可查看的项目" },
                      {
                        default: withCtx(() => [
                          createVNode(
                            _,
                            { to: "/account/security", class: "secondary-action" },
                            {
                              default: withCtx(() => [...(t[15] || (t[15] = [createTextVNode("账号与密码", -1)]))]),
                              _: 1,
                            },
                          ),
                        ]),
                        _: 1,
                      },
                    ),
                  ])),
              n.value
                ? (openBlock(), createBlock(V, { key: 2, onClose: t[3] || (t[3] = (s) => (n.value = !1)) }))
                : createCommentVNode("", !0),
            ]));
      }
    );
  },
});
const DashboardView = I(DashboardViewDefinition, [["__scopeId", "data-v-92a66399"]]);

export default DashboardView;
</script>
