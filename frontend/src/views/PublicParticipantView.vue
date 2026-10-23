<script>
/** PublicParticipantView 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../styles/online/PublicParticipantView.css";
import {
  defineComponent,
  watch,
  onBeforeUnmount,
  createBlock,
  withCtx,
  ref,
  openBlock,
  useRoute,
  createElementBlock,
  Fragment,
  createElementVNode,
  toDisplayString,
  createCommentVNode,
  unref,
  computed,
  ApiError,
  nextTick,
} from "../modules/runtime.js";
import { i as g, b as j, p as w, a as F, m as W } from "../modules/participant-api.js";
import { P as Y } from "../modules/public-participant-shell.js";
import { _ as K } from "../modules/component-options.js";
import {
  shared_M,
  shared_q,
  shared_H,
  shared_J,
  shared_Q,
  shared_X,
  shared_Z,
  shared_$,
  shared_ee,
  shared_ae,
  shared_te,
  shared_ie,
  shared_ne,
  shared_se,
  shared_le,
  shared_re,
} from "../modules/public-participant-view.js";
const PublicParticipantViewDefinition = defineComponent({
  __name: "PublicParticipantView",
  setup(oe) {
    const k = useRoute(),
      f = ref(!0),
      o = ref(!1),
      d = ref(""),
      t = ref(),
      a = ref(),
      y = ref(!1),
      h = ref();
    let c = 0;
    const m = computed(() => k.name === "public-binding"),
      B = computed(() => (t.value || a.value)?.configured),
      T = computed(() => (t.value || a.value)?.identified),
      O = computed(() => ["PRESENT", "LATE", "MAKEUP", "EARLY"].includes(a.value?.attendanceStatus || "")),
      I = {
        UNBOUND: "请先打开个人报名确认链接绑定微信",
        PENDING: "报名待审核",
        NOT_ELIGIBLE: "当前不在正式名单中",
        NOT_STARTED: "签到尚未开始",
        CLOSED: "签到已关闭",
      };
    function E(u) {
      return new Date(u).toLocaleString("zh-CN", {
        month: "long",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: !1,
      });
    }
    function A() {
      g() && j(m.value ? "binding" : "checkin", String(k.params.token));
    }
    async function D() {
      const u = ++c,
        i = String(k.params.token),
        b = m.value;
      ((f.value = !0), (d.value = ""));
      try {
        const r = b ? await w.binding(i) : await w.checkin(i);
        if (u !== c) return;
        if ((b ? (t.value = r) : (a.value = r), r.identified)) F();
        else if (r.configured && g() && W()) {
          A();
          return;
        }
      } catch (r) {
        u === c && (d.value = r instanceof ApiError ? r.message : "页面加载失败，请重试");
      } finally {
        u === c && (f.value = !1);
      }
    }
    async function x() {
      if (o.value) return;
      const u = c,
        i = String(k.params.token),
        b = m.value;
      ((o.value = !0), (d.value = ""));
      try {
        const r = b ? await w.bind(i) : await w.confirm(i);
        if (u !== c) return;
        (b ? (t.value = r) : (a.value = r), (y.value = !0), await nextTick(), h.value?.focus());
      } catch (r) {
        u === c && (d.value = r instanceof ApiError ? r.message : "提交未确认，请重试");
      } finally {
        u === c && (o.value = !1);
      }
    }
    return (
      watch(
        () => k.fullPath,
        () => {
          ((t.value = void 0), (a.value = void 0), (y.value = !1), (o.value = !1), D());
        },
        { immediate: !0 },
      ),
      watch(d, async (u) => {
        u && (await nextTick(), h.value?.focus());
      }),
      onBeforeUnmount(() => {
        c++;
      }),
      (u, i) => (
        openBlock(),
        createBlock(
          Y,
          { busy: f.value || o.value },
          {
            default: withCtx(() => [
              f.value
                ? (openBlock(), createElementBlock("p", shared_M, "正在识别…"))
                : t.value || a.value
                  ? (openBlock(),
                    createElementBlock(
                      Fragment,
                      { key: 1 },
                      [
                        createElementVNode("nav", shared_q, [
                          i[0] || (i[0] = createElementVNode("a", { href: "#participant-event" }, "活动信息", -1)),
                          createElementVNode(
                            "span",
                            { "aria-current": !t.value?.mine && a.value?.phase !== "RECORDED" ? "step" : void 0 },
                            "本人确认",
                            8,
                            shared_H,
                          ),
                          createElementVNode(
                            "span",
                            { "aria-current": t.value?.mine || a.value?.phase === "RECORDED" ? "step" : void 0 },
                            "办理结果",
                            8,
                            shared_J,
                          ),
                        ]),
                        createElementVNode("header", shared_Q, [
                          createElementVNode(
                            "span",
                            null,
                            toDisplayString(m.value ? "确认报名身份" : a.value?.node),
                            1,
                          ),
                          createElementVNode("h1", null, toDisplayString(t.value?.activity || a.value?.activity), 1),
                          a.value
                            ? (openBlock(),
                              createElementBlock(
                                "p",
                                shared_X,
                                toDisplayString(E(a.value.startsAt)) + " — " + toDisplayString(E(a.value.endsAt)),
                                1,
                              ))
                            : createCommentVNode("", !0),
                        ]),
                        B.value
                          ? T.value
                            ? m.value && t.value
                              ? (openBlock(),
                                createElementBlock(
                                  Fragment,
                                  { key: 2 },
                                  [
                                    t.value.mine
                                      ? (openBlock(),
                                        createElementBlock(
                                          "div",
                                          {
                                            key: 0,
                                            ref_key: "feedback",
                                            ref: h,
                                            class: "participant-state participant-success",
                                            tabindex: "-1",
                                            role: "status",
                                          },
                                          [
                                            i[1] ||
                                              (i[1] = createElementVNode(
                                                "svg",
                                                {
                                                  class: "participant-check",
                                                  viewBox: "0 0 48 48",
                                                  width: "56",
                                                  height: "56",
                                                  "aria-hidden": "true",
                                                },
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
                                            createElementVNode(
                                              "h2",
                                              null,
                                              toDisplayString(y.value ? "绑定成功" : "已绑定本人微信"),
                                              1,
                                            ),
                                            createElementVNode("p", null, toDisplayString(t.value.name), 1),
                                            createElementVNode(
                                              "small",
                                              null,
                                              toDisplayString(
                                                t.value.rosterStatus === "PENDING"
                                                  ? "报名待审核"
                                                  : "现场扫码即可确认签到",
                                              ),
                                              1,
                                            ),
                                            i[2] ||
                                              (i[2] = createElementVNode(
                                                "a",
                                                { class: "participant-back", href: "#participant-event" },
                                                "返回活动信息",
                                                -1,
                                              )),
                                          ],
                                          512,
                                        ))
                                      : t.value.bound || !t.value.accepting
                                        ? (openBlock(),
                                          createElementBlock(
                                            "div",
                                            shared_ee,
                                            toDisplayString(
                                              t.value.bound
                                                ? "该报名信息已绑定其他微信，请联系工作人员"
                                                : "当前报名信息不能绑定微信",
                                            ),
                                            1,
                                          ))
                                        : (openBlock(),
                                          createElementBlock("div", shared_ae, [
                                            i[3] ||
                                              (i[3] = createElementVNode(
                                                "p",
                                                { class: "participant-instruction" },
                                                "请核对以下报名信息，确认后将绑定当前微信。",
                                                -1,
                                              )),
                                            createElementVNode("h2", null, toDisplayString(t.value.name), 1),
                                            createElementVNode("p", null, toDisplayString(t.value.enterprise), 1),
                                            createElementVNode(
                                              "button",
                                              { class: "participant-button", disabled: o.value, onClick: x },
                                              toDisplayString(o.value ? "正在绑定…" : "确认是本人，绑定微信"),
                                              9,
                                              shared_te,
                                            ),
                                          ])),
                                  ],
                                  64,
                                ))
                              : a.value
                                ? (openBlock(),
                                  createElementBlock(
                                    Fragment,
                                    { key: 3 },
                                    [
                                      a.value.phase === "RECORDED"
                                        ? (openBlock(),
                                          createElementBlock(
                                            "div",
                                            {
                                              key: 0,
                                              ref_key: "feedback",
                                              ref: h,
                                              class: "participant-state participant-success",
                                              tabindex: "-1",
                                              role: "status",
                                            },
                                            [
                                              i[4] ||
                                                (i[4] = createElementVNode(
                                                  "svg",
                                                  {
                                                    class: "participant-check",
                                                    viewBox: "0 0 48 48",
                                                    width: "56",
                                                    height: "56",
                                                    "aria-hidden": "true",
                                                  },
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
                                              createElementVNode(
                                                "h2",
                                                null,
                                                toDisplayString(
                                                  O.value ? (y.value ? "签到成功" : "已签到") : "已有签到登记",
                                                ),
                                                1,
                                              ),
                                              createElementVNode("p", null, toDisplayString(a.value.name), 1),
                                              a.value.checkedAt
                                                ? (openBlock(),
                                                  createElementBlock(
                                                    "small",
                                                    shared_ie,
                                                    toDisplayString(E(a.value.checkedAt)),
                                                    1,
                                                  ))
                                                : createCommentVNode("", !0),
                                              i[5] ||
                                                (i[5] = createElementVNode(
                                                  "a",
                                                  { class: "participant-back", href: "#participant-event" },
                                                  "返回活动信息",
                                                  -1,
                                                )),
                                            ],
                                            512,
                                          ))
                                        : a.value.phase === "READY"
                                          ? (openBlock(),
                                            createElementBlock("div", shared_ne, [
                                              i[6] ||
                                                (i[6] = createElementVNode(
                                                  "p",
                                                  { class: "participant-instruction" },
                                                  "请核对本人信息，确认后登记本次签到。",
                                                  -1,
                                                )),
                                              createElementVNode("h2", null, toDisplayString(a.value.name), 1),
                                              createElementVNode("p", null, toDisplayString(a.value.enterprise), 1),
                                              createElementVNode(
                                                "button",
                                                { class: "participant-button", disabled: o.value, onClick: x },
                                                toDisplayString(o.value ? "正在签到…" : "确认签到"),
                                                9,
                                                shared_se,
                                              ),
                                            ]))
                                          : (openBlock(),
                                            createElementBlock("div", shared_le, [
                                              createElementVNode(
                                                "p",
                                                null,
                                                toDisplayString(I[a.value.phase] || "暂时无法签到"),
                                                1,
                                              ),
                                            ])),
                                    ],
                                    64,
                                  ))
                                : createCommentVNode("", !0)
                            : (openBlock(),
                              createElementBlock("div", shared_$, [
                                createElementVNode(
                                  "p",
                                  null,
                                  toDisplayString(unref(g)() ? "请重新识别微信身份" : "请在微信中打开此页面"),
                                  1,
                                ),
                                unref(g)()
                                  ? (openBlock(),
                                    createElementBlock(
                                      "button",
                                      { key: 0, class: "participant-button", onClick: A },
                                      "微信识别",
                                    ))
                                  : createCommentVNode("", !0),
                              ]))
                          : (openBlock(), createElementBlock("div", shared_Z, "微信绑定尚未开通")),
                      ],
                      64,
                    ))
                  : createCommentVNode("", !0),
              !f.value && !t.value && !a.value
                ? (openBlock(), createElementBlock("h1", shared_re, "暂时无法打开参与页面"))
                : createCommentVNode("", !0),
              d.value
                ? (openBlock(),
                  createElementBlock(
                    "p",
                    { key: 3, ref_key: "feedback", ref: h, class: "participant-error", tabindex: "-1", role: "alert" },
                    toDisplayString(d.value),
                    513,
                  ))
                : createCommentVNode("", !0),
              !f.value && !t.value && !a.value
                ? (openBlock(),
                  createElementBlock("button", { key: 4, class: "participant-button", onClick: D }, "重新加载"))
                : createCommentVNode("", !0),
            ]),
            _: 1,
          },
          8,
          ["busy"],
        )
      )
    );
  },
});
const PublicParticipantView = K(PublicParticipantViewDefinition, [["__scopeId", "data-v-89f37466"]]);

export default PublicParticipantView;
</script>
