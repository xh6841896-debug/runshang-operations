<script>
/** ProjectStatusBadge 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/ProjectDetailsFields.css";
import {
  defineComponent,
  openBlock,
  createElementBlock,
  createElementVNode,
  toDisplayString,
  computed,
  normalizeClass,
  createTextVNode,
  unref,
} from "../../modules/runtime.js";
import { _ as y } from "../../modules/component-options.js";
import { a as U } from "../../modules/execution-api.js";
const ProjectStatusBadgeDefinition = defineComponent({
  __name: "ProjectStatusBadge",
  props: { status: {} },
  setup(l) {
    const a = l,
      r = computed(
        () =>
          ({
            DRAFT: "muted",
            PENDING_CONFIRMATION: "orange",
            ACTIVE: "blue",
            PENDING_CLOSE: "purple",
            CLOSED: "green",
            CANCELLED: "red",
          })[a.status] || "muted",
      );
    return (e, t) => (
      openBlock(),
      createElementBlock(
        "span",
        { class: normalizeClass(["project-status-tag", r.value]) },
        [
          t[0] || (t[0] = createElementVNode("i", { "aria-hidden": "true" }, null, -1)),
          createTextVNode(toDisplayString(unref(U)[l.status] || l.status), 1),
        ],
        2,
      )
    );
  },
});
const ProjectStatusBadge = y(ProjectStatusBadgeDefinition, [["__scopeId", "data-v-4113b3b0"]]);

export default ProjectStatusBadge;
</script>
