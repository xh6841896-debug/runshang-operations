<script>
/** AttendanceCheckInDialog 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/ProjectDetailView.css";
import {
  ref,
  defineComponent,
  openBlock,
  createElementBlock,
  Fragment,
  createElementVNode,
  toDisplayString,
  createCommentVNode,
  onMounted,
  createBlock,
  withCtx,
  withDirectives,
  unref,
  withModifiers,
  createTextVNode,
  vModelText,
  useFormFeedback,
  resolveComponent,
  resolveDirective,
} from "../../modules/runtime.js";
import { u as Te } from "../../modules/operation-message.js";
import { _ as Oe } from "../../modules/component-options.js";
import { p as It } from "../../modules/participant-api.js";
import {
  shared__r,
  shared_Dr,
  shared_Vr,
  shared_Ur,
  shared_Or,
  shared_Pr,
  shared_Rr,
  shared_Mr,
  shared_Lr,
  shared_qr,
  shared_zr,
  shared_Br,
  shared_Fr,
} from "../../modules/project-detail-view.js";
const AttendanceCheckInDialogDefinition = defineComponent({
  __name: "AttendanceCheckInDialog",
  props: { projectId: {}, activityId: {}, node: {}, canManage: { type: Boolean } },
  emits: ["close"],
  setup(i, { emit: h }) {
    const g = useFormFeedback(),
      f = i,
      p = h,
      a = ref(),
      n = ref(!0),
      v = ref(""),
      y = Te(),
      I = ref(!1),
      E = ref(""),
      j = ref(""),
      d = ref(),
      $ = ref();
    function x(C) {
      const S = new Date(C);
      return new Date(S.getTime() - S.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
    }
    async function m() {
      ((n.value = !0), (v.value = ""));
      try {
        ((a.value = await It.checkinLink(f.projectId, f.activityId, f.node.id)),
          (E.value = x(a.value.startsAt || new Date(new Date(f.node.occurs_at).getTime() - 30 * 6e4).toISOString())),
          (j.value = x(a.value.endsAt || new Date(new Date(f.node.occurs_at).getTime() + 90 * 6e4).toISOString())));
      } catch (C) {
        v.value = g.message(C, "签到码读取失败");
      } finally {
        n.value = !1;
      }
    }
    async function k(C) {
      if (!n.value) {
        if (C !== "DISABLE") {
          const S = {},
            R = new Date(E.value).getTime(),
            r = new Date(j.value).getTime();
          if (
            (Number.isFinite(R) || (S.startsAt = "请选择有效开始时间"),
            Number.isFinite(r)
              ? Number.isFinite(R) && r <= R && (S.endsAt = "结束时间必须晚于开始时间")
              : (S.endsAt = "请选择有效结束时间"),
            Object.keys(S).length)
          ) {
            ((v.value = ""), (g.form = $.value || null), (g.focus = !0), (g.errors.value = S));
            return;
          }
        }
        ((n.value = !0), (v.value = ""), (y.value = ""));
        try {
          ((a.value = await It.manageCheckin(
            f.projectId,
            f.activityId,
            f.node.id,
            C,
            C === "DISABLE" ? void 0 : new Date(E.value).toISOString(),
            C === "DISABLE" ? void 0 : new Date(j.value).toISOString(),
          )),
            (I.value = !1));
        } catch (S) {
          v.value = g.message(S, "签到码保存失败");
        } finally {
          n.value = !1;
        }
      }
    }
    async function c() {
      if (a.value?.url)
        try {
          (await navigator.clipboard.writeText(a.value.url), (y.value = "链接已复制"));
        } catch {
          (d.value?.focus(), d.value?.select(), (y.value = "链接已选中，请复制"));
        }
    }
    async function w() {
      if (!(!a.value?.qrDataUrl || n.value)) {
        ((n.value = !0), (v.value = ""));
        try {
          const C = new Image();
          ((C.src = a.value.qrDataUrl), await C.decode());
          const S = document.createElement("canvas");
          ((S.width = 640), (S.height = 640));
          const R = S.getContext("2d");
          if (!R) throw new Error("图片生成失败");
          R.drawImage(C, 0, 0, 640, 640);
          const r = document.createElement("a");
          ((r.href = S.toDataURL("image/png")), (r.download = `${f.node.name}-签到码.png`), r.click());
        } catch {
          v.value = "二维码保存失败，请重试";
        } finally {
          n.value = !1;
        }
      }
    }
    return (
      onMounted(m),
      (C, S) => {
        const R = resolveComponent("el-dialog"),
          r = resolveDirective("field-errors");
        return (
          openBlock(),
          createBlock(
            R,
            {
              "model-value": !0,
              title: "微信签到码",
              width: "min(520px, calc(100vw - 32px))",
              "close-on-click-modal": !1,
              "close-on-press-escape": !n.value,
              "show-close": !n.value,
              onClose: S[8] || (S[8] = (z) => p("close")),
            },
            {
              default: withCtx(() => [
                createElementVNode(
                  "div",
                  { class: "checkin-code", "aria-busy": n.value },
                  [
                    createElementVNode("h3", null, toDisplayString(i.node.name), 1),
                    v.value
                      ? (openBlock(), createElementBlock("p", shared_Dr, toDisplayString(v.value), 1))
                      : createCommentVNode("", !0),
                    n.value
                      ? (openBlock(), createElementBlock("p", shared_Vr, "正在处理…"))
                      : createCommentVNode("", !0),
                    a.value
                      ? (openBlock(),
                        createElementBlock(
                          Fragment,
                          { key: 2 },
                          [
                            a.value.configured
                              ? createCommentVNode("", !0)
                              : (openBlock(), createElementBlock("p", shared_Ur, "公众号待配置")),
                            withDirectives(
                              (openBlock(),
                              createElementBlock(
                                "form",
                                {
                                  ref_key: "checkInForm",
                                  ref: $,
                                  class: "checkin-window",
                                  onSubmit: S[2] || (S[2] = withModifiers((z) => k("ENABLE"), ["prevent"])),
                                },
                                [
                                  createElementVNode("label", null, [
                                    S[9] || (S[9] = createTextVNode("开始签到", -1)),
                                    withDirectives(
                                      createElementVNode(
                                        "input",
                                        {
                                          name: "startsAt",
                                          "onUpdate:modelValue": S[0] || (S[0] = (z) => (E.value = z)),
                                          type: "datetime-local",
                                          required: "",
                                          disabled: !i.canManage || n.value,
                                        },
                                        null,
                                        8,
                                        shared_Or,
                                      ),
                                      [[vModelText, E.value]],
                                    ),
                                  ]),
                                  createElementVNode("label", null, [
                                    S[10] || (S[10] = createTextVNode("结束签到", -1)),
                                    withDirectives(
                                      createElementVNode(
                                        "input",
                                        {
                                          name: "endsAt",
                                          "onUpdate:modelValue": S[1] || (S[1] = (z) => (j.value = z)),
                                          type: "datetime-local",
                                          required: "",
                                          disabled: !i.canManage || n.value,
                                        },
                                        null,
                                        8,
                                        shared_Pr,
                                      ),
                                      [[vModelText, j.value]],
                                    ),
                                  ]),
                                  i.canManage
                                    ? (openBlock(),
                                      createElementBlock(
                                        "button",
                                        { key: 0, class: "primary-action", disabled: n.value },
                                        toDisplayString(a.value.enabled ? "保存时间" : "生成签到码"),
                                        9,
                                        shared_Rr,
                                      ))
                                    : createCommentVNode("", !0),
                                ],
                                32,
                              )),
                              [[r, unref(g)]],
                            ),
                            a.value.enabled && a.value.url
                              ? (openBlock(),
                                createElementBlock(
                                  Fragment,
                                  { key: 1 },
                                  [
                                    createElementVNode(
                                      "img",
                                      {
                                        src: a.value.qrDataUrl,
                                        width: "256",
                                        height: "256",
                                        alt: "当前节点的微信签到二维码",
                                      },
                                      null,
                                      8,
                                      shared_Mr,
                                    ),
                                    createElementVNode("label", shared_Lr, [
                                      S[11] || (S[11] = createTextVNode("签到链接", -1)),
                                      createElementVNode(
                                        "input",
                                        {
                                          ref_key: "linkInput",
                                          ref: d,
                                          value: a.value.url,
                                          readonly: "",
                                          onFocus: S[3] || (S[3] = (z) => d.value?.select()),
                                        },
                                        null,
                                        40,
                                        shared_qr,
                                      ),
                                    ]),
                                    createElementVNode("div", { class: "checkin-actions" }, [
                                      createElementVNode(
                                        "button",
                                        { class: "secondary-action", onClick: c },
                                        "复制链接",
                                      ),
                                      createElementVNode(
                                        "button",
                                        { class: "secondary-action", onClick: w },
                                        "保存二维码",
                                      ),
                                    ]),
                                  ],
                                  64,
                                ))
                              : createCommentVNode("", !0),
                            a.value.enabled && i.canManage
                              ? (openBlock(),
                                createElementBlock("div", shared_zr, [
                                  createElementVNode(
                                    "button",
                                    { class: "secondary-action", onClick: S[4] || (S[4] = (z) => (I.value = !0)) },
                                    "重新生成",
                                  ),
                                  createElementVNode(
                                    "button",
                                    { class: "secondary-action", onClick: S[5] || (S[5] = (z) => k("DISABLE")) },
                                    "停止签到",
                                  ),
                                ]))
                              : createCommentVNode("", !0),
                            I.value
                              ? (openBlock(),
                                createElementBlock("div", shared_Br, [
                                  S[12] || (S[12] = createElementVNode("p", null, "旧签到码将失效。", -1)),
                                  createElementVNode("div", shared_Fr, [
                                    createElementVNode(
                                      "button",
                                      { class: "secondary-action", onClick: S[6] || (S[6] = (z) => (I.value = !1)) },
                                      "取消",
                                    ),
                                    createElementVNode(
                                      "button",
                                      { class: "primary-action", onClick: S[7] || (S[7] = (z) => k("ROTATE")) },
                                      "确认生成",
                                    ),
                                  ]),
                                ]))
                              : createCommentVNode("", !0),
                          ],
                          64,
                        ))
                      : createCommentVNode("", !0),
                    v.value && !a.value && !n.value
                      ? (openBlock(),
                        createElementBlock("button", { key: 3, class: "secondary-action", onClick: m }, "重试"))
                      : createCommentVNode("", !0),
                  ],
                  8,
                  shared__r,
                ),
              ]),
              _: 1,
            },
            8,
            ["close-on-press-escape", "show-close"],
          )
        );
      }
    );
  },
});
const AttendanceCheckInDialog = Oe(AttendanceCheckInDialogDefinition, [["__scopeId", "data-v-837d7412"]]);

export default AttendanceCheckInDialog;
</script>
