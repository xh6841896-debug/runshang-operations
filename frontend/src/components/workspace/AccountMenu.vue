<script>
/** AccountMenu 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/AppShell.css";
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
  withKeys,
  withModifiers,
  toDisplayString,
  unref,
  createVNode,
  createTextVNode,
  ref,
  computed,
  nextTick,
} from "../../modules/runtime.js";
import { _ as w } from "../../modules/app-icon.js";
import { shared_$e, shared_Ce, shared_xe, shared_Se } from "../../modules/app-shell.js";
const AccountMenu = defineComponent({
  __name: "AccountMenu",
  emits: ["logout"],
  setup(D, { emit: A }) {
    const _ = A,
      r = useAuthStore(),
      $ = useRoute(),
      n = ref(!1),
      k = ref(),
      y = ref(),
      C = computed(() => ({
        path: "/settings",
        query: { returnTo: $.path.startsWith("/settings") ? $.query.returnTo : $.fullPath },
      })),
      x = computed(() => r.user?.displayName?.slice(0, 1) || "内");
    watch(
      () => $.fullPath,
      () => {
        n.value = !1;
      },
    );
    async function S() {
      ((n.value = !0), await nextTick(), y.value?.querySelector('[role="menuitem"]')?.focus());
    }
    function L() {
      ((n.value = !1), k.value?.focus());
    }
    function f(T) {
      const l = Array.from(y.value?.querySelectorAll('[role="menuitem"]') || []);
      if (!l.length) return;
      const I = l.indexOf(document.activeElement);
      l[(I + T + l.length) % l.length]?.focus();
    }
    return (T, l) => {
      const I = resolveComponent("RouterLink"),
        R = resolveComponent("el-popover");
      return (
        openBlock(),
        createBlock(
          R,
          {
            visible: n.value,
            "onUpdate:visible": l[4] || (l[4] = (z) => (n.value = z)),
            placement: "bottom-end",
            width: 244,
            trigger: "click",
          },
          {
            reference: withCtx(() => [
              createElementVNode(
                "button",
                {
                  ref_key: "trigger",
                  ref: k,
                  class: "account-control",
                  type: "button",
                  "aria-label": "账号菜单",
                  "aria-haspopup": "menu",
                  "aria-expanded": n.value,
                  onKeydown: [
                    withKeys(withModifiers(S, ["prevent"]), ["down"]),
                    withKeys(withModifiers(L, ["stop", "prevent"]), ["esc"]),
                  ],
                },
                [
                  createElementVNode("span", shared_Ce, toDisplayString(x.value), 1),
                  createElementVNode("span", shared_xe, [
                    createElementVNode("strong", null, toDisplayString(unref(r).user?.displayName), 1),
                    createElementVNode("small", null, toDisplayString(unref(r).user?.username), 1),
                  ]),
                ],
                40,
                shared_$e,
              ),
            ]),
            default: withCtx(() => [
              createElementVNode(
                "div",
                {
                  ref_key: "menu",
                  ref: y,
                  class: "account-popover",
                  role: "menu",
                  "aria-label": "账号操作",
                  onKeydown: [
                    l[2] ||
                      (l[2] = withKeys(
                        withModifiers((z) => f(1), ["prevent"]),
                        ["down"],
                      )),
                    l[3] ||
                      (l[3] = withKeys(
                        withModifiers((z) => f(-1), ["prevent"]),
                        ["up"],
                      )),
                    withKeys(withModifiers(L, ["stop", "prevent"]), ["esc"]),
                  ],
                },
                [
                  createElementVNode("span", null, toDisplayString(unref(r).user?.displayName), 1),
                  createElementVNode("strong", null, toDisplayString(unref(r).user?.username), 1),
                  createVNode(
                    I,
                    { role: "menuitem", to: C.value, onClick: l[0] || (l[0] = (z) => (n.value = !1)) },
                    {
                      default: withCtx(() => [
                        createVNode(w, { name: "settings", size: 16 }),
                        l[5] || (l[5] = createTextVNode("系统设置", -1)),
                      ]),
                      _: 1,
                    },
                    8,
                    ["to"],
                  ),
                  createElementVNode(
                    "button",
                    {
                      role: "menuitem",
                      type: "button",
                      onClick:
                        l[1] ||
                        (l[1] = (z) => {
                          ((n.value = !1), _("logout"));
                        }),
                    },
                    [createVNode(w, { name: "logout", size: 16 }), l[6] || (l[6] = createTextVNode("退出登录", -1))],
                  ),
                ],
                40,
                shared_Se,
              ),
            ]),
            _: 1,
          },
          8,
          ["visible"],
        )
      );
    };
  },
});

export default AccountMenu;
</script>
