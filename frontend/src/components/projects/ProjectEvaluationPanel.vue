<script>
/** ProjectEvaluationPanel 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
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
  vModelCheckbox,
  useFormFeedback,
  resolveComponent,
  resolveDirective,
  createVNode,
  usePreferredPageSize,
  downloadArchive,
  apiRequest,
} from "../../modules/runtime.js";
import { u as Te } from "../../modules/operation-message.js";
import { _ as ce } from "../../modules/page-state.js";
import { _ as be } from "../../modules/app-icon.js";
import { A as Ge } from "../../modules/action-menu.js";
import { P as Ve } from "../../modules/pagination-control.js";
import { e as St } from "../../modules/activity-api.js";
import { u as Be } from "../../modules/form-exit.js";
import { S as ut, _ as Tt } from "../../modules/resource-files-dialog.js";
import { r as At, a as Ot } from "../../modules/pagination.js";
import EvaluationQuestionsEditor from "./EvaluationQuestionsEditor.vue";
import EvaluationFeedbackDialog from "./EvaluationFeedbackDialog.vue";
import {
  shared_Rt,
  shared_Tv,
  shared_Av,
  shared_hv,
  shared_Nv,
  shared__v,
  shared_Dv,
  shared_Vv,
  shared_Uv,
  shared_Ov,
  shared_Pv,
  shared_Rv,
  shared_Mv,
  shared_Lv,
  shared_qv,
  shared_zv,
  shared_Bv,
  shared_Fv,
  shared_Gv,
  shared_Jv,
  shared_Kv,
  shared_Wv,
  shared_Xv,
  shared_Hv,
  shared_Yv,
  shared_Zv,
  shared_Qv,
  shared_ec,
  shared_tc,
  shared_lc,
  shared_ac,
  shared_nc,
  shared_sc,
  shared_oc,
  shared_ic,
  shared_uc,
  shared_rc,
  shared_dc,
  shared_vc,
  shared_cc,
  shared_pc,
  shared_mc,
} from "../../modules/project-detail-view.js";
const ProjectEvaluationPanel = defineComponent({
  __name: "ProjectEvaluationPanel",
  props: { project: {}, embedded: { type: Boolean } },
  setup(i) {
    const h = Te(),
      g = useFormFeedback(),
      f = i,
      p = ref(null),
      a = ref([]),
      n = ref(""),
      v = ref(0),
      y = usePreferredPageSize(),
      I = ref(0),
      E = ref(""),
      j = ref(),
      d = ref(),
      $ = ref([]),
      x = ref(""),
      m = ref([]),
      k = ref([]),
      c = ref(!1),
      w = ref(""),
      C = ref(!1),
      S = ref(),
      R = ref(),
      r = ref(ue()),
      z = ref({}),
      V = ref(""),
      O = ref(""),
      A = ref(!1),
      _ = ref(""),
      K = ref(),
      Z = ref(),
      ie = ref(0),
      M = usePreferredPageSize(),
      { requestClose: oe, reset: Q } = Be(
        () => r.value,
        () => {
          C.value = !1;
        },
      ),
      { requestClose: B, reset: ae } = Be(
        () => ({ rosterId: p.value, answers: z.value, respondentName: V.value, phone: O.value, duplicate: A.value }),
        () => {
          R.value = void 0;
        },
      ),
      le = computed(() => f.project.canManage && f.project.status === "ACTIVE"),
      ee = computed(() => `/projects/${f.project.id}/activities/${x.value}/surveys`);
    function ue() {
      return {
        name: "",
        targetKind: "ACTIVITY",
        agendaId: null,
        questions: JSON.parse(JSON.stringify(f.project.snapshot.definition.evaluationQuestions || [])),
        enabled: !0,
        revision: 0,
        reason: "",
      };
    }
    let U = 0;
    async function J() {
      const de = ++U,
        F = x.value;
      if (((k.value = []), (m.value = []), (w.value = ""), !F)) {
        c.value = !1;
        return;
      }
      c.value = !0;
      try {
        const [Ie, ze] = await Promise.all([
          apiRequest(ee.value),
          apiRequest(`/projects/${f.project.id}/activities/${F}`),
        ]);
        de === U && ((k.value = Ie.items), (m.value = ze.agenda));
      } catch (Ie) {
        de === U && (w.value = g.message(Ie, "评价读取失败。"));
      } finally {
        de === U && (c.value = !1);
      }
    }
    const Ce = shared_Rt(x, at);
    async function Ae() {
      c.value = !0;
      try {
        (($.value = await St.list(f.project.id)), Ce($.value), await J());
      } catch (de) {
        w.value = g.message(de, "活动读取失败。");
      } finally {
        c.value = !1;
      }
    }
    function W(de, F = !1) {
      ((S.value = F ? void 0 : de?.id),
        (r.value = de
          ? {
              name: de.name + (F ? "（副本）" : ""),
              targetKind: de.target_kind,
              agendaId: de.agenda_id,
              questions: JSON.parse(JSON.stringify(de.questions)),
              enabled: de.enabled,
              revision: F ? 0 : de.revision,
              reason: "",
            }
          : ue()),
        Q(),
        (C.value = !0));
    }
    async function ne() {
      if (!c.value) {
        ((c.value = !0), (w.value = ""));
        try {
          (await apiRequest(ee.value + (S.value ? `/${S.value}` : ""), {
            method: S.value ? "PUT" : "POST",
            body: JSON.stringify(r.value),
          }),
            (C.value = !1),
            (h.value = "问卷已保存。"),
            await J());
        } catch (de) {
          w.value = g.message(de, "问卷保存失败。");
        } finally {
          c.value = !1;
        }
      }
    }
    function Ne(de) {
      if (!c.value) {
        ((w.value = ""),
          (p.value = null),
          (E.value = ""),
          (a.value = []),
          (n.value = ""),
          (v.value = 0),
          (I.value = 0),
          (R.value = de),
          (z.value = {}));
        for (const F of de.questions) F.type === "MULTI" && (z.value[F.code] = []);
        ((V.value = ""), (O.value = ""), (_.value = ""), (A.value = !1), ae());
      }
    }
    async function lt(de = !1) {
      if (!(!R.value || c.value || !f.project.enabledModules.includes("roster"))) {
        (de && (v.value = 0), (c.value = !0), (w.value = ""));
        try {
          const F = await At(
            `/projects/${f.project.id}/activities/${x.value}/roster?${new URLSearchParams({ search: n.value })}`,
            v.value,
            y.value,
          );
          ((a.value = F.items), (I.value = F.total));
        } catch (F) {
          w.value = g.message(F, "名单读取失败，请重试。");
        } finally {
          c.value = !1;
        }
      }
    }
    function Fe() {
      const de = a.value.find((F) => F.id === p.value);
      E.value = de ? `${de.name} · ${de.enterprise_name || "未填企业"}${de.position ? " · " + de.position : ""}` : "";
    }
    async function qe() {
      if (!(!R.value || c.value)) {
        ((c.value = !0), (w.value = ""));
        try {
          (await apiRequest(`${ee.value}/${R.value.id}/responses`, {
            method: "POST",
            body: JSON.stringify({
              respondentName: p.value ? "" : V.value,
              phone: p.value ? "" : O.value,
              rosterId: p.value,
              answers: z.value,
              duplicateAcknowledged: A.value,
              reason: _.value,
            }),
          }),
            (R.value = void 0),
            (h.value = "答卷已保存。"),
            await J());
        } catch (de) {
          w.value = g.message(de, "答卷保存失败。");
        } finally {
          c.value = !1;
        }
      }
    }
    async function dt(de, F = 0) {
      ((c.value = !0), (w.value = ""));
      try {
        let Ie;
        const ze = await Ot(
          async (G) => {
            const ye = await apiRequest(`${ee.value}/${de.id}/responses?page=${G}`);
            return ((Ie = ye), ye);
          },
          F,
          M.value,
        );
        ((K.value = { ...Ie, ...ze }), (Z.value = de), (ie.value = F));
      } catch (Ie) {
        w.value = g.message(Ie, "结果读取失败。");
      } finally {
        c.value = !1;
      }
    }
    async function bt(de) {
      ((c.value = !0), (w.value = ""));
      try {
        await downloadArchive(
          `/projects/${f.project.id}/export?${new URLSearchParams({ kind: "EVALUATION", activityId: x.value, subjectId: de.id })}`,
          "评价明细.xlsx",
        );
      } catch (F) {
        w.value = g.message(F, "评价导出失败。");
      } finally {
        c.value = !1;
      }
    }
    function vt(de, F) {
      ((v.value = de), (y.value = F), lt());
    }
    function Ye(de, F) {
      ((M.value = F), Z.value && dt(Z.value, de));
    }
    function at() {
      ((R.value = void 0),
        (p.value = null),
        (K.value = void 0),
        (C.value = !1),
        (j.value = void 0),
        (d.value = void 0),
        J());
    }
    return (
      onMounted(Ae),
      (de, F) => {
        const Ie = resolveComponent("el-dialog"),
          ze = resolveDirective("field-errors");
        return (
          openBlock(),
          createElementBlock(
            "section",
            { class: "project-module", "aria-busy": c.value },
            [
              createElementVNode("header", shared_Av, [
                i.embedded
                  ? createCommentVNode("", !0)
                  : (openBlock(),
                    createElementBlock("h2", shared_hv, [
                      createVNode(be, { name: "sparkle", size: 20 }),
                      F[20] || (F[20] = createTextVNode("活动与培训评价", -1)),
                    ])),
                createElementVNode("div", shared_Nv, [
                  createVNode(ut, { kind: "EVALUATION" }),
                  le.value && x.value
                    ? (openBlock(),
                      createElementBlock(
                        "button",
                        { key: 0, class: "primary-action", onClick: F[0] || (F[0] = (G) => W()) },
                        "从项目模板创建问卷",
                      ))
                    : createCommentVNode("", !0),
                ]),
              ]),
              i.embedded
                ? createCommentVNode("", !0)
                : (openBlock(),
                  createElementBlock("div", shared__v, [
                    createElementVNode("label", null, [
                      F[22] || (F[22] = createTextVNode("活动", -1)),
                      withDirectives(
                        createElementVNode(
                          "select",
                          {
                            name: "activity",
                            "onUpdate:modelValue": F[1] || (F[1] = (G) => (x.value = G)),
                            disabled: c.value,
                            onChange: at,
                          },
                          [
                            F[21] ||
                              (F[21] = createElementVNode("option", { value: "", disabled: "" }, "请选择活动", -1)),
                            (openBlock(!0),
                            createElementBlock(
                              Fragment,
                              null,
                              renderList(
                                $.value,
                                (G) => (
                                  openBlock(),
                                  createElementBlock(
                                    "option",
                                    { key: G.id, value: G.id },
                                    toDisplayString(G.name),
                                    9,
                                    shared_Vv,
                                  )
                                ),
                              ),
                              128,
                            )),
                          ],
                          40,
                          shared_Dv,
                        ),
                        [[vModelSelect, x.value]],
                      ),
                    ]),
                  ])),
              w.value
                ? (openBlock(), createElementBlock("p", shared_Uv, toDisplayString(w.value), 1))
                : createCommentVNode("", !0),
              c.value
                ? (openBlock(), createBlock(ce, { key: 2, kind: "loading", title: "正在读取评价问卷" }))
                : !x.value && !w.value
                  ? (openBlock(),
                    createBlock(ce, {
                      key: 3,
                      kind: "empty",
                      title: "暂无活动场次",
                      description: "请先在活动模块创建场次。",
                    }))
                  : !k.value.length && !w.value
                    ? (openBlock(), createBlock(ce, { key: 4, kind: "empty", title: "暂无问卷" }))
                    : createCommentVNode("", !0),
              (openBlock(!0),
              createElementBlock(
                Fragment,
                null,
                renderList(
                  k.value,
                  (G) => (
                    openBlock(),
                    createElementBlock("article", { key: G.id, class: "project-preset-row" }, [
                      createElementVNode("h3", null, [
                        createTextVNode(toDisplayString(G.name), 1),
                        createElementVNode(
                          "span",
                          { class: "module-status", "data-state": G.enabled ? "ACTIVE" : "DISABLED" },
                          toDisplayString(G.enabled ? "接受录入" : "已停用"),
                          9,
                          shared_Ov,
                        ),
                      ]),
                      createElementVNode("p", null, toDisplayString(G.questions.length) + " 道题", 1),
                      createVNode(
                        Ge,
                        { label: G.name + "的问卷操作" },
                        {
                          primary: withCtx(() => [
                            createElementVNode(
                              "button",
                              { class: "identity-link", onClick: (ye) => dt(G) },
                              "查看统计与明细",
                              8,
                              shared_Pv,
                            ),
                            le.value && G.enabled
                              ? (openBlock(),
                                createElementBlock(
                                  "button",
                                  { key: 0, class: "identity-link", onClick: (ye) => Ne(G) },
                                  "录入一份评价",
                                  8,
                                  shared_Rv,
                                ))
                              : createCommentVNode("", !0),
                          ]),
                          default: withCtx(() => [
                            createElementVNode(
                              "button",
                              { class: "identity-link", disabled: c.value, onClick: (ye) => bt(G) },
                              "导出明细",
                              8,
                              shared_Mv,
                            ),
                            le.value
                              ? (openBlock(),
                                createElementBlock(
                                  Fragment,
                                  { key: 0 },
                                  [
                                    createElementVNode(
                                      "button",
                                      { class: "identity-link", onClick: (ye) => (d.value = G) },
                                      "登记线下反馈",
                                      8,
                                      shared_Lv,
                                    ),
                                    G.enabled
                                      ? (openBlock(),
                                        createElementBlock(
                                          "button",
                                          { key: 0, class: "identity-link", onClick: (ye) => (j.value = G) },
                                          "Excel 导入",
                                          8,
                                          shared_qv,
                                        ))
                                      : createCommentVNode("", !0),
                                    createElementVNode(
                                      "button",
                                      { class: "identity-link", onClick: (ye) => W(G) },
                                      "调整问卷",
                                      8,
                                      shared_zv,
                                    ),
                                    createElementVNode(
                                      "button",
                                      { class: "identity-link", onClick: (ye) => W(G, !0) },
                                      "复制问卷",
                                      8,
                                      shared_Bv,
                                    ),
                                  ],
                                  64,
                                ))
                              : createCommentVNode("", !0),
                          ]),
                          _: 2,
                        },
                        1032,
                        ["label"],
                      ),
                    ])
                  ),
                ),
                128,
              )),
              d.value
                ? (openBlock(),
                  createBlock(
                    EvaluationFeedbackDialog,
                    {
                      key: 5,
                      "project-id": i.project.id,
                      "activity-id": x.value,
                      "survey-id": d.value.id,
                      onClose: F[2] || (F[2] = (G) => (d.value = void 0)),
                      onSaved:
                        F[3] ||
                        (F[3] = (G) => {
                          ((d.value = void 0), (h.value = "反馈已保存。"), J());
                        }),
                    },
                    null,
                    8,
                    ["project-id", "activity-id", "survey-id"],
                  ))
                : createCommentVNode("", !0),
              j.value
                ? (openBlock(),
                  createBlock(
                    Tt,
                    {
                      key: 6,
                      "project-id": i.project.id,
                      "activity-id": x.value,
                      kind: "EVALUATION",
                      "subject-id": j.value.id,
                      onClose: F[4] || (F[4] = (G) => (j.value = void 0)),
                      onSaved: J,
                    },
                    null,
                    8,
                    ["project-id", "activity-id", "subject-id"],
                  ))
                : createCommentVNode("", !0),
              C.value
                ? (openBlock(),
                  createBlock(
                    Ie,
                    {
                      key: 7,
                      "before-close": unref(oe),
                      "model-value": !0,
                      title: "维护评价问卷",
                      width: "min(760px, calc(100vw - 32px))",
                      "close-on-click-modal": !1,
                      "close-on-press-escape": !c.value,
                      "show-close": !c.value,
                      onClose: F[11] || (F[11] = (G) => (C.value = !1)),
                    },
                    {
                      default: withCtx(() => [
                        withDirectives(
                          (openBlock(),
                          createElementBlock(
                            "form",
                            { class: "identity-form", onSubmit: withModifiers(ne, ["prevent"]) },
                            [
                              w.value
                                ? (openBlock(), createElementBlock("p", shared_Fv, toDisplayString(w.value), 1))
                                : createCommentVNode("", !0),
                              createElementVNode("label", null, [
                                F[23] || (F[23] = createTextVNode("问卷名称", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      name: "name",
                                      "onUpdate:modelValue": F[5] || (F[5] = (G) => (r.value.name = G)),
                                      required: "",
                                      maxlength: "160",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelText, r.value.name]],
                                ),
                              ]),
                              createElementVNode("label", null, [
                                F[26] || (F[26] = createTextVNode("评价对象", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "select",
                                    {
                                      name: "targetKind",
                                      "onUpdate:modelValue": F[6] || (F[6] = (G) => (r.value.targetKind = G)),
                                      onChange: F[7] || (F[7] = (G) => (r.value.agendaId = null)),
                                    },
                                    [
                                      F[24] ||
                                        (F[24] = createElementVNode("option", { value: "ACTIVITY" }, "活动整体", -1)),
                                      F[25] || (F[25] = createElementVNode("option", { value: "COURSE" }, "课程", -1)),
                                      i.project.enabledModules.includes("lecturers")
                                        ? (openBlock(), createElementBlock("option", shared_Gv, "讲师"))
                                        : createCommentVNode("", !0),
                                    ],
                                    544,
                                  ),
                                  [[vModelSelect, r.value.targetKind]],
                                ),
                              ]),
                              r.value.targetKind !== "ACTIVITY"
                                ? (openBlock(),
                                  createElementBlock("label", shared_Jv, [
                                    F[28] || (F[28] = createTextVNode("课程 / 授课安排", -1)),
                                    withDirectives(
                                      createElementVNode(
                                        "select",
                                        {
                                          name: "agendaId",
                                          "onUpdate:modelValue": F[8] || (F[8] = (G) => (r.value.agendaId = G)),
                                          required: "",
                                        },
                                        [
                                          F[27] ||
                                            (F[27] = createElementVNode(
                                              "option",
                                              { value: null, disabled: "" },
                                              "请选择课程",
                                              -1,
                                            )),
                                          (openBlock(!0),
                                          createElementBlock(
                                            Fragment,
                                            null,
                                            renderList(
                                              m.value.filter((G) => G.kind === "COURSE" && !G.cancelled),
                                              (G) => (
                                                openBlock(),
                                                createElementBlock(
                                                  "option",
                                                  { key: G.id, value: G.id },
                                                  toDisplayString(G.name),
                                                  9,
                                                  shared_Kv,
                                                )
                                              ),
                                            ),
                                            128,
                                          )),
                                        ],
                                        512,
                                      ),
                                      [[vModelSelect, r.value.agendaId]],
                                    ),
                                  ]))
                                : createCommentVNode("", !0),
                              createVNode(
                                EvaluationQuestionsEditor,
                                {
                                  modelValue: r.value.questions,
                                  "onUpdate:modelValue": F[9] || (F[9] = (G) => (r.value.questions = G)),
                                },
                                null,
                                8,
                                ["modelValue"],
                              ),
                              createElementVNode("label", shared_Wv, [
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      name: "enabled",
                                      "onUpdate:modelValue": F[10] || (F[10] = (G) => (r.value.enabled = G)),
                                      type: "checkbox",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelCheckbox, r.value.enabled]],
                                ),
                                F[29] || (F[29] = createTextVNode("启用问卷录入", -1)),
                              ]),
                              createElementVNode(
                                "button",
                                { class: "primary-action", disabled: c.value || !r.value.questions.length },
                                "保存问卷",
                                8,
                                shared_Xv,
                              ),
                            ],
                            32,
                          )),
                          [[ze, unref(g)]],
                        ),
                      ]),
                      _: 1,
                    },
                    8,
                    ["before-close", "close-on-press-escape", "show-close"],
                  ))
                : createCommentVNode("", !0),
              R.value
                ? (openBlock(),
                  createBlock(
                    Ie,
                    {
                      key: 8,
                      "before-close": unref(B),
                      "model-value": !0,
                      title: `${R.value.name} · 录入评价`,
                      width: "min(720px, calc(100vw - 32px))",
                      "close-on-click-modal": !1,
                      "close-on-press-escape": !c.value,
                      "show-close": !c.value,
                      onClose: F[18] || (F[18] = (G) => (R.value = void 0)),
                    },
                    {
                      default: withCtx(() => [
                        withDirectives(
                          (openBlock(),
                          createElementBlock(
                            "form",
                            { class: "identity-form", onSubmit: withModifiers(qe, ["prevent"]) },
                            [
                              w.value
                                ? (openBlock(), createElementBlock("p", shared_Hv, toDisplayString(w.value), 1))
                                : createCommentVNode("", !0),
                              i.project.enabledModules.includes("roster")
                                ? (openBlock(),
                                  createElementBlock("fieldset", shared_Yv, [
                                    F[33] || (F[33] = createElementVNode("legend", null, "对应名单人员（可空）", -1)),
                                    createElementVNode("div", shared_Zv, [
                                      createElementVNode("label", null, [
                                        F[30] || (F[30] = createTextVNode("搜索名单姓名或手机号", -1)),
                                        withDirectives(
                                          createElementVNode(
                                            "input",
                                            {
                                              name: "rosterSearch",
                                              "onUpdate:modelValue": F[12] || (F[12] = (G) => (n.value = G)),
                                              maxlength: "100",
                                            },
                                            null,
                                            512,
                                          ),
                                          [[vModelText, n.value]],
                                        ),
                                      ]),
                                      createElementVNode(
                                        "button",
                                        {
                                          type: "button",
                                          class: "secondary-action",
                                          disabled: c.value,
                                          onClick: F[13] || (F[13] = (G) => lt(!0)),
                                        },
                                        "搜索名单",
                                        8,
                                        shared_Qv,
                                      ),
                                    ]),
                                    createElementVNode("label", null, [
                                      F[32] || (F[32] = createTextVNode("名单人员", -1)),
                                      withDirectives(
                                        createElementVNode(
                                          "select",
                                          {
                                            name: "rosterId",
                                            "onUpdate:modelValue": F[14] || (F[14] = (G) => (p.value = G)),
                                            disabled: c.value,
                                            onChange: Fe,
                                          },
                                          [
                                            F[31] ||
                                              (F[31] = createElementVNode(
                                                "option",
                                                { value: null },
                                                "不关联名单人员",
                                                -1,
                                              )),
                                            p.value && !a.value.some((G) => G.id === p.value)
                                              ? (openBlock(),
                                                createElementBlock(
                                                  "option",
                                                  { key: 0, value: p.value },
                                                  toDisplayString(E.value),
                                                  9,
                                                  shared_tc,
                                                ))
                                              : createCommentVNode("", !0),
                                            (openBlock(!0),
                                            createElementBlock(
                                              Fragment,
                                              null,
                                              renderList(
                                                a.value,
                                                (G) => (
                                                  openBlock(),
                                                  createElementBlock(
                                                    "option",
                                                    { key: G.id, value: G.id },
                                                    toDisplayString(G.name) +
                                                      " · " +
                                                      toDisplayString(G.enterprise_name || "未填企业") +
                                                      toDisplayString(G.position ? " · " + G.position : ""),
                                                    9,
                                                    shared_lc,
                                                  )
                                                ),
                                              ),
                                              128,
                                            )),
                                          ],
                                          40,
                                          shared_ec,
                                        ),
                                        [[vModelSelect, p.value]],
                                      ),
                                    ]),
                                    createVNode(
                                      Ve,
                                      {
                                        page: v.value,
                                        "page-size": unref(y),
                                        total: I.value,
                                        busy: c.value,
                                        onChange: vt,
                                      },
                                      null,
                                      8,
                                      ["page", "page-size", "total", "busy"],
                                    ),
                                  ]))
                                : createCommentVNode("", !0),
                              p.value
                                ? createCommentVNode("", !0)
                                : (openBlock(),
                                  createElementBlock("label", shared_ac, [
                                    F[34] || (F[34] = createTextVNode("评价人姓名（可空）", -1)),
                                    withDirectives(
                                      createElementVNode(
                                        "input",
                                        {
                                          name: "respondentName",
                                          "onUpdate:modelValue": F[15] || (F[15] = (G) => (V.value = G)),
                                          maxlength: "100",
                                        },
                                        null,
                                        512,
                                      ),
                                      [[vModelText, V.value]],
                                    ),
                                  ])),
                              p.value
                                ? createCommentVNode("", !0)
                                : (openBlock(),
                                  createElementBlock("label", shared_nc, [
                                    F[35] || (F[35] = createTextVNode("手机号（可空）", -1)),
                                    withDirectives(
                                      createElementVNode(
                                        "input",
                                        {
                                          name: "phone",
                                          "onUpdate:modelValue": F[16] || (F[16] = (G) => (O.value = G)),
                                          maxlength: "40",
                                        },
                                        null,
                                        512,
                                      ),
                                      [[vModelText, O.value]],
                                    ),
                                  ])),
                              (openBlock(!0),
                              createElementBlock(
                                Fragment,
                                null,
                                renderList(
                                  R.value.questions,
                                  (G) => (
                                    openBlock(),
                                    createElementBlock("fieldset", { key: G.code, class: "project-preset-row" }, [
                                      createElementVNode(
                                        "legend",
                                        null,
                                        toDisplayString(G.title) + toDisplayString(G.required ? "（必答）" : ""),
                                        1,
                                      ),
                                      G.type === "SCORE"
                                        ? (openBlock(),
                                          createElementBlock("label", shared_sc, [
                                            F[36] || (F[36] = createTextVNode("评分", -1)),
                                            withDirectives(
                                              createElementVNode(
                                                "input",
                                                {
                                                  name: `answers[${G.code}]`,
                                                  "onUpdate:modelValue": (ye) => (z.value[G.code] = ye),
                                                  type: "number",
                                                  min: "1",
                                                  max: "5",
                                                  step: "1",
                                                  required: G.required,
                                                },
                                                null,
                                                8,
                                                shared_oc,
                                              ),
                                              [[vModelText, z.value[G.code], void 0, { number: !0 }]],
                                            ),
                                          ]))
                                        : G.type === "TEXT"
                                          ? (openBlock(),
                                            createElementBlock("label", shared_ic, [
                                              F[37] || (F[37] = createTextVNode("文字反馈", -1)),
                                              withDirectives(
                                                createElementVNode(
                                                  "textarea",
                                                  {
                                                    name: `answers[${G.code}]`,
                                                    "onUpdate:modelValue": (ye) => (z.value[G.code] = ye),
                                                    maxlength: "2000",
                                                    required: G.required,
                                                  },
                                                  null,
                                                  8,
                                                  shared_uc,
                                                ),
                                                [[vModelText, z.value[G.code]]],
                                              ),
                                            ]))
                                          : G.type === "SINGLE"
                                            ? (openBlock(),
                                              createElementBlock("label", shared_rc, [
                                                F[38] || (F[38] = createTextVNode("选择一项", -1)),
                                                withDirectives(
                                                  createElementVNode(
                                                    "select",
                                                    {
                                                      name: `answers[${G.code}]`,
                                                      "onUpdate:modelValue": (ye) => (z.value[G.code] = ye),
                                                      required: G.required,
                                                    },
                                                    [
                                                      (openBlock(!0),
                                                      createElementBlock(
                                                        Fragment,
                                                        null,
                                                        renderList(
                                                          G.options,
                                                          (ye) => (
                                                            openBlock(),
                                                            createElementBlock(
                                                              "option",
                                                              { key: ye, value: ye },
                                                              toDisplayString(ye),
                                                              9,
                                                              shared_vc,
                                                            )
                                                          ),
                                                        ),
                                                        128,
                                                      )),
                                                    ],
                                                    8,
                                                    shared_dc,
                                                  ),
                                                  [[vModelSelect, z.value[G.code]]],
                                                ),
                                              ]))
                                            : (openBlock(!0),
                                              createElementBlock(
                                                Fragment,
                                                { key: 3 },
                                                renderList(
                                                  G.options,
                                                  (ye) => (
                                                    openBlock(),
                                                    createElementBlock("label", { key: ye, class: "project-check" }, [
                                                      withDirectives(
                                                        createElementVNode(
                                                          "input",
                                                          {
                                                            name: `answers[${G.code}]`,
                                                            "onUpdate:modelValue": (Ze) => (z.value[G.code] = Ze),
                                                            type: "checkbox",
                                                            value: ye,
                                                          },
                                                          null,
                                                          8,
                                                          shared_cc,
                                                        ),
                                                        [[vModelCheckbox, z.value[G.code]]],
                                                      ),
                                                      createTextVNode(toDisplayString(ye), 1),
                                                    ])
                                                  ),
                                                ),
                                                128,
                                              )),
                                    ])
                                  ),
                                ),
                                128,
                              )),
                              createElementVNode("label", shared_pc, [
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      name: "duplicateAcknowledged",
                                      "onUpdate:modelValue": F[17] || (F[17] = (G) => (A.value = G)),
                                      type: "checkbox",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelCheckbox, A.value]],
                                ),
                                F[39] || (F[39] = createTextVNode("已核对疑似重复实名评价，确认保留独立明细", -1)),
                              ]),
                              createElementVNode(
                                "button",
                                { class: "primary-action", disabled: c.value },
                                "保存评价明细",
                                8,
                                shared_mc,
                              ),
                            ],
                            32,
                          )),
                          [[ze, unref(g)]],
                        ),
                      ]),
                      _: 1,
                    },
                    8,
                    ["before-close", "title", "close-on-press-escape", "show-close"],
                  ))
                : createCommentVNode("", !0),
              K.value && Z.value
                ? (openBlock(),
                  createBlock(
                    Ie,
                    {
                      key: 9,
                      "model-value": !0,
                      title: `${Z.value.name} · 结果`,
                      width: "min(800px, calc(100vw - 32px))",
                      onClose: F[19] || (F[19] = (G) => (K.value = void 0)),
                    },
                    {
                      default: withCtx(() => [
                        createElementVNode(
                          "p",
                          null,
                          "有效明细 " + toDisplayString(K.value.total) + " 份，匿名明细同样计入。",
                          1,
                        ),
                        F[40] || (F[40] = createElementVNode("h3", null, "线下反馈历史", -1)),
                        (openBlock(!0),
                        createElementBlock(
                          Fragment,
                          null,
                          renderList(
                            K.value.feedback,
                            (G, ye) => (
                              openBlock(),
                              createElementBlock(
                                "p",
                                { key: ye },
                                toDisplayString(G.feedback_date) +
                                  " · " +
                                  toDisplayString(G.channel) +
                                  " · " +
                                  toDisplayString(G.notes),
                                1,
                              )
                            ),
                          ),
                          128,
                        )),
                        (openBlock(!0),
                        createElementBlock(
                          Fragment,
                          null,
                          renderList(
                            K.value.scores,
                            (G) => (
                              openBlock(),
                              createElementBlock(
                                "p",
                                { key: G.code },
                                toDisplayString(Z.value.questions.find((ye) => ye.code === G.code)?.title) +
                                  "：平均 " +
                                  toDisplayString(Number(G.average).toFixed(2)) +
                                  " 分 / " +
                                  toDisplayString(G.count) +
                                  " 份",
                                1,
                              )
                            ),
                          ),
                          128,
                        )),
                        F[41] || (F[41] = createElementVNode("h3", null, "选择题统计", -1)),
                        F[42] ||
                          (F[42] = createElementVNode("p", null, "多选题按选项累计次数，合计可能超过答卷数量。", -1)),
                        (openBlock(!0),
                        createElementBlock(
                          Fragment,
                          null,
                          renderList(
                            K.value.choices,
                            (G) => (
                              openBlock(),
                              createElementBlock(
                                "p",
                                { key: `${G.code}:${G.option}` },
                                toDisplayString(Z.value.questions.find((ye) => ye.code === G.code)?.title) +
                                  " · " +
                                  toDisplayString(G.option) +
                                  "：" +
                                  toDisplayString(G.count) +
                                  " 次",
                                1,
                              )
                            ),
                          ),
                          128,
                        )),
                        createElementVNode("ul", null, [
                          (openBlock(!0),
                          createElementBlock(
                            Fragment,
                            null,
                            renderList(
                              K.value.items,
                              (G) => (
                                openBlock(),
                                createElementBlock("li", { key: G.id }, [
                                  createElementVNode("strong", null, toDisplayString(G.respondent_name || "匿名"), 1),
                                  (openBlock(!0),
                                  createElementBlock(
                                    Fragment,
                                    null,
                                    renderList(
                                      G.answers,
                                      (ye, Ze) => (
                                        openBlock(),
                                        createElementBlock(
                                          "p",
                                          { key: Ze },
                                          toDisplayString(Z.value.questions.find((nt) => nt.code === Ze)?.title) +
                                            "：" +
                                            toDisplayString(Array.isArray(ye) ? ye.join("、") : ye),
                                          1,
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
                        ]),
                        createVNode(
                          Ve,
                          { page: ie.value, "page-size": unref(M), total: K.value.total, busy: c.value, onChange: Ye },
                          null,
                          8,
                          ["page", "page-size", "total", "busy"],
                        ),
                      ]),
                      _: 1,
                    },
                    8,
                    ["title"],
                  ))
                : createCommentVNode("", !0),
            ],
            8,
            shared_Tv,
          )
        );
      }
    );
  },
});

export default ProjectEvaluationPanel;
</script>
