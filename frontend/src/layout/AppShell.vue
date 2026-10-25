<script>
/** AppShell 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../styles/online/AppShell.css";
import {
  defineComponent,
  useAuthStore,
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
  nextTick,
  normalizeClass,
  createElementBlock,
  createCommentVNode,
  Fragment,
  renderList,
  onUnmounted,
  onMounted,
  Transition,
  resolveDynamicComponent,
  useRouter,
} from "../modules/runtime.js";
import { _ as w } from "../modules/app-icon.js";
import { _ as ee } from "../modules/page-state.js";
import { _ as X } from "../modules/component-options.js";
import { u as he } from "../modules/appearance.js";
import { b as F } from "../modules/brand-logo.js";
import { u as we } from "../modules/interface-motion.js";
import AccountMenu from "../components/workspace/AccountMenu.vue";
import WorkspaceSearch from "../components/workspace/WorkspaceSearch.vue";
import WorkspaceNotifications from "../components/workspace/WorkspaceNotifications.vue";
import {
  shared_oa,
  shared_na,
  shared_la,
  shared_ra,
  shared_ia,
  shared_ua,
  shared_ca,
  shared_da,
  shared_pa,
  shared_va,
  shared_fa,
  shared_ma,
  shared_ka,
  shared__a,
  shared_ya,
  shared_ba,
  shared_ga,
  shared_ha,
  shared_wa,
  shared_$a,
  shared_Ca,
  shared_xa,
  shared_Sa,
  shared_ja,
} from "../modules/app-shell.js";
const AppShellDefinition = defineComponent({
  __name: "AppShell",
  setup(D) {
    const A = useRoute(),
      _ = useRouter(),
      r = useAuthStore(),
      $ = he(),
      n = computed(() => $.value === "linear"),
      k = computed(
        () =>
          ["identity", "templates", "audit", "recycle-bin"].includes(String(A.name)) && A.query.fromSettings === "1",
      ),
      y = ref(!1),
      C = ref(!1),
      x = ref(!1),
      S = ref(!1),
      L = ref(""),
      f = ref();
    function T() {
      ((x.value = !1), nextTick(() => f.value?.focus()));
    }
    const { motionEnabled: l } = we(),
      I = [
        { to: "/", label: "工作台", icon: "grid", permission: "" },
        { to: "/projects", label: "项目管理", icon: "folder", permission: "project:read" },
        // 常用业务从侧栏直达同一份项目记录，赛事入口固定在第五项。
        { to: "/activities", label: "活动管理", icon: "calendar", permission: "project:read" },
        { to: "/tasks", label: "任务中心", icon: "check", permission: "project:read" },
        { to: "/races", label: "赛事大屏", icon: "flag", permission: "race:read" },
        { to: "/materials", label: "材料中心", icon: "file", permission: "project:read" },
        { to: "/resources", label: "共享资源", icon: "users", permission: "resource:read" },
      ],
      R = computed(() => I.filter((b) => !b.permission || r.can(b.permission))),
      z = computed(() => A.meta.title || "工作台");
    function d(b) {
      return b === "/" ? A.path === "/" : A.path.startsWith(b);
    }
    watch(
      () => A.fullPath,
      () => {
        ((y.value = !1), (x.value = !1));
      },
    );
    function o(b) {
      const a = b.target;
      b.key !== "/" ||
        b.ctrlKey ||
        b.metaKey ||
        b.altKey ||
        a.closest("input,textarea,select,[contenteditable='true'],[role='dialog']") ||
        !r.can("project:read") ||
        (b.preventDefault(), (x.value = !0));
    }
    (onMounted(() => window.addEventListener("keydown", o)),
      onUnmounted(() => window.removeEventListener("keydown", o)));
    async function s() {
      ((S.value = !0), (L.value = ""));
      try {
        (await r.logout(), await _.push({ name: "login" }));
      } catch {
        L.value = "退出尚未完成，请重试。";
      } finally {
        S.value = !1;
      }
    }
    return (b, a) => {
      const i = resolveComponent("RouterLink"),
        K = resolveComponent("RouterView"),
        ne = resolveComponent("el-drawer");
      return S.value || L.value
        ? (openBlock(),
          createElementBlock("main", shared_oa, [
            createElementVNode("section", shared_na, [
              createElementVNode("div", shared_la, [
                createElementVNode(
                  "img",
                  { class: "workspace-brand-logo", src: unref(F), alt: "润商网络", width: "5398", height: "1506" },
                  null,
                  8,
                  shared_ra,
                ),
                a[6] ||
                  (a[6] = createElementVNode(
                    "span",
                    null,
                    [createElementVNode("small", null, "培训及会展项目管理系统")],
                    -1,
                  )),
              ]),
              S.value
                ? (openBlock(),
                  createBlock(ee, {
                    key: 0,
                    kind: "loading",
                    title: "正在退出登录",
                    description: "请稍候，即将返回登录页。",
                  }))
                : (openBlock(),
                  createBlock(
                    ee,
                    { key: 1, kind: "error", title: "退出登录未完成", description: L.value },
                    {
                      default: withCtx(() => [
                        createElementVNode(
                          "button",
                          { type: "button", class: "primary-action", onClick: s },
                          "重试退出",
                        ),
                      ]),
                      _: 1,
                    },
                    8,
                    ["description"],
                  )),
            ]),
          ]))
        : (openBlock(),
          createElementBlock(
            "div",
            {
              key: 1,
              class: normalizeClass(["workspace-shell", { "sidebar-collapsed": C.value, "linear-workspace": n.value }]),
              "data-motion": unref(l) ? "on" : "off",
            },
            [
              a[13] ||
                (a[13] = createElementVNode("a", { class: "skip-link", href: "#mainContent" }, "跳到主要内容", -1)),
              createElementVNode("aside", shared_ua, [
                n.value
                  ? (openBlock(),
                    createElementBlock("div", shared_ca, [
                      createElementVNode(
                        "img",
                        {
                          class: "workspace-brand-logo",
                          src: unref(F),
                          alt: "润商网络",
                          width: "5398",
                          height: "1506",
                        },
                        null,
                        8,
                        shared_da,
                      ),
                      a[7] ||
                        (a[7] = createElementVNode(
                          "span",
                          null,
                          [createElementVNode("small", null, "项目管理系统")],
                          -1,
                        )),
                    ]))
                  : (openBlock(),
                    createElementBlock("div", shared_pa, [
                      createElementVNode(
                        "img",
                        {
                          class: "workspace-brand-logo",
                          src: unref(F),
                          alt: "润商网络",
                          width: "5398",
                          height: "1506",
                        },
                        null,
                        8,
                        shared_va,
                      ),
                      a[8] ||
                        (a[8] = createElementVNode(
                          "span",
                          null,
                          [createElementVNode("small", null, "项目管理系统")],
                          -1,
                        )),
                    ])),
                createElementVNode("nav", shared_fa, [
                  a[9] || (a[9] = createElementVNode("span", { class: "nav-section" }, "工作空间", -1)),
                  (openBlock(!0),
                  createElementBlock(
                    Fragment,
                    null,
                    renderList(
                      R.value,
                      (m) => (
                        openBlock(),
                        createBlock(
                          i,
                          {
                            key: m.to,
                            to: m.to,
                            class: normalizeClass({ active: d(m.to) }),
                            "aria-label": m.label,
                            title: m.label,
                            "aria-current": d(m.to) ? "page" : void 0,
                          },
                          {
                            default: withCtx(() => [
                              createVNode(w, { name: m.icon, size: 18 }, null, 8, ["name"]),
                              createElementVNode("span", null, toDisplayString(m.label), 1),
                            ]),
                            _: 2,
                          },
                          1032,
                          ["to", "class", "aria-label", "title", "aria-current"],
                        )
                      ),
                    ),
                    128,
                  )),
                ]),
                createElementVNode("div", shared_ma, [
                  n.value
                    ? (openBlock(), createElementBlock("div", shared_ka, [createVNode(AccountMenu, { onLogout: s })]))
                    : createCommentVNode("", !0),
                  createElementVNode(
                    "button",
                    {
                      class: "sidebar-collapse",
                      "aria-label": C.value ? "展开导航" : "收起导航",
                      "aria-expanded": !C.value,
                      onClick: a[0] || (a[0] = (m) => (C.value = !C.value)),
                    },
                    [
                      createVNode(w, { name: "chevron", size: 16 }),
                      createElementVNode("span", null, toDisplayString(C.value ? "展开导航" : "收起导航"), 1),
                    ],
                    8,
                    shared__a,
                  ),
                ]),
              ]),
              createElementVNode("div", shared_ya, [
                createElementVNode("header", shared_ba, [
                  createElementVNode("div", shared_ga, [
                    createElementVNode(
                      "button",
                      {
                        class: "icon-control mobile-nav-trigger",
                        "aria-label": "打开导航",
                        onClick: a[1] || (a[1] = (m) => (y.value = !0)),
                      },
                      [createVNode(w, { name: "menu" })],
                    ),
                    k.value
                      ? (openBlock(),
                        createBlock(
                          i,
                          {
                            key: 0,
                            class: "header-settings-return",
                            to: { path: "/settings", query: { section: "management" } },
                          },
                          {
                            default: withCtx(() => [...(a[10] || (a[10] = [createTextVNode("← 返回系统设置", -1)]))]),
                            _: 1,
                          },
                        ))
                      : n.value
                        ? (openBlock(),
                          createBlock(
                            i,
                            { key: 1, to: "/", class: "header-home-link" },
                            {
                              default: withCtx(() => [...(a[11] || (a[11] = [createTextVNode("工作空间", -1)]))]),
                              _: 1,
                            },
                          ))
                        : (openBlock(), createElementBlock("span", shared_ha, "培训及会展项目管理系统")),
                    createVNode(w, { class: "breadcrumb-divider", name: "chevron", size: 14 }),
                    createElementVNode("strong", null, toDisplayString(z.value), 1),
                  ]),
                  createElementVNode("div", shared_wa, [
                    unref(r).can("project:read")
                      ? (openBlock(),
                        createElementBlock(
                          "button",
                          {
                            key: 0,
                            ref_key: "searchTrigger",
                            ref: f,
                            class: "workspace-search-trigger",
                            "aria-label": "搜索工作空间",
                            "aria-keyshortcuts": "/",
                            onClick: a[2] || (a[2] = (m) => (x.value = !0)),
                          },
                          [
                            createVNode(w, { name: "search", size: 17 }),
                            a[12] || (a[12] = createElementVNode("span", null, "搜索", -1)),
                          ],
                          512,
                        ))
                      : createCommentVNode("", !0),
                    unref(r).can("project:read")
                      ? (openBlock(), createBlock(WorkspaceNotifications, { key: 1 }))
                      : createCommentVNode("", !0),
                    createElementVNode("div", shared_$a, [createVNode(AccountMenu, { onLogout: s })]),
                  ]),
                ]),
                createElementVNode("main", shared_Ca, [
                  createVNode(K, null, {
                    default: withCtx(({ Component: m, route: J }) => [
                      createVNode(
                        Transition,
                        { name: "workspace-route", mode: "out-in" },
                        {
                          default: withCtx(() => [
                            (openBlock(),
                            createBlock(resolveDynamicComponent(m), {
                              key: String(J.name).startsWith("settings") ? "settings" : J.path,
                            })),
                          ]),
                          _: 2,
                        },
                        1024,
                      ),
                    ]),
                    _: 1,
                  }),
                ]),
              ]),
              createVNode(
                ne,
                {
                  modelValue: y.value,
                  "onUpdate:modelValue": a[5] || (a[5] = (m) => (y.value = m)),
                  direction: "ltr",
                  size: "280px",
                  "with-header": !1,
                  class: "mobile-drawer",
                },
                {
                  default: withCtx(() => [
                    createElementVNode("div", shared_xa, [
                      createElementVNode(
                        "img",
                        {
                          class: "workspace-brand-logo",
                          src: unref(F),
                          alt: "润商网络",
                          width: "5398",
                          height: "1506",
                        },
                        null,
                        8,
                        shared_Sa,
                      ),
                      createElementVNode(
                        "button",
                        {
                          class: "icon-control",
                          "aria-label": "关闭导航",
                          onClick: a[3] || (a[3] = (m) => (y.value = !1)),
                        },
                        [createVNode(w, { name: "chevron", size: 18 })],
                      ),
                    ]),
                    createElementVNode("nav", shared_ja, [
                      (openBlock(!0),
                      createElementBlock(
                        Fragment,
                        null,
                        renderList(
                          R.value,
                          (m) => (
                            openBlock(),
                            createBlock(
                              i,
                              {
                                key: m.to,
                                to: m.to,
                                class: normalizeClass({ active: d(m.to) }),
                                onClick: a[4] || (a[4] = (J) => (y.value = !1)),
                              },
                              {
                                default: withCtx(() => [
                                  createVNode(w, { name: m.icon, size: 18 }, null, 8, ["name"]),
                                  createTextVNode(toDisplayString(m.label), 1),
                                ]),
                                _: 2,
                              },
                              1032,
                              ["to", "class"],
                            )
                          ),
                        ),
                        128,
                      )),
                    ]),
                  ]),
                  _: 1,
                },
                8,
                ["modelValue"],
              ),
              unref(r).can("project:read") && x.value
                ? (openBlock(), createBlock(WorkspaceSearch, { key: 0, open: x.value, onClose: T }, null, 8, ["open"]))
                : createCommentVNode("", !0),
            ],
            10,
            shared_ia,
          ));
    };
  },
});
const AppShell = X(AppShellDefinition, [["__scopeId", "data-v-58eb0e02"]]);

export default AppShell;
</script>
