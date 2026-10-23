<script>
/** StateLibraryView 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */

import { _ as o } from "../modules/page-state.js";
import {
  defineComponent,
  createElementBlock,
  createElementVNode,
  createVNode,
  withCtx,
  openBlock,
  createTextVNode,
  resolveComponent,
} from "../modules/runtime.js";
import { shared_p, shared_m } from "../modules/state-library-view.js";
const StateLibraryView = defineComponent({
  __name: "StateLibraryView",
  setup(u) {
    return (_, e) => {
      const n = resolveComponent("RouterLink");
      return (
        openBlock(),
        createElementBlock("div", shared_p, [
          e[2] ||
            (e[2] = createElementVNode(
              "header",
              { class: "page-heading" },
              [
                createElementVNode("div", null, [
                  createElementVNode("span", { class: "eyebrow" }, "COMMON STATES"),
                  createElementVNode("h1", null, "通用页面状态"),
                  createElementVNode("p", null, "所有后续业务页面复用同一套等待、空内容、失败恢复和无权限表达。"),
                ]),
                createElementVNode("span", { class: "status-tag success" }, "WCAG 基线"),
              ],
              -1,
            )),
          createElementVNode("section", shared_m, [
            createVNode(o, {
              compact: "",
              kind: "loading",
              title: "正在加载",
              description: "保留页面结构，避免整页跳动。",
            }),
            createVNode(o, {
              compact: "",
              kind: "empty",
              title: "暂无内容",
              description: "说明当前状态并给出下一步。",
            }),
            createVNode(
              o,
              { compact: "", kind: "error", title: "加载失败", description: "保留上下文并提供恢复操作。" },
              {
                default: withCtx(() => [
                  ...(e[0] ||
                    (e[0] = [
                      createElementVNode("button", { class: "secondary-action", type: "button" }, "重新加载", -1),
                    ])),
                ]),
                _: 1,
              },
            ),
            createVNode(
              o,
              { compact: "", kind: "forbidden", title: "无访问权限", description: "不展示目标业务数据或敏感详情。" },
              {
                default: withCtx(() => [
                  createVNode(
                    n,
                    { class: "secondary-action", to: "/" },
                    { default: withCtx(() => [...(e[1] || (e[1] = [createTextVNode("返回工作台", -1)]))]), _: 1 },
                  ),
                ]),
                _: 1,
              },
            ),
          ]),
        ])
      );
    };
  },
});

export default StateLibraryView;
</script>
