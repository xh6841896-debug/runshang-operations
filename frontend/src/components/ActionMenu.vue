<script>
/** ActionMenu 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../styles/online/ActionMenu.css";
import { _ as d } from "../modules/app-icon.js";
import {
  defineComponent,
  createElementBlock,
  renderSlot,
  createBlock,
  withCtx,
  createCommentVNode,
  ref,
  resolveComponent,
  openBlock,
  createElementVNode,
  createVNode,
} from "../modules/runtime.js";
import { _ as k } from "../modules/component-options.js";
import { shared_g, shared_B } from "../modules/action-menu.js";
const ActionMenuDefinition = defineComponent({
  __name: "ActionMenu",
  props: { label: { default: "更多操作" }, hasMore: { type: Boolean, default: !0 } },
  setup(t) {
    const e = ref(!1);
    return (a, o) => {
      const c = resolveComponent("el-popover");
      return (
        openBlock(),
        createElementBlock("div", shared_g, [
          renderSlot(a.$slots, "primary", {}, void 0, !0),
          t.hasMore
            ? (openBlock(),
              createBlock(
                c,
                {
                  key: 0,
                  visible: e.value,
                  "onUpdate:visible": o[1] || (o[1] = (r) => (e.value = r)),
                  placement: "bottom-end",
                  trigger: "click",
                  width: 200,
                  "popper-class": "record-action-popover",
                },
                {
                  reference: withCtx(() => [
                    createElementVNode(
                      "button",
                      {
                        type: "button",
                        class: "record-more-trigger",
                        "aria-label": t.label,
                        title: t.label,
                        "aria-expanded": e.value,
                      },
                      [createVNode(d, { name: "more", size: 18 })],
                      8,
                      shared_B,
                    ),
                  ]),
                  default: withCtx(() => [
                    createElementVNode(
                      "div",
                      { class: "record-action-options", onClick: o[0] || (o[0] = (r) => (e.value = !1)) },
                      [renderSlot(a.$slots, "default", {}, void 0, !0)],
                    ),
                  ]),
                  _: 3,
                },
                8,
                ["visible"],
              ))
            : createCommentVNode("", !0),
        ])
      );
    };
  },
});
const ActionMenu = k(ActionMenuDefinition, [["__scopeId", "data-v-20b305f1"]]);

export default ActionMenu;
</script>
