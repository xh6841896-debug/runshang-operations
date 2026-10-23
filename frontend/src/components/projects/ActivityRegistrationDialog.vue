<script>
/** ActivityRegistrationDialog 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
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
  computed,
  onMounted,
  createBlock,
  withCtx,
  unref,
  createTextVNode,
  resolveComponent,
  ApiError,
  RouterLink,
} from "../../modules/runtime.js";
import { u as Te } from "../../modules/operation-message.js";
import { _ as Oe } from "../../modules/component-options.js";
import { r as _t } from "../../modules/registration-api.js";
import {
  shared_tr,
  shared_lr,
  shared_ar,
  shared_nr,
  shared_sr,
  shared_or,
  shared_ir,
  shared_ur,
  shared_rr,
  shared_dr,
  shared_vr,
  shared_cr,
} from "../../modules/project-detail-view.js";
const ActivityRegistrationDialogDefinition = defineComponent({
  __name: "ActivityRegistrationDialog",
  props: { projectId: {}, activity: {}, canManage: { type: Boolean } },
  emits: ["close"],
  setup(i, { emit: h }) {
    const g = i,
      f = h,
      p = ref(),
      a = ref(!0),
      n = ref(""),
      v = Te(),
      y = ref(!1),
      I = ref(),
      E = computed(() => (p.value?.enabled ? (p.value.accepting ? "报名中" : "已停止报名") : "未开启"));
    async function j() {
      ((a.value = !0), (n.value = ""));
      try {
        p.value = await _t.link(g.projectId, g.activity.id);
      } catch (m) {
        n.value = m instanceof ApiError ? m.message : "报名码读取失败";
      } finally {
        a.value = !1;
      }
    }
    async function d(m) {
      if (!a.value) {
        ((a.value = !0), (n.value = ""), (v.value = ""));
        try {
          ((p.value = await _t.manage(g.projectId, g.activity.id, m)), (y.value = !1));
        } catch (k) {
          n.value = k instanceof ApiError ? k.message : "报名码更新失败";
        } finally {
          a.value = !1;
        }
      }
    }
    async function $() {
      if (p.value?.url)
        try {
          (await navigator.clipboard.writeText(p.value.url), (v.value = "链接已复制"));
        } catch {
          (I.value?.focus(), I.value?.select(), (v.value = "链接已选中，请复制"));
        }
    }
    async function x() {
      if (p.value?.qrDataUrl) {
        ((a.value = !0), (n.value = ""));
        try {
          const m = new Image();
          ((m.src = p.value.qrDataUrl), await m.decode());
          const k = document.createElement("canvas");
          ((k.width = 640), (k.height = 640));
          const c = k.getContext("2d");
          if (!c) throw new Error("无法生成图片");
          c.drawImage(m, 0, 0, 640, 640);
          const w = document.createElement("a");
          ((w.href = k.toDataURL("image/png")), (w.download = "企业报名码.png"), w.click());
        } catch {
          n.value = "二维码保存失败，请重试";
        } finally {
          a.value = !1;
        }
      }
    }
    return (
      onMounted(j),
      (m, k) => {
        const c = resolveComponent("el-dialog");
        return (
          openBlock(),
          createBlock(
            c,
            {
              "model-value": !0,
              title: "企业报名码",
              width: "min(480px, calc(100vw - 32px))",
              "close-on-click-modal": !1,
              "close-on-press-escape": !a.value,
              "show-close": !a.value,
              onClose: k[6] || (k[6] = (w) => f("close")),
            },
            {
              default: withCtx(() => [
                createElementVNode(
                  "div",
                  { class: "registration-code", "aria-busy": a.value },
                  [
                    createElementVNode("h3", null, toDisplayString(i.activity.name), 1),
                    createElementVNode("p", shared_lr, [
                      createTextVNode(toDisplayString(E.value), 1),
                      p.value
                        ? (openBlock(),
                          createElementBlock("span", shared_ar, toDisplayString(p.value.registrations) + " 次报名", 1))
                        : createCommentVNode("", !0),
                    ]),
                    i.canManage
                      ? (openBlock(),
                        createBlock(
                          unref(RouterLink),
                          {
                            key: 0,
                            class: "secondary-action",
                            to: `/projects/${i.projectId}/activities/${i.activity.id}/registration-design`,
                          },
                          {
                            default: withCtx(() => [...(k[7] || (k[7] = [createTextVNode("设计报名页面", -1)]))]),
                            _: 1,
                          },
                          8,
                          ["to"],
                        ))
                      : createCommentVNode("", !0),
                    n.value
                      ? (openBlock(), createElementBlock("p", shared_nr, toDisplayString(n.value), 1))
                      : createCommentVNode("", !0),
                    a.value
                      ? (openBlock(), createElementBlock("p", shared_sr, "正在处理…"))
                      : p.value
                        ? (openBlock(),
                          createElementBlock(
                            Fragment,
                            { key: 3 },
                            [
                              p.value.addressConfigured
                                ? p.value.enabled
                                  ? (openBlock(),
                                    createElementBlock(
                                      Fragment,
                                      { key: 1 },
                                      [
                                        createElementVNode(
                                          "img",
                                          {
                                            src: p.value.qrDataUrl,
                                            alt: "本活动的企业报名二维码",
                                            width: "256",
                                            height: "256",
                                          },
                                          null,
                                          8,
                                          shared_ir,
                                        ),
                                        createElementVNode("label", shared_ur, [
                                          k[8] || (k[8] = createTextVNode("报名链接", -1)),
                                          createElementVNode(
                                            "input",
                                            {
                                              ref_key: "linkInput",
                                              ref: I,
                                              value: p.value.url,
                                              readonly: "",
                                              onFocus: k[0] || (k[0] = (w) => I.value?.select()),
                                            },
                                            null,
                                            40,
                                            shared_rr,
                                          ),
                                        ]),
                                        createElementVNode("div", { class: "registration-code-actions" }, [
                                          createElementVNode(
                                            "button",
                                            { class: "secondary-action", onClick: $ },
                                            "复制链接",
                                          ),
                                          createElementVNode(
                                            "button",
                                            { class: "secondary-action", onClick: x },
                                            "保存二维码",
                                          ),
                                        ]),
                                      ],
                                      64,
                                    ))
                                  : createCommentVNode("", !0)
                                : (openBlock(), createElementBlock("p", shared_or, "请先配置报名网址")),
                              i.canManage
                                ? (openBlock(),
                                  createElementBlock("div", shared_dr, [
                                    !p.value.enabled && p.value.addressConfigured
                                      ? (openBlock(),
                                        createElementBlock(
                                          "button",
                                          {
                                            key: 0,
                                            class: "primary-action",
                                            onClick: k[1] || (k[1] = (w) => d("ENABLE")),
                                          },
                                          "生成报名码",
                                        ))
                                      : p.value.enabled
                                        ? (openBlock(),
                                          createElementBlock(
                                            Fragment,
                                            { key: 1 },
                                            [
                                              p.value.addressConfigured
                                                ? (openBlock(),
                                                  createElementBlock(
                                                    "button",
                                                    {
                                                      key: 0,
                                                      class: "secondary-action",
                                                      onClick: k[2] || (k[2] = (w) => (y.value = !0)),
                                                    },
                                                    "重新生成",
                                                  ))
                                                : createCommentVNode("", !0),
                                              createElementVNode(
                                                "button",
                                                {
                                                  class: "secondary-action",
                                                  onClick: k[3] || (k[3] = (w) => d("DISABLE")),
                                                },
                                                "停止报名",
                                              ),
                                            ],
                                            64,
                                          ))
                                        : createCommentVNode("", !0),
                                  ]))
                                : createCommentVNode("", !0),
                              y.value
                                ? (openBlock(),
                                  createElementBlock("div", shared_vr, [
                                    k[9] || (k[9] = createElementVNode("p", null, "重新生成后，旧报名码失效。", -1)),
                                    createElementVNode("div", shared_cr, [
                                      createElementVNode(
                                        "button",
                                        { class: "secondary-action", onClick: k[4] || (k[4] = (w) => (y.value = !1)) },
                                        "取消",
                                      ),
                                      createElementVNode(
                                        "button",
                                        { class: "primary-action", onClick: k[5] || (k[5] = (w) => d("ROTATE")) },
                                        "确认生成",
                                      ),
                                    ]),
                                  ]))
                                : createCommentVNode("", !0),
                            ],
                            64,
                          ))
                        : createCommentVNode("", !0),
                    n.value && !a.value
                      ? (openBlock(),
                        createElementBlock("button", { key: 4, class: "secondary-action", onClick: j }, "重试"))
                      : createCommentVNode("", !0),
                  ],
                  8,
                  shared_tr,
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
const ActivityRegistrationDialog = Oe(ActivityRegistrationDialogDefinition, [["__scopeId", "data-v-045b6169"]]);

export default ActivityRegistrationDialog;
</script>
