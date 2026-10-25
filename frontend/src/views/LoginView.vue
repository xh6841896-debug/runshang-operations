<script>
/** LoginView 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../styles/online/LoginView.css";
import {
  openBlock,
  createElementBlock,
  defineComponent,
  useAuthStore,
  onMounted,
  onBeforeUnmount,
  createElementVNode,
  createVNode,
  withCtx,
  Transition,
  unref,
  withModifiers,
  toDisplayString,
  createCommentVNode,
  withDirectives,
  vModelText,
  vModelDynamic,
  normalizeClass,
  vModelCheckbox,
  Fragment,
  normalizeStyle,
  createTextVNode,
  withKeys,
  useRoute,
  ref,
  apiRequest,
  ApiError,
  preferredHome,
  useRouter,
} from "../modules/runtime.js";
import LoginBrandPanel from "../components/login/LoginBrandPanel.vue";
import { u as ue } from "../modules/interface-motion.js";
import { u as ve } from "../modules/operation-message.js";
import { b as fe } from "../modules/brand-logo.js";
import {
  shared_ye,
  shared_ke,
  shared_we,
  shared_xe,
  shared__e,
  shared_ze,
  shared_Ee,
  shared_Fe,
  shared_Ce,
  shared_De,
  shared_Be,
  shared_Ae,
  shared_Me,
  shared_Se,
  shared_Ue,
  shared_Ze,
  shared_Ge,
  shared_Te,
  shared_Ve,
  shared_qe,
  shared_Oe,
  shared_Pe,
  shared_Le,
  shared_Ne,
  shared_Ie,
  shared_Ke,
  shared_Re,
  shared_We,
  shared_$e,
  shared_je,
  shared_He,
  shared_Je,
  shared_Qe,
  shared_Xe,
  shared_Ye,
  shared_es,
  shared_ss,
  shared_as,
  shared_ts,
  shared_ls,
  shared_is,
  shared_os,
  shared_rs,
  shared_ns,
  shared_ds,
  shared_cs,
} from "../modules/login-view.js";
const LoginView = defineComponent({
  __name: "LoginView",
  setup(N) {
    const y = useAuthStore(),
      _ = useRoute(),
      I = useRouter(),
      K = ve(),
      h = ref(!1),
      u = ref(!1),
      d = ref(!1),
      D = ref(""),
      B = ref(""),
      A = ref(!1),
      b = ref(""),
      m = ref(0),
      n = ref(),
      t = ref(""),
      v = ref(!1),
      g = ref(!1),
      z = ref(!1),
      p = ref(""),
      k = ref(),
      G = ref(),
      { motionEnabled: M } = ue();
    let E,
      T = !1;
    function w() {
      (clearTimeout(E), (E = void 0));
    }
    async function x() {
      if (d.value) return;
      (w(), (d.value = !0), (m.value = 0), (t.value = ""), (n.value = void 0), (p.value = ""));
      let a;
      try {
        const e = await apiRequest("/auth/slide", { cache: "no-store", signal: AbortSignal.timeout(12e3) });
        (await Promise.race([
          Promise.all(
            [e.background, e.piece].map(async (l) => {
              const F = new Image();
              ((F.src = l), await F.decode());
            }),
          ),
          new Promise((l, F) => {
            a = setTimeout(() => F(new Error("拼图图片加载超时")), 8e3);
          }),
        ]),
          (n.value = e));
      } catch (e) {
        p.value = e instanceof ApiError ? e.message : "拼图加载失败，请重试。";
      } finally {
        (clearTimeout(a), (d.value = !1));
      }
    }
    function R(a) {
      if (t.value) return;
      const e = k.value;
      (e && !e.open && (e.classList.toggle("business-puzzle-animated", M.value && a.detail > 0), e.showModal()),
        !n.value && !d.value && x());
    }
    function V(a) {
      w();
      const e = k.value;
      if (!e?.open) return;
      const l = a instanceof KeyboardEvent || (a instanceof MouseEvent && a.type === "click" && a.detail === 0);
      (e.classList.toggle("business-puzzle-animated", M.value && !l), e.close());
    }
    function W() {
      k.value?.open || (w(), G.value?.focus());
    }
    async function S(a) {
      if (!(!n.value || v.value || t.value || d.value)) {
        ((v.value = !0), (p.value = ""));
        try {
          const e = await apiRequest("/auth/slide", {
            method: "POST",
            body: JSON.stringify({ id: n.value.id, position: m.value }),
          });
          if (T) return;
          ((t.value = e.ticket),
            k.value?.open &&
              (w(),
              (E = setTimeout(() => {
                ((E = void 0), V(a));
              }, shared_cs))));
        } catch (e) {
          const l = e instanceof ApiError ? e.message : "验证失败，请重试。";
          (await x(), p.value || (p.value = l));
        } finally {
          v.value = !1;
        }
      }
    }
    async function $() {
      if (!(u.value || !t.value)) {
        ((b.value = ""), (u.value = !0));
        try {
          (await y.login({
            username: D.value.trim(),
            password: B.value,
            rememberMe: A.value,
            verificationTicket: t.value,
          }),
            (h.value = !0));
          const a = typeof _.query.redirect == "string" ? _.query.redirect : preferredHome(),
            e = a.startsWith("/") && !a.startsWith("//") && !a.includes("\\") && !a.startsWith("/login") ? a : "/";
          await I.replace(y.user?.passwordChangeRequired ? "/account/security" : e);
        } catch (a) {
          ((h.value = !1), (b.value = a instanceof ApiError ? a.message : "登录失败，请稍后重试。"), await x());
        } finally {
          u.value = !1;
        }
      }
    }
    return (
      onMounted(() => {
        (_.query.reason === "security-updated" && (K.value = "密码已更新，请重新登录。"), x());
      }),
      onBeforeUnmount(() => {
        ((T = !0), w());
      }),
      (a, e) => (
        openBlock(),
        createElementBlock(
          "div",
          { class: "business-login", "data-motion": unref(M) ? "on" : "off" },
          [
            e[24] ||
              (e[24] = createElementVNode("div", { class: "business-backdrop", "aria-hidden": "true" }, null, -1)),
            createVNode(
              Transition,
              { name: "business-feedback" },
              {
                default: withCtx(() => [
                  u.value || h.value
                    ? (openBlock(),
                      createElementBlock("div", shared_ke, [
                        e[6] || (e[6] = createElementVNode("span", { class: "business-spinner" }, null, -1)),
                        createElementVNode("h2", null, toDisplayString(h.value ? "正在进入工作台" : "正在登录"), 1),
                      ]))
                    : createCommentVNode("", !0),
                ]),
                _: 1,
              },
            ),
            createElementVNode("header", shared_we, [
              createElementVNode("div", shared_xe, [
                createElementVNode(
                  "img",
                  {
                    class: "business-brand-mark",
                    src: unref(fe),
                    width: "5398",
                    height: "1506",
                    alt: "",
                    "aria-hidden": "true",
                  },
                  null,
                  8,
                  shared__e,
                ),
                e[7] ||
                  (e[7] = createElementVNode(
                    "span",
                    { class: "business-brand-divider", "aria-hidden": "true" },
                    null,
                    -1,
                  )),
                e[8] || (e[8] = createElementVNode("span", { class: "business-brand-product" }, "项目管理系统", -1)),
              ]),
            ]),
            createElementVNode("main", shared_ze, [
              createElementVNode(
                "section",
                { class: "business-portal", "aria-labelledby": "login-title", "aria-busy": u.value },
                [
                  createElementVNode("div", shared_Fe, [createVNode(LoginBrandPanel)]),
                  createElementVNode("div", shared_Ce, [
                    e[20] ||
                      (e[20] = createElementVNode(
                        "div",
                        { class: "business-form-heading" },
                        [createElementVNode("h1", { id: "login-title" }, "登录工作空间")],
                        -1,
                      )),
                    createElementVNode(
                      "form",
                      { class: "business-form", onSubmit: withModifiers($, ["prevent"]) },
                      [
                        b.value
                          ? (openBlock(), createElementBlock("p", shared_De, toDisplayString(b.value), 1))
                          : unref(_).query.reason === "expired"
                            ? (openBlock(), createElementBlock("p", shared_Be, "登录已过期，请重新登录。"))
                            : createCommentVNode("", !0),
                        createElementVNode("div", shared_Ae, [
                          e[10] || (e[10] = createElementVNode("label", { for: "username" }, "员工账号", -1)),
                          createElementVNode("div", shared_Me, [
                            e[9] ||
                              (e[9] = createElementVNode(
                                "svg",
                                { viewBox: "0 0 24 24", "aria-hidden": "true" },
                                [
                                  createElementVNode("circle", { cx: "12", cy: "8", r: "3.5" }),
                                  createElementVNode("path", { d: "M5 21v-2a7 7 0 0 1 14 0v2" }),
                                ],
                                -1,
                              )),
                            withDirectives(
                              createElementVNode(
                                "input",
                                {
                                  id: "username",
                                  "onUpdate:modelValue": e[0] || (e[0] = (l) => (D.value = l)),
                                  name: "username",
                                  autocomplete: "username",
                                  required: "",
                                  maxlength: "128",
                                  placeholder: "请输入员工账号",
                                  "aria-describedby": b.value ? "login-error" : void 0,
                                },
                                null,
                                8,
                                shared_Se,
                              ),
                              [[vModelText, D.value]],
                            ),
                          ]),
                        ]),
                        createElementVNode("div", shared_Ue, [
                          e[14] || (e[14] = createElementVNode("label", { for: "password" }, "登录密码", -1)),
                          createElementVNode("div", shared_Ze, [
                            e[13] ||
                              (e[13] = createElementVNode(
                                "svg",
                                { viewBox: "0 0 24 24", "aria-hidden": "true" },
                                [
                                  createElementVNode("rect", { x: "5", y: "10", width: "14", height: "11", rx: "2" }),
                                  createElementVNode("path", { d: "M8 10V7a4 4 0 0 1 8 0v3M12 14v3" }),
                                ],
                                -1,
                              )),
                            withDirectives(
                              createElementVNode(
                                "input",
                                {
                                  id: "password",
                                  "onUpdate:modelValue": e[1] || (e[1] = (l) => (B.value = l)),
                                  name: "password",
                                  type: g.value ? "text" : "password",
                                  autocomplete: "current-password",
                                  required: "",
                                  maxlength: "256",
                                  placeholder: "请输入登录密码",
                                  "aria-describedby": b.value ? "login-error" : void 0,
                                },
                                null,
                                8,
                                shared_Ge,
                              ),
                              [[vModelDynamic, B.value]],
                            ),
                            createElementVNode(
                              "button",
                              {
                                type: "button",
                                class: "business-icon-button business-password-toggle",
                                "aria-label": g.value ? "隐藏密码" : "显示密码",
                                "aria-pressed": g.value,
                                onClick: e[2] || (e[2] = (l) => (g.value = !g.value)),
                              },
                              [
                                (openBlock(),
                                createElementBlock("svg", shared_Ve, [
                                  e[11] ||
                                    (e[11] = createElementVNode(
                                      "path",
                                      { d: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" },
                                      null,
                                      -1,
                                    )),
                                  e[12] ||
                                    (e[12] = createElementVNode("circle", { cx: "12", cy: "12", r: "3" }, null, -1)),
                                  g.value
                                    ? (openBlock(), createElementBlock("path", shared_qe))
                                    : createCommentVNode("", !0),
                                ])),
                              ],
                              8,
                              shared_Te,
                            ),
                          ]),
                        ]),
                        createElementVNode("div", shared_Oe, [
                          e[17] ||
                            (e[17] = createElementVNode("span", { class: "business-field-label" }, "安全验证", -1)),
                          createElementVNode(
                            "button",
                            {
                              id: "verification-trigger",
                              ref_key: "puzzleTrigger",
                              ref: G,
                              type: "button",
                              class: normalizeClass(["business-verification-trigger", { verified: t.value }]),
                              disabled: u.value || h.value,
                              "aria-haspopup": "dialog",
                              "aria-controls": "puzzle-dialog",
                              onClick: R,
                            },
                            [
                              e[15] ||
                                (e[15] = createElementVNode(
                                  "svg",
                                  { class: "business-verification-icon", viewBox: "0 0 24 24", "aria-hidden": "true" },
                                  [
                                    createElementVNode("path", {
                                      d: "M12 3 4 6v6c0 4 3.5 7 8 9 4.5-2 8-5 8-9V6l-8-3Z",
                                    }),
                                    createElementVNode("path", { d: "m9 12 2 2 4-4" }),
                                  ],
                                  -1,
                                )),
                              createElementVNode(
                                "span",
                                shared_Le,
                                toDisplayString(
                                  t.value ? "验证通过" : p.value ? "拼图加载或验证失败，点击重试" : "点击完成拼图验证",
                                ),
                                1,
                              ),
                              e[16] ||
                                (e[16] = createElementVNode(
                                  "svg",
                                  { class: "business-verification-arrow", viewBox: "0 0 24 24", "aria-hidden": "true" },
                                  [createElementVNode("path", { d: "m9 5 7 7-7 7" })],
                                  -1,
                                )),
                            ],
                            10,
                            shared_Pe,
                          ),
                        ]),
                        createElementVNode("div", shared_Ne, [
                          createElementVNode("label", shared_Ie, [
                            withDirectives(
                              createElementVNode(
                                "input",
                                { "onUpdate:modelValue": e[3] || (e[3] = (l) => (A.value = l)), type: "checkbox" },
                                null,
                                512,
                              ),
                              [[vModelCheckbox, A.value]],
                            ),
                            e[18] || (e[18] = createElementVNode("span", null, "保持登录", -1)),
                          ]),
                          createElementVNode(
                            "button",
                            {
                              type: "button",
                              class: "business-text-button",
                              "aria-expanded": z.value,
                              "aria-controls": "login-help",
                              onClick: e[4] || (e[4] = (l) => (z.value = !z.value)),
                            },
                            "登录遇到问题？",
                            8,
                            shared_Ke,
                          ),
                        ]),
                        z.value
                          ? (openBlock(),
                            createElementBlock("p", shared_Re, "请联系系统管理员，确认账号状态或重置登录密码。"))
                          : createCommentVNode("", !0),
                        createElementVNode(
                          "button",
                          {
                            type: "submit",
                            class: "business-submit",
                            disabled: u.value || h.value || !t.value,
                            "aria-describedby": "verification-hint",
                          },
                          [
                            createElementVNode("span", null, toDisplayString(u.value ? "登录中…" : "登录工作空间"), 1),
                            e[19] ||
                              (e[19] = createElementVNode(
                                "svg",
                                { viewBox: "0 0 24 24", "aria-hidden": "true" },
                                [createElementVNode("path", { d: "M4 12h16m-6-6 6 6-6 6" })],
                                -1,
                              )),
                          ],
                          8,
                          shared_We,
                        ),
                        createElementVNode(
                          "span",
                          shared_$e,
                          toDisplayString(t.value ? "安全验证已完成，可以登录。" : "请先完成安全验证，再登录。"),
                          1,
                        ),
                      ],
                      32,
                    ),
                  ]),
                ],
                8,
                shared_Ee,
              ),
            ]),
            createElementVNode(
              "dialog",
              {
                id: "puzzle-dialog",
                ref_key: "puzzleDialog",
                ref: k,
                class: "business-puzzle-dialog",
                "aria-labelledby": "puzzle-title",
                "aria-describedby": "puzzle-help",
                onClose: W,
              },
              [
                createElementVNode("div", shared_je, [
                  createElementVNode("h2", shared_He, toDisplayString(t.value ? "验证通过" : "安全验证"), 1),
                  createElementVNode(
                    "button",
                    { type: "button", class: "business-icon-button", "aria-label": "关闭验证窗口", onClick: V },
                    [
                      ...(e[21] ||
                        (e[21] = [
                          createElementVNode(
                            "svg",
                            { viewBox: "0 0 24 24", "aria-hidden": "true" },
                            [createElementVNode("path", { d: "m6 6 12 12M18 6 6 18" })],
                            -1,
                          ),
                        ])),
                    ],
                  ),
                ]),
                createElementVNode(
                  "div",
                  { class: "business-puzzle-control", "aria-busy": d.value || v.value },
                  [
                    createElementVNode("div", shared_Qe, [
                      n.value
                        ? (openBlock(),
                          createElementBlock(
                            Fragment,
                            { key: 0 },
                            [
                              createElementVNode(
                                "img",
                                {
                                  class: "business-puzzle-background",
                                  src: n.value.background,
                                  alt: "拖动拼图，对齐图片中的缺口",
                                  draggable: "false",
                                },
                                null,
                                8,
                                shared_Xe,
                              ),
                              createElementVNode(
                                "img",
                                {
                                  class: "business-puzzle-piece",
                                  src: n.value.piece,
                                  alt: "",
                                  draggable: "false",
                                  style: normalizeStyle({
                                    left: (m.value / 320) * 100 + "%",
                                    top: (n.value.top / 140) * 100 + "%",
                                  }),
                                },
                                null,
                                12,
                                shared_Ye,
                              ),
                            ],
                            64,
                          ))
                        : createCommentVNode("", !0),
                      d.value || v.value
                        ? (openBlock(),
                          createElementBlock("span", shared_es, [
                            e[22] ||
                              (e[22] = createElementVNode("span", { class: "business-spinner small" }, null, -1)),
                            createTextVNode(toDisplayString(d.value ? "正在加载拼图" : "正在校验拼图"), 1),
                          ]))
                        : t.value
                          ? (openBlock(),
                            createElementBlock("span", shared_ss, [
                              ...(e[23] ||
                                (e[23] = [
                                  createElementVNode(
                                    "svg",
                                    {
                                      class: "business-success-mark",
                                      viewBox: "0 0 64 64",
                                      fill: "none",
                                      "aria-hidden": "true",
                                    },
                                    [
                                      createElementVNode("circle", { cx: "32", cy: "32", r: "27", pathLength: "1" }),
                                      createElementVNode("path", { d: "m19 32 9 9 18-19", pathLength: "1" }),
                                    ],
                                    -1,
                                  ),
                                  createElementVNode("strong", null, "验证通过", -1),
                                ])),
                            ]))
                          : n.value
                            ? createCommentVNode("", !0)
                            : (openBlock(), createElementBlock("span", shared_as, "拼图暂不可用，请点击换一张重试。")),
                    ]),
                    createElementVNode(
                      "label",
                      shared_ts,
                      toDisplayString(t.value ? "验证通过" : "拖动滑块，将拼图移入缺口"),
                      1,
                    ),
                    withDirectives(
                      createElementVNode(
                        "input",
                        {
                          id: "login-slide",
                          "onUpdate:modelValue": e[5] || (e[5] = (l) => (m.value = l)),
                          type: "range",
                          min: "0",
                          max: "274",
                          step: "1",
                          disabled: !n.value || !!t.value || v.value || d.value,
                          "aria-valuetext": "已移动 " + m.value + "，可用方向键微调并按回车校验",
                          "aria-describedby": "puzzle-help",
                          onPointerup: S,
                          onKeydown: withKeys(withModifiers(S, ["prevent"]), ["enter"]),
                        },
                        null,
                        40,
                        shared_ls,
                      ),
                      [[vModelText, m.value, void 0, { number: !0 }]],
                    ),
                    createElementVNode(
                      "p",
                      shared_is,
                      toDisplayString(t.value ? "验证通过" : "可用方向键微调位置，按回车或点击校验拼图。"),
                      1,
                    ),
                    p.value
                      ? (openBlock(), createElementBlock("p", shared_os, toDisplayString(p.value), 1))
                      : createCommentVNode("", !0),
                    createElementVNode("div", shared_rs, [
                      createElementVNode(
                        "button",
                        {
                          type: "button",
                          class: "business-text-button",
                          disabled: d.value || v.value || u.value || !!t.value,
                          onClick: x,
                        },
                        "换一张",
                        8,
                        shared_ns,
                      ),
                      createElementVNode(
                        "button",
                        {
                          type: "button",
                          class: "business-puzzle-confirm",
                          disabled: !n.value || !!t.value || v.value || d.value,
                          onClick: S,
                        },
                        toDisplayString(v.value ? "校验中…" : "校验拼图"),
                        9,
                        shared_ds,
                      ),
                    ]),
                  ],
                  8,
                  shared_Je,
                ),
              ],
              544,
            ),
          ],
          8,
          shared_ye,
        )
      )
    );
  },
});

export default LoginView;
</script>
