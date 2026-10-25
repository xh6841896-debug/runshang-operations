<script>
/** 项目详情按概览、任务、活动、材料组织；旧链接仍直达对应内容，服务端继续复核权限。 */
import "../styles/online/ProjectDetailView.css";
import "../styles/project-workflow.css";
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
import { useWorkspaceTrail, workspaceReturn, workspaceSection } from "../composables/useWorkspaceNavigation";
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
        { id: "overview", name: "项目概览" },
        { id: "stages", name: "阶段" },
        { id: "tasks", name: "任务进度" },
        { id: "indicators", name: "指标" },
        { id: "executions", name: "执行记录" },
        { id: "issues", name: "问题" },
        { id: "materials", name: "项目材料" },
        { id: "resources", name: "资源快照" },
        { id: "communications", name: "沟通记录" },
        { id: "members", name: "成员" },
        { id: "audit", name: "操作记录" },
      ],
      d = ["activities", "lecturers", "roster", "attendance", "evaluation"],
      $ = computed(() => [
        ...j,
        ...(a.value?.enabledModules || []).filter((ae) => !d.includes(ae)).map((ae) => ({ id: ae, name: wt[ae] })),
        ...(a.value?.enabledModules.some((ae) => d.includes(ae)) ? [{ id: "activities", name: "活动安排" }] : []),
      ]),
      x = computed({
        get: () => (typeof h.query.activity == "string" ? h.query.activity : ""),
        set: (ae) => {
          ae !== h.query.activity && g.replace({ query: { ...h.query, activity: ae || void 0 } });
        },
      });
    provide(shared_kt, x);
    const activityContext = ref();
    useWorkspaceTrail(() => {
      const section = workspaceSection(h), root = { label: section === "resources" ? "共享资源" : "项目管理", to: section === "resources" ? workspaceReturn(h) : "/projects" };
      if (!a.value) return [root, { label: "项目详情" }];
      const projectCrumb = { label: a.value.name, to: { path: h.path, query: { ...h.query, tab: "overview", activity: undefined } } };
      const current = String(h.query.tab || "overview"), label = $.value.find(tab => tab.id === current)?.name || "项目概览";
      return current === "activities" && activityContext.value ? [root, projectCrumb, { label: "活动安排", to: { path: h.path, query: { ...h.query, tab: "activities", activity: undefined, activityTab: undefined } } }, { label: activityContext.value.name }] : [root, projectCrumb, { label }];
    });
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
    // 四个主分区固定可识别，低频协作入口直接展示；子内容保留原 tab，旧书签无需迁移。
    const k = ["overview", "tasks", "activities", "materials"],
      c = computed(() => k.flatMap((id) => $.value.filter((tab) => tab.id === id))),
      overviewTabs = ["overview", "stages", "indicators"],
      workTabs = ["tasks", "executions", "issues", "enterpriseService"],
      primaryTab = computed(() => overviewTabs.includes(m.value) ? "overview" : workTabs.includes(m.value) ? "tasks" : m.value),
      sectionTabs = computed(() => {
        const ids = primaryTab.value === "overview" ? overviewTabs : primaryTab.value === "tasks" ? workTabs : [];
        return ids.flatMap((id) => $.value.filter((tab) => tab.id === id));
      }),
      collaborationTabs = computed(() => ["members", "communications", "resources", "audit"].flatMap((id) => $.value.filter((tab) => tab.id === id)));
    function sectionLink(tab) {
      return { path: h.path, query: { ...h.query, tab, focus: undefined } };
    }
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
      (await g.replace({ query: { ...h.query, tab: "overview", returnToClosure: undefined } }), A.value?.review());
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
                                      ((V.value = !1), (E.value = "项目已移入回收站。"), unref(g).push(workspaceSection(h) === "resources" ? workspaceReturn(h) : "/projects"));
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
                                { to: workspaceSection(h) === "resources" ? workspaceReturn(h) : "/projects", class: "project-back" },
                                {
                                  default: withCtx(() => [
                                    createTextVNode(workspaceSection(h) === "resources" ? "← 返回共享资源" : "← 返回项目列表"),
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
                            createElementVNode("nav", { class: "project-collaboration-links", "aria-label": "项目协作" }, [
                              (openBlock(true), createElementBlock(Fragment, null, renderList(collaborationTabs.value, (tab) => createVNode(ee, {
                                key: tab.id, to: sectionLink(tab.id),
                                class: { selected: m.value === tab.id },
                                "aria-current": m.value === tab.id ? "page" : undefined,
                              }, { default: () => [createVNode(be, { name: r[tab.id] || "folder", size: 15 }), tab.name] })), 128)),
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
                              // 可变链接列表必须建立独立 keyed 块，避免分区数量变化破坏恢复源码的编译索引。
                              createElementVNode("nav", shared_om, [(openBlock(true), createElementBlock(Fragment, null, renderList(c.value, (tab) => createVNode(ee, {
                                key: tab.id,
                                to: sectionLink(tab.id),
                                class: { selected: primaryTab.value === tab.id },
                                "aria-current": primaryTab.value === tab.id ? "page" : undefined,
                              }, { default: () => tab.name })), 128))]),
                              sectionTabs.value.length ? (openBlock(), createElementBlock("nav", {
                                key: primaryTab.value, class: "project-section-links", "aria-label": primaryTab.value === "overview" ? "概览内容" : "任务内容",
                              }, [(openBlock(true), createElementBlock(Fragment, null, renderList(sectionTabs.value, (tab) => createVNode(ee, {
                                key: tab.id, to: sectionLink(tab.id),
                                class: { selected: m.value === tab.id },
                                "aria-current": m.value === tab.id ? "page" : undefined,
                              }, { default: () => tab.id === "overview" ? "基本情况" : tab.id === "tasks" ? "任务清单" : tab.name })), 128))])) : createCommentVNode("", true),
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
                                                              { key: a.value.id, project: a.value, onContext: value => activityContext.value = value },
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
