<script>
/** ProjectLifecyclePanel 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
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
  useFormFeedback,
  resolveComponent,
  resolveDirective,
} from "../../modules/runtime.js";
import { _ as Vt } from "../../modules/project-details-fields.js";
import { p as Ue } from "../../modules/project-api.js";
import { _ as Oe } from "../../modules/component-options.js";
import { b as Nt, e as he } from "../../modules/execution-api.js";
import { u as Be } from "../../modules/form-exit.js";
import { O as Je } from "../../modules/resource-files-dialog.js";
import {
  shared_Sa,
  shared_Ta,
  shared_Aa,
  shared_ha,
  shared_Na,
  shared__a,
  shared_Da,
  shared_Va,
  shared_Ua,
  shared_Oa,
  shared_Pa,
  shared_Ra,
  shared_Ma,
  shared_La,
  shared_qa,
  shared_za,
  shared_Ba,
  shared_Fa,
  shared_Ga,
  shared_Ja,
  shared_Ka,
  shared_Wa,
  shared_Xa,
} from "../../modules/project-detail-view.js";
const ProjectLifecyclePanelDefinition = defineComponent({
  __name: "ProjectLifecyclePanel",
  props: { project: {}, compact: { type: Boolean } },
  emits: ["changed"],
  setup(i, { expose: h, emit: g }) {
    const f = useFormFeedback(),
      p = i,
      a = g,
      n = ref(),
      v = (ie) => (ie ? (ie.length === 10 ? `${ie}T00:00` : ie.slice(0, 16)) : null),
      y = ref({
        name: p.project.name,
        departmentId: p.project.departmentId,
        managerId: p.project.managerId,
        serviceUnit: p.project.serviceUnit,
        region: p.project.region,
        targetAudience: p.project.targetAudience,
        objective: p.project.objective,
        startDate: v(p.project.startDate),
        endDate: v(p.project.endDate),
      });
    let I = JSON.stringify(y.value);
    const E = ref(),
      j = ref(!1),
      d = ref(""),
      $ = ref(),
      x = ref(""),
      m = ref(""),
      k = ref(!1),
      c = ref(""),
      w = ref(!1),
      C = ref(p.project.revision),
      S = computed(
        () => E.value?.eligibleEmployees?.filter((ie) => !E.value?.confirmers.some((M) => M.id === ie.id)) || [],
      ),
      R = computed(() =>
        p.project.status === "PENDING_CONFIRMATION"
          ? E.value?.canConfirm
            ? "RETURN"
            : p.project.canManage
              ? "WITHDRAW"
              : void 0
          : void 0,
      ),
      r = computed(() =>
        $.value === "REOPEN"
          ? ["补录", "继续执行", "状态修正"]
          : $.value === "CANCEL"
            ? ["计划调整", "重复项目", "项目终止"]
            : ["资料需调整", "确认人需调整", "状态修正"],
      );
    async function z() {
      ((j.value = !0), (d.value = ""));
      try {
        (w.value && (C.value = (await Ue.detail(p.project.id)).revision),
          (E.value = await he.confirmation(p.project.id)),
          c.value &&
            E.value.confirmers.some((ie) => ie.id === c.value) &&
            ((m.value = c.value), (c.value = ""), (k.value = !1)));
      } catch (ie) {
        d.value = f.message(ie, "立项确认信息读取失败。");
      } finally {
        j.value = !1;
      }
    }
    const { reset: V, requestClose: O } = Be(() => ({ details: y.value, reason: x.value, confirmer: m.value }), _);
    async function A(ie) {
      if (
        (($.value = ie),
        (x.value = ""),
        (m.value = E.value?.confirmers.length === 1 ? E.value.confirmers[0].id : ""),
        (d.value = ""),
        V(),
        ie === "SUBMIT")
      ) {
        j.value = !0;
        try {
          n.value = await Ue.options(p.project.id);
        } catch (M) {
          d.value = f.message(M, "项目资料读取失败，请重新打开立项窗口。");
        } finally {
          j.value = !1;
        }
      }
    }
    function _() {
      j.value || (($.value = void 0), (k.value = !1), w.value && a("changed"));
    }
    async function K() {
      if (!c.value || j.value || C.value === void 0) return;
      ((j.value = !0), (d.value = ""));
      const ie = c.value;
      try {
        (await he.confirmer(p.project.id, ie, C.value), (w.value = !0), (C.value = void 0));
        const M = await Ue.detail(p.project.id);
        ((C.value = M.revision),
          (E.value = await he.confirmation(p.project.id)),
          (m.value = ie),
          (c.value = ""),
          (k.value = !1));
      } catch (M) {
        d.value = f.message(M, "确认人添加失败，请刷新确认信息后重试。");
      } finally {
        j.value = !1;
      }
    }
    async function Z() {
      if (!(!$.value || j.value || C.value === void 0)) {
        ((j.value = !0), (d.value = ""));
        try {
          ($.value === "SUBMIT" &&
            JSON.stringify(y.value) !== I &&
            (await Ue.update(
              p.project.id,
              { ...y.value, startDate: y.value.startDate || null, endDate: y.value.endDate || null },
              C.value,
              "",
            ),
            (w.value = !0),
            (C.value = void 0),
            (C.value = (await Ue.detail(p.project.id)).revision),
            (I = JSON.stringify(y.value))),
            await he.transition(p.project.id, {
              revision: C.value,
              action: $.value,
              reason: x.value,
              ...($.value === "SUBMIT" ? { confirmerId: m.value } : {}),
            }),
            ($.value = void 0),
            a("changed"));
        } catch (ie) {
          d.value = f.message(ie, "状态更新失败，请刷新核对后重试。");
        } finally {
          j.value = !1;
        }
      }
    }
    return (
      h({ open: A, returnAction: R, busy: j }),
      onMounted(z),
      (ie, M) => {
        const oe = resolveComponent("el-dialog"),
          Q = resolveDirective("field-errors");
        return i.project.canManage || i.project.status === "PENDING_CONFIRMATION" || E.value?.canConfirm || d.value
          ? (openBlock(),
            createElementBlock(
              "section",
              { key: 0, class: "execution-lifecycle", "aria-label": "项目状态操作", "aria-busy": j.value },
              [
                j.value && !E.value
                  ? (openBlock(), createElementBlock("p", shared_Ta, "正在读取立项确认信息…"))
                  : createCommentVNode("", !0),
                d.value && !$.value
                  ? (openBlock(),
                    createElementBlock("p", shared_Aa, [
                      createTextVNode(toDisplayString(d.value) + " ", 1),
                      createElementVNode("button", { class: "identity-link", onClick: z }, "重试"),
                    ]))
                  : createCommentVNode("", !0),
                E.value
                  ? (openBlock(),
                    createElementBlock("div", shared_ha, [
                      i.project.canManage
                        ? (openBlock(),
                          createElementBlock(
                            Fragment,
                            { key: 0 },
                            [
                              i.project.status === "DRAFT"
                                ? (openBlock(),
                                  createElementBlock(
                                    "button",
                                    { key: 0, class: "primary-action", onClick: M[0] || (M[0] = (B) => A("SUBMIT")) },
                                    "提交立项",
                                  ))
                                : createCommentVNode("", !0),
                              !i.compact && ["DRAFT", "PENDING_CONFIRMATION", "ACTIVE"].includes(i.project.status)
                                ? (openBlock(),
                                  createElementBlock(
                                    "button",
                                    { key: 1, class: "secondary-action", onClick: M[1] || (M[1] = (B) => A("CANCEL")) },
                                    "取消项目",
                                  ))
                                : createCommentVNode("", !0),
                              !i.compact && ["CANCELLED", "CLOSED"].includes(i.project.status)
                                ? (openBlock(),
                                  createElementBlock(
                                    "button",
                                    { key: 2, class: "secondary-action", onClick: M[2] || (M[2] = (B) => A("REOPEN")) },
                                    "重新开启",
                                  ))
                                : createCommentVNode("", !0),
                            ],
                            64,
                          ))
                        : createCommentVNode("", !0),
                      E.value.canConfirm
                        ? (openBlock(),
                          createElementBlock(
                            "button",
                            { key: 1, class: "primary-action", onClick: M[3] || (M[3] = (B) => A("CONFIRM")) },
                            "确认立项",
                          ))
                        : createCommentVNode("", !0),
                      !i.compact && R.value
                        ? (openBlock(),
                          createElementBlock(
                            "button",
                            { key: 2, class: "secondary-action", onClick: M[4] || (M[4] = (B) => A(R.value)) },
                            "退回草稿",
                          ))
                        : createCommentVNode("", !0),
                      !i.compact && i.project.status === "PENDING_CONFIRMATION"
                        ? (openBlock(),
                          createElementBlock(
                            "p",
                            shared_Na,
                            "等待指定负责人确认立项。" +
                              toDisplayString(i.project.canManage ? "如需调整资料、成员或确认人，请先退回草稿。" : ""),
                            1,
                          ))
                        : createCommentVNode("", !0),
                      !i.compact && ["CANCELLED", "CLOSED", "PENDING_CLOSE"].includes(i.project.status)
                        ? (openBlock(), createElementBlock("p", shared__a, "当前项目执行数据只读。"))
                        : createCommentVNode("", !0),
                    ]))
                  : createCommentVNode("", !0),
                $.value
                  ? (openBlock(),
                    createBlock(
                      oe,
                      {
                        key: 3,
                        "model-value": !0,
                        title: unref(Nt)[$.value],
                        width: "min(560px, calc(100vw - 32px))",
                        "close-on-click-modal": !1,
                        "close-on-press-escape": !j.value,
                        "show-close": !j.value,
                        "before-close": unref(O),
                      },
                      {
                        default: withCtx(() => [
                          withDirectives(
                            (openBlock(),
                            createElementBlock(
                              "form",
                              { class: "identity-form", onSubmit: withModifiers(Z, ["prevent"]) },
                              [
                                d.value
                                  ? (openBlock(),
                                    createElementBlock("p", shared_Da, [
                                      createTextVNode(toDisplayString(d.value) + " ", 1),
                                      w.value
                                        ? (openBlock(),
                                          createElementBlock(
                                            "button",
                                            {
                                              key: 0,
                                              type: "button",
                                              class: "identity-link",
                                              disabled: j.value,
                                              onClick: z,
                                            },
                                            "刷新确认信息",
                                            8,
                                            shared_Va,
                                          ))
                                        : createCommentVNode("", !0),
                                    ]))
                                  : createCommentVNode("", !0),
                                $.value === "SUBMIT"
                                  ? (openBlock(),
                                    createElementBlock(
                                      Fragment,
                                      { key: 1 },
                                      [
                                        n.value
                                          ? (openBlock(),
                                            createBlock(
                                              Vt,
                                              {
                                                key: 0,
                                                modelValue: y.value,
                                                "onUpdate:modelValue": M[5] || (M[5] = (B) => (y.value = B)),
                                                options: n.value,
                                                initiation: "",
                                              },
                                              null,
                                              8,
                                              ["modelValue", "options"],
                                            ))
                                          : createCommentVNode("", !0),
                                        i.project.snapshot.templateId && !i.project.executionInitialized
                                          ? (openBlock(), createElementBlock("p", shared_Ua, "提交后将生成预设计划。"))
                                          : createCommentVNode("", !0),
                                        createElementVNode("label", null, [
                                          M[13] || (M[13] = createTextVNode("指定立项确认人", -1)),
                                          withDirectives(
                                            createElementVNode(
                                              "select",
                                              {
                                                name: "confirmerId",
                                                "onUpdate:modelValue": M[6] || (M[6] = (B) => (m.value = B)),
                                                required: "",
                                                disabled: j.value,
                                              },
                                              [
                                                M[12] ||
                                                  (M[12] = createElementVNode(
                                                    "option",
                                                    { value: "", disabled: "" },
                                                    "请选择确认人",
                                                    -1,
                                                  )),
                                                (openBlock(!0),
                                                createElementBlock(
                                                  Fragment,
                                                  null,
                                                  renderList(
                                                    E.value?.confirmers,
                                                    (B) => (
                                                      openBlock(),
                                                      createElementBlock(
                                                        "option",
                                                        { key: B.id, value: B.id },
                                                        toDisplayString(B.displayName),
                                                        9,
                                                        shared_Pa,
                                                      )
                                                    ),
                                                  ),
                                                  128,
                                                )),
                                              ],
                                              8,
                                              shared_Oa,
                                            ),
                                            [[vModelSelect, m.value]],
                                          ),
                                        ]),
                                        k.value
                                          ? createCommentVNode("", !0)
                                          : (openBlock(),
                                            createElementBlock(
                                              "button",
                                              {
                                                key: 2,
                                                type: "button",
                                                class: "identity-link",
                                                disabled: j.value,
                                                onClick: M[7] || (M[7] = (B) => (k.value = !0)),
                                              },
                                              "添加确认人",
                                              8,
                                              shared_Ra,
                                            )),
                                        k.value
                                          ? (openBlock(),
                                            createElementBlock(
                                              "fieldset",
                                              { key: 3, class: "confirmation-picker", disabled: j.value },
                                              [
                                                M[16] || (M[16] = createElementVNode("legend", null, "添加确认人", -1)),
                                                createElementVNode("label", null, [
                                                  M[15] || (M[15] = createTextVNode("选择员工", -1)),
                                                  withDirectives(
                                                    createElementVNode(
                                                      "select",
                                                      {
                                                        name: "candidate",
                                                        "onUpdate:modelValue": M[8] || (M[8] = (B) => (c.value = B)),
                                                      },
                                                      [
                                                        M[14] ||
                                                          (M[14] = createElementVNode(
                                                            "option",
                                                            { value: "" },
                                                            "请选择员工",
                                                            -1,
                                                          )),
                                                        (openBlock(!0),
                                                        createElementBlock(
                                                          Fragment,
                                                          null,
                                                          renderList(
                                                            S.value,
                                                            (B) => (
                                                              openBlock(),
                                                              createElementBlock(
                                                                "option",
                                                                { key: B.id, value: B.id },
                                                                toDisplayString(B.displayName) +
                                                                  " · " +
                                                                  toDisplayString(B.departmentName),
                                                                9,
                                                                shared_La,
                                                              )
                                                            ),
                                                          ),
                                                          128,
                                                        )),
                                                      ],
                                                      512,
                                                    ),
                                                    [[vModelSelect, c.value]],
                                                  ),
                                                ]),
                                                S.value.length
                                                  ? createCommentVNode("", !0)
                                                  : (openBlock(),
                                                    createElementBlock("p", shared_qa, "暂无其他可添加的在职员工。")),
                                                createElementVNode("div", shared_za, [
                                                  createElementVNode(
                                                    "button",
                                                    {
                                                      type: "button",
                                                      class: "secondary-action",
                                                      disabled: j.value,
                                                      onClick: M[9] || (M[9] = (B) => (k.value = !1)),
                                                    },
                                                    "取消添加",
                                                    8,
                                                    shared_Ba,
                                                  ),
                                                  createElementVNode(
                                                    "button",
                                                    {
                                                      type: "button",
                                                      class: "primary-action",
                                                      disabled: j.value || !c.value,
                                                      onClick: K,
                                                    },
                                                    toDisplayString(j.value ? "添加中…" : "添加并选中"),
                                                    9,
                                                    shared_Fa,
                                                  ),
                                                ]),
                                              ],
                                              8,
                                              shared_Ma,
                                            ))
                                          : createCommentVNode("", !0),
                                      ],
                                      64,
                                    ))
                                  : createCommentVNode("", !0),
                                $.value === "REOPEN"
                                  ? (openBlock(),
                                    createElementBlock(
                                      "p",
                                      shared_Ga,
                                      "重新开启后回到草稿，保留执行历史，必须再次提交并确认立项。",
                                    ))
                                  : createCommentVNode("", !0),
                                $.value === "CANCEL"
                                  ? (openBlock(),
                                    createElementBlock(
                                      "p",
                                      shared_Ja,
                                      "取消后保留历史记录，停止执行数据维护和待办提醒。",
                                    ))
                                  : createCommentVNode("", !0),
                                ["REOPEN", "CANCEL", "RETURN"].includes($.value)
                                  ? (openBlock(),
                                    createBlock(
                                      Je,
                                      {
                                        key: 4,
                                        modelValue: x.value,
                                        "onUpdate:modelValue": M[10] || (M[10] = (B) => (x.value = B)),
                                        options: r.value,
                                      },
                                      null,
                                      8,
                                      ["modelValue", "options"],
                                    ))
                                  : createCommentVNode("", !0),
                                createElementVNode("div", shared_Ka, [
                                  createElementVNode(
                                    "button",
                                    {
                                      class: "secondary-action",
                                      type: "button",
                                      disabled: j.value,
                                      onClick: M[11] || (M[11] = (...B) => unref(O) && unref(O)(...B)),
                                    },
                                    "返回",
                                    8,
                                    shared_Wa,
                                  ),
                                  createElementVNode(
                                    "button",
                                    {
                                      class: "primary-action",
                                      disabled:
                                        j.value ||
                                        C.value === void 0 ||
                                        ($.value === "SUBMIT" && (!m.value || !n.value)),
                                    },
                                    toDisplayString(j.value ? "提交中…" : unref(Nt)[$.value]),
                                    9,
                                    shared_Xa,
                                  ),
                                ]),
                              ],
                              32,
                            )),
                            [[Q, unref(f)]],
                          ),
                        ]),
                        _: 1,
                      },
                      8,
                      ["title", "close-on-press-escape", "show-close", "before-close"],
                    ))
                  : createCommentVNode("", !0),
              ],
              8,
              shared_Sa,
            ))
          : createCommentVNode("", !0);
      }
    );
  },
});
const ProjectLifecyclePanel = Oe(ProjectLifecyclePanelDefinition, [["__scopeId", "data-v-923cd1b5"]]);

export default ProjectLifecyclePanel;
</script>
