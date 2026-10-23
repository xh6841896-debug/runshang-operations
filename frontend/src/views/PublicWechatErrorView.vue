<script>
/** PublicWechatErrorView 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../styles/online/PublicWechatErrorView.css";
import { P as c } from "../modules/public-participant-shell.js";
import {
  defineComponent,
  createBlock,
  withCtx,
  openBlock,
  createElementVNode,
  unref,
  createTextVNode,
  createElementBlock,
  resolveComponent,
} from "../modules/runtime.js";
import { _ as h } from "../modules/component-options.js";
import { shared_m, shared_f } from "../modules/public-wechat-error-view.js";
const PublicWechatErrorViewDefinition = defineComponent({
  __name: "PublicWechatErrorView",
  setup(w) {
    const o = window.history.state?.back,
      s = typeof o == "string" && /^\/(registration|participant|check-in)\/[^/?#]+$/.test(o) ? o : void 0;
    return (v, t) => {
      const l = resolveComponent("RouterLink");
      return (
        openBlock(),
        createBlock(c, null, {
          default: withCtx(() => [
            createElementVNode("div", shared_m, [
              t[1] ||
                (t[1] = createElementVNode(
                  "svg",
                  { viewBox: "0 0 48 48", width: "48", height: "48", fill: "none", "aria-hidden": "true" },
                  [
                    createElementVNode("circle", {
                      cx: "24",
                      cy: "24",
                      r: "20",
                      stroke: "currentColor",
                      "stroke-width": "2",
                    }),
                    createElementVNode("path", {
                      d: "M24 13v14m0 7v1",
                      stroke: "currentColor",
                      "stroke-width": "3",
                      "stroke-linecap": "round",
                    }),
                  ],
                  -1,
                )),
              t[2] || (t[2] = createElementVNode("h1", null, "微信识别失败", -1)),
              t[3] || (t[3] = createElementVNode("p", null, "请在微信中重新扫码，继续报名或签到。", -1)),
              unref(s)
                ? (openBlock(),
                  createBlock(
                    l,
                    { key: 0, to: unref(s) },
                    { default: withCtx(() => [...(t[0] || (t[0] = [createTextVNode("返回参与页面", -1)]))]), _: 1 },
                    8,
                    ["to"],
                  ))
                : (openBlock(),
                  createElementBlock(
                    "p",
                    shared_f,
                    "关闭此页后，重新扫描活动或个人确认二维码。仍无法识别时，请联系活动工作人员。",
                  )),
            ]),
          ]),
          _: 1,
        })
      );
    };
  },
});
const PublicWechatErrorView = h(PublicWechatErrorViewDefinition, [["__scopeId", "data-v-028481a7"]]);

export default PublicWechatErrorView;
</script>
