<script>
/** WorkspacePageHeader 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/WorkspacePageHeader.css";
import {
  defineComponent,
  createElementBlock,
  createElementVNode,
  toDisplayString,
  createCommentVNode,
  renderSlot,
  openBlock,
} from "../../modules/runtime.js";
import { _ as l } from "../../modules/component-options.js";
import { shared_d, shared_p, shared__, shared_m } from "../../modules/workspace-page-header.js";
const WorkspacePageHeaderDefinition = defineComponent({
  __name: "WorkspacePageHeader",
  props: { title: {}, subtitle: {} },
  setup(e) {
    return (a, k) => (
      openBlock(),
      createElementBlock("header", shared_d, [
        createElementVNode("div", shared_p, [
          createElementVNode("h1", null, toDisplayString(e.title), 1),
          e.subtitle
            ? (openBlock(), createElementBlock("p", shared__, toDisplayString(e.subtitle), 1))
            : createCommentVNode("", !0),
        ]),
        a.$slots.actions
          ? (openBlock(), createElementBlock("div", shared_m, [renderSlot(a.$slots, "actions", {}, void 0, !0)]))
          : createCommentVNode("", !0),
      ])
    );
  },
});
const WorkspacePageHeader = l(WorkspacePageHeaderDefinition, [["__scopeId", "data-v-29730547"]]);

export default WorkspacePageHeader;
</script>
