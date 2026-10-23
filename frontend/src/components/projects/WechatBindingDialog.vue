<script>
/** WechatBindingDialog 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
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
  createTextVNode,
  resolveComponent,
  ApiError,
} from "../../modules/runtime.js";
import { u as Te } from "../../modules/operation-message.js";
import { _ as Oe } from "../../modules/component-options.js";
import { p as It } from "../../modules/participant-api.js";
import { shared_Kr, shared_Wr, shared_Xr, shared_Hr, shared_Yr } from "../../modules/project-detail-view.js";
const WechatBindingDialogDefinition = defineComponent({
  __name: "WechatBindingDialog",
  props: { projectId: {}, activityId: {}, person: {} },
  emits: ["close"],
  setup(i, { emit: h }) {
    const g = i,
      f = h,
      p = ref(),
      a = ref(!0),
      n = ref(!1),
      v = ref(""),
      y = Te(),
      I = ref();
    async function E(d) {
      ((a.value = !0), (v.value = ""), (y.value = ""));
      try {
        ((p.value = await It.bindingLink(g.projectId, g.activityId, g.person.id, d)), (n.value = !1));
      } catch ($) {
        v.value = $ instanceof ApiError ? $.message : "绑定链接读取失败";
      } finally {
        a.value = !1;
      }
    }
    async function j() {
      if (p.value?.url)
        try {
          (await navigator.clipboard.writeText(p.value.url), (y.value = "链接已复制"));
        } catch {
          (I.value?.focus(), I.value?.select(), (y.value = "链接已选中，请复制"));
        }
    }
    return (
      onMounted(() => E("ENABLE")),
      (d, $) => {
        const x = resolveComponent("el-dialog");
        return (
          openBlock(),
          createBlock(
            x,
            {
              "model-value": !0,
              title: "微信绑定",
              width: "min(480px, calc(100vw - 32px))",
              "close-on-click-modal": !1,
              "close-on-press-escape": !a.value,
              "show-close": !a.value,
              onClose: $[5] || ($[5] = (m) => f("close")),
            },
            {
              default: withCtx(() => [
                createElementVNode(
                  "div",
                  { class: "wechat-binding", "aria-busy": a.value },
                  [
                    createElementVNode("h3", null, toDisplayString(i.person.name), 1),
                    a.value
                      ? (openBlock(), createElementBlock("p", shared_Wr, "正在处理…"))
                      : createCommentVNode("", !0),
                    v.value
                      ? (openBlock(), createElementBlock("p", shared_Xr, toDisplayString(v.value), 1))
                      : createCommentVNode("", !0),
                    p.value && !a.value
                      ? (openBlock(),
                        createElementBlock(
                          Fragment,
                          { key: 2 },
                          [
                            createElementVNode(
                              "p",
                              null,
                              toDisplayString(p.value.bound ? "微信已绑定" : "待本人绑定"),
                              1,
                            ),
                            createElementVNode("label", null, [
                              $[6] || ($[6] = createTextVNode("个人确认链接", -1)),
                              createElementVNode(
                                "input",
                                {
                                  ref_key: "linkInput",
                                  ref: I,
                                  value: p.value.url,
                                  readonly: "",
                                  onFocus: $[0] || ($[0] = (m) => I.value?.select()),
                                },
                                null,
                                40,
                                shared_Hr,
                              ),
                            ]),
                            createElementVNode("button", { class: "primary-action", onClick: j }, "复制链接"),
                            createElementVNode(
                              "button",
                              { class: "secondary-action", onClick: $[1] || ($[1] = (m) => (n.value = !0)) },
                              "重置绑定",
                            ),
                            n.value
                              ? (openBlock(),
                                createElementBlock("div", shared_Yr, [
                                  $[7] || ($[7] = createElementVNode("p", null, "解除原微信，旧链接失效。", -1)),
                                  createElementVNode("div", null, [
                                    createElementVNode(
                                      "button",
                                      { class: "secondary-action", onClick: $[2] || ($[2] = (m) => (n.value = !1)) },
                                      "取消",
                                    ),
                                    createElementVNode(
                                      "button",
                                      { class: "primary-action", onClick: $[3] || ($[3] = (m) => E("ROTATE")) },
                                      "确认重置",
                                    ),
                                  ]),
                                ]))
                              : createCommentVNode("", !0),
                          ],
                          64,
                        ))
                      : createCommentVNode("", !0),
                    v.value && !a.value
                      ? (openBlock(),
                        createElementBlock(
                          "button",
                          { key: 3, class: "secondary-action", onClick: $[4] || ($[4] = (m) => E("ENABLE")) },
                          "重试",
                        ))
                      : createCommentVNode("", !0),
                  ],
                  8,
                  shared_Kr,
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
const WechatBindingDialog = Oe(WechatBindingDialogDefinition, [["__scopeId", "data-v-ef1cc23e"]]);

export default WechatBindingDialog;
</script>
