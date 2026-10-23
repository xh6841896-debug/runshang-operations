<script>
/** WorkspaceNotifications 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/AppShell.css";
import {
  defineComponent,
  useRoute,
  watch,
  resolveComponent,
  openBlock,
  createBlock,
  withCtx,
  createElementVNode,
  toDisplayString,
  unref,
  createVNode,
  createTextVNode,
  ref,
  computed,
  normalizeClass,
  createElementBlock,
  createCommentVNode,
  Fragment,
  renderList,
  ApiError,
  usePreferredPageSize,
  useUserPreferences,
  onUnmounted,
  apiRequest,
} from "../../modules/runtime.js";
import { _ as w } from "../../modules/app-icon.js";
import { _ as X } from "../../modules/component-options.js";
import { P as _e } from "../../modules/pagination-control.js";
import { w as ye, r as be, e as ge } from "../../modules/execution-api.js";
import {
  shared_Me,
  shared_Ue,
  shared_De,
  shared_We,
  shared_Be,
  shared_Fe,
  shared_He,
  shared_Je,
  shared_Ye,
  shared_Ge,
  shared_Qe,
  shared_Xe,
  shared_Ze,
  shared_ea,
  shared_aa,
} from "../../modules/app-shell.js";
const WorkspaceNotificationsDefinition = defineComponent({
  __name: "WorkspaceNotifications",
  setup(D) {
    const A = useRoute(),
      _ = ref(!1),
      r = ref(!1),
      $ = ref(""),
      n = ref(),
      k = ref(0),
      y = usePreferredPageSize(),
      C = ref(),
      x = useUserPreferences(),
      S = computed(() =>
        (n.value?.todos.items || []).filter(
          (d) => x.value.noticeKinds.includes(d.kind) && (!x.value.unreadOnly || !d.read),
        ),
      );
    function L(d) {
      d.key === "Escape" && _.value && ((_.value = !1), C.value?.focus());
    }
    let f = 0;
    const T = () => ({ status: "", priority: "", deadline: "", projectId: "", page: k.value });
    async function l() {
      const d = ++f;
      ((r.value = !0), ($.value = ""), (n.value = void 0));
      try {
        const o = await ge.workspace(T(), y.value);
        d === f && _.value && (n.value = o);
      } catch (o) {
        d === f && _.value && ($.value = o instanceof ApiError ? o.message : "消息读取失败，请重试。");
      } finally {
        d === f && (r.value = !1);
      }
    }
    async function I(d) {
      if (r.value) return;
      const o = ++f;
      ((r.value = !0), ($.value = ""));
      try {
        (await apiRequest("/projects/notices", {
          method: "POST",
          body: JSON.stringify({ ...T(), projectId: null, itemId: d.id, kind: d.kind, read: !d.read }),
        }),
          o === f && _.value && (await l()));
      } catch (s) {
        o === f && _.value && ($.value = s instanceof ApiError ? s.message : "阅读状态更新失败，请重试。");
      } finally {
        o === f && (r.value = !1);
      }
    }
    function R(d, o) {
      ((k.value = d), (y.value = o), l());
    }
    function z(d) {
      return (
        { CONFIRMATION: "shield", CLOSURE: "folder", ACTIVITY: "calendar", MATERIAL: "file", ISSUE: "alert" }[d] ||
        "check-square"
      );
    }
    return (
      watch(_, (d) => {
        d
          ? (document.addEventListener("keydown", L), (k.value = 0), l())
          : (document.removeEventListener("keydown", L), ++f, (n.value = void 0), ($.value = ""), (r.value = !1));
      }),
      watch(
        () => A.fullPath,
        () => {
          _.value = !1;
        },
      ),
      onUnmounted(() => {
        (++f, document.removeEventListener("keydown", L));
      }),
      (d, o) => {
        const s = resolveComponent("RouterLink"),
          b = resolveComponent("el-popover");
        return (
          openBlock(),
          createBlock(
            b,
            {
              visible: _.value,
              "onUpdate:visible": o[2] || (o[2] = (a) => (_.value = a)),
              trigger: "click",
              placement: "bottom-end",
              offset: 10,
              "popper-style": { width: "min(440px, calc(100vw - 24px))", padding: "0" },
            },
            {
              reference: withCtx(() => [
                createElementVNode(
                  "button",
                  {
                    ref_key: "bell",
                    ref: C,
                    type: "button",
                    class: "icon-control",
                    "aria-label": "消息通知",
                    "aria-expanded": _.value,
                    "aria-haspopup": "dialog",
                  },
                  [createVNode(w, { name: "bell", size: 20 })],
                  8,
                  shared_Me,
                ),
              ]),
              default: withCtx(() => [
                createElementVNode("section", shared_Ue, [
                  createElementVNode("div", shared_De, [
                    createElementVNode("strong", null, [
                      o[3] || (o[3] = createTextVNode("待处理事项", -1)),
                      n.value
                        ? (openBlock(),
                          createElementBlock("span", shared_We, " · " + toDisplayString(n.value.todos.total), 1))
                        : createCommentVNode("", !0),
                    ]),
                    createElementVNode(
                      "button",
                      { class: "identity-link", disabled: r.value, onClick: l },
                      "刷新",
                      8,
                      shared_Be,
                    ),
                  ]),
                  r.value
                    ? (openBlock(), createElementBlock("p", shared_Fe, "正在读取消息…"))
                    : createCommentVNode("", !0),
                  $.value
                    ? (openBlock(),
                      createElementBlock("div", shared_He, [
                        createElementVNode("p", null, toDisplayString($.value), 1),
                        createElementVNode(
                          "button",
                          { class: "secondary-action", disabled: r.value, onClick: l },
                          "重试",
                          8,
                          shared_Je,
                        ),
                      ]))
                    : createCommentVNode("", !0),
                  n.value && !r.value
                    ? (openBlock(),
                      createElementBlock(
                        Fragment,
                        { key: 2 },
                        [
                          S.value.length
                            ? (openBlock(),
                              createElementBlock("ul", shared_Ge, [
                                (openBlock(!0),
                                createElementBlock(
                                  Fragment,
                                  null,
                                  renderList(
                                    S.value,
                                    (a) => (
                                      openBlock(),
                                      createElementBlock(
                                        "li",
                                        {
                                          key: a.kind + "-" + a.id,
                                          class: normalizeClass({ "notification-read": a.read }),
                                        },
                                        [
                                          createElementVNode("span", shared_Qe, [
                                            createVNode(w, { name: z(a.kind), size: 18 }, null, 8, ["name"]),
                                          ]),
                                          createElementVNode("div", shared_Xe, [
                                            createVNode(
                                              s,
                                              {
                                                to: {
                                                  path: "/projects/" + a.projectId,
                                                  query: { tab: unref(ye)(a.kind) },
                                                },
                                                onClick: o[1] || (o[1] = (i) => (_.value = !1)),
                                              },
                                              {
                                                default: withCtx(() => [createTextVNode(toDisplayString(a.name), 1)]),
                                                _: 2,
                                              },
                                              1032,
                                              ["to"],
                                            ),
                                            createElementVNode("small", null, toDisplayString(a.projectName), 1),
                                            createElementVNode("div", shared_Ze, [
                                              createElementVNode(
                                                "span",
                                                null,
                                                toDisplayString(unref(be)[a.risk] || "待处理"),
                                                1,
                                              ),
                                              a.dueDate
                                                ? (openBlock(),
                                                  createElementBlock("time", shared_ea, toDisplayString(a.dueDate), 1))
                                                : createCommentVNode("", !0),
                                            ]),
                                            createElementVNode(
                                              "button",
                                              {
                                                type: "button",
                                                class: "identity-link notification-read-action",
                                                onClick: (i) => I(a),
                                              },
                                              toDisplayString(a.read ? "标为未读" : "标为已读"),
                                              9,
                                              shared_aa,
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
                              createElementBlock("div", shared_Ye, [
                                createVNode(w, { name: "bell", size: 26 }),
                                createElementVNode(
                                  "p",
                                  null,
                                  toDisplayString(
                                    n.value.todos.items.length ? "本页没有符合通知偏好的事项" : "暂无消息",
                                  ),
                                  1,
                                ),
                                createVNode(
                                  s,
                                  {
                                    to: "/settings?section=notifications",
                                    onClick: o[0] || (o[0] = (a) => (_.value = !1)),
                                  },
                                  {
                                    default: withCtx(() => [
                                      ...(o[4] || (o[4] = [createTextVNode("调整通知偏好", -1)])),
                                    ]),
                                    _: 1,
                                  },
                                ),
                              ])),
                          n.value.todos.total > 0
                            ? (openBlock(),
                              createBlock(
                                _e,
                                {
                                  key: 2,
                                  "aria-label": "消息分页",
                                  page: k.value,
                                  "page-size": unref(y),
                                  total: n.value.todos.total,
                                  busy: r.value,
                                  onChange: R,
                                },
                                null,
                                8,
                                ["page", "page-size", "total", "busy"],
                              ))
                            : createCommentVNode("", !0),
                        ],
                        64,
                      ))
                    : createCommentVNode("", !0),
                ]),
              ]),
              _: 1,
            },
            8,
            ["visible"],
          )
        );
      }
    );
  },
});
const WorkspaceNotifications = X(WorkspaceNotificationsDefinition, [["__scopeId", "data-v-b2aba518"]]);

export default WorkspaceNotifications;
</script>
