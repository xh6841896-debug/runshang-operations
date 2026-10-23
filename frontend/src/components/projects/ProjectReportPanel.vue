<script>
/** ProjectReportPanel 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/execution.css";
import { u as F } from "../../modules/appearance.js";
import {
  defineComponent,
  onMounted,
  openBlock,
  createElementBlock,
  normalizeClass,
  createElementVNode,
  createVNode,
  createTextVNode,
  toDisplayString,
  createCommentVNode,
  Fragment,
  unref,
  renderList,
  ref,
  computed,
  apiRequest,
  ApiError,
} from "../../modules/runtime.js";
import { _ as h } from "../../modules/app-icon.js";
import { _ as Z } from "../../modules/component-options.js";
import {
  shared_ue,
  shared_de,
  shared_ce,
  shared_pe,
  shared_ve,
  shared_ke,
  shared_ye,
  shared_fe,
} from "../../modules/workspace-panels.js";
const ProjectReportPanelDefinition = defineComponent({
  __name: "ProjectReportPanel",
  props: { projectId: {} },
  setup(f) {
    const C = f,
      S = F(),
      b = ref(),
      T = ref(""),
      d = ref(!1),
      c = [
        { key: "projects", label: "项目总数", icon: "folder", unit: "个" },
        { key: "enterprises", label: "覆盖企业", icon: "building", unit: "家" },
        { key: "activities", label: "活动场次", icon: "calendar", unit: "场" },
        { key: "formal_roster", label: "参与人次", icon: "users", unit: "人次" },
      ],
      j = computed(() =>
        [
          { label: "任务完成", done: "completed_tasks", total: "tasks", icon: "check-square" },
          { label: "材料定稿", done: "completed_materials", total: "materials", icon: "file" },
          { label: "指标达标", done: "achieved_indicators", total: "indicators", icon: "chart" },
        ].map((y) => {
          const _ = Number(b.value?.summary[y.total] || 0),
            s = Number(b.value?.summary[y.done] || 0);
          return { ...y, count: _, doneCount: s, percent: _ ? Math.min(100, Math.round((s / _) * 100)) : null };
        }),
      );
    async function i() {
      ((d.value = !0), (T.value = ""), (b.value = void 0));
      try {
        b.value = await apiRequest("/projects/reports" + (C.projectId ? "?projectId=" + C.projectId : ""));
      } catch (y) {
        T.value = y instanceof ApiError ? y.message : "统计读取失败。";
      } finally {
        d.value = !1;
      }
    }
    return (
      onMounted(i),
      (y, _) => (
        openBlock(),
        createElementBlock(
          "section",
          { class: normalizeClass(["report-section", { "project-report": !!f.projectId }]) },
          [
            createElementVNode("header", shared_ue, [
              createElementVNode("h2", null, [
                createVNode(h, { name: f.projectId ? "chart" : "grid", size: 17 }, null, 8, ["name"]),
                createTextVNode(toDisplayString(f.projectId ? "项目进展" : "工作概览"), 1),
              ]),
              createElementVNode(
                "button",
                { class: "identity-link", disabled: d.value, onClick: i },
                "刷新",
                8,
                shared_de,
              ),
            ]),
            T.value
              ? (openBlock(), createElementBlock("p", shared_ce, toDisplayString(T.value), 1))
              : createCommentVNode("", !0),
            d.value ? (openBlock(), createElementBlock("p", shared_pe, "正在更新…")) : createCommentVNode("", !0),
            b.value
              ? (openBlock(),
                createElementBlock(
                  Fragment,
                  { key: 2 },
                  [
                    !f.projectId && unref(S) === "linear"
                      ? (openBlock(),
                        createElementBlock("dl", shared_ve, [
                          (openBlock(),
                          createElementBlock(
                            Fragment,
                            null,
                            renderList(c, (s) =>
                              createElementVNode("div", { key: s.key }, [
                                createElementVNode("dt", null, [
                                  createVNode(h, { name: s.icon, size: 15 }, null, 8, ["name"]),
                                  createTextVNode(toDisplayString(s.label), 1),
                                ]),
                                createElementVNode("dd", null, [
                                  createTextVNode(toDisplayString(b.value.summary[s.key] || 0), 1),
                                  createElementVNode("small", null, toDisplayString(s.unit), 1),
                                ]),
                              ]),
                            ),
                            64,
                          )),
                        ]))
                      : f.projectId
                        ? (openBlock(),
                          createElementBlock("div", shared_fe, [
                            (openBlock(!0),
                            createElementBlock(
                              Fragment,
                              null,
                              renderList(
                                j.value,
                                (s) => (
                                  openBlock(),
                                  createElementBlock("article", { key: s.total, class: "detail-stat" }, [
                                    createElementVNode("small", null, [
                                      createVNode(h, { name: s.icon, size: 15 }, null, 8, ["name"]),
                                      createTextVNode(toDisplayString(s.label), 1),
                                    ]),
                                    createElementVNode(
                                      "strong",
                                      null,
                                      toDisplayString(
                                        s.total === "tasks"
                                          ? s.percent === null
                                            ? "—"
                                            : s.percent + "%"
                                          : s.doneCount + " / " + s.count,
                                      ),
                                      1,
                                    ),
                                    createElementVNode(
                                      "span",
                                      null,
                                      toDisplayString(s.count ? s.doneCount + " / " + s.count + " 已完成" : "暂无数据"),
                                      1,
                                    ),
                                  ])
                                ),
                              ),
                              128,
                            )),
                          ]))
                        : (openBlock(),
                          createElementBlock("div", shared_ke, [
                            (openBlock(),
                            createElementBlock(
                              Fragment,
                              null,
                              renderList(c, (s) =>
                                createElementVNode("article", { key: s.key }, [
                                  createElementVNode("div", shared_ye, [
                                    createVNode(h, { name: s.icon, size: 16 }, null, 8, ["name"]),
                                    createElementVNode("span", null, toDisplayString(s.label), 1),
                                  ]),
                                  createElementVNode("strong", null, [
                                    createTextVNode(toDisplayString(b.value.summary[s.key] || 0), 1),
                                    createElementVNode("small", null, toDisplayString(s.unit), 1),
                                  ]),
                                ]),
                              ),
                              64,
                            )),
                          ])),
                  ],
                  64,
                ))
              : createCommentVNode("", !0),
          ],
          2,
        )
      )
    );
  },
});
const ProjectReportPanel = Z(ProjectReportPanelDefinition, [["__scopeId", "data-v-f4f0bc18"]]);

export default ProjectReportPanel;
</script>
