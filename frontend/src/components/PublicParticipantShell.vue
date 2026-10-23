<script>
/** PublicParticipantShell 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../styles/online/PublicParticipantShell.css";
import { b as o } from "../modules/brand-logo.js";
import {
  defineComponent,
  createElementBlock,
  createElementVNode,
  unref,
  renderSlot,
  createTextVNode,
  openBlock,
} from "../modules/runtime.js";
import { _ as d } from "../modules/component-options.js";
import { shared_u, shared__, shared_b, shared_m } from "../modules/public-participant-shell.js";
const PublicParticipantShellDefinition = defineComponent({
  __name: "PublicParticipantShell",
  props: { busy: { type: Boolean } },
  setup(s) {
    return (e, a) => (
      openBlock(),
      createElementBlock("main", shared_u, [
        createElementVNode("header", shared__, [
          createElementVNode(
            "img",
            { src: unref(o), width: "5398", height: "1506", alt: "润商网络" },
            null,
            8,
            shared_b,
          ),
          a[0] || (a[0] = createElementVNode("span", null, "活动参与", -1)),
        ]),
        createElementVNode(
          "section",
          { class: "participant-card", "aria-busy": s.busy },
          [renderSlot(e.$slots, "default", {}, void 0, !0)],
          8,
          shared_m,
        ),
        a[1] ||
          (a[1] = createElementVNode(
            "footer",
            { class: "participant-footer" },
            [
              createTextVNode("润商网络 · 培训及会展项目管理系统"),
              createElementVNode("br"),
              createElementVNode("span", null, "请妥善保管您的个人参与链接。"),
            ],
            -1,
          )),
      ])
    );
  },
});
const PublicParticipantShell = d(PublicParticipantShellDefinition, [["__scopeId", "data-v-9b52cec7"]]);

export default PublicParticipantShell;
</script>
