<script>
/** WorkspaceCalendar 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/DashboardView.css";
import { _ as w } from "../../modules/app-icon.js";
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
} from "../../modules/runtime.js";
import { _ as I } from "../../modules/component-options.js";
import {
  shared_ue,
  shared_de,
  shared_ce,
  shared_pe,
  shared_ve,
  shared_me,
  shared_ye,
  shared_he,
  shared_ge,
  shared__e,
  shared_ke,
  shared_fe,
  shared_be,
  shared_we,
} from "../../modules/dashboard-view.js";
const WorkspaceCalendarDefinition = defineComponent({
  __name: "WorkspaceCalendar",
  props: { events: {}, busy: { type: Boolean }, error: {}, partial: { type: Boolean } },
  emits: ["retry"],
  setup(C, { emit: h }) {
    const c = C,
      y = h,
      l = new Date(),
      n = ref(new Date(l.getFullYear(), l.getMonth(), 1)),
      p = ref(new Date(l.getFullYear(), l.getMonth(), l.getDate()));
    function m(u) {
      return (
        u.getFullYear() + "-" + String(u.getMonth() + 1).padStart(2, "0") + "-" + String(u.getDate()).padStart(2, "0")
      );
    }
    const S = computed(() => {
        const u = new Date(n.value.getFullYear(), n.value.getMonth(), 1),
          t = (u.getDay() + 6) % 7,
          _ = new Date(n.value.getFullYear(), n.value.getMonth() + 1, 0).getDate();
        return Array.from({ length: t + _ }, (s, N) =>
          N < t ? null : new Date(u.getFullYear(), u.getMonth(), N - t + 1),
        );
      }),
      j = computed(() => c.events.filter((u) => u.date.slice(0, 10) === m(p.value)));
    function P(u) {
      return c.events.some((t) => t.date.slice(0, 10) === m(u));
    }
    function z(u) {
      ((n.value = new Date(n.value.getFullYear(), n.value.getMonth() + u, 1)), (p.value = n.value));
    }
    function k() {
      ((n.value = new Date(l.getFullYear(), l.getMonth(), 1)),
        (p.value = new Date(l.getFullYear(), l.getMonth(), l.getDate())));
    }
    return (u, t) => {
      const _ = resolveComponent("RouterLink");
      return (
        openBlock(),
        createElementBlock("section", shared_ue, [
          createElementVNode("header", shared_de, [
            createElementVNode("h2", null, [
              createVNode(w, { name: "calendar", size: 17 }),
              t[4] || (t[4] = createTextVNode("日程日历", -1)),
            ]),
            createElementVNode("button", { class: "identity-link", onClick: k }, "今天"),
          ]),
          createElementVNode("div", shared_ce, [
            createElementVNode("div", shared_pe, [
              createElementVNode(
                "strong",
                null,
                toDisplayString(n.value.getFullYear()) + " 年 " + toDisplayString(n.value.getMonth() + 1) + " 月",
                1,
              ),
              createElementVNode("div", null, [
                createElementVNode(
                  "button",
                  { class: "icon-control", "aria-label": "上个月", onClick: t[0] || (t[0] = (s) => z(-1)) },
                  [createVNode(w, { name: "chevron", class: "previous", size: 16 })],
                ),
                createElementVNode(
                  "button",
                  { class: "icon-control", "aria-label": "下个月", onClick: t[1] || (t[1] = (s) => z(1)) },
                  [createVNode(w, { name: "chevron", size: 16 })],
                ),
              ]),
            ]),
            createElementVNode("div", shared_ve, [
              (openBlock(),
              createElementBlock(
                Fragment,
                null,
                renderList(["一", "二", "三", "四", "五", "六", "日"], (s) =>
                  createElementVNode("span", { key: s, class: "calendar-week" }, toDisplayString(s), 1),
                ),
                64,
              )),
              (openBlock(!0),
              createElementBlock(
                Fragment,
                null,
                renderList(
                  S.value,
                  (s, N) => (
                    openBlock(),
                    createElementBlock(
                      Fragment,
                      { key: N },
                      [
                        s
                          ? (openBlock(),
                            createElementBlock(
                              "button",
                              {
                                key: 0,
                                class: normalizeClass([
                                  "calendar-day",
                                  { selected: m(s) === m(p.value), today: m(s) === m(unref(l)), "has-event": P(s) },
                                ]),
                                "aria-label": s.toLocaleDateString("zh-CN") + (P(s) ? "，有日程" : ""),
                                "aria-pressed": m(s) === m(p.value),
                                onClick: (Y) => (p.value = s),
                              },
                              [
                                createTextVNode(toDisplayString(s.getDate()), 1),
                                P(s) ? (openBlock(), createElementBlock("i", shared_ye)) : createCommentVNode("", !0),
                              ],
                              10,
                              shared_me,
                            ))
                          : (openBlock(), createElementBlock("span", shared_he)),
                      ],
                      64,
                    )
                  ),
                ),
                128,
              )),
            ]),
            createElementVNode("div", shared_ge, [
              createElementVNode("p", null, [
                createTextVNode(
                  toDisplayString(p.value.getMonth() + 1) + " 月 " + toDisplayString(p.value.getDate()) + " 日",
                  1,
                ),
                !C.busy && !C.error
                  ? (openBlock(),
                    createElementBlock("span", shared__e, " · " + toDisplayString(j.value.length) + " 项安排", 1))
                  : createCommentVNode("", !0),
              ]),
              C.busy
                ? (openBlock(), createElementBlock("p", shared_ke, "正在读取日程…"))
                : C.error
                  ? (openBlock(),
                    createElementBlock("p", shared_fe, [
                      createTextVNode(toDisplayString(C.error) + " ", 1),
                      createElementVNode(
                        "button",
                        { class: "identity-link", onClick: t[2] || (t[2] = (s) => y("retry")) },
                        "重试",
                      ),
                    ]))
                  : (openBlock(),
                    createElementBlock(
                      Fragment,
                      { key: 2 },
                      [
                        t[6] ||
                          (t[6] = createElementVNode(
                            "p",
                            { class: "calendar-scope" },
                            "最近 25 个可访问项目的活动及首页面待办",
                            -1,
                          )),
                        C.partial
                          ? (openBlock(),
                            createElementBlock("p", shared_be, [
                              t[5] || (t[5] = createTextVNode("部分日程未能读取 ", -1)),
                              createElementVNode(
                                "button",
                                { class: "identity-link", onClick: t[3] || (t[3] = (s) => y("retry")) },
                                "重试",
                              ),
                            ]))
                          : createCommentVNode("", !0),
                        j.value.length
                          ? createCommentVNode("", !0)
                          : (openBlock(), createElementBlock("p", shared_we, "当前范围内暂无安排")),
                      ],
                      64,
                    )),
              (openBlock(!0),
              createElementBlock(
                Fragment,
                null,
                renderList(
                  j.value,
                  (s) => (
                    openBlock(),
                    createBlock(
                      _,
                      { key: s.id, to: { path: "/projects/" + s.projectId, query: { tab: s.tab } } },
                      {
                        default: withCtx(() => [
                          t[7] || (t[7] = createElementVNode("span", { class: "calendar-event-mark" }, null, -1)),
                          createElementVNode("span", null, [
                            createElementVNode("strong", null, toDisplayString(s.name), 1),
                            createElementVNode(
                              "small",
                              null,
                              toDisplayString(s.kind) + " · " + toDisplayString(s.projectName),
                              1,
                            ),
                          ]),
                          createVNode(w, { name: "chevron", size: 14 }),
                        ]),
                        _: 2,
                      },
                      1032,
                      ["to"],
                    )
                  ),
                ),
                128,
              )),
            ]),
          ]),
        ])
      );
    };
  },
});
const WorkspaceCalendar = I(WorkspaceCalendarDefinition, [["__scopeId", "data-v-ddb16e52"]]);

export default WorkspaceCalendar;
</script>
