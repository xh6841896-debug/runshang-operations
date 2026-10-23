<script>
/** NotFoundView 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../styles/online/NotFoundView.css";
import { b as s } from "../modules/brand-logo.js";
import {
  defineComponent,
  createElementBlock,
  createElementVNode,
  unref,
  createTextVNode,
  createVNode,
  withCtx,
  resolveComponent,
  openBlock,
} from "../modules/runtime.js";
import { _ as f } from "../modules/component-options.js";
import { shared_m, shared__, shared_c } from "../modules/not-found-view.js";
const NotFoundViewDefinition = defineComponent({
  __name: "NotFoundView",
  setup(b) {
    return (h, o) => {
      const n = resolveComponent("RouterLink");
      return (
        openBlock(),
        createElementBlock("main", shared_m, [
          createElementVNode("header", null, [
            createElementVNode(
              "img",
              { src: unref(s), width: "5398", height: "1506", alt: "润商网络" },
              null,
              8,
              shared__,
            ),
          ]),
          createElementVNode("section", shared_c, [
            o[1] || (o[1] = createElementVNode("p", { class: "not-found-code", "aria-hidden": "true" }, "404", -1)),
            o[2] || (o[2] = createElementVNode("h1", { id: "not-found-title" }, "404 · 页面不存在", -1)),
            o[3] ||
              (o[3] = createElementVNode(
                "p",
                null,
                [
                  createTextVNode("这个页面可能已被移动，或链接地址有误。"),
                  createElementVNode("br"),
                  createTextVNode("回到工作台，继续处理项目工作。"),
                ],
                -1,
              )),
            createVNode(
              n,
              { to: "/" },
              {
                default: withCtx(() => [
                  ...(o[0] ||
                    (o[0] = [
                      createTextVNode("返回工作台", -1),
                      createElementVNode(
                        "svg",
                        { viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
                        [
                          createElementVNode("path", {
                            d: "M4 12h16m-6-6 6 6-6 6",
                            stroke: "currentColor",
                            "stroke-width": "1.8",
                            "stroke-linecap": "round",
                            "stroke-linejoin": "round",
                          }),
                        ],
                        -1,
                      ),
                    ])),
                ]),
                _: 1,
              },
            ),
          ]),
          o[4] || (o[4] = createElementVNode("footer", null, "培训及会展项目管理系统", -1)),
        ])
      );
    };
  },
});
const NotFoundView = f(NotFoundViewDefinition, [["__scopeId", "data-v-912b60e2"]]);

export default NotFoundView;
</script>
