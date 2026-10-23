<script>
/** PublicRegistrationView 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../styles/online/PublicRegistrationView.css";
import {
  defineComponent,
  watch,
  onBeforeUnmount,
  createElementBlock,
  createElementVNode,
  unref,
  createCommentVNode,
  Fragment,
  toDisplayString,
  createTextVNode,
  renderList,
  withModifiers,
  withDirectives,
  vModelRadio,
  vModelCheckbox,
  normalizeStyle,
  normalizeClass,
  useRoute,
  ref,
  computed,
  ApiError,
  openBlock,
  createBlock,
  nextTick,
} from "../modules/runtime.js";
import { b as ge } from "../modules/brand-logo.js";
import { r as X } from "../modules/registration-api.js";
import { i as J, b as Q, a as fe, m as ye } from "../modules/participant-api.js";
import { R as Y, c as be, d as ke, r as he } from "../modules/registration-field-input.js";
import { _ as _e } from "../modules/component-options.js";
import {
  shared_we,
  shared_Ee,
  shared_Ce,
  shared_Se,
  shared_Ae,
  shared_Re,
  shared_Ie,
  shared_Ne,
  shared_Ve,
  shared_xe,
  shared_Te,
  shared_Ue,
  shared_Be,
  shared_Oe,
  shared_Pe,
  shared_$e,
  shared_Le,
  shared_ze,
  shared_Fe,
  shared_De,
  shared_Ge,
  shared_Me,
  shared_je,
  shared_Ke,
  shared_He,
  shared_qe,
  shared_We,
  shared_Xe,
  shared_Je,
  shared_Qe,
  shared_Ye,
  shared_Ze,
  shared_et,
  shared_tt,
  shared_at,
  shared_st,
  shared_it,
  shared_nt,
  shared_lt,
} from "../modules/public-registration-view.js";
const PublicRegistrationViewDefinition = defineComponent({
  __name: "PublicRegistrationView",
  setup(rt) {
    const R = useRoute(),
      l = ref(),
      f = ref(),
      I = ref(!0),
      v = ref(!1),
      u = ref(""),
      k = ref(""),
      _ = ref(!1),
      P = ref(!1),
      g = ref([{ key: 1, name: "", phone: "", position: "" }]),
      G = ref(),
      M = ref(),
      j = ref(),
      h = ref("self"),
      N = ref(1),
      C = ref({}),
      S = ref({}),
      p = computed(() => l.value?.design?.definition || ke()),
      Z = computed(() => p.value.fields.filter((s) => s.scope === "ENTERPRISE")),
      ee = computed(() => p.value.fields.filter((s) => s.scope === "PERSON")),
      te = computed(() => ({ ...he(p.value), "--rs-primary": p.value.primaryColor }));
    function ae(s, e) {
      return ["name", "phone", "position"].includes(e.id)
        ? s[e.id]
        : S.value[s.key]?.[e.id] || (e.type === "CHECKBOX" ? [] : "");
    }
    function se(s, e, a) {
      ["name", "phone", "position"].includes(e.id) ? (s[e.id] = String(a)) : ((S.value[s.key] ||= {})[e.id] = a);
    }
    function K(s, e) {
      return Object.fromEntries(
        p.value.fields
          .filter((a) => a.scope === s && !be.has(a.id))
          .map((a) => [a.id, e[a.id] || (a.type === "CHECKBOX" ? [] : "")]),
      );
    }
    let H = 2,
      V = "",
      $ = "",
      b = 0;
    function A(s) {
      return new Date(s).toLocaleString("zh-CN", {
        month: "long",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: !1,
      });
    }
    async function L() {
      const s = ++b,
        e = String(R.params.token);
      ((I.value = !0), (u.value = ""));
      try {
        const a = await X.activity(e);
        if (s !== b) return;
        if (((l.value = a), (P.value = !1), a.wechatIdentified)) fe();
        else if (a.wechatEnabled && a.wechatConfigured && a.accepting && J() && ye()) {
          Q("registration", e);
          return;
        }
      } catch (a) {
        s === b && (u.value = a instanceof ApiError ? a.message : "页面加载失败，请重试");
      } finally {
        s === b && (I.value = !1);
      }
    }
    function ie() {
      g.value.length < 20 && g.value.push({ key: H++, name: "", phone: "", position: "" });
    }
    async function ne() {
      if (v.value || !l.value?.accepting || !G.value?.reportValidity()) return;
      const s = g.value.map((o) => ({ name: o.name.trim(), phone: o.phone.trim(), position: o.position.trim() }));
      if (((u.value = ""), !k.value.trim() || s.some((o) => !o.name))) {
        u.value = "请填写企业名称和参会人姓名";
        return;
      }
      if (new Set(s.map((o) => o.phone)).size !== s.length) {
        u.value = "参会人手机号不能重复";
        return;
      }
      const e = l.value.wechatEnabled && h.value === "self" ? g.value.findIndex((o) => o.key === N.value) : void 0;
      if (e !== void 0 && e < 0) {
        u.value = "请选择本人参会信息";
        return;
      }
      const a = l.value.design
          ? {
              version: l.value.design.version,
              data: {
                enterprise: K("ENTERPRISE", C.value),
                participants: g.value.map((o) => K("PERSON", S.value[o.key] || {})),
              },
            }
          : void 0,
        y = JSON.stringify({ enterpriseName: k.value.trim(), participants: s, selfIndex: e, custom: a });
      ((!V || y !== $) && ((V = le()), ($ = y)), (v.value = !0));
      const m = b,
        z = String(R.params.token);
      try {
        const o = await X.submit(z, {
          submissionId: V,
          enterpriseName: k.value.trim(),
          participants: s,
          consent: _.value,
          selfIndex: e,
          custom: a,
        });
        if (m !== b) return;
        ((f.value = o), (k.value = ""), (g.value = []), (_.value = !1), (C.value = {}), (S.value = {}));
      } catch (o) {
        if (m !== b) return;
        ((u.value = o instanceof ApiError ? o.message : "提交未确认，请重试"),
          o instanceof ApiError && o.code === "REGISTRATION_PAGE_CHANGED" && (P.value = !0),
          o instanceof ApiError &&
            ["REGISTRATION_CLOSED", "REGISTRATION_UNAVAILABLE"].includes(o.code) &&
            l.value &&
            (l.value.accepting = !1));
      } finally {
        m === b && (v.value = !1);
      }
    }
    function le() {
      const s = crypto.getRandomValues(new Uint8Array(16));
      ((s[6] = (s[6] & 15) | 64), (s[8] = (s[8] & 63) | 128));
      const e = Array.from(s, (a) => a.toString(16).padStart(2, "0")).join("");
      return `${e.slice(0, 8)}-${e.slice(8, 12)}-${e.slice(12, 16)}-${e.slice(16, 20)}-${e.slice(20)}`;
    }
    async function oe(s) {
      try {
        await navigator.clipboard.writeText(s);
      } catch {
        u.value = "请长按下方链接复制";
      }
    }
    return (
      watch(
        () => R.params.token,
        () => {
          ((l.value = void 0),
            (f.value = void 0),
            (k.value = ""),
            (_.value = !1),
            (v.value = !1),
            (C.value = {}),
            (S.value = {}));
          const s = H++;
          ((g.value = [{ key: s, name: "", phone: "", position: "" }]),
            (N.value = s),
            (h.value = "self"),
            (V = ""),
            ($ = ""),
            L());
        },
        { immediate: !0 },
      ),
      watch(u, async (s) => {
        s && (await nextTick(), M.value?.focus());
      }),
      watch(f, async (s) => {
        s && (await nextTick(), j.value?.focus());
      }),
      onBeforeUnmount(() => {
        b++;
      }),
      (s, e) => (
        openBlock(),
        createElementBlock(
          "main",
          {
            class: normalizeClass([
              "public-registration configured-registration",
              { "plain-registration": p.value.layout === "plain" },
            ]),
            style: normalizeStyle(te.value),
          },
          [
            p.value.showLogo
              ? (openBlock(),
                createElementBlock("header", shared_we, [
                  createElementVNode(
                    "img",
                    { src: unref(ge), width: "5398", height: "1506", alt: "润商网络" },
                    null,
                    8,
                    shared_Ee,
                  ),
                  e[5] || (e[5] = createElementVNode("span", null, "活动报名", -1)),
                ]))
              : createCommentVNode("", !0),
            createElementVNode(
              "section",
              { class: "registration-card", "aria-busy": I.value || v.value },
              [
                I.value
                  ? (openBlock(), createElementBlock("div", shared_Se, "正在加载活动…"))
                  : l.value
                    ? (openBlock(),
                      createElementBlock(
                        Fragment,
                        { key: 1 },
                        [
                          createElementVNode("nav", shared_Ae, [
                            e[6] || (e[6] = createElementVNode("a", { href: "#registration-event" }, "活动信息", -1)),
                            createElementVNode(
                              "span",
                              { "aria-current": f.value ? void 0 : "step" },
                              "填写资料",
                              8,
                              shared_Re,
                            ),
                            createElementVNode(
                              "span",
                              { "aria-current": f.value ? "step" : void 0 },
                              "提交结果",
                              8,
                              shared_Ie,
                            ),
                          ]),
                          createElementVNode("div", shared_Ne, [
                            createElementVNode("header", shared_Ve, [
                              createElementVNode("h1", null, toDisplayString(p.value.title || l.value.name), 1),
                              p.value.intro
                                ? (openBlock(), createElementBlock("p", shared_xe, toDisplayString(p.value.intro), 1))
                                : createCommentVNode("", !0),
                              p.value.showEventInfo
                                ? (openBlock(),
                                  createElementBlock("dl", shared_Te, [
                                    createElementVNode("div", null, [
                                      e[8] || (e[8] = createElementVNode("dt", null, "活动时间", -1)),
                                      createElementVNode("dd", null, [
                                        createTextVNode(toDisplayString(A(l.value.startsAt)), 1),
                                        e[7] || (e[7] = createElementVNode("br", null, null, -1)),
                                        createTextVNode("至 " + toDisplayString(A(l.value.endsAt)), 1),
                                      ]),
                                    ]),
                                    l.value.region
                                      ? (openBlock(),
                                        createElementBlock("div", shared_Ue, [
                                          e[9] || (e[9] = createElementVNode("dt", null, "活动地区", -1)),
                                          createElementVNode("dd", null, toDisplayString(l.value.region), 1),
                                        ]))
                                      : createCommentVNode("", !0),
                                    createElementVNode("div", null, [
                                      e[10] || (e[10] = createElementVNode("dt", null, "报名截止", -1)),
                                      createElementVNode("dd", null, toDisplayString(A(l.value.deadline)), 1),
                                    ]),
                                  ]))
                                : createCommentVNode("", !0),
                              createElementVNode("p", shared_Be, toDisplayString(p.value.notice), 1),
                            ]),
                            createElementVNode("section", shared_Oe, [
                              f.value
                                ? (openBlock(),
                                  createElementBlock(
                                    "div",
                                    {
                                      key: 0,
                                      ref_key: "successElement",
                                      ref: j,
                                      class: "registration-state registration-success",
                                      role: "status",
                                      tabindex: "-1",
                                    },
                                    [
                                      e[11] ||
                                        (e[11] = createElementVNode(
                                          "svg",
                                          { viewBox: "0 0 48 48", width: "56", height: "56", "aria-hidden": "true" },
                                          [
                                            createElementVNode("circle", {
                                              cx: "24",
                                              cy: "24",
                                              r: "22",
                                              fill: "none",
                                              stroke: "currentColor",
                                              "stroke-width": "2",
                                            }),
                                            createElementVNode("path", {
                                              d: "m13 24 8 8 15-16",
                                              fill: "none",
                                              stroke: "currentColor",
                                              "stroke-width": "3",
                                              "stroke-linecap": "round",
                                              "stroke-linejoin": "round",
                                            }),
                                          ],
                                          -1,
                                        )),
                                      e[12] || (e[12] = createElementVNode("h2", null, "报名已提交", -1)),
                                      createElementVNode(
                                        "p",
                                        null,
                                        toDisplayString(f.value.participants) + " 位参会人 · 待核验",
                                        1,
                                      ),
                                      createElementVNode("small", null, toDisplayString(A(f.value.submittedAt)), 1),
                                      createElementVNode("p", shared_Pe, toDisplayString(p.value.successMessage), 1),
                                      e[13] ||
                                        (e[13] = createElementVNode(
                                          "a",
                                          { class: "registration-back", href: "#registration-event" },
                                          "返回活动信息",
                                          -1,
                                        )),
                                      f.value.bindingLinks?.length
                                        ? (openBlock(),
                                          createElementBlock("div", shared_$e, [
                                            (openBlock(!0),
                                            createElementBlock(
                                              Fragment,
                                              null,
                                              renderList(
                                                f.value.bindingLinks,
                                                (a) => (
                                                  openBlock(),
                                                  createElementBlock("div", { key: a.rosterId }, [
                                                    createElementVNode("strong", null, toDisplayString(a.name), 1),
                                                    a.bound
                                                      ? (openBlock(),
                                                        createElementBlock("span", shared_Le, "微信已绑定"))
                                                      : (openBlock(),
                                                        createElementBlock(
                                                          Fragment,
                                                          { key: 1 },
                                                          [
                                                            createElementVNode(
                                                              "button",
                                                              { type: "button", onClick: (y) => oe(a.url) },
                                                              "复制个人确认链接",
                                                              8,
                                                              shared_ze,
                                                            ),
                                                            createElementVNode(
                                                              "a",
                                                              { href: a.url },
                                                              toDisplayString(a.url),
                                                              9,
                                                              shared_Fe,
                                                            ),
                                                          ],
                                                          64,
                                                        )),
                                                  ])
                                                ),
                                              ),
                                              128,
                                            )),
                                            u.value
                                              ? (openBlock(),
                                                createElementBlock("p", shared_De, toDisplayString(u.value), 1))
                                              : createCommentVNode("", !0),
                                          ]))
                                        : createCommentVNode("", !0),
                                    ],
                                    512,
                                  ))
                                : l.value.accepting &&
                                    l.value.wechatEnabled &&
                                    (!l.value.wechatConfigured || !l.value.wechatIdentified)
                                  ? (openBlock(),
                                    createElementBlock("div", shared_Ge, [
                                      createElementVNode(
                                        "h2",
                                        null,
                                        toDisplayString(
                                          l.value.wechatConfigured ? "请使用微信报名" : "微信报名尚未开通",
                                        ),
                                        1,
                                      ),
                                      l.value.wechatConfigured && unref(J)()
                                        ? (openBlock(),
                                          createElementBlock(
                                            "button",
                                            {
                                              key: 0,
                                              class: "registration-add",
                                              onClick:
                                                e[0] ||
                                                (e[0] = (a) => unref(Q)("registration", String(unref(R).params.token))),
                                            },
                                            "微信识别",
                                          ))
                                        : createCommentVNode("", !0),
                                    ]))
                                  : l.value.accepting
                                    ? (openBlock(),
                                      createElementBlock(
                                        "form",
                                        {
                                          key: 2,
                                          ref_key: "formElement",
                                          ref: G,
                                          class: "registration-form",
                                          onSubmit: withModifiers(ne, ["prevent"]),
                                        },
                                        [
                                          e[18] ||
                                            (e[18] = createElementVNode(
                                              "div",
                                              { class: "registration-form-heading" },
                                              [
                                                createElementVNode("h2", null, "填写报名资料"),
                                                createElementVNode("p", null, "支持为同一企业添加多位参会人。"),
                                              ],
                                              -1,
                                            )),
                                          l.value.wechatEnabled
                                            ? (openBlock(),
                                              createElementBlock("div", shared_Me, [
                                                createElementVNode("label", null, [
                                                  withDirectives(
                                                    createElementVNode(
                                                      "input",
                                                      {
                                                        "onUpdate:modelValue": e[1] || (e[1] = (a) => (h.value = a)),
                                                        type: "radio",
                                                        value: "self",
                                                        disabled: v.value,
                                                      },
                                                      null,
                                                      8,
                                                      shared_je,
                                                    ),
                                                    [[vModelRadio, h.value]],
                                                  ),
                                                  e[14] || (e[14] = createTextVNode("本人报名", -1)),
                                                ]),
                                                createElementVNode("label", null, [
                                                  withDirectives(
                                                    createElementVNode(
                                                      "input",
                                                      {
                                                        "onUpdate:modelValue": e[2] || (e[2] = (a) => (h.value = a)),
                                                        type: "radio",
                                                        value: "delegate",
                                                        disabled: v.value,
                                                      },
                                                      null,
                                                      8,
                                                      shared_Ke,
                                                    ),
                                                    [[vModelRadio, h.value]],
                                                  ),
                                                  e[15] || (e[15] = createTextVNode("代他人报名", -1)),
                                                ]),
                                              ]))
                                            : createCommentVNode("", !0),
                                          (openBlock(!0),
                                          createElementBlock(
                                            Fragment,
                                            null,
                                            renderList(
                                              Z.value,
                                              (a) => (
                                                openBlock(),
                                                createBlock(
                                                  Y,
                                                  {
                                                    key: a.id,
                                                    field: a,
                                                    name: a.id === "enterpriseName" ? "organization" : a.id,
                                                    "model-value": a.id === "enterpriseName" ? k.value : C.value[a.id],
                                                    disabled: v.value,
                                                    "onUpdate:modelValue": (y) =>
                                                      a.id === "enterpriseName"
                                                        ? (k.value = String(y))
                                                        : (C.value[a.id] = y),
                                                  },
                                                  null,
                                                  8,
                                                  ["field", "name", "model-value", "disabled", "onUpdate:modelValue"],
                                                )
                                              ),
                                            ),
                                            128,
                                          )),
                                          (openBlock(!0),
                                          createElementBlock(
                                            Fragment,
                                            null,
                                            renderList(
                                              g.value,
                                              (a, y) => (
                                                openBlock(),
                                                createElementBlock(
                                                  "fieldset",
                                                  { key: a.key, disabled: v.value },
                                                  [
                                                    createElementVNode(
                                                      "legend",
                                                      null,
                                                      "参会人 " + toDisplayString(y + 1),
                                                      1,
                                                    ),
                                                    l.value.wechatEnabled && h.value === "self"
                                                      ? (openBlock(),
                                                        createElementBlock("label", shared_qe, [
                                                          withDirectives(
                                                            createElementVNode(
                                                              "input",
                                                              {
                                                                "onUpdate:modelValue":
                                                                  e[3] || (e[3] = (m) => (N.value = m)),
                                                                type: "radio",
                                                                value: a.key,
                                                                disabled: v.value,
                                                              },
                                                              null,
                                                              8,
                                                              shared_We,
                                                            ),
                                                            [[vModelRadio, N.value]],
                                                          ),
                                                          e[16] || (e[16] = createTextVNode("本人", -1)),
                                                        ]))
                                                      : createCommentVNode("", !0),
                                                    createElementVNode("div", shared_Xe, [
                                                      (openBlock(!0),
                                                      createElementBlock(
                                                        Fragment,
                                                        null,
                                                        renderList(
                                                          ee.value,
                                                          (m) => (
                                                            openBlock(),
                                                            createBlock(
                                                              Y,
                                                              {
                                                                key: m.id,
                                                                field: m,
                                                                name: `person-${a.key}-${m.id}`,
                                                                "model-value": ae(a, m),
                                                                "onUpdate:modelValue": (z) => se(a, m, z),
                                                              },
                                                              null,
                                                              8,
                                                              ["field", "name", "model-value", "onUpdate:modelValue"],
                                                            )
                                                          ),
                                                        ),
                                                        128,
                                                      )),
                                                    ]),
                                                    g.value.length > 1
                                                      ? (openBlock(),
                                                        createElementBlock(
                                                          "button",
                                                          {
                                                            key: 1,
                                                            type: "button",
                                                            class: "registration-remove",
                                                            "aria-label": `移除参会人${y + 1}`,
                                                            onClick: (m) => g.value.splice(y, 1),
                                                          },
                                                          "移除",
                                                          8,
                                                          shared_Je,
                                                        ))
                                                      : createCommentVNode("", !0),
                                                  ],
                                                  8,
                                                  shared_He,
                                                )
                                              ),
                                            ),
                                            128,
                                          )),
                                          g.value.length < 20
                                            ? (openBlock(),
                                              createElementBlock(
                                                "button",
                                                {
                                                  key: 1,
                                                  type: "button",
                                                  class: "registration-add",
                                                  disabled: v.value,
                                                  onClick: ie,
                                                },
                                                "＋ 添加参会人",
                                                8,
                                                shared_Qe,
                                              ))
                                            : createCommentVNode("", !0),
                                          createElementVNode("label", shared_Ye, [
                                            withDirectives(
                                              createElementVNode(
                                                "input",
                                                {
                                                  "onUpdate:modelValue": e[4] || (e[4] = (a) => (_.value = a)),
                                                  type: "checkbox",
                                                  required: "",
                                                  disabled: v.value,
                                                },
                                                null,
                                                8,
                                                shared_Ze,
                                              ),
                                              [[vModelCheckbox, _.value]],
                                            ),
                                            e[17] || (e[17] = createTextVNode("同意将报名资料用于本次活动", -1)),
                                          ]),
                                          u.value
                                            ? (openBlock(),
                                              createElementBlock(
                                                "p",
                                                {
                                                  key: 2,
                                                  ref_key: "errorElement",
                                                  ref: M,
                                                  role: "alert",
                                                  tabindex: "-1",
                                                  class: "registration-error",
                                                },
                                                toDisplayString(u.value),
                                                513,
                                              ))
                                            : createCommentVNode("", !0),
                                          P.value
                                            ? (openBlock(),
                                              createElementBlock(
                                                "button",
                                                {
                                                  key: 3,
                                                  type: "button",
                                                  class: "registration-add",
                                                  disabled: v.value,
                                                  onClick: L,
                                                },
                                                "刷新报名页面配置",
                                                8,
                                                shared_et,
                                              ))
                                            : createCommentVNode("", !0),
                                          createElementVNode(
                                            "button",
                                            { class: "registration-submit", disabled: v.value || !_.value },
                                            toDisplayString(v.value ? "正在提交…" : "提交报名"),
                                            9,
                                            shared_tt,
                                          ),
                                          createElementVNode(
                                            "small",
                                            shared_at,
                                            "报名截止 " + toDisplayString(A(l.value.deadline)),
                                            1,
                                          ),
                                        ],
                                        544,
                                      ))
                                    : (openBlock(),
                                      createElementBlock("div", shared_st, [
                                        e[19] || (e[19] = createElementVNode("h2", null, "报名已结束", -1)),
                                        e[20] ||
                                          (e[20] = createElementVNode(
                                            "p",
                                            null,
                                            "如需咨询参会事宜，请联系活动工作人员。",
                                            -1,
                                          )),
                                        u.value
                                          ? (openBlock(),
                                            createElementBlock("p", shared_it, toDisplayString(u.value), 1))
                                          : createCommentVNode("", !0),
                                      ])),
                            ]),
                          ]),
                        ],
                        64,
                      ))
                    : (openBlock(),
                      createElementBlock("div", shared_nt, [
                        e[21] || (e[21] = createElementVNode("h1", null, "暂时无法报名", -1)),
                        createElementVNode("p", shared_lt, toDisplayString(u.value), 1),
                        createElementVNode("button", { class: "registration-add", onClick: L }, "重新加载"),
                      ])),
              ],
              8,
              shared_Ce,
            ),
            e[22] ||
              (e[22] = createElementVNode(
                "footer",
                { class: "registration-footer" },
                "润商网络 · 培训及会展项目管理系统",
                -1,
              )),
          ],
          6,
        )
      )
    );
  },
});
const PublicRegistrationView = _e(PublicRegistrationViewDefinition, [["__scopeId", "data-v-fa74bbb1"]]);

export default PublicRegistrationView;
</script>
