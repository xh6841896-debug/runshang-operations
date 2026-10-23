<script>
/** ProjectStagesTimeline 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/ProjectDetailView.css";
import {
  ref,
  watch,
  defineComponent,
  openBlock,
  createElementBlock,
  Fragment,
  renderList,
  createElementVNode,
  toDisplayString,
  createCommentVNode,
  computed,
  createBlock,
  withCtx,
  unref,
  createTextVNode,
  normalizeClass,
  createVNode,
  ApiError,
  RouterLink,
} from "../../modules/runtime.js";
import { u as He } from "../../modules/appearance.js";
import { _ as be } from "../../modules/app-icon.js";
import { _ as Oe } from "../../modules/component-options.js";
import { s as it, e as he } from "../../modules/execution-api.js";
import {
  shared_Ks,
  shared_Ws,
  shared_Xs,
  shared_Hs,
  shared_Ys,
  shared_Zs,
  shared_Qs,
  shared_eo,
} from "../../modules/project-detail-view.js";
const ProjectStagesTimelineDefinition = defineComponent({
  __name: "ProjectStagesTimeline",
  props: { projectId: {}, executionInitialized: { type: Boolean } },
  setup(i) {
    const h = i,
      g = ref([]),
      f = ref(0),
      p = ref(!1),
      a = ref(""),
      n = He(),
      v = computed(() => n.value === "linear");
    let y = 0;
    async function I() {
      const E = ++y;
      if (((g.value = []), (f.value = 0), (a.value = ""), !h.executionInitialized)) {
        p.value = !1;
        return;
      }
      p.value = !0;
      try {
        const j = await he.work(h.projectId, "STAGE", 0);
        E === y && ((g.value = j.items), (f.value = j.total));
      } catch (j) {
        E === y && (a.value = j instanceof ApiError ? j.message : "阶段计划读取失败。");
      } finally {
        E === y && (p.value = !1);
      }
    }
    return (
      watch(
        () => [h.projectId, h.executionInitialized],
        () => {
          I();
        },
        { immediate: !0 },
      ),
      (E, j) => (
        openBlock(),
        createElementBlock(
          "div",
          {
            class: normalizeClass(["project-stages-timeline", { "stage-document": v.value }]),
            "aria-label": "项目阶段进展",
            "aria-busy": p.value,
          },
          [
            p.value
              ? (openBlock(), createElementBlock("p", shared_Ws, "正在读取阶段计划…"))
              : a.value
                ? (openBlock(),
                  createElementBlock("p", shared_Xs, [
                    createTextVNode(toDisplayString(a.value) + " ", 1),
                    createElementVNode("button", { class: "identity-link", onClick: I }, "重试"),
                  ]))
                : g.value.length
                  ? (openBlock(),
                    createElementBlock(
                      Fragment,
                      { key: 3 },
                      [
                        createElementVNode("ol", shared_Ys, [
                          (openBlock(!0),
                          createElementBlock(
                            Fragment,
                            null,
                            renderList(
                              g.value,
                              (d, $) => (
                                openBlock(),
                                createElementBlock(
                                  "li",
                                  {
                                    key: d.id,
                                    class: normalizeClass({
                                      complete: d.status === "COMPLETED",
                                      current: d.status === "IN_PROGRESS",
                                      blocked: d.status === "BLOCKED",
                                    }),
                                  },
                                  [
                                    createElementVNode("span", shared_Zs, [
                                      d.status === "COMPLETED"
                                        ? (openBlock(), createBlock(be, { key: 0, name: "check", size: 12 }))
                                        : (openBlock(),
                                          createElementBlock(
                                            Fragment,
                                            { key: 1 },
                                            [createTextVNode(toDisplayString($ + 1), 1)],
                                            64,
                                          )),
                                    ]),
                                    createVNode(
                                      unref(RouterLink),
                                      {
                                        to: { path: "/projects/" + i.projectId, query: { tab: "stages", focus: d.id } },
                                      },
                                      {
                                        default: withCtx(() => [
                                          createElementVNode("strong", null, toDisplayString(d.name), 1),
                                        ]),
                                        _: 2,
                                      },
                                      1032,
                                      ["to"],
                                    ),
                                    createElementVNode("small", null, toDisplayString(unref(it)[d.status]), 1),
                                    d.dueDate
                                      ? (openBlock(),
                                        createElementBlock(
                                          "time",
                                          { key: 0, datetime: d.dueDate },
                                          "截止 " + toDisplayString(d.dueDate),
                                          9,
                                          shared_Qs,
                                        ))
                                      : (openBlock(), createElementBlock("small", shared_eo, "未设截止日期")),
                                  ],
                                  2,
                                )
                              ),
                            ),
                            128,
                          )),
                        ]),
                        f.value > g.value.length
                          ? (openBlock(),
                            createBlock(
                              unref(RouterLink),
                              {
                                key: 0,
                                class: "stage-all identity-link",
                                to: { path: "/projects/" + i.projectId, query: { tab: "stages" } },
                              },
                              {
                                default: withCtx(() => [
                                  createTextVNode("查看全部 " + toDisplayString(f.value) + " 个阶段", 1),
                                ]),
                                _: 1,
                              },
                              8,
                              ["to"],
                            ))
                          : createCommentVNode("", !0),
                      ],
                      64,
                    ))
                  : (openBlock(), createElementBlock("p", shared_Hs, "暂无阶段计划")),
          ],
          10,
          shared_Ks,
        )
      )
    );
  },
});
const ProjectStagesTimeline = Oe(ProjectStagesTimelineDefinition, [["__scopeId", "data-v-172794e9"]]);

export default ProjectStagesTimeline;
</script>
