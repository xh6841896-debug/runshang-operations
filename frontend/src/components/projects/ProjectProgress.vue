<script>
/** ProjectProgress 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/ProjectDetailsFields.css";
import {
  defineComponent,
  openBlock,
  createElementBlock,
  createElementVNode,
  normalizeStyle,
  toDisplayString,
  computed,
} from "../../modules/runtime.js";
import { _ as y } from "../../modules/component-options.js";
import { shared_w, shared_B, shared_L } from "../../modules/project-details-fields.js";
const ProjectProgressDefinition = defineComponent({
  __name: "ProjectProgress",
  props: { value: {}, label: { default: "任务完成率" } },
  setup(l) {
    const a = l,
      r = computed(() =>
        typeof a.value == "number" && Number.isFinite(a.value) ? Math.max(0, Math.min(100, a.value)) : null,
      );
    return (e, t) =>
      r.value === null
        ? (openBlock(), createElementBlock("span", shared_w, "暂无任务"))
        : (openBlock(),
          createElementBlock("div", shared_B, [
            createElementVNode(
              "span",
              {
                class: "project-progress-track",
                role: "progressbar",
                "aria-label": l.label,
                "aria-valuenow": r.value,
                "aria-valuemin": "0",
                "aria-valuemax": "100",
              },
              [createElementVNode("i", { style: normalizeStyle({ width: r.value + "%" }) }, null, 4)],
              8,
              shared_L,
            ),
            createElementVNode("strong", null, toDisplayString(r.value) + "%", 1),
          ]));
  },
});
const ProjectProgress = y(ProjectProgressDefinition, [["__scopeId", "data-v-d9676912"]]);

export default ProjectProgress;
</script>
