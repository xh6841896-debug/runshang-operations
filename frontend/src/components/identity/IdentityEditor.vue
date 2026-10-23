<script>
/** IdentityEditor 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/IdentityView.css";
import {
  defineComponent,
  createBlock,
  withCtx,
  ref,
  reactive,
  computed,
  resolveComponent,
  openBlock,
  withDirectives,
  unref,
  createElementBlock,
  toDisplayString,
  createCommentVNode,
  createElementVNode,
  createTextVNode,
  vModelText,
  Fragment,
  renderList,
  vModelSelect,
  createVNode,
  vModelCheckbox,
  withModifiers,
  useFormFeedback,
  nextTick,
  resolveDirective,
} from "../../modules/runtime.js";
import { i as Q } from "../../modules/identity-api.js";
import { P as Ie } from "../../modules/password-strength.js";
import {
  shared_Ue,
  shared_Me,
  shared_qe,
  shared_Be,
  shared_Le,
  shared_Fe,
  shared_We,
  shared_je,
  shared_Ye,
  shared_Ze,
  shared_Ge,
  shared_Je,
  shared_He,
  shared_Ke,
  shared_Qe,
  shared_Xe,
  shared_et,
  shared_tt,
  shared_lt,
  shared_st,
  shared_at,
} from "../../modules/identity-view.js";
const IdentityEditor = defineComponent({
  __name: "IdentityEditor",
  props: { kind: {}, record: {}, data: {} },
  emits: ["close", "saved"],
  setup(w, { emit: W }) {
    const S = useFormFeedback(),
      b = w,
      C = W,
      u = ref(!1),
      E = ref(""),
      T = ref(),
      $ = ref(),
      I = ref(!1),
      n = reactive({
        code: "",
        name: "",
        parentId: null,
        managerEmployeeId: null,
        sortOrder: 0,
        username: "",
        displayName: "",
        departmentId: "",
        roleIds: [],
        initialPassword: "",
        description: "",
        importantRole: !1,
        permissionIds: [],
        status: "ACTIVE",
        revision: 0,
        reason: "",
      });
    b.record && Object.assign(n, JSON.parse(JSON.stringify(b.record)));
    const O = computed(
        () => `${b.record ? "编辑" : "新建"}${{ departments: "部门", employees: "员工", roles: "角色" }[b.kind]}`,
      ),
      _ = computed(() => b.data.employees.filter((d) => d.departmentId === b.record?.id && d.status === "ACTIVE")),
      A = computed(() =>
        b.record && "code" in b.record && b.record.code === "SYSTEM_ADMIN"
          ? b.data.permissions
          : b.data.permissions.filter((d) => !["identity:manage", "template:manage"].includes(d.code)),
      );
    async function f() {
      if (!I.value) {
        ((I.value = !0),
          await nextTick(),
          $.value?.scrollIntoView({ block: "nearest", behavior: "smooth" }),
          $.value?.focus({ preventScroll: !0 }));
        return;
      }
      ((u.value = !0), (E.value = ""));
      const d =
        b.kind === "departments"
          ? {
              code: n.code,
              name: n.name,
              parentId: n.parentId,
              managerEmployeeId: n.managerEmployeeId,
              sortOrder: n.sortOrder,
            }
          : b.kind === "employees"
            ? {
                username: n.username,
                displayName: n.displayName,
                departmentId: n.departmentId,
                roleIds: n.roleIds,
                initialPassword: b.record ? void 0 : n.initialPassword,
              }
            : {
                code: n.code,
                name: n.name,
                description: n.description,
                importantRole: n.importantRole,
                permissionIds: n.permissionIds,
              };
      try {
        (await Q.save(b.kind, b.record?.id, { ...d, status: n.status, revision: n.revision, reason: n.reason }),
          (n.initialPassword = ""),
          C("saved"));
      } catch (l) {
        ((E.value = S.message(l, "暂时无法保存，请检查连接后重试。")),
          (I.value = !1),
          await nextTick(),
          E.value && !Object.keys(S.errors.value).length && T.value?.focus());
      } finally {
        u.value = !1;
      }
    }
    return (d, l) => {
      const k = resolveComponent("el-dialog"),
        v = resolveDirective("field-errors");
      return (
        openBlock(),
        createBlock(
          k,
          {
            "model-value": !0,
            title: O.value,
            width: "min(620px, calc(100vw - 32px))",
            "close-on-click-modal": !1,
            "close-on-press-escape": !u.value,
            "show-close": !u.value,
            onClose: l[16] || (l[16] = (r) => C("close")),
          },
          {
            default: withCtx(() => [
              withDirectives(
                (openBlock(),
                createElementBlock(
                  "form",
                  { class: "identity-form", "aria-busy": u.value, onSubmit: withModifiers(f, ["prevent"]) },
                  [
                    E.value
                      ? (openBlock(),
                        createElementBlock(
                          "p",
                          {
                            key: 0,
                            ref_key: "errorBox",
                            ref: T,
                            class: "identity-error",
                            role: "alert",
                            tabindex: "-1",
                          },
                          toDisplayString(E.value),
                          513,
                        ))
                      : createCommentVNode("", !0),
                    createElementVNode(
                      "fieldset",
                      { disabled: u.value || I.value },
                      [
                        w.kind === "departments"
                          ? (openBlock(),
                            createElementBlock("div", shared_qe, [
                              createElementVNode("label", null, [
                                l[17] || (l[17] = createTextVNode("部门名称", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      name: "name",
                                      "onUpdate:modelValue": l[0] || (l[0] = (r) => (n.name = r)),
                                      required: "",
                                      maxlength: "128",
                                      autofocus: "",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelText, n.name]],
                                ),
                              ]),
                              createElementVNode("label", null, [
                                l[18] || (l[18] = createTextVNode("部门编码", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      name: "code",
                                      "onUpdate:modelValue": l[1] || (l[1] = (r) => (n.code = r)),
                                      required: "",
                                      pattern: "[A-Za-z0-9_-]{1,64}",
                                      maxlength: "64",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelText, n.code]],
                                ),
                                l[19] || (l[19] = createElementVNode("small", null, "字母、数字、下划线或短横线", -1)),
                              ]),
                              createElementVNode("label", null, [
                                l[21] || (l[21] = createTextVNode("上级部门", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "select",
                                    {
                                      name: "parentId",
                                      "onUpdate:modelValue": l[2] || (l[2] = (r) => (n.parentId = r)),
                                    },
                                    [
                                      l[20] ||
                                        (l[20] = createElementVNode("option", { value: null }, "无（顶级部门）", -1)),
                                      (openBlock(!0),
                                      createElementBlock(
                                        Fragment,
                                        null,
                                        renderList(
                                          w.data.departments.filter(
                                            (r) => r.id !== w.record?.id && r.status === "ACTIVE",
                                          ),
                                          (r) => (
                                            openBlock(),
                                            createElementBlock(
                                              "option",
                                              { key: r.id, value: r.id },
                                              toDisplayString(r.name),
                                              9,
                                              shared_Be,
                                            )
                                          ),
                                        ),
                                        128,
                                      )),
                                    ],
                                    512,
                                  ),
                                  [[vModelSelect, n.parentId]],
                                ),
                              ]),
                              createElementVNode("label", null, [
                                l[23] || (l[23] = createTextVNode("部门总监", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "select",
                                    {
                                      name: "managerEmployeeId",
                                      "onUpdate:modelValue": l[3] || (l[3] = (r) => (n.managerEmployeeId = r)),
                                    },
                                    [
                                      l[22] || (l[22] = createElementVNode("option", { value: null }, "暂不指定", -1)),
                                      (openBlock(!0),
                                      createElementBlock(
                                        Fragment,
                                        null,
                                        renderList(
                                          _.value,
                                          (r) => (
                                            openBlock(),
                                            createElementBlock(
                                              "option",
                                              { key: r.id, value: r.id },
                                              toDisplayString(r.displayName) +
                                                "（" +
                                                toDisplayString(r.username) +
                                                "）",
                                              9,
                                              shared_Le,
                                            )
                                          ),
                                        ),
                                        128,
                                      )),
                                    ],
                                    512,
                                  ),
                                  [[vModelSelect, n.managerEmployeeId]],
                                ),
                              ]),
                              createElementVNode("label", null, [
                                l[24] || (l[24] = createTextVNode("排序", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      name: "sortOrder",
                                      "onUpdate:modelValue": l[4] || (l[4] = (r) => (n.sortOrder = r)),
                                      type: "number",
                                      min: "0",
                                      step: "1",
                                      required: "",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelText, n.sortOrder, void 0, { number: !0 }]],
                                ),
                              ]),
                            ]))
                          : createCommentVNode("", !0),
                        w.kind === "employees"
                          ? (openBlock(),
                            createElementBlock("div", shared_Fe, [
                              createElementVNode("label", null, [
                                l[25] || (l[25] = createTextVNode("姓名", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      name: "displayName",
                                      "onUpdate:modelValue": l[5] || (l[5] = (r) => (n.displayName = r)),
                                      required: "",
                                      maxlength: "128",
                                      autofocus: "",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelText, n.displayName]],
                                ),
                              ]),
                              createElementVNode("label", null, [
                                l[26] || (l[26] = createTextVNode("内部账号", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      name: "username",
                                      "onUpdate:modelValue": l[6] || (l[6] = (r) => (n.username = r)),
                                      required: "",
                                      pattern: "[A-Za-z0-9_.@+\\-]{1,128}",
                                      maxlength: "128",
                                      autocomplete: "off",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelText, n.username]],
                                ),
                              ]),
                              createElementVNode("label", null, [
                                l[28] || (l[28] = createTextVNode("所属部门", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "select",
                                    {
                                      name: "departmentId",
                                      "onUpdate:modelValue": l[7] || (l[7] = (r) => (n.departmentId = r)),
                                      required: "",
                                    },
                                    [
                                      l[27] ||
                                        (l[27] = createElementVNode(
                                          "option",
                                          { value: "", disabled: "" },
                                          "请选择部门",
                                          -1,
                                        )),
                                      (openBlock(!0),
                                      createElementBlock(
                                        Fragment,
                                        null,
                                        renderList(
                                          w.data.departments.filter((r) => r.status === "ACTIVE"),
                                          (r) => (
                                            openBlock(),
                                            createElementBlock(
                                              "option",
                                              { key: r.id, value: r.id },
                                              toDisplayString(r.name),
                                              9,
                                              shared_We,
                                            )
                                          ),
                                        ),
                                        128,
                                      )),
                                    ],
                                    512,
                                  ),
                                  [[vModelSelect, n.departmentId]],
                                ),
                              ]),
                              w.record
                                ? createCommentVNode("", !0)
                                : (openBlock(),
                                  createElementBlock("label", shared_je, [
                                    l[29] || (l[29] = createTextVNode("临时密码", -1)),
                                    withDirectives(
                                      createElementVNode(
                                        "input",
                                        {
                                          name: "initialPassword",
                                          "onUpdate:modelValue": l[8] || (l[8] = (r) => (n.initialPassword = r)),
                                          type: "password",
                                          required: "",
                                          minlength: "8",
                                          maxlength: "72",
                                          autocomplete: "new-password",
                                        },
                                        null,
                                        512,
                                      ),
                                      [[vModelText, n.initialPassword]],
                                    ),
                                    l[30] ||
                                      (l[30] = createElementVNode(
                                        "small",
                                        null,
                                        "至少 8 个字符；员工首次登录须自行修改。",
                                        -1,
                                      )),
                                    createVNode(Ie, { password: n.initialPassword }, null, 8, ["password"]),
                                  ])),
                              createElementVNode("fieldset", shared_Ye, [
                                l[31] || (l[31] = createElementVNode("legend", null, "分配角色（至少一项）", -1)),
                                (openBlock(!0),
                                createElementBlock(
                                  Fragment,
                                  null,
                                  renderList(
                                    w.data.roles.filter((r) => r.status === "ACTIVE"),
                                    (r) => (
                                      openBlock(),
                                      createElementBlock("label", { key: r.id }, [
                                        withDirectives(
                                          createElementVNode(
                                            "input",
                                            {
                                              name: "roleIds",
                                              "onUpdate:modelValue": l[9] || (l[9] = (P) => (n.roleIds = P)),
                                              type: "checkbox",
                                              value: r.id,
                                            },
                                            null,
                                            8,
                                            shared_Ze,
                                          ),
                                          [[vModelCheckbox, n.roleIds]],
                                        ),
                                        createTextVNode(toDisplayString(r.name), 1),
                                      ])
                                    ),
                                  ),
                                  128,
                                )),
                              ]),
                            ]))
                          : createCommentVNode("", !0),
                        w.kind === "roles"
                          ? (openBlock(),
                            createElementBlock("div", shared_Ge, [
                              createElementVNode("label", null, [
                                l[32] || (l[32] = createTextVNode("角色名称", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      name: "name",
                                      "onUpdate:modelValue": l[10] || (l[10] = (r) => (n.name = r)),
                                      required: "",
                                      maxlength: "128",
                                      autofocus: "",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelText, n.name]],
                                ),
                              ]),
                              createElementVNode("label", null, [
                                l[33] || (l[33] = createTextVNode("角色编码", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      name: "code",
                                      "onUpdate:modelValue": l[11] || (l[11] = (r) => (n.code = r)),
                                      disabled: w.record && "systemRole" in w.record && w.record.systemRole,
                                      required: "",
                                      pattern: "[A-Z][A-Z0-9_]{0,63}",
                                      maxlength: "64",
                                    },
                                    null,
                                    8,
                                    shared_Je,
                                  ),
                                  [[vModelText, n.code]],
                                ),
                                l[34] ||
                                  (l[34] = createElementVNode("small", null, "大写字母开头，支持数字和下划线。", -1)),
                              ]),
                              createElementVNode("label", shared_He, [
                                l[35] || (l[35] = createTextVNode("职责说明", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "textarea",
                                    {
                                      name: "description",
                                      "onUpdate:modelValue": l[12] || (l[12] = (r) => (n.description = r)),
                                      maxlength: "512",
                                      rows: "2",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelText, n.description]],
                                ),
                              ]),
                              createElementVNode("fieldset", shared_Ke, [
                                l[36] || (l[36] = createElementVNode("legend", null, "菜单与操作权限", -1)),
                                (openBlock(!0),
                                createElementBlock(
                                  Fragment,
                                  null,
                                  renderList(
                                    A.value,
                                    (r) => (
                                      openBlock(),
                                      createElementBlock("label", { key: r.id }, [
                                        withDirectives(
                                          createElementVNode(
                                            "input",
                                            {
                                              name: "permissionIds",
                                              "onUpdate:modelValue": l[13] || (l[13] = (P) => (n.permissionIds = P)),
                                              type: "checkbox",
                                              value: r.id,
                                            },
                                            null,
                                            8,
                                            shared_Qe,
                                          ),
                                          [[vModelCheckbox, n.permissionIds]],
                                        ),
                                        createTextVNode(toDisplayString(r.description), 1),
                                      ])
                                    ),
                                  ),
                                  128,
                                )),
                              ]),
                            ]))
                          : createCommentVNode("", !0),
                        createElementVNode("div", shared_Xe, [
                          createElementVNode("label", null, [
                            l[38] || (l[38] = createTextVNode("状态", -1)),
                            withDirectives(
                              createElementVNode(
                                "select",
                                { name: "status", "onUpdate:modelValue": l[14] || (l[14] = (r) => (n.status = r)) },
                                [
                                  ...(l[37] ||
                                    (l[37] = [
                                      createElementVNode("option", { value: "ACTIVE" }, "启用", -1),
                                      createElementVNode("option", { value: "DISABLED" }, "停用", -1),
                                    ])),
                                ],
                                512,
                              ),
                              [[vModelSelect, n.status]],
                            ),
                          ]),
                        ]),
                      ],
                      8,
                      shared_Me,
                    ),
                    I.value
                      ? (openBlock(),
                        createElementBlock(
                          "div",
                          {
                            key: 1,
                            ref_key: "confirmationBox",
                            ref: $,
                            class: "identity-notice",
                            role: "status",
                            tabindex: "-1",
                          },
                          [
                            createElementVNode("strong", null, "确认" + toDisplayString(O.value) + "？", 1),
                            w.kind !== "departments"
                              ? (openBlock(),
                                createElementBlock("p", shared_et, "账号或角色调整会使相关员工的旧会话失效。"))
                              : createCommentVNode("", !0),
                            n.reason.trim()
                              ? (openBlock(),
                                createElementBlock("p", shared_tt, "操作原因：" + toDisplayString(n.reason), 1))
                              : createCommentVNode("", !0),
                          ],
                          512,
                        ))
                      : createCommentVNode("", !0),
                    createElementVNode("div", shared_lt, [
                      createElementVNode(
                        "button",
                        {
                          class: "secondary-action",
                          type: "button",
                          disabled: u.value,
                          onClick: l[15] || (l[15] = (r) => (I.value ? (I.value = !1) : C("close"))),
                        },
                        toDisplayString(I.value ? "返回修改" : "取消"),
                        9,
                        shared_st,
                      ),
                      createElementVNode(
                        "button",
                        {
                          class: "primary-action",
                          type: "submit",
                          disabled: u.value || (w.kind === "employees" && !n.roleIds.length),
                        },
                        toDisplayString(u.value ? "正在保存…" : I.value ? "确认保存" : "检查并保存"),
                        9,
                        shared_at,
                      ),
                    ]),
                  ],
                  40,
                  shared_Ue,
                )),
                [[v, unref(S)]],
              ),
            ]),
            _: 1,
          },
          8,
          ["title", "close-on-press-escape", "show-close"],
        )
      );
    };
  },
});

export default IdentityEditor;
</script>
