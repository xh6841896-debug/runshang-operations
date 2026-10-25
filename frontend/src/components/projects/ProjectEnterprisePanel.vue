<script>
/** 企业服务使用原项目权限；从任务查看来源时只展示目标服务，继续在任务工作区内办理。 */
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
  useFormFeedback,
  resolveComponent,
  resolveDirective,
  normalizeClass,
  createVNode,
  downloadArchive,
  apiRequest,
} from "../../modules/runtime.js";
import { u as Te } from "../../modules/operation-message.js";
import { _ as ce } from "../../modules/page-state.js";
import { _ as be } from "../../modules/app-icon.js";
import { A as Ge } from "../../modules/action-menu.js";
import { u as Be } from "../../modules/form-exit.js";
import { S as ut } from "../../modules/resource-files-dialog.js";
import { R as Xe } from "../../modules/resource-picker.js";
import {
  shared_rt,
  shared_Hc,
  shared_Yc,
  shared_Zc,
  shared_Qc,
  shared_ep,
  shared_tp,
  shared_lp,
  shared_ap,
  shared_np,
  shared_sp,
  shared_op,
  shared_ip,
  shared_up,
  shared_rp,
  shared_dp,
  shared_vp,
  shared_cp,
  shared_pp,
  shared_mp,
  shared_yp,
} from "../../modules/project-detail-view.js";
const ProjectEnterprisePanel = defineComponent({
  __name: "ProjectEnterprisePanel",
  props: { project: {}, recordId: String },
  setup(i) {
    const h = Te(),
      g = useFormFeedback(),
      f = i,
      p = ref([]),
      a = ref(!1),
      n = ref(""),
      v = ref(!1),
      y = ref(),
      I = ref(null),
      E = ref(null),
      j = ref(),
      d = ref(""),
      $ = { PLANNED: "计划中", EXECUTED: "已执行", FOLLOWING: "跟踪中", CLOSED: "已闭环" },
      x = {
        contact: "联系人",
        situation: "企业现状",
        problem: "问题",
        objective: "辅导目标",
        diagnosis: "现场诊断",
        advice: "建议与后续安排",
        feedback: "企业反馈",
        result: "完成结果",
      },
      m = ref(R()),
      k = shared_rt(a),
      { requestClose: c, reset: w } = Be(
        () => m.value,
        () => {
          v.value = !1;
        },
      ),
      C = [
        { name: "需求与目标", keys: ["situation", "problem"] },
        { name: "诊断与后续跟踪", keys: ["diagnosis", "advice", "feedback", "result"] },
      ],
      S = computed(() => f.project.canManage && f.project.status === "ACTIVE");
    function R() {
      return {
        name: "",
        serviceType: "",
        enterpriseIds: [],
        expertIds: [],
        contact: "",
        situation: "",
        problem: "",
        objective: "",
        diagnosis: "",
        advice: "",
        feedback: "",
        result: "",
        status: "PLANNED",
        revision: 0,
        reason: "",
      };
    }
    async function r() {
      ((a.value = !0), (n.value = ""));
      try {
        const items = await apiRequest(`/projects/${f.project.id}/enterprise-services`);
        p.value = f.recordId ? items.filter(item => item.id === f.recordId) : items;
      } catch (_) {
        n.value = g.message(_, "企业服务读取失败。");
      } finally {
        a.value = !1;
      }
    }
    function z(_) {
      ((y.value = _?.id),
        (m.value = _
          ? {
              name: _.name,
              serviceType: _.service_type,
              enterpriseIds: [..._.enterprises],
              expertIds: [..._.experts],
              contact: _.contact,
              situation: _.situation,
              problem: _.problem,
              objective: _.objective,
              diagnosis: _.diagnosis,
              advice: _.advice,
              feedback: _.feedback,
              result: _.result,
              status: _.status,
              revision: _.revision,
              reason: "",
            }
          : R()),
        (I.value = null),
        (E.value = null),
        w(),
        (v.value = !0));
    }
    async function V() {
      if (!a.value) {
        ((a.value = !0), (n.value = ""));
        try {
          (await apiRequest(`/projects/${f.project.id}/enterprise-services${y.value ? `/${y.value}` : ""}`, {
            method: y.value ? "PUT" : "POST",
            body: JSON.stringify(m.value),
          }),
            (v.value = !1),
            (h.value = "企业服务已保存。"),
            await r());
        } catch (_) {
          n.value = g.message(_, "企业服务保存失败。");
        } finally {
          a.value = !1;
        }
      }
    }
    async function O() {
      if (!(!j.value || a.value)) {
        ((a.value = !0), (n.value = ""));
        try {
          (await apiRequest(`/projects/${f.project.id}/enterprise-services/${j.value.id}/task`, {
            method: "POST",
            body: JSON.stringify({ revision: j.value.revision, reason: d.value }),
          }),
            (j.value = void 0),
            (h.value = "任务已生成。"),
            await r());
        } catch (_) {
          n.value = g.message(_, "生成任务失败。");
        } finally {
          a.value = !1;
        }
      }
    }
    async function A() {
      ((a.value = !0), (n.value = ""));
      try {
        await downloadArchive(`/projects/${f.project.id}/export?kind=SERVICES`, "企业服务.xlsx");
      } catch (_) {
        n.value = g.message(_, "导出失败。");
      } finally {
        a.value = !1;
      }
    }
    return (
      onMounted(r),
      (_, K) => {
        const Z = resolveComponent("el-dialog"),
          ie = resolveDirective("field-errors");
        return (
          openBlock(),
          createElementBlock(
            "section",
            { class: "project-module", "aria-busy": a.value },
            [
              createElementVNode("header", shared_Yc, [
                createElementVNode("h2", shared_Zc, [
                  createVNode(be, { name: "building", size: 20 }),
                  K[10] || (K[10] = createTextVNode("企业服务与辅导", -1)),
                ]),
                createVNode(
                  Ge,
                  { label: "企业服务更多操作" },
                  {
                    primary: withCtx(() => [
                      S.value && !f.recordId
                        ? (openBlock(),
                          createElementBlock(
                            "button",
                            { key: 0, class: "primary-action", onClick: K[0] || (K[0] = (M) => z()) },
                            "新建服务记录",
                          ))
                        : createCommentVNode("", !0),
                    ]),
                    default: withCtx(() => [
                      createVNode(ut, { kind: "SERVICES" }),
                      createElementVNode(
                        "button",
                        { class: "identity-link", disabled: a.value, onClick: A },
                        "导出服务记录",
                        8,
                        shared_Qc,
                      ),
                      createElementVNode(
                        "button",
                        { class: "identity-link", disabled: a.value, onClick: r },
                        "刷新",
                        8,
                        shared_ep,
                      ),
                    ]),
                    _: 1,
                  },
                ),
              ]),
              n.value
                ? (openBlock(), createElementBlock("p", shared_tp, toDisplayString(n.value), 1))
                : createCommentVNode("", !0),
              a.value
                ? (openBlock(), createBlock(ce, { key: 1, kind: "loading", title: "正在读取企业服务" }))
                : !p.value.length && !n.value
                  ? (openBlock(), createBlock(ce, { key: 2, kind: "empty", title: "暂无企业服务记录" }))
                  : createCommentVNode("", !0),
              (openBlock(!0),
              createElementBlock(
                Fragment,
                null,
                renderList(
                  p.value,
                  (M) => (
                    openBlock(),
                    createElementBlock(
                      "article",
                      {
                        key: M.id,
                        id: "record-" + M.id,
                        class: normalizeClass([{ "focused-record": unref(k)() === M.id }, "project-preset-row"]),
                      },
                      [
                        createElementVNode("h3", null, [
                          createTextVNode(toDisplayString(M.name), 1),
                          createElementVNode(
                            "span",
                            { class: "module-status", "data-state": M.status },
                            toDisplayString($[M.status]),
                            9,
                            shared_ap,
                          ),
                        ]),
                        createElementVNode(
                          "p",
                          null,
                          toDisplayString(M.service_type) + " · " + toDisplayString(M.enterprises.length) + " 家企业",
                          1,
                        ),
                        createElementVNode("dl", shared_np, [
                          (openBlock(),
                          createElementBlock(
                            Fragment,
                            null,
                            renderList(x, (oe, Q) =>
                              createElementVNode("div", { key: Q }, [
                                createElementVNode("dt", null, toDisplayString(oe), 1),
                                createElementVNode("dd", null, toDisplayString(M[Q] || "未填写"), 1),
                              ]),
                            ),
                            64,
                          )),
                        ]),
                        S.value
                          ? (openBlock(),
                            createElementBlock("div", shared_sp, [
                              createElementVNode(
                                "button",
                                { class: "identity-link", onClick: (oe) => z(M) },
                                "维护服务记录",
                                8,
                                shared_op,
                              ),
                              createElementVNode(
                                "button",
                                {
                                  class: "identity-link",
                                  onClick: (oe) => {
                                    ((j.value = M), (d.value = ""));
                                  },
                                },
                                "生成后续任务",
                                8,
                                shared_ip,
                              ),
                            ]))
                          : createCommentVNode("", !0),
                      ],
                      10,
                      shared_lp,
                    )
                  ),
                ),
                128,
              )),
              v.value
                ? (openBlock(),
                  createBlock(
                    Z,
                    {
                      key: 3,
                      "before-close": unref(c),
                      "model-value": !0,
                      title: "维护企业服务",
                      width: "min(760px, calc(100vw - 32px))",
                      "close-on-click-modal": !1,
                      "close-on-press-escape": !a.value,
                      "show-close": !a.value,
                      onClose: K[8] || (K[8] = (M) => (v.value = !1)),
                    },
                    {
                      default: withCtx(() => [
                        withDirectives(
                          (openBlock(),
                          createElementBlock(
                            "form",
                            { class: "identity-form", onSubmit: withModifiers(V, ["prevent"]) },
                            [
                              n.value
                                ? (openBlock(), createElementBlock("p", shared_up, toDisplayString(n.value), 1))
                                : createCommentVNode("", !0),
                              createElementVNode("label", null, [
                                K[11] || (K[11] = createTextVNode("记录名称", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      name: "name",
                                      "onUpdate:modelValue": K[1] || (K[1] = (M) => (m.value.name = M)),
                                      required: "",
                                      maxlength: "160",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelText, m.value.name]],
                                ),
                              ]),
                              createElementVNode("label", null, [
                                K[12] || (K[12] = createTextVNode("服务类型", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      name: "serviceType",
                                      "onUpdate:modelValue": K[2] || (K[2] = (M) => (m.value.serviceType = M)),
                                      required: "",
                                      maxlength: "100",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelText, m.value.serviceType]],
                                ),
                              ]),
                              createVNode(
                                Xe,
                                {
                                  "project-id": i.project.id,
                                  modelValue: I.value,
                                  "onUpdate:modelValue": K[3] || (K[3] = (M) => (I.value = M)),
                                  kind: "ENTERPRISE",
                                  label: "目标企业",
                                },
                                null,
                                8,
                                ["project-id", "modelValue"],
                              ),
                              createElementVNode(
                                "button",
                                {
                                  type: "button",
                                  class: "secondary-action",
                                  disabled: !I.value,
                                  onClick:
                                    K[4] ||
                                    (K[4] = (M) => {
                                      (I.value &&
                                        !m.value.enterpriseIds.includes(I.value) &&
                                        m.value.enterpriseIds.push(I.value),
                                        (I.value = null));
                                    }),
                                },
                                "加入目标企业",
                                8,
                                shared_rp,
                              ),
                              createElementVNode(
                                "p",
                                null,
                                "已关联 " + toDisplayString(m.value.enterpriseIds.length) + " 家企业",
                                1,
                              ),
                              createVNode(
                                Xe,
                                {
                                  "project-id": i.project.id,
                                  modelValue: E.value,
                                  "onUpdate:modelValue": K[5] || (K[5] = (M) => (E.value = M)),
                                  kind: "LECTURER",
                                  label: "参与专家",
                                },
                                null,
                                8,
                                ["project-id", "modelValue"],
                              ),
                              createElementVNode(
                                "button",
                                {
                                  type: "button",
                                  class: "secondary-action",
                                  disabled: !E.value,
                                  onClick:
                                    K[6] ||
                                    (K[6] = (M) => {
                                      (E.value &&
                                        !m.value.expertIds.includes(E.value) &&
                                        m.value.expertIds.push(E.value),
                                        (E.value = null));
                                    }),
                                },
                                "加入参与专家",
                                8,
                                shared_dp,
                              ),
                              createElementVNode(
                                "p",
                                null,
                                "已关联 " + toDisplayString(m.value.expertIds.length) + " 位专家 / 机构",
                                1,
                              ),
                              (openBlock(),
                              createElementBlock(
                                Fragment,
                                null,
                                renderList(C, (M) =>
                                  createElementVNode("section", { key: M.name }, [
                                    createElementVNode("h3", null, toDisplayString(M.name), 1),
                                    (openBlock(!0),
                                    createElementBlock(
                                      Fragment,
                                      null,
                                      renderList(
                                        M.keys,
                                        (oe) => (
                                          openBlock(),
                                          createElementBlock("label", { key: oe }, [
                                            createTextVNode(toDisplayString(x[oe]), 1),
                                            withDirectives(
                                              createElementVNode(
                                                "textarea",
                                                {
                                                  name: oe,
                                                  "onUpdate:modelValue": (Q) => (m.value[oe] = Q),
                                                  maxlength: "3000",
                                                },
                                                null,
                                                8,
                                                shared_vp,
                                              ),
                                              [[vModelText, m.value[oe]]],
                                            ),
                                          ])
                                        ),
                                      ),
                                      128,
                                    )),
                                  ]),
                                ),
                                64,
                              )),
                              createElementVNode("label", null, [
                                K[13] || (K[13] = createTextVNode("状态", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "select",
                                    {
                                      name: "status",
                                      "onUpdate:modelValue": K[7] || (K[7] = (M) => (m.value.status = M)),
                                    },
                                    [
                                      (openBlock(),
                                      createElementBlock(
                                        Fragment,
                                        null,
                                        renderList($, (M, oe) =>
                                          createElementVNode(
                                            "option",
                                            { key: oe, value: oe },
                                            toDisplayString(M),
                                            9,
                                            shared_cp,
                                          ),
                                        ),
                                        64,
                                      )),
                                    ],
                                    512,
                                  ),
                                  [[vModelSelect, m.value.status]],
                                ),
                              ]),
                              createElementVNode(
                                "button",
                                { class: "primary-action", disabled: a.value },
                                "保存服务记录",
                                8,
                                shared_pp,
                              ),
                            ],
                            32,
                          )),
                          [[ie, unref(g)]],
                        ),
                      ]),
                      _: 1,
                    },
                    8,
                    ["before-close", "close-on-press-escape", "show-close"],
                  ))
                : createCommentVNode("", !0),
              j.value
                ? (openBlock(),
                  createBlock(
                    Z,
                    {
                      key: 4,
                      "model-value": !0,
                      title: "生成后续任务",
                      width: "min(520px, calc(100vw - 32px))",
                      "close-on-click-modal": !1,
                      "close-on-press-escape": !a.value,
                      "show-close": !a.value,
                      onClose: K[9] || (K[9] = (M) => (j.value = void 0)),
                    },
                    {
                      default: withCtx(() => [
                        withDirectives(
                          (openBlock(),
                          createElementBlock(
                            "form",
                            { class: "identity-form", onSubmit: withModifiers(O, ["prevent"]) },
                            [
                              createElementVNode("p", null, "来源：" + toDisplayString(j.value.name), 1),
                              n.value
                                ? (openBlock(), createElementBlock("p", shared_mp, toDisplayString(n.value), 1))
                                : createCommentVNode("", !0),
                              createElementVNode(
                                "button",
                                { class: "primary-action", disabled: a.value },
                                "确认生成",
                                8,
                                shared_yp,
                              ),
                            ],
                            32,
                          )),
                          [[ie, unref(g)]],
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
            shared_Hc,
          )
        );
      }
    );
  },
});

export default ProjectEnterprisePanel;
</script>
