<script>
/** ProjectWorkPanel 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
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
  resolveComponent,
  normalizeClass,
  createVNode,
  usePreferredPageSize,
  ApiError,
  useRoute,
} from "../../modules/runtime.js";
import { u as Te } from "../../modules/operation-message.js";
import { a as Yt } from "../../modules/project-details-fields.js";
import { _ as ce } from "../../modules/page-state.js";
import { _ as be } from "../../modules/app-icon.js";
import { A as Ge } from "../../modules/action-menu.js";
import { O as ot } from "../../modules/owner-badge.js";
import { P as Ve } from "../../modules/pagination-control.js";
import { p as xt, k as Ke, s as it, e as he } from "../../modules/execution-api.js";
import WorkEditorDialog from "./WorkEditorDialog.vue";
import WorkProgressDialog from "./WorkProgressDialog.vue";
import WorkLogDialog from "./WorkLogDialog.vue";
import {
  shared_yt,
  shared_rt,
  shared_Gn,
  shared_Jn,
  shared_Kn,
  shared_Wn,
  shared_Xn,
  shared_Hn,
  shared_Yn,
  shared_Zn,
  shared_Qn,
  shared_es,
  shared_ts,
  shared_ls,
  shared_as,
  shared_ns,
  shared_ss,
  shared_os,
  shared_is,
  shared_us,
  shared_rs,
  shared_ds,
  shared_vs,
  shared_cs,
  shared_ps,
  shared_ms,
  shared_ys,
  shared_fs,
  shared_ks,
} from "../../modules/project-detail-view.js";
const ProjectWorkPanel = defineComponent({
  __name: "ProjectWorkPanel",
  props: { project: {}, kind: {}, recordId: String },
  emits: ["context"],
  setup(i, { emit }) {
    const route = useRoute();
    const h = i,
      g = ref(),
      f = ref(!1),
      p = ref(""),
      a = ref(0),
      n = usePreferredPageSize(),
      v = Te(),
      y = ref(),
      I = ref(),
      E = ref(),
      j = ref(h.kind),
      d = ref(""),
      $ = shared_rt(f);
    let x = !0;
    let xCreate = route?.query.create === "1";
    const m = computed(() => h.project.canManage && h.project.status === "ACTIVE");
    let k = 0;
    async function c() {
      const z = ++k;
      ((f.value = !0), (p.value = ""), (g.value = void 0));
      try {
        const V = await shared_yt((O) => he.work(h.project.id, h.kind, O, n.value), a.value, n.value, h.recordId || (x ? $() : void 0));
        if (k === z) {
          // 模块详情仅显示目标记录，翻页定位沿用原接口，防止出现其他任务的操作行。
          g.value = h.recordId ? { ...V.data, items: V.data.items.filter(item => item.id === h.recordId), total: V.data.items.some(item => item.id === h.recordId) ? 1 : 0 } : V.data;
          a.value = h.recordId ? 0 : V.page; x = false;
          emit("context", h.recordId ? g.value.items[0] : undefined);
          if (xCreate && !h.recordId && m.value) { xCreate = false; w("edit"); }
        }
      } catch (V) {
        k === z && (p.value = V instanceof ApiError ? V.message : "执行记录读取失败。");
      } finally {
        k === z && (f.value = !1);
      }
    }
    function w(z, V) {
      ((y.value = V), (I.value = void 0), (j.value = h.kind), (E.value = z));
    }
    function C(z) {
      ((y.value = void 0), (I.value = z), (j.value = "TASK"), (E.value = "edit"));
    }
    async function S() {
      ((E.value = void 0), (v.value = I.value ? "后续任务已生成。" : "执行记录已保存。"), await c());
    }
    async function R(z) {
      if (!d.value) {
        ((d.value = z.id), (p.value = ""));
        try {
          (await he.progress(h.project.id, z.id, {
            revision: z.revision,
            status: "COMPLETED",
            progress: 100,
            result: z.result,
            reason: "",
          }),
            (v.value = "任务已完成。"),
            await c());
        } catch (V) {
          p.value = V instanceof ApiError ? V.message : "任务更新失败，请刷新后重试。";
        } finally {
          d.value = "";
        }
      }
    }
    watch(
      () => [h.project.id, h.kind, h.project.status],
      () => {
        ((a.value = 0), (E.value = void 0), c());
      },
      { immediate: !0 },
    );
    function r(z, V) {
      ((a.value = z), (n.value = V), c());
    }
    return (z, V) => {
      const O = resolveComponent("RouterLink");
      return (
        openBlock(),
        createElementBlock(
          "section",
          { class: "execution-section project-module", "aria-busy": f.value },
          [
            createElementVNode("header", shared_Jn, [
              createElementVNode("h2", shared_Kn, [
                createVNode(
                  be,
                  {
                    name:
                      i.kind === "TASK"
                        ? "check-square"
                        : i.kind === "ISSUE"
                          ? "alert"
                          : i.kind === "EXECUTION"
                            ? "list"
                            : "flag",
                    size: 20,
                  },
                  null,
                  8,
                  ["name"],
                ),
                createTextVNode(toDisplayString(unref(Ke)[i.kind]), 1),
              ]),
              createElementVNode("div", shared_Wn, [
                m.value && !h.recordId
                  ? (openBlock(),
                    createElementBlock(
                      "button",
                      { key: 0, class: "primary-action", onClick: V[0] || (V[0] = (A) => w("edit")) },
                      "新增" + toDisplayString(unref(Ke)[i.kind]),
                      1,
                    ))
                  : createCommentVNode("", !0),
              ]),
            ]),
            f.value
              ? (openBlock(), createBlock(ce, { key: 0, kind: "loading", title: "正在读取执行记录" }))
              : p.value
                ? (openBlock(),
                  createBlock(
                    ce,
                    { key: 1, kind: "error", title: "执行记录加载失败", description: p.value },
                    {
                      default: withCtx(() => [
                        createElementVNode("button", { class: "secondary-action", onClick: c }, "重试"),
                      ]),
                      _: 1,
                    },
                    8,
                    ["description"],
                  ))
                : g.value && !g.value.items.length
                  ? (openBlock(),
                    createBlock(ce, { key: 2, kind: "empty", title: `暂无${unref(Ke)[i.kind]}记录` }, null, 8, [
                      "title",
                    ]))
                  : g.value
                    ? (openBlock(),
                      createElementBlock(
                        Fragment,
                        { key: 3 },
                        [
                          createElementVNode("div", shared_Xn, [
                            createElementVNode("table", shared_Hn, [
                              V[6] ||
                                (V[6] = createElementVNode(
                                  "thead",
                                  null,
                                  [
                                    createElementVNode("tr", null, [
                                      createElementVNode("th", null, "名称 / 说明"),
                                      createElementVNode("th", null, "负责人 / 期限"),
                                      createElementVNode("th", null, "状态 / 进度"),
                                      createElementVNode("th", null, "操作"),
                                    ]),
                                  ],
                                  -1,
                                )),
                              createElementVNode("tbody", null, [
                                (openBlock(!0),
                                createElementBlock(
                                  Fragment,
                                  null,
                                  renderList(
                                    g.value.items,
                                    (A) => (
                                      openBlock(),
                                      createElementBlock(
                                        "tr",
                                        {
                                          key: A.id,
                                          id: "record-" + A.id,
                                          class: normalizeClass({ "focused-record": unref($)() === A.id }),
                                        },
                                        [
                                          createElementVNode("td", null, [
                                            createElementVNode("strong", null, toDisplayString(A.name), 1),
                                            A.description
                                              ? (openBlock(),
                                                createElementBlock(
                                                  "small",
                                                  shared_Zn,
                                                  toDisplayString(A.description),
                                                  1,
                                                ))
                                              : createCommentVNode("", !0),
                                            A.executionType
                                              ? (openBlock(),
                                                createElementBlock(
                                                  "small",
                                                  shared_Qn,
                                                  "类型：" + toDisplayString(A.executionType),
                                                  1,
                                                ))
                                              : createCommentVNode("", !0),
                                            A.location
                                              ? (openBlock(),
                                                createElementBlock(
                                                  "small",
                                                  shared_es,
                                                  "地点：" + toDisplayString(A.location),
                                                  1,
                                                ))
                                              : createCommentVNode("", !0),
                                            A.participants
                                              ? (openBlock(),
                                                createElementBlock(
                                                  "small",
                                                  shared_ts,
                                                  "参与情况：" + toDisplayString(A.participants),
                                                  1,
                                                ))
                                              : createCommentVNode("", !0),
                                            A.stageName
                                              ? (openBlock(),
                                                createElementBlock(
                                                  "small",
                                                  shared_ls,
                                                  "阶段：" + toDisplayString(A.stageName),
                                                  1,
                                                ))
                                              : createCommentVNode("", !0),
                                            A.serviceId
                                              ? (openBlock(),
                                                createBlock(
                                                  O,
                                                  {
                                                    key: 5,
                                                    class: "identity-link",
                                                    to: {
                                                      path: route?.path.startsWith("/tasks/") ? route.path : `/projects/${i.project.id}`,
                                                      query: route?.path.startsWith("/tasks/") ? { ...route.query, sourceService: A.serviceId } : { tab: "enterpriseService", service: A.serviceId },
                                                    },
                                                  },
                                                  {
                                                    default: withCtx(() => [
                                                      ...(V[4] || (V[4] = [createTextVNode("查看来源企业服务", -1)])),
                                                    ]),
                                                    _: 1,
                                                  },
                                                  8,
                                                  ["to"],
                                                ))
                                              : createCommentVNode("", !0),
                                            A.executionName
                                              ? (openBlock(),
                                                createElementBlock(
                                                  "small",
                                                  shared_as,
                                                  "来源事项：" + toDisplayString(A.executionName),
                                                  1,
                                                ))
                                              : createCommentVNode("", !0),
                                            A.activityName
                                              ? (openBlock(),
                                                createElementBlock(
                                                  "small",
                                                  shared_ns,
                                                  "关联活动：" + toDisplayString(A.activityName),
                                                  1,
                                                ))
                                              : createCommentVNode("", !0),
                                            A.enterpriseName
                                              ? (openBlock(),
                                                createElementBlock(
                                                  "small",
                                                  shared_ss,
                                                  "关联企业：" + toDisplayString(A.enterpriseName),
                                                  1,
                                                ))
                                              : createCommentVNode("", !0),
                                            A.materialName
                                              ? (openBlock(),
                                                createElementBlock(
                                                  "small",
                                                  shared_os,
                                                  "关联材料：" + toDisplayString(A.materialName),
                                                  1,
                                                ))
                                              : createCommentVNode("", !0),
                                            A.result
                                              ? (openBlock(),
                                                createElementBlock("details", shared_is, [
                                                  V[5] ||
                                                    (V[5] = createElementVNode("summary", null, "查看执行结果", -1)),
                                                  createElementVNode("p", shared_us, toDisplayString(A.result), 1),
                                                ]))
                                              : createCommentVNode("", !0),
                                          ]),
                                          createElementVNode("td", null, [
                                            createVNode(ot, { name: A.ownerName }, null, 8, ["name"]),
                                            A.collaboratorNames
                                              ? (openBlock(),
                                                createElementBlock(
                                                  "small",
                                                  shared_rs,
                                                  "协作：" + toDisplayString(A.collaboratorNames),
                                                  1,
                                                ))
                                              : createCommentVNode("", !0),
                                            createElementVNode(
                                              "small",
                                              null,
                                              toDisplayString(A.startDate || "未设开始日") +
                                                " → " +
                                                toDisplayString(A.dueDate || "未设截止日"),
                                              1,
                                            ),
                                            createElementVNode(
                                              "small",
                                              null,
                                              toDisplayString(unref(xt)[A.priority]) + "优先级",
                                              1,
                                            ),
                                          ]),
                                          createElementVNode("td", null, [
                                            createElementVNode(
                                              "span",
                                              { class: "module-status", "data-state": A.status },
                                              toDisplayString(unref(it)[A.status]),
                                              9,
                                              shared_ds,
                                            ),
                                            createVNode(
                                              Yt,
                                              { value: A.progress, label: unref(Ke)[i.kind] + "进度" },
                                              null,
                                              8,
                                              ["value", "label"],
                                            ),
                                            A.overdue
                                              ? (openBlock(), createElementBlock("small", shared_vs, "已逾期"))
                                              : A.dueSoon
                                                ? (openBlock(), createElementBlock("small", shared_cs, "3天内到期"))
                                                : createCommentVNode("", !0),
                                          ]),
                                          createElementVNode("td", null, [
                                            createVNode(
                                              Ge,
                                              { label: A.name + "的更多操作" },
                                              {
                                                primary: withCtx(() => [
                                                  A.canExecute &&
                                                  (!["COMPLETED", "CANCELLED"].includes(A.status) || m.value)
                                                    ? (openBlock(),
                                                      createElementBlock(
                                                        "button",
                                                        {
                                                          key: 0,
                                                          class: "identity-link",
                                                          onClick: (_) => w("progress", A),
                                                        },
                                                        toDisplayString(
                                                          ["COMPLETED", "CANCELLED"].includes(A.status)
                                                            ? "重新开启"
                                                            : "更新进度",
                                                        ),
                                                        9,
                                                        shared_ps,
                                                      ))
                                                    : createCommentVNode("", !0),
                                                  i.kind === "TASK" &&
                                                  A.canExecute &&
                                                  !["COMPLETED", "CANCELLED"].includes(A.status)
                                                    ? (openBlock(),
                                                      createElementBlock(
                                                        "button",
                                                        {
                                                          key: 1,
                                                          class: "identity-link",
                                                          disabled: !!d.value,
                                                          onClick: (_) => R(A),
                                                        },
                                                        toDisplayString(d.value === A.id ? "保存中…" : "标记完成"),
                                                        9,
                                                        shared_ms,
                                                      ))
                                                    : createCommentVNode("", !0),
                                                ]),
                                                default: withCtx(() => [
                                                  m.value
                                                    ? (openBlock(),
                                                      createElementBlock(
                                                        "button",
                                                        {
                                                          key: 0,
                                                          class: "identity-link",
                                                          onClick: (_) => w("edit", A),
                                                        },
                                                        "编辑计划",
                                                        8,
                                                        shared_ys,
                                                      ))
                                                    : createCommentVNode("", !0),
                                                  createElementVNode(
                                                    "button",
                                                    { class: "identity-link", onClick: (_) => w("logs", A) },
                                                    "过程日志",
                                                    8,
                                                    shared_fs,
                                                  ),
                                                  m.value && i.kind === "EXECUTION"
                                                    ? (openBlock(),
                                                      createElementBlock(
                                                        "button",
                                                        { key: 1, class: "identity-link", onClick: (_) => C(A) },
                                                        "生成后续任务",
                                                        8,
                                                        shared_ks,
                                                      ))
                                                    : createCommentVNode("", !0),
                                                ]),
                                                _: 2,
                                              },
                                              1032,
                                              ["label"],
                                            ),
                                          ]),
                                        ],
                                        10,
                                        shared_Yn,
                                      )
                                    ),
                                  ),
                                  128,
                                )),
                              ]),
                            ]),
                          ]),
                          createVNode(
                            Ve,
                            { style: h.recordId ? { display: "none" } : undefined, page: a.value, "page-size": unref(n), total: g.value.total, busy: f.value, onChange: r },
                            null,
                            8,
                            ["style", "page", "page-size", "total", "busy"],
                          ),
                        ],
                        64,
                      ))
                    : createCommentVNode("", !0),
            E.value === "edit"
              ? (openBlock(),
                createBlock(
                  WorkEditorDialog,
                  {
                    key: 4,
                    project: i.project,
                    kind: j.value,
                    work: y.value,
                    "source-execution": I.value,
                    onClose: V[1] || (V[1] = (A) => (E.value = void 0)),
                    onSaved: S,
                  },
                  null,
                  8,
                  ["project", "kind", "work", "source-execution"],
                ))
              : createCommentVNode("", !0),
            E.value === "progress" && y.value
              ? (openBlock(),
                createBlock(
                  WorkProgressDialog,
                  {
                    key: 5,
                    "project-id": i.project.id,
                    work: y.value,
                    "can-manage": m.value,
                    onClose: V[2] || (V[2] = (A) => (E.value = void 0)),
                    onSaved: S,
                  },
                  null,
                  8,
                  ["project-id", "work", "can-manage"],
                ))
              : createCommentVNode("", !0),
            E.value === "logs" && y.value
              ? (openBlock(),
                createBlock(
                  WorkLogDialog,
                  {
                    key: 6,
                    "project-id": i.project.id,
                    work: y.value,
                    onClose: V[3] || (V[3] = (A) => (E.value = void 0)),
                  },
                  null,
                  8,
                  ["project-id", "work"],
                ))
              : createCommentVNode("", !0),
          ],
          8,
          shared_Gn,
        )
      );
    };
  },
});

export default ProjectWorkPanel;
</script>
