<script>
/** ProjectRiskPanel 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/ProjectDetailView.css";
import {
  ref,
  defineComponent,
  openBlock,
  createElementBlock,
  Fragment,
  renderList,
  createElementVNode,
  toDisplayString,
  createCommentVNode,
  onMounted,
  createBlock,
  withCtx,
  unref,
  createTextVNode,
  resolveComponent,
  createVNode,
  usePreferredPageSize,
  ApiError,
} from "../../modules/runtime.js";
import { _ as ce } from "../../modules/page-state.js";
import { P as Ve } from "../../modules/pagination-control.js";
import { k as Ke, e as he, r as tl, w as Ut } from "../../modules/execution-api.js";
import { shared_ao, shared_no, shared_so, shared_oo, shared_io } from "../../modules/project-detail-view.js";
const ProjectRiskPanel = defineComponent({
  __name: "ProjectRiskPanel",
  props: { projectId: {} },
  setup(i) {
    const h = i,
      g = ref(),
      f = ref(!1),
      p = ref(""),
      a = ref(0),
      n = usePreferredPageSize();
    async function v() {
      ((f.value = !0), (p.value = ""), (g.value = void 0));
      try {
        g.value = await he.overview(h.projectId, a.value, n.value);
      } catch (I) {
        p.value = I instanceof ApiError ? I.message : "执行看板加载失败。";
      } finally {
        f.value = !1;
      }
    }
    function y(I, E) {
      ((a.value = I), (n.value = E), v());
    }
    return (
      onMounted(v),
      (I, E) => {
        const j = resolveComponent("RouterLink");
        return (
          openBlock(),
          createElementBlock("section", shared_ao, [
            createElementVNode("header", { class: "identity-toolbar" }, [
              E[0] || (E[0] = createElementVNode("div", null, [createElementVNode("h2", null, "执行概况与风险")], -1)),
              createElementVNode("button", { class: "secondary-action", onClick: v }, "刷新风险"),
            ]),
            f.value
              ? (openBlock(), createBlock(ce, { key: 0, kind: "loading", title: "正在汇总执行情况" }))
              : p.value
                ? (openBlock(),
                  createBlock(
                    ce,
                    { key: 1, kind: "error", title: "风险读取失败", description: p.value },
                    {
                      default: withCtx(() => [
                        createElementVNode("button", { class: "secondary-action", onClick: v }, "重试"),
                      ]),
                      _: 1,
                    },
                    8,
                    ["description"],
                  ))
                : g.value
                  ? (openBlock(),
                    createElementBlock(
                      Fragment,
                      { key: 2 },
                      [
                        createElementVNode("dl", shared_no, [
                          (openBlock(!0),
                          createElementBlock(
                            Fragment,
                            null,
                            renderList(
                              g.value.counts,
                              (d) => (
                                openBlock(),
                                createElementBlock("div", { key: d.kind }, [
                                  createElementVNode("dt", null, toDisplayString(unref(Ke)[d.kind]), 1),
                                  createElementVNode("dd", null, [
                                    createTextVNode(
                                      toDisplayString(d.completed) + " / " + toDisplayString(d.total) + " ",
                                      1,
                                    ),
                                    E[1] || (E[1] = createElementVNode("small", null, "已完成", -1)),
                                  ]),
                                ])
                              ),
                            ),
                            128,
                          )),
                        ]),
                        g.value.risks.items.length
                          ? (openBlock(),
                            createElementBlock("ul", shared_oo, [
                              (openBlock(!0),
                              createElementBlock(
                                Fragment,
                                null,
                                renderList(
                                  g.value.risks.items,
                                  (d) => (
                                    openBlock(),
                                    createElementBlock("li", { key: d.id }, [
                                      createElementVNode("div", null, [
                                        createElementVNode("strong", null, toDisplayString(d.name), 1),
                                        createElementVNode(
                                          "small",
                                          null,
                                          toDisplayString(d.dueDate ? `截止 ${d.dueDate}` : "未设截止日期"),
                                          1,
                                        ),
                                      ]),
                                      createElementVNode("span", shared_io, toDisplayString(unref(tl)[d.risk]), 1),
                                      createVNode(
                                        j,
                                        {
                                          class: "identity-link",
                                          to: {
                                            path: `/projects/${i.projectId}`,
                                            query: {
                                              tab: unref(Ut)(d.kind),
                                              focus: d.id,
                                              ...(d.kind === "ACTIVITY" ? { activity: d.id } : {}),
                                            },
                                          },
                                        },
                                        {
                                          default: withCtx(() => [
                                            ...(E[2] || (E[2] = [createTextVNode("去处理", -1)])),
                                          ]),
                                          _: 1,
                                        },
                                        8,
                                        ["to"],
                                      ),
                                    ])
                                  ),
                                ),
                                128,
                              )),
                            ]))
                          : (openBlock(), createElementBlock("p", shared_so, "暂无待处理风险")),
                        g.value.risks.total
                          ? (openBlock(),
                            createBlock(
                              Ve,
                              {
                                key: 2,
                                page: a.value,
                                "page-size": unref(n),
                                total: g.value.risks.total,
                                busy: f.value,
                                onChange: y,
                              },
                              null,
                              8,
                              ["page", "page-size", "total", "busy"],
                            ))
                          : createCommentVNode("", !0),
                      ],
                      64,
                    ))
                  : createCommentVNode("", !0),
          ])
        );
      }
    );
  },
});

export default ProjectRiskPanel;
</script>
