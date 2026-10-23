<script>
/** WorkEditorDialog 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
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
} from "../../modules/runtime.js";
import { _ as Oe } from "../../modules/component-options.js";
import { p as xt, k as Ke, e as he } from "../../modules/execution-api.js";
import { u as Be } from "../../modules/form-exit.js";
import { R as Xe } from "../../modules/resource-picker.js";
import {
  shared_Za,
  shared_Qa,
  shared_en,
  shared_tn,
  shared_ln,
  shared_an,
  shared_nn,
  shared_sn,
  shared_on,
  shared_un,
  shared_rn,
  shared_dn,
  shared_vn,
  shared_cn,
  shared_pn,
  shared_mn,
  shared_yn,
  shared_fn,
  shared_kn,
  shared_bn,
  shared_gn,
  shared_$n,
  shared_jn,
  shared_Cn,
  shared_In,
  shared_En,
  shared_wn,
  shared_xn,
  shared_Sn,
  shared_Tn,
} from "../../modules/project-detail-view.js";
const WorkEditorDialogDefinition = defineComponent({
  __name: "WorkEditorDialog",
  props: { project: {}, kind: {}, work: {}, sourceExecution: {} },
  emits: ["close", "saved"],
  setup(i, { emit: h }) {
    const g = useFormFeedback(),
      f = i,
      p = h,
      a = f.work,
      n = ref({
        revision: a?.revision || 0,
        kind: f.kind,
        name: a?.name || "",
        description: a?.description || "",
        stageId: a?.stageId || f.sourceExecution?.stageId || null,
        executionId: a?.executionId || f.sourceExecution?.id || null,
        executionType: a?.executionType || "",
        ownerId: a
          ? a.ownerId
          : f.project.members.some(
                (w) => w.employeeId === f.project.managerId && !w.leftAt && w.employeeStatus === "ACTIVE",
              )
            ? f.project.managerId
            : null,
        collaborators: [...(a?.collaborators || [])],
        startDate: a?.startDate || null,
        dueDate: a?.dueDate || null,
        priority: a?.priority || "NORMAL",
        location: a?.location || "",
        participants: a?.participants || "",
        activityId: a?.activityId || f.sourceExecution?.activityId || null,
        enterpriseId: a?.enterpriseId || f.sourceExecution?.enterpriseId || null,
        materialId: a?.materialId || f.sourceExecution?.materialId || null,
        reason: "",
      }),
      v = ref(),
      y = ref(!1),
      I = ref(""),
      E = computed(() => f.project.members.filter((w) => !w.leftAt && w.employeeStatus === "ACTIVE")),
      j = computed(() => n.value.ownerId && !E.value.some((w) => w.employeeId === n.value.ownerId)),
      d = computed(() => n.value.collaborators.filter((w) => !E.value.some((C) => C.employeeId === w)));
    !n.value.executionType &&
      f.kind === "EXECUTION" &&
      f.project.snapshot.definition.executionTypes.length === 1 &&
      (n.value.executionType = f.project.snapshot.definition.executionTypes[0].name);
    const $ = ref(
        !!a &&
          !!(
            a.description ||
            a.stageId ||
            a.executionId ||
            a.activityId ||
            a.enterpriseId ||
            a.materialId ||
            a.collaborators.length ||
            a.startDate ||
            a.priority !== "NORMAL" ||
            a.location ||
            a.participants
          ),
      ),
      x = computed(
        () => f.project.snapshot.definition.executionTypes.find((w) => w.name === n.value.executionType)?.fields || [],
      );
    async function m() {
      ((y.value = !0), (I.value = ""));
      try {
        v.value = await he.options(f.project.id);
      } catch (w) {
        I.value = g.message(w, "关联计划读取失败。");
      } finally {
        y.value = !1;
      }
    }
    const { requestClose: k } = Be(
      () => n.value,
      () => p("close"),
    );
    async function c() {
      if (!y.value) {
        ((y.value = !0), (I.value = ""));
        try {
          (await he.saveWork(f.project.id, a?.id, {
            ...n.value,
            startDate: n.value.startDate || null,
            dueDate: n.value.dueDate || null,
          }),
            p("saved"));
        } catch (w) {
          I.value = g.message(w, "计划保存失败，请重试。");
        } finally {
          y.value = !1;
        }
      }
    }
    return (
      onMounted(m),
      (w, C) => {
        const S = resolveComponent("el-dialog"),
          R = resolveDirective("field-errors");
        return (
          openBlock(),
          createBlock(
            S,
            {
              "before-close": unref(k),
              "model-value": !0,
              title: `${i.work ? "编辑" : "新增"}${unref(Ke)[i.kind]}`,
              width: "min(760px, calc(100vw - 32px))",
              "close-on-click-modal": !1,
              "close-on-press-escape": !y.value,
              "show-close": !y.value,
              onClose: C[17] || (C[17] = (r) => p("close")),
            },
            {
              default: withCtx(() => [
                withDirectives(
                  (openBlock(),
                  createElementBlock(
                    "form",
                    { class: "identity-form", "aria-busy": y.value, onSubmit: withModifiers(c, ["prevent"]) },
                    [
                      I.value
                        ? (openBlock(),
                          createElementBlock("p", shared_Qa, [
                            createTextVNode(toDisplayString(I.value) + " ", 1),
                            v.value
                              ? createCommentVNode("", !0)
                              : (openBlock(),
                                createElementBlock(
                                  "button",
                                  { key: 0, type: "button", class: "identity-link", onClick: m },
                                  "重试",
                                )),
                          ]))
                        : createCommentVNode("", !0),
                      !v.value && y.value
                        ? (openBlock(), createElementBlock("p", shared_en, "正在读取关联计划…"))
                        : createCommentVNode("", !0),
                      v.value
                        ? (openBlock(),
                          createElementBlock(
                            Fragment,
                            { key: 2 },
                            [
                              createElementVNode("label", null, [
                                C[18] || (C[18] = createTextVNode("名称", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      name: "name",
                                      "onUpdate:modelValue": C[0] || (C[0] = (r) => (n.value.name = r)),
                                      required: "",
                                      maxlength: "160",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelText, n.value.name]],
                                ),
                              ]),
                              createElementVNode("div", shared_tn, [
                                createElementVNode("label", shared_ln, [
                                  C[20] || (C[20] = createTextVNode("负责人", -1)),
                                  withDirectives(
                                    createElementVNode(
                                      "select",
                                      {
                                        name: "ownerId",
                                        "onUpdate:modelValue": C[1] || (C[1] = (r) => (n.value.ownerId = r)),
                                      },
                                      [
                                        C[19] || (C[19] = createElementVNode("option", { value: null }, "待分配", -1)),
                                        j.value
                                          ? (openBlock(),
                                            createElementBlock(
                                              "option",
                                              { key: 0, value: n.value.ownerId, disabled: "" },
                                              "原负责人已退出或停用，请重新分配",
                                              8,
                                              shared_an,
                                            ))
                                          : createCommentVNode("", !0),
                                        (openBlock(!0),
                                        createElementBlock(
                                          Fragment,
                                          null,
                                          renderList(
                                            E.value,
                                            (r) => (
                                              openBlock(),
                                              createElementBlock(
                                                "option",
                                                { key: r.employeeId, value: r.employeeId },
                                                toDisplayString(r.displayName),
                                                9,
                                                shared_nn,
                                              )
                                            ),
                                          ),
                                          128,
                                        )),
                                      ],
                                      512,
                                    ),
                                    [[vModelSelect, n.value.ownerId]],
                                  ),
                                ]),
                                createElementVNode("label", null, [
                                  C[21] || (C[21] = createTextVNode("开始日期", -1)),
                                  withDirectives(
                                    createElementVNode(
                                      "input",
                                      {
                                        name: "startDate",
                                        "onUpdate:modelValue": C[2] || (C[2] = (r) => (n.value.startDate = r)),
                                        type: "date",
                                      },
                                      null,
                                      512,
                                    ),
                                    [[vModelText, n.value.startDate]],
                                  ),
                                ]),
                                createElementVNode("label", null, [
                                  C[22] || (C[22] = createTextVNode("截止日期", -1)),
                                  withDirectives(
                                    createElementVNode(
                                      "input",
                                      {
                                        name: "dueDate",
                                        "onUpdate:modelValue": C[3] || (C[3] = (r) => (n.value.dueDate = r)),
                                        type: "date",
                                        min: n.value.startDate || void 0,
                                      },
                                      null,
                                      8,
                                      shared_sn,
                                    ),
                                    [[vModelText, n.value.dueDate]],
                                  ),
                                ]),
                                i.kind === "EXECUTION" && i.project.snapshot.definition.executionTypes.length > 1
                                  ? (openBlock(),
                                    createElementBlock("label", shared_on, [
                                      C[24] || (C[24] = createTextVNode("事项类型", -1)),
                                      withDirectives(
                                        createElementVNode(
                                          "select",
                                          {
                                            name: "executionType",
                                            "onUpdate:modelValue": C[4] || (C[4] = (r) => (n.value.executionType = r)),
                                            required: "",
                                          },
                                          [
                                            C[23] ||
                                              (C[23] = createElementVNode(
                                                "option",
                                                { value: "", disabled: "" },
                                                "请选择事项类型",
                                                -1,
                                              )),
                                            (openBlock(!0),
                                            createElementBlock(
                                              Fragment,
                                              null,
                                              renderList(
                                                i.project.snapshot.definition.executionTypes,
                                                (r) => (
                                                  openBlock(),
                                                  createElementBlock(
                                                    "option",
                                                    { key: r.name, value: r.name },
                                                    toDisplayString(r.name),
                                                    9,
                                                    shared_un,
                                                  )
                                                ),
                                              ),
                                              128,
                                            )),
                                          ],
                                          512,
                                        ),
                                        [[vModelSelect, n.value.executionType]],
                                      ),
                                    ]))
                                  : createCommentVNode("", !0),
                              ]),
                              createElementVNode(
                                "div",
                                { open: $.value },
                                [
                                  createElementVNode("label", null, [
                                    createTextVNode(
                                      toDisplayString(
                                        i.kind === "TASK" ? "计划要求" : i.kind === "ISSUE" ? "问题描述" : "记录说明",
                                      ),
                                      1,
                                    ),
                                    withDirectives(
                                      createElementVNode(
                                        "textarea",
                                        {
                                          name: "description",
                                          "onUpdate:modelValue": C[5] || (C[5] = (r) => (n.value.description = r)),
                                          maxlength: "3000",
                                          rows: "3",
                                        },
                                        null,
                                        512,
                                      ),
                                      [[vModelText, n.value.description]],
                                    ),
                                  ]),
                                  createElementVNode("div", shared_dn, [
                                    i.kind !== "STAGE" && v.value.stages.length
                                      ? (openBlock(),
                                        createElementBlock("label", shared_vn, [
                                          C[26] || (C[26] = createTextVNode("关联阶段", -1)),
                                          withDirectives(
                                            createElementVNode(
                                              "select",
                                              {
                                                name: "stageId",
                                                "onUpdate:modelValue": C[6] || (C[6] = (r) => (n.value.stageId = r)),
                                              },
                                              [
                                                C[25] ||
                                                  (C[25] = createElementVNode(
                                                    "option",
                                                    { value: null },
                                                    "不关联阶段",
                                                    -1,
                                                  )),
                                                (openBlock(!0),
                                                createElementBlock(
                                                  Fragment,
                                                  null,
                                                  renderList(
                                                    v.value.stages,
                                                    (r) => (
                                                      openBlock(),
                                                      createElementBlock(
                                                        "option",
                                                        { key: r.id, value: r.id },
                                                        toDisplayString(r.name),
                                                        9,
                                                        shared_cn,
                                                      )
                                                    ),
                                                  ),
                                                  128,
                                                )),
                                              ],
                                              512,
                                            ),
                                            [[vModelSelect, n.value.stageId]],
                                          ),
                                        ]))
                                      : createCommentVNode("", !0),
                                    i.kind === "TASK" && v.value.executions.length
                                      ? (openBlock(),
                                        createElementBlock("label", shared_pn, [
                                          C[28] || (C[28] = createTextVNode("来源执行事项", -1)),
                                          withDirectives(
                                            createElementVNode(
                                              "select",
                                              {
                                                name: "executionId",
                                                "onUpdate:modelValue":
                                                  C[7] || (C[7] = (r) => (n.value.executionId = r)),
                                              },
                                              [
                                                C[27] ||
                                                  (C[27] = createElementVNode(
                                                    "option",
                                                    { value: null },
                                                    "无来源事项",
                                                    -1,
                                                  )),
                                                (openBlock(!0),
                                                createElementBlock(
                                                  Fragment,
                                                  null,
                                                  renderList(
                                                    v.value.executions,
                                                    (r) => (
                                                      openBlock(),
                                                      createElementBlock(
                                                        "option",
                                                        { key: r.id, value: r.id },
                                                        toDisplayString(r.name),
                                                        9,
                                                        shared_mn,
                                                      )
                                                    ),
                                                  ),
                                                  128,
                                                )),
                                              ],
                                              512,
                                            ),
                                            [[vModelSelect, n.value.executionId]],
                                          ),
                                        ]))
                                      : createCommentVNode("", !0),
                                    i.kind === "TASK" && i.project.enabledModules.includes("activities")
                                      ? (openBlock(),
                                        createElementBlock("label", shared_yn, [
                                          C[30] || (C[30] = createTextVNode("关联活动", -1)),
                                          withDirectives(
                                            createElementVNode(
                                              "select",
                                              {
                                                name: "activityId",
                                                "onUpdate:modelValue": C[8] || (C[8] = (r) => (n.value.activityId = r)),
                                              },
                                              [
                                                C[29] ||
                                                  (C[29] = createElementVNode(
                                                    "option",
                                                    { value: null },
                                                    "不关联活动",
                                                    -1,
                                                  )),
                                                (openBlock(!0),
                                                createElementBlock(
                                                  Fragment,
                                                  null,
                                                  renderList(
                                                    v.value.activities,
                                                    (r) => (
                                                      openBlock(),
                                                      createElementBlock(
                                                        "option",
                                                        { key: r.id, value: r.id },
                                                        toDisplayString(r.name),
                                                        9,
                                                        shared_fn,
                                                      )
                                                    ),
                                                  ),
                                                  128,
                                                )),
                                              ],
                                              512,
                                            ),
                                            [[vModelSelect, n.value.activityId]],
                                          ),
                                        ]))
                                      : createCommentVNode("", !0),
                                    i.kind === "TASK"
                                      ? (openBlock(),
                                        createElementBlock("label", shared_kn, [
                                          C[32] || (C[32] = createTextVNode("关联材料项", -1)),
                                          withDirectives(
                                            createElementVNode(
                                              "select",
                                              {
                                                name: "materialId",
                                                "onUpdate:modelValue": C[9] || (C[9] = (r) => (n.value.materialId = r)),
                                              },
                                              [
                                                C[31] ||
                                                  (C[31] = createElementVNode(
                                                    "option",
                                                    { value: null },
                                                    "不关联材料",
                                                    -1,
                                                  )),
                                                (openBlock(!0),
                                                createElementBlock(
                                                  Fragment,
                                                  null,
                                                  renderList(
                                                    v.value.materials,
                                                    (r) => (
                                                      openBlock(),
                                                      createElementBlock(
                                                        "option",
                                                        { key: r.id, value: r.id },
                                                        toDisplayString(r.name),
                                                        9,
                                                        shared_bn,
                                                      )
                                                    ),
                                                  ),
                                                  128,
                                                )),
                                              ],
                                              512,
                                            ),
                                            [[vModelSelect, n.value.materialId]],
                                          ),
                                        ]))
                                      : createCommentVNode("", !0),
                                    createElementVNode("label", null, [
                                      C[33] || (C[33] = createTextVNode("优先级", -1)),
                                      withDirectives(
                                        createElementVNode(
                                          "select",
                                          {
                                            name: "priority",
                                            "onUpdate:modelValue": C[10] || (C[10] = (r) => (n.value.priority = r)),
                                          },
                                          [
                                            (openBlock(!0),
                                            createElementBlock(
                                              Fragment,
                                              null,
                                              renderList(
                                                unref(xt),
                                                (r, z) => (
                                                  openBlock(),
                                                  createElementBlock(
                                                    "option",
                                                    { key: z, value: z },
                                                    toDisplayString(r),
                                                    9,
                                                    shared_gn,
                                                  )
                                                ),
                                              ),
                                              128,
                                            )),
                                          ],
                                          512,
                                        ),
                                        [[vModelSelect, n.value.priority]],
                                      ),
                                    ]),
                                  ]),
                                  i.kind === "TASK"
                                    ? (openBlock(),
                                      createBlock(
                                        Xe,
                                        {
                                          key: 0,
                                          "selected-label": i.work?.enterpriseName || void 0,
                                          name: "enterpriseId",
                                          "project-id": i.project.id,
                                          modelValue: n.value.enterpriseId,
                                          "onUpdate:modelValue": C[11] || (C[11] = (r) => (n.value.enterpriseId = r)),
                                          kind: "ENTERPRISE",
                                          label: "关联企业",
                                        },
                                        null,
                                        8,
                                        ["selected-label", "project-id", "modelValue"],
                                      ))
                                    : createCommentVNode("", !0),
                                  createElementVNode("fieldset", shared_$n, [
                                    C[34] || (C[34] = createElementVNode("legend", null, "协作人", -1)),
                                    (openBlock(!0),
                                    createElementBlock(
                                      Fragment,
                                      null,
                                      renderList(
                                        E.value,
                                        (r) => (
                                          openBlock(),
                                          createElementBlock("label", { key: r.employeeId, class: "project-check" }, [
                                            withDirectives(
                                              createElementVNode(
                                                "input",
                                                {
                                                  name: "collaborators",
                                                  "onUpdate:modelValue":
                                                    C[12] || (C[12] = (z) => (n.value.collaborators = z)),
                                                  type: "checkbox",
                                                  value: r.employeeId,
                                                },
                                                null,
                                                8,
                                                shared_jn,
                                              ),
                                              [[vModelCheckbox, n.value.collaborators]],
                                            ),
                                            createTextVNode(toDisplayString(r.displayName), 1),
                                          ])
                                        ),
                                      ),
                                      128,
                                    )),
                                    (openBlock(!0),
                                    createElementBlock(
                                      Fragment,
                                      null,
                                      renderList(
                                        d.value,
                                        (r) => (
                                          openBlock(),
                                          createElementBlock("label", { key: r, class: "project-check" }, [
                                            withDirectives(
                                              createElementVNode(
                                                "input",
                                                {
                                                  name: "collaborators",
                                                  "onUpdate:modelValue":
                                                    C[13] || (C[13] = (z) => (n.value.collaborators = z)),
                                                  type: "checkbox",
                                                  value: r,
                                                },
                                                null,
                                                8,
                                                shared_Cn,
                                              ),
                                              [[vModelCheckbox, n.value.collaborators]],
                                            ),
                                            createTextVNode(
                                              toDisplayString(
                                                i.project.members.find((z) => z.employeeId === r)?.displayName ||
                                                  "原协作人",
                                              ) + "（已退出或停用，请取消选择）",
                                              1,
                                            ),
                                          ])
                                        ),
                                      ),
                                      128,
                                    )),
                                  ]),
                                  i.kind === "EXECUTION" && (x.value.includes("location") || n.value.location)
                                    ? (openBlock(),
                                      createElementBlock("label", shared_In, [
                                        C[35] || (C[35] = createTextVNode("地点", -1)),
                                        withDirectives(
                                          createElementVNode(
                                            "input",
                                            {
                                              name: "location",
                                              "onUpdate:modelValue": C[14] || (C[14] = (r) => (n.value.location = r)),
                                              maxlength: "500",
                                            },
                                            null,
                                            512,
                                          ),
                                          [[vModelText, n.value.location]],
                                        ),
                                        x.value.includes("location")
                                          ? createCommentVNode("", !0)
                                          : (openBlock(),
                                            createElementBlock(
                                              "small",
                                              shared_En,
                                              "所选类型不支持地点，请清空已有地点或选择其他类型。",
                                            )),
                                      ]))
                                    : createCommentVNode("", !0),
                                  i.kind === "EXECUTION" && (x.value.includes("participants") || n.value.participants)
                                    ? (openBlock(),
                                      createElementBlock("label", shared_wn, [
                                        C[36] || (C[36] = createTextVNode("参与情况", -1)),
                                        withDirectives(
                                          createElementVNode(
                                            "textarea",
                                            {
                                              name: "participants",
                                              "onUpdate:modelValue":
                                                C[15] || (C[15] = (r) => (n.value.participants = r)),
                                              maxlength: "1000",
                                              rows: "2",
                                            },
                                            null,
                                            512,
                                          ),
                                          [[vModelText, n.value.participants]],
                                        ),
                                      ]))
                                    : createCommentVNode("", !0),
                                ],
                                8,
                                shared_rn,
                              ),
                              createElementVNode("div", shared_xn, [
                                createElementVNode(
                                  "button",
                                  {
                                    type: "button",
                                    class: "secondary-action",
                                    disabled: y.value,
                                    onClick: C[16] || (C[16] = (...r) => unref(k) && unref(k)(...r)),
                                  },
                                  "取消",
                                  8,
                                  shared_Sn,
                                ),
                                createElementVNode(
                                  "button",
                                  { class: "primary-action", disabled: y.value },
                                  toDisplayString(
                                    y.value
                                      ? "保存中…"
                                      : i.kind === "TASK" || i.kind === "STAGE"
                                        ? "保存计划"
                                        : i.kind === "ISSUE"
                                          ? "保存问题"
                                          : "保存记录",
                                  ),
                                  9,
                                  shared_Tn,
                                ),
                              ]),
                            ],
                            64,
                          ))
                        : createCommentVNode("", !0),
                    ],
                    40,
                    shared_Za,
                  )),
                  [[R, unref(g)]],
                ),
              ]),
              _: 1,
            },
            8,
            ["before-close", "title", "close-on-press-escape", "show-close"],
          )
        );
      }
    );
  },
});
const WorkEditorDialog = Oe(WorkEditorDialogDefinition, [["__scopeId", "data-v-e8fb74a3"]]);

export default WorkEditorDialog;
</script>
