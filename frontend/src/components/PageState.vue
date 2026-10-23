<script>
/** PageState 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */

import { _ as c } from "../modules/app-icon.js";
import {
  defineComponent,
  createElementBlock,
  normalizeClass,
  createElementVNode,
  createVNode,
  createCommentVNode,
  toDisplayString,
  renderSlot,
  computed,
  openBlock,
} from "../modules/runtime.js";
import { shared_y, shared_g, shared_h, shared_b, shared_B } from "../modules/page-state.js";
const PageState = defineComponent({
  __name: "PageState",
  props: { kind: {}, title: {}, description: { default: "" }, compact: { type: Boolean, default: !1 } },
  setup(e) {
    const d = e,
      r = computed(() => ({ loading: "refresh", empty: "inbox", error: "alert", forbidden: "lock" })[d.kind]);
    return (o, l) => (
      openBlock(),
      createElementBlock(
        "section",
        {
          class: normalizeClass(["page-state", `is-${e.kind}`, { compact: e.compact }]),
          role: e.kind === "error" ? "alert" : "status",
          "aria-busy": e.kind === "loading",
        },
        [
          createElementVNode("span", shared_g, [createVNode(c, { name: r.value, size: 23 }, null, 8, ["name"])]),
          e.kind === "loading"
            ? (openBlock(),
              createElementBlock("div", shared_h, [
                ...(l[0] ||
                  (l[0] = [
                    createElementVNode("span", null, null, -1),
                    createElementVNode("span", null, null, -1),
                    createElementVNode("span", null, null, -1),
                  ])),
              ]))
            : createCommentVNode("", !0),
          createElementVNode("h2", null, toDisplayString(e.title), 1),
          e.description
            ? (openBlock(), createElementBlock("p", shared_b, toDisplayString(e.description), 1))
            : createCommentVNode("", !0),
          o.$slots.default
            ? (openBlock(), createElementBlock("div", shared_B, [renderSlot(o.$slots, "default")]))
            : createCommentVNode("", !0),
        ],
        10,
        shared_y,
      )
    );
  },
});

export default PageState;
</script>
