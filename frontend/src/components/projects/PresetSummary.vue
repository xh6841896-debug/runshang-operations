<script>
/** PresetSummary 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/ProjectDetailView.css";
import {
  defineComponent,
  openBlock,
  createElementBlock,
  Fragment,
  renderList,
  createElementVNode,
  toDisplayString,
  createCommentVNode,
  computed,
} from "../../modules/runtime.js";
import { shared_il, shared_ul, shared_rl, shared_dl } from "../../modules/project-detail-view.js";
const PresetSummary = defineComponent({
  __name: "PresetSummary",
  props: { definition: {}, section: {}, showMilestones: { type: Boolean } },
  setup(i) {
    const h = i,
      g = { location: "地点", result: "处理结果", participants: "参与对象" },
      f = computed(() =>
        [
          {
            key: "stages",
            title: "阶段预设",
            rows: h.definition.stages.map((p) => ({ name: `${p.code} · ${p.name}`, detail: p.description })),
          },
          {
            key: "stages",
            title: "里程碑预设",
            rows: h.definition.milestones.map((p) => ({
              name: p.name,
              detail: [p.stageCode && `阶段 ${p.stageCode}`, p.description].filter(Boolean).join(" · "),
            })),
          },
          {
            key: "tasks",
            title: "任务预设",
            rows: h.definition.tasks.map((p) => ({
              name: p.name,
              detail: [p.stageCode && `阶段 ${p.stageCode}`, p.description].filter(Boolean).join(" · "),
            })),
          },
          {
            key: "indicators",
            title: "指标预设",
            rows: h.definition.indicators.map((p) => ({
              name: `${p.name} · 目标 ${p.target} ${p.unit}`,
              detail: `统计口径：${p.calculation}`,
            })),
          },
          {
            key: "materials",
            title: "材料清单预设",
            rows: h.definition.materials.map((p) => ({
              name: `${p.name} · ${p.required ? "必交" : "按需"}`,
              detail: p.description,
            })),
          },
          {
            key: "executions",
            title: "执行事项类型",
            rows: h.definition.executionTypes.map((p) => ({
              name: p.name,
              detail: [p.description, p.fields.map((a) => g[a]).join("、")].filter(Boolean).join(" · 补充字段："),
            })),
          },
        ].filter((p) => (!h.section || h.section === p.key) && (h.showMilestones !== !1 || p.title !== "里程碑预设")),
      );
    return (p, a) => (
      openBlock(),
      createElementBlock("div", shared_il, [
        (openBlock(!0),
        createElementBlock(
          Fragment,
          null,
          renderList(
            f.value,
            (n) => (
              openBlock(),
              createElementBlock("section", { key: n.title }, [
                createElementVNode("h3", null, toDisplayString(n.title), 1),
                n.rows.length
                  ? (openBlock(),
                    createElementBlock("ul", shared_rl, [
                      (openBlock(!0),
                      createElementBlock(
                        Fragment,
                        null,
                        renderList(
                          n.rows,
                          (v, y) => (
                            openBlock(),
                            createElementBlock("li", { key: y }, [
                              createElementVNode("strong", null, toDisplayString(v.name), 1),
                              v.detail
                                ? (openBlock(), createElementBlock("p", shared_dl, toDisplayString(v.detail), 1))
                                : createCommentVNode("", !0),
                            ])
                          ),
                        ),
                        128,
                      )),
                    ]))
                  : (openBlock(), createElementBlock("p", shared_ul, "暂无" + toDisplayString(n.title) + "。", 1)),
              ])
            ),
          ),
          128,
        )),
      ])
    );
  },
});

export default PresetSummary;
</script>
