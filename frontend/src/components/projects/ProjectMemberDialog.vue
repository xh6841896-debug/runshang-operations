<script>
/** ProjectMemberDialog 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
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
  reactive,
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
import { p as Ue } from "../../modules/project-api.js";
import { _ as Oe } from "../../modules/component-options.js";
import {
  shared_cl,
  shared_pl,
  shared_ml,
  shared_yl,
  shared_fl,
  shared_kl,
  shared_bl,
  shared_gl,
  shared_$l,
  shared_jl,
  shared_Cl,
  shared_Il,
  shared_El,
  shared_wl,
  shared_xl,
  shared_Sl,
  shared_Tl,
  shared_Al,
  shared_hl,
  shared_Nl,
  shared__l,
} from "../../modules/project-detail-view.js";
const ProjectMemberDialogDefinition = defineComponent({
  __name: "ProjectMemberDialog",
  props: { project: {}, member: {}, removing: { type: Boolean } },
  emits: ["close", "saved"],
  setup(i, { emit: h }) {
    const g = useFormFeedback(),
      f = i,
      p = h,
      a = reactive({
        employeeId: f.member?.employeeId || "",
        responsibility: f.member?.responsibility || "MEMBER",
        duties: f.member?.duties || "",
        reason: "",
      }),
      n = ref(),
      v = ref(!1),
      y = ref(""),
      I = ref(!1),
      E = ref(""),
      j = ref([]),
      d = computed(
        () =>
          n.value?.employees.filter(
            (R) =>
              R.id === f.member?.employeeId ||
              !f.project.members.some((r) => r.leftAt === null && r.employeeId === R.id),
          ) || [],
      ),
      $ = computed(() =>
        d.value.filter((R) =>
          [R.displayName, c(R.departmentId)].some((r) => r.toLowerCase().includes(E.value.trim().toLowerCase())),
        ),
      ),
      x = computed(() => $.value.length > 0 && $.value.every((R) => j.value.includes(R.id))),
      m = computed(() =>
        f.member
          ? n.value?.employees.find((R) => R.id === a.employeeId)?.canManage
          : j.value.length > 0 && j.value.every((R) => d.value.find((r) => r.id === R)?.canManage),
      ),
      k = computed(() => !!f.removing || (f.member ? !!a.employeeId : j.value.length > 0));
    function c(R) {
      return n.value?.departments.find((r) => r.id === R)?.name || "";
    }
    function w() {
      const R = $.value.map((r) => r.id);
      j.value = x.value ? j.value.filter((r) => !R.includes(r)) : [...new Set([...j.value, ...R])];
    }
    (watch([() => a.employeeId, () => [...j.value]], () => {
      (m.value || (a.responsibility = "MEMBER"), (I.value = !1));
    }),
      watch(
        () => a.responsibility,
        () => {
          I.value = !1;
        },
      ));
    async function C() {
      ((v.value = !0), (y.value = ""));
      try {
        n.value = await Ue.options(f.project.id);
      } catch (R) {
        y.value = g.message(R, "内部员工目录加载失败。");
      } finally {
        v.value = !1;
      }
    }
    async function S() {
      if (!(v.value || !k.value || !I.value)) {
        ((v.value = !0), (y.value = ""));
        try {
          (f.removing && f.member
            ? await Ue.remove(f.project.id, f.member.employeeId, f.project.revision, a.reason)
            : f.member
              ? await Ue.member(f.project.id, { ...a, revision: f.project.revision })
              : await Ue.members(f.project.id, {
                  employeeIds: j.value,
                  responsibility: a.responsibility,
                  duties: a.duties,
                  reason: a.reason,
                  revision: f.project.revision,
                }),
            p("saved"));
        } catch (R) {
          y.value = g.message(R, "成员变更失败，请核对后重试。");
        } finally {
          v.value = !1;
        }
      }
    }
    return (
      onMounted(() => {
        f.removing || C();
      }),
      (R, r) => {
        const z = resolveComponent("el-dialog"),
          V = resolveDirective("field-errors");
        return (
          openBlock(),
          createBlock(
            z,
            {
              "model-value": !0,
              title: i.removing ? "移出项目成员" : i.member ? "调整项目职责" : "批量添加内部成员",
              width: "min(680px, calc(100vw - 32px))",
              "close-on-click-modal": !1,
              "close-on-press-escape": !v.value,
              "show-close": !v.value,
              onClose: r[6] || (r[6] = (O) => p("close")),
            },
            {
              default: withCtx(() => [
                withDirectives(
                  (openBlock(),
                  createElementBlock(
                    "form",
                    { class: "identity-form", "aria-busy": v.value, onSubmit: withModifiers(S, ["prevent"]) },
                    [
                      y.value
                        ? (openBlock(),
                          createElementBlock("p", shared_pl, [
                            createTextVNode(toDisplayString(y.value) + " ", 1),
                            !i.removing && !n.value
                              ? (openBlock(),
                                createElementBlock(
                                  "button",
                                  { key: 0, type: "button", class: "identity-link", onClick: C },
                                  "重试",
                                ))
                              : createCommentVNode("", !0),
                          ]))
                        : createCommentVNode("", !0),
                      i.removing
                        ? (openBlock(),
                          createElementBlock("p", shared_ml, [
                            r[7] || (r[7] = createTextVNode("将移出 ", -1)),
                            createElementVNode("strong", null, toDisplayString(i.member?.displayName), 1),
                            r[8] ||
                              (r[8] = createTextVNode(
                                "，结束其当前项目成员授权。部门总监仍可能通过本部门范围查看项目。",
                                -1,
                              )),
                          ]))
                        : v.value && !n.value
                          ? (openBlock(), createElementBlock("p", shared_yl, "正在读取可用内部员工…"))
                          : n.value
                            ? (openBlock(),
                              createElementBlock(
                                Fragment,
                                { key: 3 },
                                [
                                  i.member
                                    ? (openBlock(),
                                      createElementBlock("label", shared_fl, [
                                        r[9] || (r[9] = createTextVNode("内部员工", -1)),
                                        withDirectives(
                                          createElementVNode(
                                            "select",
                                            {
                                              name: "employeeId",
                                              "onUpdate:modelValue": r[0] || (r[0] = (O) => (a.employeeId = O)),
                                              required: "",
                                              disabled: "",
                                            },
                                            [
                                              (openBlock(!0),
                                              createElementBlock(
                                                Fragment,
                                                null,
                                                renderList(
                                                  d.value,
                                                  (O) => (
                                                    openBlock(),
                                                    createElementBlock(
                                                      "option",
                                                      { key: O.id, value: O.id },
                                                      toDisplayString(O.displayName) +
                                                        " · " +
                                                        toDisplayString(c(O.departmentId)),
                                                      9,
                                                      shared_kl,
                                                    )
                                                  ),
                                                ),
                                                128,
                                              )),
                                            ],
                                            512,
                                          ),
                                          [[vModelSelect, a.employeeId]],
                                        ),
                                      ]))
                                    : (openBlock(),
                                      createElementBlock(
                                        "fieldset",
                                        { key: 1, class: "member-picker", disabled: v.value },
                                        [
                                          r[12] || (r[12] = createElementVNode("legend", null, "选择内部员工", -1)),
                                          createElementVNode("label", null, [
                                            r[10] || (r[10] = createTextVNode("查找员工", -1)),
                                            withDirectives(
                                              createElementVNode(
                                                "input",
                                                {
                                                  name: "search",
                                                  "onUpdate:modelValue": r[1] || (r[1] = (O) => (E.value = O)),
                                                  type: "search",
                                                  placeholder: "姓名或部门",
                                                },
                                                null,
                                                512,
                                              ),
                                              [[vModelText, E.value]],
                                            ),
                                          ]),
                                          createElementVNode("div", shared_gl, [
                                            createElementVNode("label", shared_$l, [
                                              createElementVNode(
                                                "input",
                                                {
                                                  type: "checkbox",
                                                  checked: x.value,
                                                  disabled: !$.value.length,
                                                  onChange: w,
                                                },
                                                null,
                                                40,
                                                shared_jl,
                                              ),
                                              r[11] || (r[11] = createTextVNode("全选当前结果", -1)),
                                            ]),
                                            createElementVNode(
                                              "span",
                                              shared_Cl,
                                              "已选 " + toDisplayString(j.value.length) + " 人",
                                              1,
                                            ),
                                          ]),
                                          createElementVNode("div", shared_Il, [
                                            (openBlock(!0),
                                            createElementBlock(
                                              Fragment,
                                              null,
                                              renderList(
                                                $.value,
                                                (O) => (
                                                  openBlock(),
                                                  createElementBlock(
                                                    "label",
                                                    { key: O.id, class: "member-picker-option" },
                                                    [
                                                      withDirectives(
                                                        createElementVNode(
                                                          "input",
                                                          {
                                                            name: "selectedIds",
                                                            "onUpdate:modelValue":
                                                              r[2] || (r[2] = (A) => (j.value = A)),
                                                            type: "checkbox",
                                                            value: O.id,
                                                          },
                                                          null,
                                                          8,
                                                          shared_El,
                                                        ),
                                                        [[vModelCheckbox, j.value]],
                                                      ),
                                                      createElementVNode("span", null, [
                                                        createTextVNode(toDisplayString(O.displayName), 1),
                                                        createElementVNode(
                                                          "small",
                                                          null,
                                                          toDisplayString(c(O.departmentId)),
                                                          1,
                                                        ),
                                                      ]),
                                                    ],
                                                  )
                                                ),
                                              ),
                                              128,
                                            )),
                                          ]),
                                          $.value.length
                                            ? createCommentVNode("", !0)
                                            : (openBlock(),
                                              createElementBlock(
                                                "p",
                                                shared_wl,
                                                toDisplayString(
                                                  E.value.trim() ? "没有匹配的员工" : "可用员工均已加入项目",
                                                ),
                                                1,
                                              )),
                                        ],
                                        8,
                                        shared_bl,
                                      )),
                                  createElementVNode("label", null, [
                                    r[14] || (r[14] = createTextVNode("项目职责", -1)),
                                    withDirectives(
                                      createElementVNode(
                                        "select",
                                        {
                                          name: "responsibility",
                                          "onUpdate:modelValue": r[3] || (r[3] = (O) => (a.responsibility = O)),
                                          disabled: v.value,
                                        },
                                        [
                                          r[13] ||
                                            (r[13] = createElementVNode(
                                              "option",
                                              { value: "MEMBER" },
                                              "普通成员（执行分配任务）",
                                              -1,
                                            )),
                                          createElementVNode(
                                            "option",
                                            { value: "MANAGER", disabled: !m.value },
                                            "授权管理者（可维护项目及成员）",
                                            8,
                                            shared_Sl,
                                          ),
                                        ],
                                        8,
                                        shared_xl,
                                      ),
                                      [[vModelSelect, a.responsibility]],
                                    ),
                                  ]),
                                ],
                                64,
                              ))
                            : createCommentVNode("", !0),
                      i.removing || n.value
                        ? (openBlock(),
                          createElementBlock(
                            Fragment,
                            { key: 4 },
                            [
                              createElementVNode("label", shared_Tl, [
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      name: "confirmed",
                                      "onUpdate:modelValue": r[4] || (r[4] = (O) => (I.value = O)),
                                      type: "checkbox",
                                      required: "",
                                      disabled: v.value || !k.value,
                                    },
                                    null,
                                    8,
                                    shared_Al,
                                  ),
                                  [[vModelCheckbox, I.value]],
                                ),
                                r[15] || (r[15] = createTextVNode("已核对员工身份及授权影响", -1)),
                              ]),
                              createElementVNode("div", shared_hl, [
                                createElementVNode(
                                  "button",
                                  {
                                    type: "button",
                                    class: "secondary-action",
                                    disabled: v.value,
                                    onClick: r[5] || (r[5] = (O) => p("close")),
                                  },
                                  "取消",
                                  8,
                                  shared_Nl,
                                ),
                                createElementVNode(
                                  "button",
                                  { class: "primary-action", disabled: v.value || !I.value || !k.value },
                                  toDisplayString(
                                    v.value
                                      ? "处理中…"
                                      : i.removing
                                        ? "确认移出"
                                        : i.member
                                          ? "确认授权"
                                          : `添加所选 ${j.value.length} 人`,
                                  ),
                                  9,
                                  shared__l,
                                ),
                              ]),
                            ],
                            64,
                          ))
                        : createCommentVNode("", !0),
                    ],
                    40,
                    shared_cl,
                  )),
                  [[V, unref(g)]],
                ),
              ]),
              _: 1,
            },
            8,
            ["title", "close-on-press-escape", "show-close"],
          )
        );
      }
    );
  },
});
const ProjectMemberDialog = Oe(ProjectMemberDialogDefinition, [["__scopeId", "data-v-47203dcb"]]);

export default ProjectMemberDialog;
</script>
