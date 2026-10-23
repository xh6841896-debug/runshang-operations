<script>
/** ProjectActivitiesPanel 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/ProjectDetailView.css";
import {
  inject,
  ref,
  defineComponent,
  openBlock,
  createElementBlock,
  Fragment,
  renderList,
  createElementVNode,
  toDisplayString,
  createCommentVNode,
  computed,
  onMounted,
  createBlock,
  withCtx,
  withDirectives,
  unref,
  withModifiers,
  createTextVNode,
  vModelSelect,
  vModelText,
  useFormFeedback,
  resolveComponent,
  resolveDirective,
  normalizeClass,
  createVNode,
  usePreferredPageSize,
  apiRequest,
  useRouter,
  useRoute,
} from "../../modules/runtime.js";
import { u as Te } from "../../modules/operation-message.js";
import { _ as ce } from "../../modules/page-state.js";
import { _ as be } from "../../modules/app-icon.js";
import { _ as Oe } from "../../modules/component-options.js";
import { P as Ve } from "../../modules/pagination-control.js";
import { b as mt, c as jt, d as Ct, e as St, f as gt } from "../../modules/activity-api.js";
import { O as Je } from "../../modules/resource-files-dialog.js";
import ActivityEditorDialog from "./ActivityEditorDialog.vue";
import ActivityAgendaPanel from "./ActivityAgendaPanel.vue";
import ActivityRegistrationDialog from "./ActivityRegistrationDialog.vue";
import ProjectRosterPanel from "./ProjectRosterPanel.vue";
import ProjectEvaluationPanel from "./ProjectEvaluationPanel.vue";
import {
  shared_kt,
  shared_rt,
  shared_fc,
  shared_kc,
  shared_bc,
  shared_gc,
  shared_$c,
  shared_jc,
  shared_Cc,
  shared_Ic,
  shared_Ec,
  shared_wc,
  shared_xc,
  shared_Sc,
  shared_Tc,
  shared_Ac,
  shared_hc,
  shared_Nc,
  shared__c,
  shared_Dc,
  shared_Vc,
  shared_Uc,
  shared_Oc,
  shared_Pc,
  shared_Rc,
  shared_Mc,
  shared_Lc,
  shared_qc,
  shared_zc,
  shared_Bc,
  shared_Fc,
  shared_Gc,
  shared_Jc,
  shared_Kc,
} from "../../modules/project-detail-view.js";
const ProjectActivitiesPanelDefinition = defineComponent({
  __name: "ProjectActivitiesPanel",
  props: { project: {} },
  setup(i) {
    const h = i,
      g = useRoute(),
      f = useRouter(),
      p = useFormFeedback(),
      a = Te(),
      n = inject(shared_kt, ref("")),
      v = ref([]),
      y = ref(!1),
      I = ref(""),
      E = ref(!1),
      j = ref(),
      d = ref(!1),
      $ = ref(),
      x = ref(),
      m = ref("COMPLETED"),
      k = ref(""),
      c = ref(""),
      w = ref(0),
      C = usePreferredPageSize(),
      S = ref(""),
      R = shared_rt(y),
      r = computed(() => v.value.find((ue) => ue.id === n.value)),
      z = computed(
        () => h.project.canManage && h.project.status === "ACTIVE" && h.project.enabledModules.includes("activities"),
      ),
      V = computed(() => v.value.filter((ue) => ue.name.toLowerCase().includes(S.value.trim().toLowerCase()))),
      O = computed(() => V.value.slice(w.value * C.value, (w.value + 1) * C.value)),
      A = computed(() => [
        { id: "agenda", name: h.project.enabledModules.includes("lecturers") ? "议程与讲师" : "议程", icon: "list" },
        ...["roster", "attendance", "evaluation"]
          .filter((ue) => h.project.enabledModules.includes(ue))
          .map((ue) => ({
            id: ue,
            name: { roster: "名单", attendance: "签到", evaluation: "评价" }[ue],
            icon: { roster: "users", attendance: "check-square", evaluation: "sparkle" }[ue],
          })),
      ]),
      _ = computed(() => (typeof g.query.activityTab == "string" ? g.query.activityTab : "agenda")),
      K = computed(() => A.value.some((ue) => ue.id === _.value));
    function Z(ue, U = _.value) {
      f.push({ query: { ...g.query, tab: "activities", activity: ue.id, activityTab: U, focus: void 0 } });
    }
    function ie() {
      f.push({ query: { ...g.query, tab: "activities", activity: void 0, activityTab: void 0, focus: void 0 } });
    }
    function M(ue, U) {
      ((w.value = ue), (C.value = U));
    }
    function oe(ue, U = !1) {
      ((j.value = ue), (d.value = U), (E.value = !0));
    }
    function Q(ue) {
      ((x.value = ue),
        (m.value = ue.status === "PLANNED" ? "COMPLETED" : "PLANNED"),
        (k.value = ""),
        (c.value = ue.result));
    }
    function B(ue) {
      return new Date(ue).toLocaleString("zh-CN", {
        month: "numeric",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    }
    async function ae() {
      ((y.value = !0), (I.value = ""));
      try {
        v.value = await St.list(h.project.id);
      } catch (ue) {
        I.value = p.message(ue, "活动读取失败。");
      } finally {
        y.value = !1;
      }
    }
    async function le(ue) {
      ((E.value = !1), (a.value = "活动已保存，可继续安排议程。"), await ae());
      const U = v.value.find((J) => J.id === ue);
      U && Z(U, "agenda");
    }
    async function ee() {
      if (!(!x.value || y.value)) {
        ((y.value = !0), (I.value = ""));
        try {
          (await apiRequest(`/projects/${h.project.id}/activities/${x.value.id}/state`, {
            method: "POST",
            body: JSON.stringify({ status: m.value, revision: x.value.revision, reason: k.value, result: c.value }),
          }),
            (x.value = void 0),
            (a.value = "活动状态已更新。"),
            await ae());
        } catch (ue) {
          I.value = p.message(ue, "活动状态更新失败。");
        } finally {
          y.value = !1;
        }
      }
    }
    return (
      onMounted(ae),
      (ue, U) => {
        const J = resolveComponent("RouterLink"),
          Ce = resolveComponent("el-popover"),
          Ae = resolveComponent("el-dialog"),
          W = resolveDirective("field-errors");
        return (
          openBlock(),
          createElementBlock(
            "section",
            { class: "activity-center", "aria-busy": y.value },
            [
              I.value
                ? (openBlock(),
                  createElementBlock("p", shared_kc, [
                    createTextVNode(toDisplayString(I.value) + " ", 1),
                    createElementVNode("button", { class: "identity-link", onClick: ae }, "重试"),
                  ]))
                : createCommentVNode("", !0),
              y.value
                ? (openBlock(), createBlock(ce, { key: 1, kind: "loading", title: "正在读取活动" }))
                : r.value
                  ? (openBlock(),
                    createElementBlock(
                      Fragment,
                      { key: 2 },
                      [
                        createElementVNode("button", { class: "activity-back identity-link", onClick: ie }, [
                          createVNode(be, { name: "chevron-left", size: 16 }),
                          U[12] || (U[12] = createTextVNode("全部活动", -1)),
                        ]),
                        createElementVNode("header", shared_bc, [
                          createElementVNode("div", shared_gc, [
                            createElementVNode("div", shared_$c, [
                              createTextVNode(
                                toDisplayString(unref(jt)(r.value.kind)) +
                                  " · " +
                                  toDisplayString(unref(Ct)[unref(mt)(r.value)]),
                                1,
                              ),
                              createElementVNode(
                                "span",
                                { class: "module-status", "data-state": r.value.status },
                                toDisplayString(unref(gt)[r.value.status]),
                                9,
                                shared_jc,
                              ),
                            ]),
                            createElementVNode("h2", null, toDisplayString(r.value.name), 1),
                            createElementVNode("p", null, [
                              createTextVNode(
                                toDisplayString(B(r.value.starts_at)) +
                                  " — " +
                                  toDisplayString(B(r.value.ends_at)) +
                                  " ",
                                1,
                              ),
                              r.value.region
                                ? (openBlock(),
                                  createElementBlock("span", shared_Cc, "· " + toDisplayString(r.value.region), 1))
                                : createCommentVNode("", !0),
                            ]),
                          ]),
                          createElementVNode("div", shared_Ic, [
                            i.project.enabledModules.includes("roster")
                              ? (openBlock(),
                                createElementBlock(
                                  "button",
                                  {
                                    key: 0,
                                    class: "secondary-action",
                                    onClick: U[0] || (U[0] = (ne) => ($.value = r.value)),
                                  },
                                  [
                                    createVNode(be, { name: "qr", size: 15 }),
                                    U[13] || (U[13] = createTextVNode("报名码", -1)),
                                  ],
                                ))
                              : createCommentVNode("", !0),
                            createVNode(
                              Ce,
                              { placement: "bottom-end", trigger: "click", width: 190 },
                              {
                                reference: withCtx(() => [
                                  createElementVNode("button", shared_Ec, [
                                    createVNode(be, { name: "more", size: 18 }),
                                    U[14] || (U[14] = createTextVNode("更多", -1)),
                                  ]),
                                ]),
                                default: withCtx(() => [
                                  createElementVNode("div", shared_wc, [
                                    createVNode(
                                      J,
                                      { to: `/projects/${i.project.id}/activities/${r.value.id}/venue-layout` },
                                      {
                                        default: withCtx(() => [
                                          ...(U[15] || (U[15] = [createTextVNode("场地布置", -1)])),
                                        ]),
                                        _: 1,
                                      },
                                      8,
                                      ["to"],
                                    ),
                                    i.project.enabledModules.includes("roster")
                                      ? (openBlock(),
                                        createBlock(
                                          J,
                                          {
                                            key: 0,
                                            to: `/projects/${i.project.id}/activities/${r.value.id}/registration-design`,
                                          },
                                          {
                                            default: withCtx(() => [
                                              ...(U[16] || (U[16] = [createTextVNode("报名页面设计", -1)])),
                                            ]),
                                            _: 1,
                                          },
                                          8,
                                          ["to"],
                                        ))
                                      : createCommentVNode("", !0),
                                    createVNode(
                                      J,
                                      {
                                        to: {
                                          query: {
                                            ...unref(g).query,
                                            tab: "materials",
                                            activity: r.value.id,
                                            activityTab: _.value,
                                            fromActivity: "1",
                                            focus: void 0,
                                          },
                                        },
                                      },
                                      {
                                        default: withCtx(() => [
                                          ...(U[17] || (U[17] = [createTextVNode("归档本场材料", -1)])),
                                        ]),
                                        _: 1,
                                      },
                                      8,
                                      ["to"],
                                    ),
                                    z.value && r.value.status === "PLANNED"
                                      ? (openBlock(),
                                        createElementBlock(
                                          "button",
                                          { key: 1, onClick: U[1] || (U[1] = (ne) => oe(r.value)) },
                                          "编辑活动",
                                        ))
                                      : createCommentVNode("", !0),
                                    z.value
                                      ? (openBlock(),
                                        createElementBlock(
                                          "button",
                                          { key: 2, onClick: U[2] || (U[2] = (ne) => oe(r.value, !0)) },
                                          "复制活动计划",
                                        ))
                                      : createCommentVNode("", !0),
                                    z.value
                                      ? (openBlock(),
                                        createElementBlock(
                                          "button",
                                          { key: 3, onClick: U[3] || (U[3] = (ne) => Q(r.value)) },
                                          "变更状态",
                                        ))
                                      : createCommentVNode("", !0),
                                    createElementVNode("button", { onClick: ae }, "刷新活动"),
                                  ]),
                                ]),
                                _: 1,
                              },
                            ),
                          ]),
                        ]),
                        createElementVNode("nav", shared_xc, [
                          (openBlock(!0),
                          createElementBlock(
                            Fragment,
                            null,
                            renderList(
                              A.value,
                              (ne) => (
                                openBlock(),
                                createBlock(
                                  J,
                                  {
                                    key: ne.id,
                                    to: {
                                      query: {
                                        ...unref(g).query,
                                        tab: "activities",
                                        activity: r.value.id,
                                        activityTab: ne.id,
                                        focus: void 0,
                                      },
                                    },
                                    class: normalizeClass({ selected: _.value === ne.id }),
                                    "aria-current": _.value === ne.id ? "page" : void 0,
                                  },
                                  {
                                    default: withCtx(() => [
                                      createVNode(be, { name: ne.icon, size: 16 }, null, 8, ["name"]),
                                      createTextVNode(toDisplayString(ne.name), 1),
                                    ]),
                                    _: 2,
                                  },
                                  1032,
                                  ["to", "class", "aria-current"],
                                )
                              ),
                            ),
                            128,
                          )),
                        ]),
                        createElementVNode("div", shared_Sc, [
                          K.value
                            ? _.value === "agenda"
                              ? (openBlock(),
                                createBlock(
                                  ActivityAgendaPanel,
                                  { key: r.value.id, project: i.project, activity: r.value },
                                  null,
                                  8,
                                  ["project", "activity"],
                                ))
                              : _.value === "roster" || _.value === "attendance"
                                ? (openBlock(),
                                  createBlock(
                                    ProjectRosterPanel,
                                    {
                                      key: `${r.value.id}-${_.value}`,
                                      project: i.project,
                                      "attendance-mode": _.value === "attendance",
                                      embedded: "",
                                    },
                                    null,
                                    8,
                                    ["project", "attendance-mode"],
                                  ))
                                : _.value === "evaluation"
                                  ? (openBlock(),
                                    createBlock(
                                      ProjectEvaluationPanel,
                                      { key: r.value.id, project: i.project, embedded: "" },
                                      null,
                                      8,
                                      ["project"],
                                    ))
                                  : createCommentVNode("", !0)
                            : (openBlock(),
                              createBlock(ce, { key: 0, kind: "forbidden", title: "此项目未启用该活动分区" })),
                        ]),
                      ],
                      64,
                    ))
                  : (openBlock(),
                    createElementBlock(
                      Fragment,
                      { key: 3 },
                      [
                        createElementVNode("header", shared_Tc, [
                          createElementVNode("div", null, [
                            createElementVNode("h2", null, [
                              U[18] || (U[18] = createTextVNode("活动中心 ", -1)),
                              createElementVNode("span", null, toDisplayString(v.value.length), 1),
                            ]),
                            U[19] ||
                              (U[19] = createElementVNode(
                                "p",
                                null,
                                "选定一场活动，集中处理议程、人员和现场执行。",
                                -1,
                              )),
                          ]),
                          z.value
                            ? (openBlock(),
                              createElementBlock(
                                "button",
                                { key: 0, class: "primary-action", onClick: U[4] || (U[4] = (ne) => oe()) },
                                [
                                  createVNode(be, { name: "plus", size: 16 }),
                                  U[20] || (U[20] = createTextVNode("新建活动", -1)),
                                ],
                              ))
                            : createCommentVNode("", !0),
                        ]),
                        unref(n) && !I.value
                          ? (openBlock(),
                            createElementBlock("p", shared_Ac, "原活动不存在或已不可访问，请重新选择场次。"))
                          : unref(g).query.activityTab
                            ? (openBlock(),
                              createElementBlock(
                                "p",
                                shared_hc,
                                "请先选择一场活动，再查看" +
                                  toDisplayString(A.value.find((ne) => ne.id === _.value)?.name || "活动内容") +
                                  "。",
                                1,
                              ))
                            : createCommentVNode("", !0),
                        v.value.length
                          ? (openBlock(),
                            createElementBlock("div", shared_Nc, [
                              createElementVNode("label", null, [
                                createVNode(be, { name: "search", size: 16 }),
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      "onUpdate:modelValue": U[5] || (U[5] = (ne) => (S.value = ne)),
                                      "aria-label": "搜索活动",
                                      placeholder: "搜索活动名称…",
                                      onInput: U[6] || (U[6] = (ne) => (w.value = 0)),
                                    },
                                    null,
                                    544,
                                  ),
                                  [[vModelText, S.value]],
                                ),
                              ]),
                              createElementVNode("button", { class: "identity-link", onClick: ae }, "刷新"),
                            ]))
                          : createCommentVNode("", !0),
                        !v.value.length && !I.value
                          ? (openBlock(),
                            createBlock(ce, {
                              key: 3,
                              kind: "empty",
                              title: "尚无活动",
                              description: "新建活动后，在同一工作区安排议程、管理人员和跟踪结果。",
                            }))
                          : !V.value.length && !I.value
                            ? (openBlock(), createBlock(ce, { key: 4, kind: "empty", title: "没有匹配的活动" }))
                            : (openBlock(),
                              createElementBlock("div", shared__c, [
                                createElementVNode("table", shared_Dc, [
                                  U[25] ||
                                    (U[25] = createElementVNode(
                                      "thead",
                                      null,
                                      [
                                        createElementVNode("tr", null, [
                                          createElementVNode("th", null, "活动"),
                                          createElementVNode("th", null, "时间与地区"),
                                          createElementVNode("th", null, "状态"),
                                          createElementVNode("th", { class: "activity-action-heading" }, "操作"),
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
                                        O.value,
                                        (ne) => (
                                          openBlock(),
                                          createElementBlock(
                                            "tr",
                                            {
                                              key: ne.id,
                                              id: "record-" + ne.id,
                                              class: normalizeClass({ "focused-record": unref(R)() === ne.id }),
                                            },
                                            [
                                              createElementVNode("td", null, [
                                                createElementVNode(
                                                  "button",
                                                  { class: "activity-name", onClick: (Ne) => Z(ne) },
                                                  toDisplayString(ne.name),
                                                  9,
                                                  shared_Uc,
                                                ),
                                                createElementVNode(
                                                  "p",
                                                  null,
                                                  toDisplayString(unref(jt)(ne.kind)) +
                                                    " · " +
                                                    toDisplayString(unref(Ct)[unref(mt)(ne)]) +
                                                    " · " +
                                                    toDisplayString(
                                                      ne.capacity === null ? "人数不限" : `${ne.capacity} 人`,
                                                    ),
                                                  1,
                                                ),
                                              ]),
                                              createElementVNode("td", null, [
                                                createTextVNode(toDisplayString(B(ne.starts_at)), 1),
                                                createElementVNode(
                                                  "p",
                                                  null,
                                                  toDisplayString(ne.region || "未填写地区"),
                                                  1,
                                                ),
                                              ]),
                                              createElementVNode("td", null, [
                                                createElementVNode(
                                                  "span",
                                                  { class: "module-status", "data-state": ne.status },
                                                  toDisplayString(unref(gt)[ne.status]),
                                                  9,
                                                  shared_Oc,
                                                ),
                                              ]),
                                              createElementVNode("td", null, [
                                                createElementVNode("div", shared_Pc, [
                                                  createElementVNode(
                                                    "button",
                                                    { class: "secondary-action", onClick: (Ne) => Z(ne) },
                                                    [
                                                      U[21] || (U[21] = createTextVNode("进入活动", -1)),
                                                      createVNode(be, { name: "arrow", size: 15 }),
                                                    ],
                                                    8,
                                                    shared_Rc,
                                                  ),
                                                  createVNode(
                                                    Ce,
                                                    { placement: "bottom-end", trigger: "click", width: 190 },
                                                    {
                                                      reference: withCtx(() => [
                                                        createElementVNode(
                                                          "button",
                                                          {
                                                            class: "activity-more",
                                                            "aria-label": ne.name + "更多操作",
                                                          },
                                                          [createVNode(be, { name: "more", size: 18 })],
                                                          8,
                                                          shared_Mc,
                                                        ),
                                                      ]),
                                                      default: withCtx(() => [
                                                        createElementVNode("div", shared_Lc, [
                                                          createVNode(
                                                            J,
                                                            {
                                                              to: `/projects/${i.project.id}/activities/${ne.id}/venue-layout`,
                                                            },
                                                            {
                                                              default: withCtx(() => [
                                                                ...(U[22] ||
                                                                  (U[22] = [createTextVNode("场地布置", -1)])),
                                                              ]),
                                                              _: 1,
                                                            },
                                                            8,
                                                            ["to"],
                                                          ),
                                                          i.project.enabledModules.includes("roster")
                                                            ? (openBlock(),
                                                              createBlock(
                                                                J,
                                                                {
                                                                  key: 0,
                                                                  to: `/projects/${i.project.id}/activities/${ne.id}/registration-design`,
                                                                },
                                                                {
                                                                  default: withCtx(() => [
                                                                    ...(U[23] ||
                                                                      (U[23] = [createTextVNode("报名页面设计", -1)])),
                                                                  ]),
                                                                  _: 1,
                                                                },
                                                                8,
                                                                ["to"],
                                                              ))
                                                            : createCommentVNode("", !0),
                                                          i.project.enabledModules.includes("roster")
                                                            ? (openBlock(),
                                                              createElementBlock(
                                                                "button",
                                                                { key: 1, onClick: (Ne) => ($.value = ne) },
                                                                "查看报名码",
                                                                8,
                                                                shared_qc,
                                                              ))
                                                            : createCommentVNode("", !0),
                                                          z.value && ne.status === "PLANNED"
                                                            ? (openBlock(),
                                                              createElementBlock(
                                                                "button",
                                                                { key: 2, onClick: (Ne) => oe(ne) },
                                                                "编辑活动",
                                                                8,
                                                                shared_zc,
                                                              ))
                                                            : createCommentVNode("", !0),
                                                          z.value
                                                            ? (openBlock(),
                                                              createElementBlock(
                                                                "button",
                                                                { key: 3, onClick: (Ne) => oe(ne, !0) },
                                                                "复制活动计划",
                                                                8,
                                                                shared_Bc,
                                                              ))
                                                            : createCommentVNode("", !0),
                                                          z.value
                                                            ? (openBlock(),
                                                              createElementBlock(
                                                                "button",
                                                                { key: 4, onClick: (Ne) => Q(ne) },
                                                                "变更状态",
                                                                8,
                                                                shared_Fc,
                                                              ))
                                                            : createCommentVNode("", !0),
                                                          createVNode(
                                                            J,
                                                            {
                                                              to: {
                                                                query: {
                                                                  ...unref(g).query,
                                                                  tab: "materials",
                                                                  activity: ne.id,
                                                                  activityTab: _.value,
                                                                  fromActivity: "1",
                                                                  focus: void 0,
                                                                },
                                                              },
                                                            },
                                                            {
                                                              default: withCtx(() => [
                                                                ...(U[24] ||
                                                                  (U[24] = [createTextVNode("归档本场材料", -1)])),
                                                              ]),
                                                              _: 1,
                                                            },
                                                            8,
                                                            ["to"],
                                                          ),
                                                        ]),
                                                      ]),
                                                      _: 2,
                                                    },
                                                    1024,
                                                  ),
                                                ]),
                                              ]),
                                            ],
                                            10,
                                            shared_Vc,
                                          )
                                        ),
                                      ),
                                      128,
                                    )),
                                  ]),
                                ]),
                              ])),
                        V.value.length
                          ? (openBlock(),
                            createBlock(
                              Ve,
                              { key: 6, page: w.value, "page-size": unref(C), total: V.value.length, onChange: M },
                              null,
                              8,
                              ["page", "page-size", "total"],
                            ))
                          : createCommentVNode("", !0),
                      ],
                      64,
                    )),
              $.value
                ? (openBlock(),
                  createBlock(
                    ActivityRegistrationDialog,
                    {
                      key: 4,
                      "project-id": i.project.id,
                      activity: $.value,
                      "can-manage": z.value && $.value.status === "PLANNED",
                      onClose: U[7] || (U[7] = (ne) => ($.value = void 0)),
                    },
                    null,
                    8,
                    ["project-id", "activity", "can-manage"],
                  ))
                : createCommentVNode("", !0),
              E.value
                ? (openBlock(),
                  createBlock(
                    ActivityEditorDialog,
                    {
                      key: 5,
                      "project-id": i.project.id,
                      "default-region": i.project.region,
                      item: j.value,
                      copy: d.value,
                      onClose: U[8] || (U[8] = (ne) => (E.value = !1)),
                      onSaved: le,
                    },
                    null,
                    8,
                    ["project-id", "default-region", "item", "copy"],
                  ))
                : createCommentVNode("", !0),
              x.value
                ? (openBlock(),
                  createBlock(
                    Ae,
                    {
                      key: 6,
                      "model-value": !0,
                      title: "活动状态变更",
                      width: "min(520px, calc(100vw - 32px))",
                      "close-on-click-modal": !1,
                      "close-on-press-escape": !y.value,
                      "show-close": !y.value,
                      onClose: U[11] || (U[11] = (ne) => (x.value = void 0)),
                    },
                    {
                      default: withCtx(() => [
                        withDirectives(
                          (openBlock(),
                          createElementBlock(
                            "form",
                            { class: "identity-form", onSubmit: withModifiers(ee, ["prevent"]) },
                            [
                              I.value
                                ? (openBlock(), createElementBlock("p", shared_Gc, toDisplayString(I.value), 1))
                                : createCommentVNode("", !0),
                              createElementVNode("label", null, [
                                U[26] || (U[26] = createTextVNode("目标状态", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "select",
                                    { name: "state", "onUpdate:modelValue": U[9] || (U[9] = (ne) => (m.value = ne)) },
                                    [
                                      (openBlock(!0),
                                      createElementBlock(
                                        Fragment,
                                        null,
                                        renderList(
                                          unref(gt),
                                          (ne, Ne) => (
                                            openBlock(),
                                            createElementBlock(
                                              "option",
                                              { key: Ne, value: Ne },
                                              toDisplayString(ne),
                                              9,
                                              shared_Jc,
                                            )
                                          ),
                                        ),
                                        128,
                                      )),
                                    ],
                                    512,
                                  ),
                                  [[vModelSelect, m.value]],
                                ),
                              ]),
                              x.value.status !== "PLANNED" && m.value === "PLANNED"
                                ? (openBlock(),
                                  createBlock(
                                    Je,
                                    {
                                      key: 1,
                                      modelValue: k.value,
                                      "onUpdate:modelValue": U[10] || (U[10] = (ne) => (k.value = ne)),
                                      options: ["补录资料", "更正记录", "继续执行"],
                                    },
                                    null,
                                    8,
                                    ["modelValue"],
                                  ))
                                : createCommentVNode("", !0),
                              createElementVNode(
                                "button",
                                { class: "primary-action", disabled: y.value },
                                "确认状态变更",
                                8,
                                shared_Kc,
                              ),
                            ],
                            32,
                          )),
                          [[W, unref(p)]],
                        ),
                      ]),
                      _: 1,
                    },
                    8,
                    ["close-on-press-escape", "show-close"],
                  ))
                : createCommentVNode("", !0),
            ],
            8,
            shared_fc,
          )
        );
      }
    );
  },
});
const ProjectActivitiesPanel = Oe(ProjectActivitiesPanelDefinition, [["__scopeId", "data-v-c05df202"]]);

export default ProjectActivitiesPanel;
</script>
