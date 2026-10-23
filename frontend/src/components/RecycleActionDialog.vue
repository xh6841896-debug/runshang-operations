<script>
/** RecycleActionDialog 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../styles/online/projects.css";
import {
  defineComponent,
  createBlock,
  withCtx,
  ref,
  resolveComponent,
  openBlock,
  createElementVNode,
  toDisplayString,
  createElementBlock,
  createCommentVNode,
  ApiError,
} from "../modules/runtime.js";
import { r as h } from "../modules/recycle.js";
import { shared_w, shared_x, shared_A, shared_B } from "../modules/recycle-action.js";
const RecycleActionDialog = defineComponent({
  __name: "RecycleActionDialog",
  props: { kind: {}, id: {}, name: {}, revision: {} },
  emits: ["close", "saved"],
  setup(r, { emit: p }) {
    const a = r,
      l = p,
      e = ref(!1),
      t = ref("");
    async function m() {
      if (!e.value) {
        ((e.value = !0), (t.value = ""));
        try {
          (await h.trash(a.kind, a.id, a.revision), l("saved"));
        } catch (n) {
          t.value = n instanceof ApiError ? n.message : "移入回收站失败，请重试。";
        } finally {
          e.value = !1;
        }
      }
    }
    return (n, s) => {
      const v = resolveComponent("el-dialog");
      return (
        openBlock(),
        createBlock(
          v,
          {
            "model-value": !0,
            "append-to-body": "",
            title: "移入回收站",
            width: "min(460px, calc(100vw - 24px))",
            "close-on-click-modal": !1,
            "close-on-press-escape": !e.value,
            "show-close": !e.value,
            onClose: s[1] || (s[1] = (f) => l("close")),
          },
          {
            footer: withCtx(() => [
              createElementVNode("div", shared_x, [
                createElementVNode(
                  "button",
                  { class: "secondary-action", disabled: e.value, onClick: s[0] || (s[0] = (f) => l("close")) },
                  "取消",
                  8,
                  shared_A,
                ),
                createElementVNode(
                  "button",
                  { class: "primary-action", disabled: e.value, onClick: m },
                  toDisplayString(e.value ? "正在移入…" : "确认移入"),
                  9,
                  shared_B,
                ),
              ]),
            ]),
            default: withCtx(() => [
              createElementVNode("p", null, "将“" + toDisplayString(r.name) + "”移入回收站？", 1),
              s[2] || (s[2] = createElementVNode("p", { class: "identity-muted" }, "移入后可在回收站恢复。", -1)),
              t.value
                ? (openBlock(), createElementBlock("p", shared_w, toDisplayString(t.value), 1))
                : createCommentVNode("", !0),
            ]),
            _: 1,
          },
          8,
          ["close-on-press-escape", "show-close"],
        )
      );
    };
  },
});

export default RecycleActionDialog;
</script>
