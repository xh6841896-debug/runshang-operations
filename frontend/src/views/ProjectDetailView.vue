<script>
/** ProjectDetailView 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../styles/online/ProjectDetailView.css";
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
  withModifiers,
  createTextVNode,
  resolveComponent,
  normalizeClass,
  createVNode,
  ApiError,
  useRouter,
  useRoute,
  Transition,
  normalizeStyle,
  withKeys,
  provide,
} from "../modules/runtime.js";
import { u as He } from "../modules/appearance.js";
import { u as Te } from "../modules/operation-message.js";
import { b as et, P as Zt } from "../modules/project-details-fields.js";
import { p as Ue, m as wt } from "../modules/project-api.js";
import { _ as ce } from "../modules/page-state.js";
import { _ as be } from "../modules/app-icon.js";
import { _ as Oe } from "../modules/component-options.js";
import { _ as ol } from "../modules/recycle-action.js";
import PresetSummary from "../components/projects/PresetSummary.vue";
import ProjectMembersPanel from "../components/projects/ProjectMembersPanel.vue";
import ProjectAuditPanel from "../components/projects/ProjectAuditPanel.vue";
import ProjectEditDialog from "../components/projects/ProjectEditDialog.vue";
import ProjectLifecyclePanel from "../components/projects/ProjectLifecyclePanel.vue";
import ProjectWorkPanel from "../components/projects/ProjectWorkPanel.vue";
import ProjectIndicatorsPanel from "../components/projects/ProjectIndicatorsPanel.vue";
import ProjectOverviewPanel from "../components/projects/ProjectOverviewPanel.vue";
import ProjectMaterialsPanel from "../components/projects/ProjectMaterialsPanel.vue";
import ProjectClosurePanel from "../components/projects/ProjectClosurePanel.vue";
import ProjectActivitiesPanel from "../components/projects/ProjectActivitiesPanel.vue";
import ProjectEnterprisePanel from "../components/projects/ProjectEnterprisePanel.vue";
import ProjectResourcesPanel from "../components/projects/ProjectResourcesPanel.vue";
import ProjectCommunicationsPanel from "../components/projects/ProjectCommunicationsPanel.vue";
import ProjectModulesDialog from "../components/projects/ProjectModulesDialog.vue";
import {
  shared_kt,
  shared_Wp,
  shared_Xp,
  shared_Hp,
  shared_Yp,
  shared_Zp,
  shared_Qp,
  shared_em,
  shared_tm,
  shared_lm,
  shared_am,
  shared_nm,
  shared_sm,
  shared_om,
  shared_im,
  shared_um,
  shared_rm,
  shared_dm,
} from "../modules/project-detail-view.js";
const ProjectDetailViewDefinition = defineComponent({
  __name: "ProjectDetailView",
  setup(i) {
    const h = useRoute(),
      g = useRouter(),
      f = He(),
      p = computed(() => f.value === "linear"),
      a = ref(),
      n = ref(!0),
      v = ref(""),
      y = ref(!1),
      I = ref(!1),
      E = Te(),
      j = [
        { id: "overview", name: "概览" },
        { id: "stages", name: "阶段" },
        { id: "tasks", name: "任务" },
        { id: "indicators", name: "指标" },
        { id: "executions", name: "执行记录" },
        { id: "issues", name: "问题" },
        { id: "materials", name: "材料" },
        { id: "resources", name: "资源快照" },
        { id: "communications", name: "沟通" },
        { id: "members", name: "成员" },
        { id: "audit", name: "日志" },
      ],
      d = ["activities", "lecturers", "roster", "attendance", "evaluation"],
      $ = computed(() => [
        ...j,
        ...(a.value?.enabledModules || []).filter((ae) => !d.includes(ae)).map((ae) => ({ id: ae, name: wt[ae] })),
        ...(a.value?.enabledModules.some((ae) => d.includes(ae)) ? [{ id: "activities", name: "活动" }] : []),
      ]),
      x = computed({
        get: () => (typeof h.query.activity == "string" ? h.query.activity : ""),
        set: (ae) => {
          ae !== h.query.activity && g.replace({ query: { ...h.query, activity: ae || void 0 } });
        },
      });
    provide(shared_kt, x);
    const m = computed(() => String(h.query.tab || "overview"));
    watch(
      [() => h.query.tab, () => a.value],
      ([ae]) => {
        a.value?.enabledModules.some((le) => le === ae) &&
          ["lecturers", "roster", "attendance", "evaluation"].includes(String(ae)) &&
          g.replace({ query: { ...h.query, tab: "activities", activityTab: ae === "lecturers" ? "agenda" : ae } });
      },
      { immediate: !0 },
    );
    const k = ["overview", "tasks", "activities", "materials"],
      c = computed(() => k.flatMap((ae) => $.value.filter((le) => le.id === ae))),
      w = [
        { name: "项目概览", ids: ["overview", "indicators", "stages"] },
        { name: "日常执行", ids: ["tasks", "executions", "issues", "enterpriseService"] },
        { name: "活动安排", ids: ["activities"] },
        { name: "材料归档", ids: ["materials"] },
        { name: "项目协作", ids: ["members", "resources", "communications", "audit"] },
      ],
      C = computed(() =>
        w
          .map((ae) => ({
            name: ae.name,
            tabs: ae.ids.flatMap((le) => $.value.filter((ee) => ee.id === le && !k.includes(le))),
          }))
          .filter((ae) => ae.tabs.length),
      ),
      S = ref(!1),
      R = computed(() => $.value.find((ae) => ae.id === m.value && !k.includes(ae.id)));
    watch(m, () => {
      S.value = !1;
    });
    const r = {
        overview: "home",
        indicators: "chart",
        stages: "flag",
        tasks: "check-square",
        executions: "list",
        issues: "message",
        enterpriseService: "building",
        activities: "calendar",
        lecturers: "user",
        roster: "users",
        attendance: "check-square",
        evaluation: "sparkle",
        materials: "file",
        members: "users",
        resources: "layers",
        communications: "message",
        audit: "clock",
      },
      z = computed(() => $.value.some((ae) => ae.id === m.value)),
      V = ref(!1),
      O = ref(!1),
      A = ref(),
      _ = ref();
    async function K() {
      (await g.replace({ query: { tab: "overview" } }), A.value?.review());
    }
    const Z = ref(),
      ie = ref(0);
    watch(
      m,
      () => {
        Z.value && (ie.value = Math.max(0, window.innerHeight - Z.value.getBoundingClientRect().top));
      },
      { flush: "pre" },
    );
    function M() {
      const ae = Z.value?.getBoundingClientRect().top;
      ae !== void 0 && ae < 64 && window.scrollTo({ top: window.scrollY + ae - 64, behavior: "smooth" });
    }
    let oe = 0;
    async function Q() {
      const ae = ++oe;
      ((n.value = !0), (v.value = ""), (y.value = !1), (a.value = void 0));
      try {
        const le = await Ue.detail(String(h.params.id));
        ae === oe && (a.value = le);
      } catch (le) {
        ae === oe &&
          ((y.value = le instanceof ApiError && [403, 404].includes(le.status)),
          (v.value = le instanceof ApiError ? le.message : "项目读取失败，请重试。"));
      } finally {
        ae === oe && (n.value = !1);
      }
    }
    async function B() {
      ((I.value = !1), (E.value = "项目变更已保存。"), await Q());
    }
    return (
      watch(
        () => h.params.id,
        () => {
          ((V.value = !1),
            (I.value = !1),
            (E.value = h.query.created === "1" ? "项目已创建。" : ""),
            (ie.value = 0),
            Q());
        },
        { immediate: !0 },
      ),
      (ae, le) => {
        const ee = resolveComponent("RouterLink"),
          ue = resolveComponent("el-popover");
        return (
          openBlock(),
          createElementBlock(
            "div",
            { class: normalizeClass(["project-page", { "project-linear": p.value }]) },
            [
              n.value
                ? (openBlock(), createBlock(ce, { key: 0, kind: "loading", title: "正在读取项目" }))
                : v.value
                  ? (openBlock(),
                    createBlock(
                      ce,
                      {
                        key: 1,
                        kind: y.value ? "forbidden" : "error",
                        title: y.value ? "项目不存在或无权访问" : "项目加载失败",
                        description: v.value,
                      },
                      {
                        default: withCtx(() => [
                          y.value
                            ? createCommentVNode("", !0)
                            : (openBlock(),
                              createElementBlock("button", { key: 0, class: "secondary-action", onClick: Q }, "重试")),
                        ]),
                        _: 1,
                      },
                      8,
                      ["kind", "title", "description"],
                    ))
                  : a.value
                    ? (openBlock(),
                      createElementBlock(
                        Fragment,
                        { key: 2 },
                        [
                          V.value
                            ? (openBlock(),
                              createBlock(
                                ol,
                                {
                                  key: 0,
                                  kind: "PROJECT",
                                  id: a.value.id,
                                  name: a.value.name,
                                  revision: a.value.revision,
                                  onClose: le[0] || (le[0] = (U) => (V.value = !1)),
                                  onSaved:
                                    le[1] ||
                                    (le[1] = (U) => {
                                      ((V.value = !1), (E.value = "项目已移入回收站。"), unref(g).push("/projects"));
                                    }),
                                },
                                null,
                                8,
                                ["id", "name", "revision"],
                              ))
                            : createCommentVNode("", !0),
                          createElementVNode("header", shared_Wp, [
                            createElementVNode("div", shared_Xp, [
                              createVNode(
                                ee,
                                { to: "/projects", class: "project-back" },
                                {
                                  default: withCtx(() => [
                                    ...(le[17] || (le[17] = [createTextVNode("← 返回项目列表", -1)])),
                                  ]),
                                  _: 1,
                                },
                              ),
                              createVNode(Zt, { status: a.value.status }, null, 8, ["status"]),
                            ]),
                            createElementVNode("div", shared_Hp, [
                              createElementVNode("div", null, [
                                createElementVNode("h1", null, toDisplayString(a.value.name), 1),
                                createElementVNode(
                                  "p",
                                  shared_Yp,
                                  toDisplayString(a.value.code) + " · " + toDisplayString(a.value.snapshot.typeName),
                                  1,
                                ),
                              ]),
                              createElementVNode("div", shared_Zp, [
                                unref(h).query.returnToClosure
                                  ? (openBlock(),
                                    createElementBlock(
                                      "button",
                                      { key: 0, class: "secondary-action", onClick: K },
                                      "返回结项检查",
                                    ))
                                  : createCommentVNode("", !0),
                                (openBlock(),
                                createBlock(
                                  ProjectLifecyclePanel,
                                  {
                                    ref_key: "lifecyclePanel",
                                    ref: _,
                                    key: `${a.value.id}-${a.value.revision}`,
                                    project: a.value,
                                    compact: !0,
                                    onChanged: B,
                                  },
                                  null,
                                  8,
                                  ["project"],
                                )),
                                (openBlock(),
                                createBlock(
                                  ProjectClosurePanel,
                                  {
                                    ref_key: "closurePanel",
                                    ref: A,
                                    key: `closure-${a.value.id}-${a.value.revision}`,
                                    project: a.value,
                                    compact: !0,
                                    onChanged: B,
                                  },
                                  null,
                                  8,
                                  ["project"],
                                )),
                                createVNode(
                                  ue,
                                  { placement: "bottom-end", trigger: "click", width: 200 },
                                  {
                                    reference: withCtx(() => [
                                      createElementVNode("button", shared_Qp, [
                                        createVNode(be, { name: "more", size: 18 }),
                                      ]),
                                    ]),
                                    default: withCtx(() => [
                                      createElementVNode("div", shared_em, [
                                        a.value.canManage && a.value.status === "DRAFT"
                                          ? (openBlock(),
                                            createElementBlock(
                                              "button",
                                              { key: 0, onClick: le[2] || (le[2] = (U) => (I.value = !0)) },
                                              "编辑项目",
                                            ))
                                          : createCommentVNode("", !0),
                                        a.value.canManage && ["DRAFT", "ACTIVE"].includes(a.value.status)
                                          ? (openBlock(),
                                            createElementBlock(
                                              "button",
                                              { key: 1, onClick: le[3] || (le[3] = (U) => (O.value = !0)) },
                                              "调整模块",
                                            ))
                                          : createCommentVNode("", !0),
                                        _.value?.returnAction
                                          ? (openBlock(),
                                            createElementBlock(
                                              "button",
                                              {
                                                key: 2,
                                                disabled: _.value.busy,
                                                onClick: le[4] || (le[4] = (U) => _.value.open(_.value.returnAction)),
                                              },
                                              "退回草稿",
                                              8,
                                              shared_tm,
                                            ))
                                          : createCommentVNode("", !0),
                                        A.value?.returnAction
                                          ? (openBlock(),
                                            createElementBlock(
                                              "button",
                                              {
                                                key: 3,
                                                disabled: A.value.busy,
                                                onClick: le[5] || (le[5] = (U) => A.value.open(A.value.returnAction)),
                                              },
                                              "退回执行",
                                              8,
                                              shared_lm,
                                            ))
                                          : createCommentVNode("", !0),
                                        a.value.canManage && ["CANCELLED", "CLOSED"].includes(a.value.status)
                                          ? (openBlock(),
                                            createElementBlock(
                                              "button",
                                              {
                                                key: 4,
                                                disabled: _.value?.busy,
                                                onClick: le[6] || (le[6] = (U) => _.value?.open("REOPEN")),
                                              },
                                              "重新开启",
                                              8,
                                              shared_am,
                                            ))
                                          : createCommentVNode("", !0),
                                        createElementVNode("button", { onClick: Q }, "刷新项目"),
                                        a.value.canManage &&
                                        ["DRAFT", "PENDING_CONFIRMATION", "ACTIVE"].includes(a.value.status)
                                          ? (openBlock(),
                                            createElementBlock(
                                              "button",
                                              {
                                                key: 5,
                                                class: "project-danger-action",
                                                disabled: _.value?.busy,
                                                onClick: le[7] || (le[7] = (U) => _.value?.open("CANCEL")),
                                              },
                                              "取消项目",
                                              8,
                                              shared_nm,
                                            ))
                                          : createCommentVNode("", !0),
                                        a.value.canManage && a.value.status === "CANCELLED"
                                          ? (openBlock(),
                                            createElementBlock(
                                              "button",
                                              {
                                                key: 6,
                                                class: "project-danger-action",
                                                onClick: le[8] || (le[8] = (U) => (V.value = !0)),
                                              },
                                              "删除项目",
                                            ))
                                          : createCommentVNode("", !0),
                                      ]),
                                    ]),
                                    _: 1,
                                  },
                                ),
                              ]),
                            ]),
                            createElementVNode("div", shared_sm, [
                              createElementVNode("span", null, [
                                createVNode(be, { name: "user", size: 15 }),
                                createTextVNode("负责人 " + toDisplayString(a.value.managerName), 1),
                              ]),
                              createElementVNode("span", null, [
                                createVNode(be, { name: "building", size: 15 }),
                                createTextVNode(toDisplayString(a.value.departmentName), 1),
                              ]),
                              createElementVNode("span", null, [
                                createVNode(be, { name: "pin", size: 15 }),
                                createTextVNode(toDisplayString(a.value.region || "未填写区域"), 1),
                              ]),
                              createElementVNode("span", null, [
                                createVNode(be, { name: "calendar", size: 15 }),
                                createTextVNode(
                                  toDisplayString(unref(et)(a.value.startDate)) +
                                    " 至 " +
                                    toDisplayString(unref(et)(a.value.endDate)),
                                  1,
                                ),
                              ]),
                            ]),
                          ]),
                          createElementVNode(
                            "section",
                            {
                              ref_key: "contentPanel",
                              ref: Z,
                              class: "project-detail-layout",
                              style: normalizeStyle({ minHeight: String(ie.value) + "px" }),
                            },
                            [
                              createElementVNode("nav", shared_om, [
                                (openBlock(!0),
                                createElementBlock(
                                  Fragment,
                                  null,
                                  renderList(
                                    c.value,
                                    (U) => (
                                      openBlock(),
                                      createBlock(
                                        ee,
                                        {
                                          key: U.id,
                                          to: {
                                            path: unref(h).path,
                                            query: { ...unref(h).query, tab: U.id, focus: void 0 },
                                          },
                                          class: normalizeClass({ selected: m.value === U.id }),
                                          "aria-current": m.value === U.id ? "page" : void 0,
                                          onClick: le[9] || (le[9] = (J) => (S.value = !1)),
                                        },
                                        { default: withCtx(() => [createTextVNode(toDisplayString(U.name), 1)]), _: 2 },
                                        1032,
                                        ["to", "class", "aria-current"],
                                      )
                                    ),
                                  ),
                                  128,
                                )),
                                C.value.length
                                  ? (openBlock(),
                                    createBlock(
                                      ue,
                                      {
                                        key: m.value,
                                        visible: S.value,
                                        "onUpdate:visible": le[12] || (le[12] = (U) => (S.value = U)),
                                        placement: "bottom-start",
                                        trigger: "click",
                                        "show-after": 0,
                                        "hide-after": 0,
                                        width: 280,
                                      },
                                      {
                                        reference: withCtx(() => [
                                          createElementVNode("span", shared_im, [
                                            createElementVNode(
                                              "button",
                                              {
                                                type: "button",
                                                class: normalizeClass([
                                                  "project-feature-more",
                                                  { selected: !!R.value },
                                                ]),
                                                "aria-expanded": S.value,
                                                "aria-controls": "project-feature-menu",
                                              },
                                              [
                                                le[18] || (le[18] = createTextVNode("更多功能", -1)),
                                                R.value
                                                  ? (openBlock(),
                                                    createElementBlock(
                                                      "span",
                                                      shared_rm,
                                                      " · " + toDisplayString(R.value.name),
                                                      1,
                                                    ))
                                                  : createCommentVNode("", !0),
                                                createVNode(be, { name: "chevron", size: 14 }),
                                              ],
                                              10,
                                              shared_um,
                                            ),
                                          ]),
                                        ]),
                                        default: withCtx(() => [
                                          createElementVNode(
                                            "nav",
                                            {
                                              id: "project-feature-menu",
                                              class: "project-feature-menu",
                                              "aria-label": "项目其他功能",
                                              onKeydown:
                                                le[11] ||
                                                (le[11] = withKeys(
                                                  withModifiers((U) => (S.value = !1), ["stop"]),
                                                  ["esc"],
                                                )),
                                            },
                                            [
                                              (openBlock(!0),
                                              createElementBlock(
                                                Fragment,
                                                null,
                                                renderList(
                                                  C.value,
                                                  (U) => (
                                                    openBlock(),
                                                    createElementBlock("section", { key: U.name }, [
                                                      createElementVNode("h2", null, toDisplayString(U.name), 1),
                                                      (openBlock(!0),
                                                      createElementBlock(
                                                        Fragment,
                                                        null,
                                                        renderList(
                                                          U.tabs,
                                                          (J) => (
                                                            openBlock(),
                                                            createBlock(
                                                              ee,
                                                              {
                                                                key: J.id,
                                                                to: {
                                                                  path: unref(h).path,
                                                                  query: {
                                                                    ...unref(h).query,
                                                                    tab: J.id,
                                                                    focus: void 0,
                                                                  },
                                                                },
                                                                class: normalizeClass({ selected: m.value === J.id }),
                                                                "aria-current": m.value === J.id ? "page" : void 0,
                                                                onClick: le[10] || (le[10] = (Ce) => (S.value = !1)),
                                                              },
                                                              {
                                                                default: withCtx(() => [
                                                                  createVNode(
                                                                    be,
                                                                    { name: r[J.id] || "folder", size: 16 },
                                                                    null,
                                                                    8,
                                                                    ["name"],
                                                                  ),
                                                                  createElementVNode(
                                                                    "span",
                                                                    null,
                                                                    toDisplayString(J.name),
                                                                    1,
                                                                  ),
                                                                  m.value === J.id
                                                                    ? (openBlock(),
                                                                      createBlock(be, {
                                                                        key: 0,
                                                                        name: "check",
                                                                        size: 14,
                                                                      }))
                                                                    : createCommentVNode("", !0),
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
                                                    ])
                                                  ),
                                                ),
                                                128,
                                              )),
                                            ],
                                            32,
                                          ),
                                        ]),
                                        _: 1,
                                      },
                                      8,
                                      ["visible"],
                                    ))
                                  : createCommentVNode("", !0),
                              ]),
                              createElementVNode("div", shared_dm, [
                                m.value === "materials" && unref(h).query.fromActivity && x.value
                                  ? (openBlock(),
                                    createBlock(
                                      ee,
                                      {
                                        key: 0,
                                        class: "activity-material-back identity-link",
                                        to: {
                                          query: {
                                            ...unref(h).query,
                                            tab: "activities",
                                            fromActivity: void 0,
                                            focus: void 0,
                                          },
                                        },
                                      },
                                      {
                                        default: withCtx(() => [
                                          createVNode(be, { name: "chevron-left", size: 16 }),
                                          le[19] || (le[19] = createTextVNode("返回本场活动", -1)),
                                        ]),
                                        _: 1,
                                      },
                                      8,
                                      ["to"],
                                    ))
                                  : createCommentVNode("", !0),
                                createVNode(
                                  Transition,
                                  { name: "project-tab", mode: "out-in", onAfterEnter: M },
                                  {
                                    default: withCtx(() => [
                                      (openBlock(),
                                      createElementBlock(
                                        "div",
                                        {
                                          key: `${m.value}-${unref(h).query.focus || ""}`,
                                          class: normalizeClass([
                                            "project-tab-surface",
                                            { "project-detail-module": m.value !== "overview" },
                                          ]),
                                        },
                                        [
                                          z.value
                                            ? m.value === "overview"
                                              ? (openBlock(),
                                                createBlock(
                                                  ProjectOverviewPanel,
                                                  {
                                                    key: a.value.id,
                                                    project: a.value,
                                                    onEdit: le[13] || (le[13] = (U) => (I.value = !0)),
                                                  },
                                                  null,
                                                  8,
                                                  ["project"],
                                                ))
                                              : m.value === "resources"
                                                ? (openBlock(),
                                                  createBlock(
                                                    ProjectResourcesPanel,
                                                    { key: a.value.id, project: a.value },
                                                    null,
                                                    8,
                                                    ["project"],
                                                  ))
                                                : m.value === "communications"
                                                  ? (openBlock(),
                                                    createBlock(
                                                      ProjectCommunicationsPanel,
                                                      { key: a.value.id, project: a.value },
                                                      null,
                                                      8,
                                                      ["project"],
                                                    ))
                                                  : m.value === "members"
                                                    ? (openBlock(),
                                                      createBlock(
                                                        ProjectMembersPanel,
                                                        { key: 4, project: a.value, onChanged: B },
                                                        null,
                                                        8,
                                                        ["project"],
                                                      ))
                                                    : m.value === "audit"
                                                      ? (openBlock(),
                                                        createBlock(
                                                          ProjectAuditPanel,
                                                          { key: a.value.id, "project-id": a.value.id },
                                                          null,
                                                          8,
                                                          ["project-id"],
                                                        ))
                                                      : m.value === "materials"
                                                        ? (openBlock(),
                                                          createBlock(
                                                            ProjectMaterialsPanel,
                                                            { key: a.value.id, project: a.value },
                                                            null,
                                                            8,
                                                            ["project"],
                                                          ))
                                                        : m.value === "activities"
                                                          ? (openBlock(),
                                                            createBlock(
                                                              ProjectActivitiesPanel,
                                                              { key: a.value.id, project: a.value },
                                                              null,
                                                              8,
                                                              ["project"],
                                                            ))
                                                          : m.value === "enterpriseService"
                                                            ? (openBlock(),
                                                              createBlock(
                                                                ProjectEnterprisePanel,
                                                                { key: a.value.id, project: a.value },
                                                                null,
                                                                8,
                                                                ["project"],
                                                              ))
                                                            : m.value === "stages" && a.value.executionInitialized
                                                              ? (openBlock(),
                                                                createBlock(
                                                                  ProjectWorkPanel,
                                                                  { key: 9, project: a.value, kind: "STAGE" },
                                                                  null,
                                                                  8,
                                                                  ["project"],
                                                                ))
                                                              : m.value === "tasks" && a.value.executionInitialized
                                                                ? (openBlock(),
                                                                  createBlock(
                                                                    ProjectWorkPanel,
                                                                    { key: 10, project: a.value, kind: "TASK" },
                                                                    null,
                                                                    8,
                                                                    ["project"],
                                                                  ))
                                                                : m.value === "executions" &&
                                                                    a.value.executionInitialized
                                                                  ? (openBlock(),
                                                                    createBlock(
                                                                      ProjectWorkPanel,
                                                                      { key: 11, project: a.value, kind: "EXECUTION" },
                                                                      null,
                                                                      8,
                                                                      ["project"],
                                                                    ))
                                                                  : m.value === "issues"
                                                                    ? (openBlock(),
                                                                      createBlock(
                                                                        ProjectWorkPanel,
                                                                        { key: 12, project: a.value, kind: "ISSUE" },
                                                                        null,
                                                                        8,
                                                                        ["project"],
                                                                      ))
                                                                    : m.value === "indicators" &&
                                                                        a.value.executionInitialized
                                                                      ? (openBlock(),
                                                                        createBlock(
                                                                          ProjectIndicatorsPanel,
                                                                          { key: a.value.id, project: a.value },
                                                                          null,
                                                                          8,
                                                                          ["project"],
                                                                        ))
                                                                      : [
                                                                            "stages",
                                                                            "tasks",
                                                                            "indicators",
                                                                            "executions",
                                                                            "materials",
                                                                          ].includes(m.value)
                                                                        ? (openBlock(),
                                                                          createElementBlock(
                                                                            Fragment,
                                                                            { key: 14 },
                                                                            [
                                                                              createElementVNode(
                                                                                "h2",
                                                                                null,
                                                                                toDisplayString(
                                                                                  $.value.find((U) => U.id === m.value)
                                                                                    ?.name,
                                                                                ),
                                                                                1,
                                                                              ),
                                                                              createVNode(
                                                                                PresetSummary,
                                                                                {
                                                                                  definition:
                                                                                    a.value.snapshot.definition,
                                                                                  section: m.value,
                                                                                  "show-milestones": !1,
                                                                                },
                                                                                null,
                                                                                8,
                                                                                ["definition", "section"],
                                                                              ),
                                                                            ],
                                                                            64,
                                                                          ))
                                                                        : (openBlock(),
                                                                          createBlock(
                                                                            ce,
                                                                            {
                                                                              key: 15,
                                                                              kind: "empty",
                                                                              title: `暂无${$.value.find((U) => U.id === m.value)?.name}记录`,
                                                                            },
                                                                            null,
                                                                            8,
                                                                            ["title"],
                                                                          ))
                                            : (openBlock(),
                                              createBlock(ce, {
                                                key: 0,
                                                kind: "forbidden",
                                                title: "此项目未启用该模块",
                                              })),
                                        ],
                                        2,
                                      )),
                                    ]),
                                    _: 1,
                                  },
                                ),
                              ]),
                            ],
                            4,
                          ),
                          O.value
                            ? (openBlock(),
                              createBlock(
                                ProjectModulesDialog,
                                {
                                  key: 1,
                                  project: a.value,
                                  onClose: le[14] || (le[14] = (U) => (O.value = !1)),
                                  onSaved:
                                    le[15] ||
                                    (le[15] = (U) => {
                                      ((O.value = !1), B());
                                    }),
                                },
                                null,
                                8,
                                ["project"],
                              ))
                            : createCommentVNode("", !0),
                          I.value
                            ? (openBlock(),
                              createBlock(
                                ProjectEditDialog,
                                {
                                  key: 2,
                                  project: a.value,
                                  onClose: le[16] || (le[16] = (U) => (I.value = !1)),
                                  onSaved: B,
                                },
                                null,
                                8,
                                ["project"],
                              ))
                            : createCommentVNode("", !0),
                        ],
                        64,
                      ))
                    : createCommentVNode("", !0),
            ],
            2,
          )
        );
      }
    );
  },
});
const ProjectDetailView = Oe(ProjectDetailViewDefinition, [["__scopeId", "data-v-1a8f7c64"]]);

export default ProjectDetailView;
</script>
