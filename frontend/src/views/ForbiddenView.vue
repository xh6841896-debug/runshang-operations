<script>
/** ForbiddenView 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../styles/online/ForbiddenView.css";
import { _ as l } from "../modules/page-state.js";
import { _ as r } from "../modules/app-icon.js";
import { u as m } from "../modules/appearance.js";
import {
  defineComponent,
  unref,
  createElementBlock,
  createElementVNode,
  createVNode,
  createTextVNode,
  withCtx,
  resolveComponent,
  openBlock,
} from "../modules/runtime.js";
import { _ as u } from "../modules/component-options.js";
import { shared_k, shared_b, shared_w, shared_x } from "../modules/forbidden-view.js";
const ForbiddenViewDefinition = defineComponent({
  __name: "ForbiddenView",
  setup(g) {
    const d = m();
    return (v, e) => {
      const n = resolveComponent("RouterLink");
      return unref(d) === "linear"
        ? (openBlock(),
          createElementBlock("div", shared_k, [
            createElementVNode("section", shared_b, [
              createVNode(r, { name: "lock", size: 32 }),
              e[1] || (e[1] = createElementVNode("h1", { id: "permission-title" }, "暂无访问权限", -1)),
              e[2] ||
                (e[2] = createElementVNode(
                  "p",
                  null,
                  [
                    createTextVNode("当前账号无法打开此页面。"),
                    createElementVNode("br"),
                    createTextVNode("如需访问，请联系系统管理员确认权限。"),
                  ],
                  -1,
                )),
              createVNode(
                n,
                { to: "/" },
                {
                  default: withCtx(() => [
                    e[0] || (e[0] = createTextVNode("返回工作台", -1)),
                    createVNode(r, { name: "arrow", size: 18 }),
                  ]),
                  _: 1,
                },
              ),
            ]),
          ]))
        : (openBlock(),
          createElementBlock("div", shared_w, [
            createElementVNode("section", shared_x, [
              createVNode(
                l,
                { kind: "forbidden", title: "暂无访问权限" },
                {
                  default: withCtx(() => [
                    createVNode(
                      n,
                      { to: "/", class: "secondary-action" },
                      { default: withCtx(() => [...(e[3] || (e[3] = [createTextVNode("返回工作台", -1)]))]), _: 1 },
                    ),
                  ]),
                  _: 1,
                },
              ),
            ]),
          ]));
    };
  },
});
const ForbiddenView = u(ForbiddenViewDefinition, [["__scopeId", "data-v-b3c01e97"]]);

export default ForbiddenView;
</script>
