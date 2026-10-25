<script>
/** SettingsView 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../styles/online/SettingsView.css";
import {
  defineComponent,
  openBlock,
  createElementBlock,
  createElementVNode,
  createCommentVNode,
  toDisplayString,
  Fragment,
  renderList,
  ref,
  useAuthStore,
  useUserPreferences,
  watch,
  createVNode,
  withCtx,
  createTextVNode,
  unref,
  withDirectives,
  vModelSelect,
  vModelCheckbox,
  NOTICE_KINDS,
  createBlock,
  Suspense,
  computed,
  defineAsyncComponent,
  resolveComponent,
  preloadModule,
  normalizeClass,
  resolveDynamicComponent,
  useRoute,
  nextTick,
} from "../modules/runtime.js";
import { _ as T } from "../modules/app-icon.js";
import { _ as z } from "../modules/component-options.js";
import { u as te } from "../modules/workspace-widgets.js";
import PersonalSessions from "../components/online/PersonalSessions.vue";
import BuildVersion from "../components/BuildVersion.vue";
import {
  shared_ve,
  shared_me,
  shared__e,
  shared_ye,
  shared_fe,
  shared_ge,
  shared_be,
  shared_ke,
  shared_he,
  shared_Ee,
  shared_Se,
  shared_Te,
  shared_Ie,
  shared_Ve,
  shared_Ce,
  shared_we,
  shared_Ae,
  shared_Ne,
  shared_xe,
  shared_Re,
  shared_$e,
} from "../modules/settings-view.js";
const SettingsViewDefinition = defineComponent({
  __name: "SettingsView",
  setup(j) {
    const k = useRoute(),
      i = useAuthStore(),
      l = useUserPreferences(),
      _ = te(),
      f = ref(),
      h = computed(() =>
        [
          {
            id: "identity",
            name: "组织与权限",
            icon: "users",
            visible: i.user?.roles.includes("SYSTEM_ADMIN") && i.can("identity:manage"),
          },
          {
            id: "recycle",
            name: "回收站",
            icon: "trash",
            visible:
              (i.can("project:read") && (i.can("project:manage") || i.can("project:assigned-manage"))) ||
              (i.can("resource:read") && i.can("resource:manage")) ||
              (i.user?.roles.includes("SYSTEM_ADMIN") && i.can("template:manage")),
          },
          { id: "audit", name: "审计记录", icon: "shield", visible: i.can("audit:read") },
        ].filter((o) => o.visible),
      ),
      V = computed(() => [
        { id: "preferences", name: "工作习惯", icon: "settings" },
        { id: "workspace", name: "工作台", icon: "grid" },
        { id: "notifications", name: "通知偏好", icon: "bell" },
        { id: "security", name: "账号与密码", icon: "lock" },
        { id: "sessions", name: "登录设备", icon: "users" },
        ...h.value,
      ]),
      r = computed(() => {
        const o = k.name === "settings-security" ? "security" : String(k.query.section || "preferences");
        return o === "appearance"
          ? "preferences"
          : o === "management"
            ? h.value[0]?.id || "unavailable"
            : V.value.some((s) => s.id === o)
              ? o
              : "unavailable";
      }),
      d = computed(() => V.value.find((o) => o.id === r.value)?.name || "设置不可用"),
      g = {
        preferences: "调整当前账号在本浏览器的使用习惯，修改后自动保存。",
        workspace: "选择工作台需要显示的辅助信息。",
        notifications: "筛选铃铛内显示的事项，不影响真实待办和审批职责。",
        security: "查看本人资料并管理登录密码。",
        sessions: "查看本人有效登录，并退出其他设备。",
      },
      p = {
        identity: defineAsyncComponent(() => (() => import("../modules/identity-view.js"))()),
        recycle: defineAsyncComponent(() => (() => import("../modules/recycle-bin-view.js"))()),
        audit: defineAsyncComponent(() => (() => import("../modules/audit-view.js"))()),
      },
      C = computed(() => {
        const o = k.query.returnTo;
        return typeof o == "string" &&
          o.startsWith("/") &&
          !o.startsWith("//") &&
          !o.startsWith("/settings") &&
          !/[\\\u0000-\u001f]/.test(o)
          ? o
          : "/";
      });
    function U(o) {
      return {
        path: o === "security" ? "/settings/security" : "/settings",
        query: {
          ...(o !== "preferences" && o !== "security" ? { section: o } : {}),
          ...(C.value !== "/" ? { returnTo: C.value } : {}),
        },
      };
    }
    const q = [
        { id: "weather", name: "天气", description: "显示当前位置的天气。", icon: "sun" },
        { id: "calendar", name: "日程日历", description: "显示活动和待办日期。", icon: "calendar" },
        { id: "updates", name: "项目动态", description: "显示近期项目操作。", icon: "clock" },
      ],
      B = {
        CONFIRMATION: "立项确认",
        CLOSURE: "结项确认",
        STAGE: "项目阶段",
        MILESTONE: "里程碑",
        TASK: "工作任务",
        EXECUTION: "日常执行",
        ACTIVITY: "活动安排",
        MATERIAL: "材料归档",
        INDICATOR: "项目指标",
        ISSUE: "风险与问题",
        ENTERPRISE_SERVICE: "企业服务",
      };
    return (
      watch(r, async () => {
        (await nextTick(), f.value?.focus({ preventScroll: !0 }));
      }),
      (o, s) => {
        const N = resolveComponent("RouterLink");
        return (
          openBlock(),
          createElementBlock("div", shared_ve, [
            createVNode(
              N,
              { class: "settings-back", to: C.value },
              {
                default: withCtx(() => [
                  createVNode(T, { name: "chevron", size: 14 }),
                  s[5] || (s[5] = createTextVNode("返回工作空间", -1)),
                ]),
                _: 1,
              },
              8,
              ["to"],
            ),
            createElementVNode("section", shared_me, [
              createElementVNode("header", shared__e, [
                s[6] ||
                  (s[6] = createElementVNode(
                    "div",
                    null,
                    [
                      createElementVNode("h1", null, "系统设置"),
                      createElementVNode("p", null, "按日常需要调整你的工作空间。"),
                    ],
                    -1,
                  )),
                createElementVNode("div", shared_ye, [
                  createElementVNode("span", shared_fe, [
                    createVNode(T, { name: "user", size: 15 }),
                    createTextVNode(toDisplayString(unref(i).user?.displayName || unref(i).user?.username), 1),
                  ]),
                  createVNode(
                    N,
                    { class: "settings-close", to: C.value, "aria-label": "关闭设置" },
                    { default: withCtx(() => [createVNode(T, { name: "close", size: 18 })]), _: 1 },
                    8,
                    ["to"],
                  ),
                ]),
              ]),
              createElementVNode("div", shared_ge, [
                createElementVNode("nav", shared_be, [
                  (openBlock(!0),
                  createElementBlock(
                    Fragment,
                    null,
                    renderList(
                      V.value,
                      (t) => (
                        openBlock(),
                        createBlock(
                          N,
                          {
                            key: t.id,
                            to: U(t.id),
                            class: normalizeClass({ selected: r.value === t.id }),
                            "aria-current": r.value === t.id ? "page" : void 0,
                          },
                          {
                            default: withCtx(() => [
                              createVNode(T, { name: t.icon, size: 17 }, null, 8, ["name"]),
                              createTextVNode(toDisplayString(t.name), 1),
                            ]),
                            _: 2,
                          },
                          1032,
                          ["to", "class", "aria-current"],
                        )
                      ),
                    ),
                    128,
                  )),
                ]),
                createElementVNode(
                  "section",
                  { class: "settings-content", "aria-label": d.value },
                  [
                    p[r.value]
                      ? createCommentVNode("", !0)
                      : (openBlock(),
                        createElementBlock("header", shared_he, [
                          createElementVNode(
                            "h2",
                            { ref_key: "heading", ref: f, tabindex: "-1" },
                            toDisplayString(d.value),
                            513,
                          ),
                          createElementVNode("p", null, toDisplayString(g[r.value]), 1),
                        ])),
                    r.value === "preferences"
                      ? (openBlock(),
                        createElementBlock("div", shared_Ee, [
                          createElementVNode("label", null, [
                            s[8] || (s[8] = createTextVNode("登录后默认首页", -1)),
                            withDirectives(
                              createElementVNode(
                                "select",
                                {
                                  "onUpdate:modelValue": s[0] || (s[0] = (t) => (unref(l).home = t)),
                                  "aria-label": "登录后默认首页",
                                },
                                [
                                  s[7] || (s[7] = createElementVNode("option", { value: "/" }, "工作台", -1)),
                                  unref(i).can("project:read")
                                    ? (openBlock(), createElementBlock("option", shared_Se, "项目管理"))
                                    : createCommentVNode("", !0),
                                  unref(i).can("race:read")
                                    ? (openBlock(), createElementBlock("option", shared_Te, "赛事大屏"))
                                    : createCommentVNode("", !0),
                                ],
                                512,
                              ),
                              [[vModelSelect, unref(l).home]],
                            ),
                            s[9] ||
                              (s[9] = createElementVNode(
                                "small",
                                null,
                                "重新登录后生效；无权访问的首页会回到工作台。",
                                -1,
                              )),
                          ]),
                          createElementVNode("label", null, [
                            s[10] || (s[10] = createTextVNode("默认每页条数", -1)),
                            withDirectives(
                              createElementVNode(
                                "select",
                                {
                                  "onUpdate:modelValue": s[1] || (s[1] = (t) => (unref(l).pageSize = t)),
                                  "aria-label": "默认每页条数",
                                },
                                [
                                  (openBlock(),
                                  createElementBlock(
                                    Fragment,
                                    null,
                                    renderList([10, 20, 25, 50, 100], (t) =>
                                      createElementVNode(
                                        "option",
                                        { key: t, value: t },
                                        toDisplayString(t) + " 条",
                                        9,
                                        shared_Ie,
                                      ),
                                    ),
                                    64,
                                  )),
                                ],
                                512,
                              ),
                              [[vModelSelect, unref(l).pageSize, void 0, { number: !0 }]],
                            ),
                            s[11] ||
                              (s[11] = createElementVNode(
                                "small",
                                null,
                                "用于新打开且支持条数选择的业务列表；工作台摘要保持简短。",
                                -1,
                              )),
                          ]),
                          createElementVNode("label", null, [
                            s[13] || (s[13] = createTextVNode("表格信息密度", -1)),
                            withDirectives(
                              createElementVNode(
                                "select",
                                {
                                  "onUpdate:modelValue": s[2] || (s[2] = (t) => (unref(l).density = t)),
                                  "aria-label": "表格信息密度",
                                },
                                [
                                  ...(s[12] ||
                                    (s[12] = [
                                      createElementVNode("option", { value: "comfortable" }, "舒适", -1),
                                      createElementVNode("option", { value: "compact" }, "紧凑", -1),
                                    ])),
                                ],
                                512,
                              ),
                              [[vModelSelect, unref(l).density]],
                            ),
                          ]),
                        ]))
                      : r.value === "workspace"
                        ? (openBlock(),
                          createElementBlock("div", shared_Ve, [
                            (openBlock(),
                            createElementBlock(
                              Fragment,
                              null,
                              renderList(q, (t) =>
                                createElementVNode("label", { key: t.id }, [
                                  createVNode(T, { name: t.icon, size: 20 }, null, 8, ["name"]),
                                  createElementVNode("span", null, [
                                    createElementVNode("strong", null, toDisplayString(t.name), 1),
                                    createElementVNode("small", null, toDisplayString(t.description), 1),
                                  ]),
                                  withDirectives(
                                    createElementVNode(
                                      "input",
                                      {
                                        "onUpdate:modelValue": (R) => (unref(_)[t.id] = R),
                                        type: "checkbox",
                                        "aria-label": t.name,
                                      },
                                      null,
                                      8,
                                      shared_Ce,
                                    ),
                                    [[vModelCheckbox, unref(_)[t.id]]],
                                  ),
                                ]),
                              ),
                              64,
                            )),
                          ]))
                        : r.value === "notifications"
                          ? (openBlock(),
                            createElementBlock(
                              Fragment,
                              { key: 3 },
                              [
                                createElementVNode("label", shared_we, [
                                  withDirectives(
                                    createElementVNode(
                                      "input",
                                      {
                                        "onUpdate:modelValue": s[3] || (s[3] = (t) => (unref(l).unreadOnly = t)),
                                        type: "checkbox",
                                      },
                                      null,
                                      512,
                                    ),
                                    [[vModelCheckbox, unref(l).unreadOnly]],
                                  ),
                                  s[14] || (s[14] = createTextVNode("仅显示未读事项", -1)),
                                ]),
                                createElementVNode("fieldset", shared_Ae, [
                                  s[15] || (s[15] = createElementVNode("legend", null, "显示的事项类型", -1)),
                                  (openBlock(!0),
                                  createElementBlock(
                                    Fragment,
                                    null,
                                    renderList(
                                      unref(NOTICE_KINDS),
                                      (t) => (
                                        openBlock(),
                                        createElementBlock("label", { key: t, class: "settings-checkbox" }, [
                                          withDirectives(
                                            createElementVNode(
                                              "input",
                                              {
                                                "onUpdate:modelValue":
                                                  s[4] || (s[4] = (R) => (unref(l).noticeKinds = R)),
                                                type: "checkbox",
                                                value: t,
                                              },
                                              null,
                                              8,
                                              shared_Ne,
                                            ),
                                            [[vModelCheckbox, unref(l).noticeKinds]],
                                          ),
                                          createTextVNode(toDisplayString(B[t]), 1),
                                        ])
                                      ),
                                    ),
                                    128,
                                  )),
                                ]),
                                s[16] ||
                                  (s[16] = createElementVNode(
                                    "p",
                                    { class: "settings-help" },
                                    "铃铛按每页授权结果筛选；被隐藏的事项仍可从工作台处理。本系统当前不发送短信或微信通知。",
                                    -1,
                                  )),
                              ],
                              64,
                            ))
                          : r.value === "security"
                            ? (openBlock(),
                              createElementBlock(
                                Fragment,
                                { key: 4 },
                                [
                                  createVNode(
                                    N,
                                    { class: "settings-inline-back", to: U("preferences") },
                                    {
                                      default: withCtx(() => [
                                        ...(s[17] || (s[17] = [createTextVNode("← 返回工作习惯", -1)])),
                                      ]),
                                      _: 1,
                                    },
                                    8,
                                    ["to"],
                                  ),
                                  createVNode(se, { embedded: "" }),
                                ],
                                64,
                              ))
                            : r.value === "sessions"
                              ? (openBlock(), createBlock(PersonalSessions, { key: 5 }))
                              : p[r.value]
                                ? (openBlock(),
                                  createElementBlock("div", shared_xe, [
                                    (openBlock(),
                                    createBlock(
                                      Suspense,
                                      { timeout: 0 },
                                      {
                                        fallback: withCtx(() => [
                                          ...(s[18] ||
                                            (s[18] = [
                                              createElementVNode("p", { role: "status" }, "正在打开设置…", -1),
                                            ])),
                                        ]),
                                        default: withCtx(() => [
                                          (openBlock(), createBlock(resolveDynamicComponent(p[r.value]))),
                                        ]),
                                        _: 1,
                                      },
                                    )),
                                  ]))
                                : (openBlock(),
                                  createElementBlock(
                                    "p",
                                    shared_Re,
                                    "当前账号没有可管理的系统配置，请从左侧选择可用设置。",
                                  )),
                    ["preferences", "workspace", "notifications"].includes(r.value)
                      ? (openBlock(),
                        createElementBlock("p", shared_$e, [
                          createVNode(T, { name: "check", size: 15 }),
                          s[19] || (s[19] = createTextVNode("已自动保存", -1)),
                        ]))
                      : createCommentVNode("", !0),
                    createVNode(BuildVersion),
                  ],
                  8,
                  shared_ke,
                ),
              ]),
            ]),
          ])
        );
      }
    );
  },
});
const SettingsView = z(SettingsViewDefinition, [["__scopeId", "data-v-5e235287"]]);

export default SettingsView;
</script>
