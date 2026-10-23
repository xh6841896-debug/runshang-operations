<script>
/** PersonalSecurityView 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../styles/online/PersonalSecurityView.css";
import {
  defineComponent,
  useAuthStore,
  createElementBlock,
  unref,
  createBlock,
  withCtx,
  createCommentVNode,
  createVNode,
  createElementVNode,
  toDisplayString,
  Fragment,
  renderList,
  normalizeClass,
  createStaticVNode,
  withDirectives,
  withModifiers,
  vModelDynamic,
  useFormFeedback,
  computed,
  ref,
  resolveComponent,
  resolveDirective,
  openBlock,
  createTextVNode,
  apiRequest,
  useRouter,
} from "../modules/runtime.js";
import { u as K } from "../modules/appearance.js";
import { W as Q } from "../modules/workspace-page-header.js";
import { P as X } from "../modules/password-strength.js";
import { _ as ee } from "../modules/component-options.js";
import {
  shared_ae,
  shared_se,
  shared_te,
  shared_re,
  shared_oe,
  shared_ne,
  shared_le,
  shared_ie,
  shared_de,
  shared_ue,
  shared_ce,
  shared_ve,
  shared_pe,
  shared_me,
  shared_be,
  shared_we,
  shared_fe,
  shared_ye,
  shared_he,
  shared__e,
  shared_ge,
  shared_xe,
  shared_ke,
  shared_Pe,
  shared_Ce,
  shared_Re,
  shared_Me,
  shared_Se,
  shared_Ne,
  shared_Ae,
  shared_Ee,
  shared_Ve,
  shared_Be,
} from "../modules/personal-security-view.js";
const PersonalSecurityViewDefinition = defineComponent({
  __name: "PersonalSecurityView",
  props: { embedded: { type: Boolean, default: !1 } },
  setup(f) {
    const p = useFormFeedback(),
      l = useAuthStore(),
      B = useRouter(),
      q = K(),
      g = computed(() => q.value === "linear"),
      y = ref(""),
      i = ref(""),
      c = ref(""),
      m = ref(""),
      o = ref(!1),
      s = ref({ current: !1, next: !1, confirmation: !1 }),
      D = {
        SYSTEM_ADMIN: "系统管理员",
        COMPANY_LEADER: "总经理",
        CHAIRMAN: "董事长",
        DEPARTMENT_MANAGER: "部门总监",
        PROJECT_MANAGER: "项目主管",
        PROJECT_MEMBER: "项目成员",
      },
      T = computed(() => Array.from((l.user?.displayName || l.user?.username || "员").trim())[0] || "员"),
      F = computed(() => new TextEncoder().encode(i.value).length),
      P = computed(() => i.value.length >= 8 && !!i.value.trim()),
      C = computed(() => F.value <= 72),
      h = computed(() => !!c.value && c.value === i.value);
    async function I() {
      if (!o.value) {
        if (((m.value = ""), !P.value)) {
          p.errors.value = { newPassword: "新密码至少需要 8 个字符。" };
          return;
        }
        if (!C.value) {
          p.errors.value = { newPassword: "新密码过长，请缩短后重试。" };
          return;
        }
        if (!h.value) {
          p.errors.value = { confirmation: "两次输入的新密码不一致。" };
          return;
        }
        o.value = !0;
        try {
          (await apiRequest("/auth/password", {
            method: "POST",
            body: JSON.stringify({ currentPassword: y.value, newPassword: i.value }),
          }),
            l.clearSession(),
            R(),
            await B.replace({ name: "login", query: { reason: "security-updated" } }));
        } catch (M) {
          m.value = p.message(M, "操作失败，请重试。");
        } finally {
          o.value = !1;
        }
      }
    }
    function R() {
      ((y.value = ""),
        (i.value = ""),
        (c.value = ""),
        (m.value = ""),
        (p.errors.value = {}),
        (s.value = { current: !1, next: !1, confirmation: !1 }));
    }
    return (M, a) => {
      const S = resolveComponent("RouterLink"),
        L = resolveDirective("field-errors");
      return (
        openBlock(),
        createElementBlock(
          "div",
          {
            class: normalizeClass([
              "account-page",
              { "page-wrap": !f.embedded, "account-embedded": f.embedded, "account-document": g.value },
            ]),
          },
          [
            !f.embedded && g.value
              ? (openBlock(),
                createElementBlock("div", shared_ae, [
                  unref(l).user?.passwordChangeRequired
                    ? createCommentVNode("", !0)
                    : (openBlock(),
                      createBlock(
                        S,
                        { key: 0, class: "account-back", to: "/settings" },
                        {
                          default: withCtx(() => [...(a[6] || (a[6] = [createTextVNode("← 返回系统设置", -1)]))]),
                          _: 1,
                        },
                      )),
                  createVNode(Q, { title: "账号与密码", subtitle: "管理当前登录账号的密码。" }),
                ]))
              : f.embedded
                ? createCommentVNode("", !0)
                : (openBlock(),
                  createElementBlock("div", shared_se, [
                    createElementVNode("div", null, [
                      unref(l).user?.passwordChangeRequired
                        ? createCommentVNode("", !0)
                        : (openBlock(),
                          createBlock(
                            S,
                            { key: 0, class: "account-back", to: "/settings" },
                            {
                              default: withCtx(() => [...(a[7] || (a[7] = [createTextVNode("← 返回系统设置", -1)]))]),
                              _: 1,
                            },
                          )),
                      a[8] || (a[8] = createElementVNode("h1", null, "账号与密码", -1)),
                    ]),
                  ])),
            createElementVNode("section", shared_te, [
              createElementVNode("div", shared_re, [
                createElementVNode("span", shared_oe, toDisplayString(T.value), 1),
                createElementVNode("div", null, [
                  createElementVNode("h2", null, toDisplayString(unref(l).user?.displayName), 1),
                  createElementVNode("p", null, toDisplayString(unref(l).user?.username), 1),
                ]),
              ]),
              createElementVNode("dl", null, [
                createElementVNode("div", null, [
                  a[9] || (a[9] = createElementVNode("dt", null, "角色", -1)),
                  createElementVNode("dd", shared_ne, [
                    (openBlock(!0),
                    createElementBlock(
                      Fragment,
                      null,
                      renderList(
                        unref(l).user?.roles,
                        (n) => (openBlock(), createElementBlock("span", { key: n }, toDisplayString(D[n] || n), 1)),
                      ),
                      128,
                    )),
                  ]),
                ]),
                createElementVNode("div", null, [
                  a[10] || (a[10] = createElementVNode("dt", null, "密码状态", -1)),
                  createElementVNode("dd", null, [
                    createElementVNode(
                      "span",
                      { class: normalizeClass(["account-status", { pending: unref(l).user?.passwordChangeRequired }]) },
                      toDisplayString(unref(l).user?.passwordChangeRequired ? "待更换临时密码" : "已设置"),
                      3,
                    ),
                  ]),
                ]),
              ]),
            ]),
            createElementVNode("div", shared_le, [
              createElementVNode("section", shared_ie, [
                a[21] ||
                  (a[21] = createStaticVNode(
                    '<header class="account-panel-head" data-v-12235956><svg viewBox="0 0 24 24" aria-hidden="true" data-v-12235956><rect x="5" y="10" width="14" height="11" rx="2" data-v-12235956></rect><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" data-v-12235956></path></svg><h2 id="password-heading" data-v-12235956>修改密码</h2></header>',
                    1,
                  )),
                g.value
                  ? (openBlock(), createElementBlock("p", shared_de, "更新密码后需要重新登录。"))
                  : createCommentVNode("", !0),
                withDirectives(
                  (openBlock(),
                  createElementBlock(
                    "form",
                    { class: "account-form", "aria-busy": o.value, onSubmit: withModifiers(I, ["prevent"]) },
                    [
                      unref(l).user?.passwordChangeRequired
                        ? (openBlock(), createElementBlock("p", shared_ce, "请先更换临时密码。"))
                        : createCommentVNode("", !0),
                      m.value
                        ? (openBlock(), createElementBlock("p", shared_ve, toDisplayString(m.value), 1))
                        : createCommentVNode("", !0),
                      createElementVNode("div", shared_pe, [
                        a[13] || (a[13] = createElementVNode("label", { for: "current-password" }, "当前密码", -1)),
                        createElementVNode("div", shared_me, [
                          withDirectives(
                            createElementVNode(
                              "input",
                              {
                                name: "currentPassword",
                                id: "current-password",
                                "onUpdate:modelValue": a[0] || (a[0] = (n) => (y.value = n)),
                                type: s.value.current ? "text" : "password",
                                required: "",
                                autocomplete: "current-password",
                                maxlength: "256",
                                disabled: o.value,
                                "aria-describedby": m.value ? "password-error" : void 0,
                              },
                              null,
                              8,
                              shared_be,
                            ),
                            [[vModelDynamic, y.value]],
                          ),
                          createElementVNode(
                            "button",
                            {
                              type: "button",
                              disabled: o.value,
                              "aria-label": s.value.current ? "隐藏当前密码" : "显示当前密码",
                              "aria-pressed": s.value.current,
                              onClick: a[1] || (a[1] = (n) => (s.value.current = !s.value.current)),
                            },
                            [
                              (openBlock(),
                              createElementBlock("svg", shared_fe, [
                                a[11] ||
                                  (a[11] = createElementVNode(
                                    "path",
                                    { d: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" },
                                    null,
                                    -1,
                                  )),
                                a[12] ||
                                  (a[12] = createElementVNode("circle", { cx: "12", cy: "12", r: "3" }, null, -1)),
                                s.value.current
                                  ? (openBlock(), createElementBlock("path", shared_ye))
                                  : createCommentVNode("", !0),
                              ])),
                            ],
                            8,
                            shared_we,
                          ),
                        ]),
                      ]),
                      createElementVNode("div", shared_he, [
                        a[16] || (a[16] = createElementVNode("label", { for: "new-password" }, "新密码", -1)),
                        createElementVNode("div", shared__e, [
                          withDirectives(
                            createElementVNode(
                              "input",
                              {
                                name: "newPassword",
                                id: "new-password",
                                "onUpdate:modelValue": a[2] || (a[2] = (n) => (i.value = n)),
                                type: s.value.next ? "text" : "password",
                                required: "",
                                autocomplete: "new-password",
                                minlength: "8",
                                maxlength: "72",
                                disabled: o.value,
                                "aria-describedby": "password-rule",
                                "aria-invalid": i.value ? !P.value || !C.value : void 0,
                              },
                              null,
                              8,
                              shared_ge,
                            ),
                            [[vModelDynamic, i.value]],
                          ),
                          createElementVNode(
                            "button",
                            {
                              type: "button",
                              disabled: o.value,
                              "aria-label": s.value.next ? "隐藏新密码" : "显示新密码",
                              "aria-pressed": s.value.next,
                              onClick: a[3] || (a[3] = (n) => (s.value.next = !s.value.next)),
                            },
                            [
                              (openBlock(),
                              createElementBlock("svg", shared_ke, [
                                a[14] ||
                                  (a[14] = createElementVNode(
                                    "path",
                                    { d: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" },
                                    null,
                                    -1,
                                  )),
                                a[15] ||
                                  (a[15] = createElementVNode("circle", { cx: "12", cy: "12", r: "3" }, null, -1)),
                                s.value.next
                                  ? (openBlock(), createElementBlock("path", shared_Pe))
                                  : createCommentVNode("", !0),
                              ])),
                            ],
                            8,
                            shared_xe,
                          ),
                        ]),
                        a[17] ||
                          (a[17] = createElementVNode(
                            "div",
                            { class: "account-field-meta" },
                            [createElementVNode("small", { id: "password-rule" }, "至少 8 个字符")],
                            -1,
                          )),
                        createVNode(X, { password: i.value }, null, 8, ["password"]),
                      ]),
                      createElementVNode("div", shared_Ce, [
                        a[20] || (a[20] = createElementVNode("label", { for: "confirm-password" }, "确认新密码", -1)),
                        createElementVNode("div", shared_Re, [
                          withDirectives(
                            createElementVNode(
                              "input",
                              {
                                name: "confirmation",
                                id: "confirm-password",
                                "onUpdate:modelValue": a[4] || (a[4] = (n) => (c.value = n)),
                                type: s.value.confirmation ? "text" : "password",
                                required: "",
                                autocomplete: "new-password",
                                minlength: "8",
                                maxlength: "72",
                                disabled: o.value,
                                "aria-invalid": c.value ? !h.value : void 0,
                                "aria-describedby": "password-match",
                              },
                              null,
                              8,
                              shared_Me,
                            ),
                            [[vModelDynamic, c.value]],
                          ),
                          createElementVNode(
                            "button",
                            {
                              type: "button",
                              disabled: o.value,
                              "aria-label": s.value.confirmation ? "隐藏确认密码" : "显示确认密码",
                              "aria-pressed": s.value.confirmation,
                              onClick: a[5] || (a[5] = (n) => (s.value.confirmation = !s.value.confirmation)),
                            },
                            [
                              (openBlock(),
                              createElementBlock("svg", shared_Ne, [
                                a[18] ||
                                  (a[18] = createElementVNode(
                                    "path",
                                    { d: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" },
                                    null,
                                    -1,
                                  )),
                                a[19] ||
                                  (a[19] = createElementVNode("circle", { cx: "12", cy: "12", r: "3" }, null, -1)),
                                s.value.confirmation
                                  ? (openBlock(), createElementBlock("path", shared_Ae))
                                  : createCommentVNode("", !0),
                              ])),
                            ],
                            8,
                            shared_Se,
                          ),
                        ]),
                        createElementVNode(
                          "small",
                          {
                            id: "password-match",
                            class: normalizeClass(["account-match", { "account-invalid": c.value && !h.value }]),
                          },
                          toDisplayString(c.value ? (h.value ? "两次密码一致" : "两次输入的密码不一致") : ""),
                          3,
                        ),
                      ]),
                      createElementVNode("div", shared_Ee, [
                        createElementVNode(
                          "button",
                          { type: "submit", class: "primary-action", disabled: o.value },
                          toDisplayString(o.value ? "保存中…" : "保存并重新登录"),
                          9,
                          shared_Ve,
                        ),
                        createElementVNode(
                          "button",
                          { type: "button", class: "secondary-action", disabled: o.value, onClick: R },
                          "清空输入",
                          8,
                          shared_Be,
                        ),
                      ]),
                    ],
                    40,
                    shared_ue,
                  )),
                  [[L, unref(p)]],
                ),
              ]),
            ]),
          ],
          2,
        )
      );
    };
  },
});
const PersonalSecurityView = ee(PersonalSecurityViewDefinition, [["__scopeId", "data-v-12235956"]]);

export default PersonalSecurityView;
</script>
