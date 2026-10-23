<script>
/** IdentityView 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../styles/online/IdentityView.css";
import {
  defineComponent,
  createBlock,
  withCtx,
  ref,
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
  usePreferredPageSize,
  onMounted,
  normalizeClass,
  resolveDynamicComponent,
  ApiError,
  useAuthStore,
  watch,
  Transition,
  useRouter,
  normalizeStyle,
} from "../modules/runtime.js";
import { W as Te } from "../modules/workspace-page-header.js";
import { u as be } from "../modules/appearance.js";
import { P as ge } from "../modules/pagination-control.js";
import { u as ze } from "../modules/operation-message.js";
import { i as Q } from "../modules/identity-api.js";
import { _ as R } from "../modules/app-icon.js";
import { _ as Z } from "../modules/page-state.js";
import { O as Oe } from "../modules/owner-badge.js";
import { _ as re } from "../modules/component-options.js";
import IdentityEditor from "../components/identity/IdentityEditor.vue";
import EmployeeActionDialog from "../components/identity/EmployeeActionDialog.vue";
import EmployeeBatchDialog from "../components/identity/EmployeeBatchDialog.vue";
import IdentityAuditPanel from "../components/identity/IdentityAuditPanel.vue";
import {
  shared_Bt,
  shared_Lt,
  shared_Ft,
  shared_Wt,
  shared_jt,
  shared_Yt,
  shared_Zt,
  shared_Gt,
  shared_Jt,
  shared_Ht,
  shared_Kt,
  shared_Qt,
  shared_Xt,
  shared_el,
  shared_tl,
  shared_ll,
  shared_sl,
  shared_al,
  shared_nl,
  shared_ol,
  shared_il,
  shared_rl,
  shared_dl,
  shared_ul,
  shared_vl,
  shared_ml,
  shared_pl,
  shared_cl,
  shared_yl,
  shared_fl,
  shared_kl,
  shared_bl,
  shared_gl,
  shared_Il,
  shared_$l,
  shared_wl,
  shared_Cl,
  shared__l,
  shared_El,
  shared_hl,
  shared_Al,
  shared_xl,
  shared_Vl,
  shared_Sl,
  shared_Nl,
  shared_Rl,
  shared_Dl,
  shared_Tl,
  shared_zl,
  shared_Ol,
  shared_Pl,
  shared_Ul,
  shared_Ml,
  shared_ql,
  shared_Bl,
  shared_Ll,
  shared_Fl,
  shared_Wl,
  shared_jl,
  shared_Yl,
  shared_Zl,
  shared_Gl,
  shared_Jl,
  shared_Hl,
  shared_Kl,
  shared_Ql,
  shared_Xl,
  shared_es,
  shared_ts,
} from "../modules/identity-view.js";
const IdentityViewDefinition = defineComponent({
  __name: "IdentityView",
  setup(w) {
    const W = useRouter(),
      S = useAuthStore(),
      b = be(),
      C = computed(() => b.value === "linear"),
      u = ref({ departments: [], employees: [], roles: [], permissions: [] }),
      E = ref(!0),
      T = ref(""),
      $ = ref(!1),
      I = ze(),
      n = ref("employees"),
      O = ref(""),
      _ = ref(""),
      A = ref(""),
      f = ref(1),
      d = usePreferredPageSize();
    function l(y, t) {
      ((f.value = y + 1), (d.value = t));
    }
    const k = ref("table"),
      v = ref(""),
      r = ref(),
      P = ref(),
      Y = ref(!1),
      $e = [
        { key: "employees", label: "员工账号" },
        { key: "departments", label: "部门架构" },
        { key: "roles", label: "角色权限" },
        { key: "audit", label: "操作记录" },
      ],
      se = (y) => u.value.departments.find((t) => t.id === y)?.name || "—",
      we = (y) => u.value.employees.find((t) => t.id === y)?.displayName || "未指定",
      de = (y) =>
        u.value.roles
          .filter((t) => y.includes(t.id))
          .map((t) => t.name)
          .join("、") || "未分配角色";
    function ue(y) {
      const t = new Set([y]);
      function U(a) {
        for (const p of u.value.departments.filter((M) => M.parentId === a && !t.has(M.id))) (t.add(p.id), U(p.id));
      }
      return (U(y), t);
    }
    const Ce = (y) => {
        const t = ue(y);
        return u.value.employees.filter((U) => t.has(U.departmentId)).length;
      },
      J = computed(() => {
        const y = _.value ? ue(_.value) : null,
          t = O.value.trim().toLowerCase();
        return u.value.employees.filter(
          (U) =>
            (!y || y.has(U.departmentId)) &&
            (!A.value || U.status === A.value) &&
            (U.username + " " + U.displayName).toLowerCase().includes(t),
        );
      });
    watch(J, (y) => {
      f.value = Math.min(f.value, Math.max(1, Math.ceil(y.length / d.value)));
    });
    const ve = computed(() => J.value.slice((f.value - 1) * d.value, f.value * d.value)),
      X = computed(() => {
        const y = [];
        function t(U, a) {
          for (const p of u.value.departments
            .filter((M) => M.parentId === U)
            .sort((M, he) => M.sortOrder - he.sortOrder))
            (y.push({ department: p, depth: a }), t(p.id, a + 1));
        }
        return (t(null, 0), y);
      }),
      z = computed(
        () =>
          u.value.roles.find((y) => y.id === v.value) ?? u.value.roles.find((y) => !y.systemRole) ?? u.value.roles[0],
      ),
      _e = computed(() =>
        [
          { name: "工作空间", icon: "home", items: u.value.permissions.filter((t) => t.code.startsWith("workspace:")) },
          { name: "项目协作", icon: "folder", items: u.value.permissions.filter((t) => t.code.startsWith("project:")) },
          {
            name: "共享资源",
            icon: "layers",
            items: u.value.permissions.filter((t) => t.code.startsWith("resource:")),
          },
          {
            name: "组织信息",
            icon: "users",
            items: u.value.permissions.filter((t) => t.code.startsWith("identity:") && t.code !== "identity:manage"),
          },
          {
            name: "组织治理",
            icon: "shield",
            items: u.value.permissions.filter((t) => t.code === "identity:manage" || /^(audit|template):/.test(t.code)),
          },
          {
            name: "其他权限",
            icon: "settings",
            items: u.value.permissions.filter(
              (t) => !/^(workspace|project|resource|identity|audit|template):/.test(t.code),
            ),
          },
        ].filter((t) => t.items.length),
      );
    async function H() {
      ((E.value = !0), (T.value = ""), ($.value = !1));
      try {
        u.value = await Q.overview();
      } catch (y) {
        if (y instanceof ApiError && y.status === 401) {
          (S.clearSession(), await W.replace({ name: "login", query: { reason: "expired" } }));
          return;
        }
        (($.value = y instanceof ApiError && y.status === 403),
          (T.value = y instanceof ApiError ? y.message : "暂时无法连接身份服务，请检查网络后重试。"));
      } finally {
        E.value = !1;
      }
    }
    async function ae() {
      ((r.value = void 0), (P.value = void 0), (Y.value = !1), (I.value = "已保存。"), await H());
    }
    function me() {
      ((O.value = ""), (_.value = ""), (A.value = ""), (f.value = 1));
    }
    function Ee(y) {
      ((n.value = y), me(), (I.value = ""));
    }
    return (
      onMounted(H),
      (y, t) => {
        const U = resolveComponent("el-popover");
        return (
          openBlock(),
          createElementBlock(
            "div",
            { class: normalizeClass(["page-wrap identity-page", { "management-document": C.value }]) },
            [
              C.value
                ? (openBlock(),
                  createBlock(
                    Te,
                    { key: 0, title: "组织与权限", subtitle: "管理组织中的人员、部门与访问范围。" },
                    {
                      actions: withCtx(() => [
                        createElementVNode(
                          "button",
                          { class: "secondary-action", disabled: E.value, onClick: H },
                          [
                            createVNode(R, { name: "refresh", size: 16 }),
                            t[18] || (t[18] = createTextVNode("刷新", -1)),
                          ],
                          8,
                          shared_Bt,
                        ),
                        !E.value && !T.value && n.value !== "audit"
                          ? (openBlock(),
                            createElementBlock(
                              "button",
                              {
                                key: 0,
                                class: "primary-action",
                                onClick:
                                  t[0] ||
                                  (t[0] = (a) =>
                                    (r.value = {
                                      kind:
                                        n.value === "employees"
                                          ? "employees"
                                          : n.value === "departments"
                                            ? "departments"
                                            : "roles",
                                    })),
                              },
                              [
                                createVNode(R, { name: "plus", size: 16 }),
                                createTextVNode(
                                  toDisplayString(
                                    n.value === "employees"
                                      ? "新建员工"
                                      : n.value === "departments"
                                        ? "新建部门"
                                        : "新建角色",
                                  ),
                                  1,
                                ),
                              ],
                            ))
                          : createCommentVNode("", !0),
                      ]),
                      _: 1,
                    },
                  ))
                : (openBlock(),
                  createElementBlock("div", shared_Lt, [
                    t[20] || (t[20] = createElementVNode("h1", null, "组织与权限", -1)),
                    createElementVNode(
                      "button",
                      { class: "secondary-action", disabled: E.value, onClick: H },
                      [createVNode(R, { name: "refresh", size: 16 }), t[19] || (t[19] = createTextVNode("刷新", -1))],
                      8,
                      shared_Ft,
                    ),
                  ])),
              E.value
                ? (openBlock(), createBlock(Z, { key: 2, kind: "loading", title: "正在读取组织信息" }))
                : T.value
                  ? (openBlock(),
                    createBlock(
                      Z,
                      {
                        key: 3,
                        kind: $.value ? "forbidden" : "error",
                        title: $.value ? "无身份管理权限" : "加载失败",
                        description: T.value,
                      },
                      {
                        default: withCtx(() => [
                          $.value
                            ? createCommentVNode("", !0)
                            : (openBlock(),
                              createElementBlock(
                                "button",
                                { key: 0, class: "secondary-action", onClick: H },
                                "重新加载",
                              )),
                        ]),
                        _: 1,
                      },
                      8,
                      ["kind", "title", "description"],
                    ))
                  : (openBlock(),
                    createElementBlock("section", shared_Wt, [
                      createElementVNode("nav", shared_jt, [
                        (openBlock(),
                        createElementBlock(
                          Fragment,
                          null,
                          renderList($e, (a) =>
                            createElementVNode(
                              "button",
                              {
                                key: a.key,
                                "aria-current": n.value === a.key ? "page" : void 0,
                                class: normalizeClass({ selected: n.value === a.key }),
                                onClick: (p) => Ee(a.key),
                              },
                              [
                                createTextVNode(toDisplayString(a.label), 1),
                                a.key !== "audit"
                                  ? (openBlock(),
                                    createElementBlock("span", shared_Zt, toDisplayString(u.value[a.key].length), 1))
                                  : createCommentVNode("", !0),
                              ],
                              10,
                              shared_Yt,
                            ),
                          ),
                          64,
                        )),
                      ]),
                      createVNode(
                        Transition,
                        { name: "workspace-tab", mode: "out-in" },
                        {
                          default: withCtx(() => [
                            (openBlock(),
                            createElementBlock("div", { key: n.value, class: "org-tab-content" }, [
                              n.value === "employees" || n.value === "departments"
                                ? (openBlock(),
                                  createElementBlock("div", shared_Gt, [
                                    createElementVNode("aside", shared_Jt, [
                                      createElementVNode("div", shared_Ht, [
                                        createElementVNode(
                                          "h2",
                                          null,
                                          toDisplayString(n.value === "employees" ? "部门筛选" : "层级关系"),
                                          1,
                                        ),
                                        createElementVNode(
                                          "small",
                                          null,
                                          toDisplayString(
                                            n.value === "employees"
                                              ? "含下级部门"
                                              : u.value.departments.length + " 个部门",
                                          ),
                                          1,
                                        ),
                                      ]),
                                      createElementVNode("nav", shared_Kt, [
                                        n.value === "employees"
                                          ? (openBlock(),
                                            createElementBlock(
                                              "button",
                                              {
                                                key: 0,
                                                class: normalizeClass(["org-tree-item", { selected: !_.value }]),
                                                "aria-current": _.value ? void 0 : "true",
                                                onClick:
                                                  t[1] ||
                                                  (t[1] = (a) => {
                                                    ((_.value = ""), (f.value = 1));
                                                  }),
                                              },
                                              [
                                                createVNode(R, { name: "users", size: 17 }),
                                                t[21] || (t[21] = createElementVNode("span", null, "全部员工", -1)),
                                                createElementVNode(
                                                  "small",
                                                  null,
                                                  toDisplayString(u.value.employees.length),
                                                  1,
                                                ),
                                              ],
                                              10,
                                              shared_Qt,
                                            ))
                                          : createCommentVNode("", !0),
                                        (openBlock(!0),
                                        createElementBlock(
                                          Fragment,
                                          null,
                                          renderList(
                                            X.value,
                                            ({ department: a, depth: p }) => (
                                              openBlock(),
                                              createBlock(
                                                resolveDynamicComponent(n.value === "employees" ? "button" : "div"),
                                                {
                                                  key: a.id,
                                                  class: normalizeClass([
                                                    "org-tree-item",
                                                    { selected: n.value === "employees" && _.value === a.id },
                                                  ]),
                                                  style: normalizeStyle({ "--depth": Math.min(p, 3) }),
                                                  "aria-current":
                                                    n.value === "employees" && _.value === a.id ? "true" : void 0,
                                                  onClick: (M) =>
                                                    n.value === "employees" && ((_.value = a.id), (f.value = 1)),
                                                },
                                                {
                                                  default: withCtx(() => [
                                                    createVNode(
                                                      R,
                                                      { name: p ? "folder" : "building", size: 17 },
                                                      null,
                                                      8,
                                                      ["name"],
                                                    ),
                                                    createElementVNode("span", null, toDisplayString(a.name), 1),
                                                    createElementVNode("small", null, toDisplayString(Ce(a.id)), 1),
                                                  ]),
                                                  _: 2,
                                                },
                                                1032,
                                                ["class", "style", "aria-current", "onClick"],
                                              )
                                            ),
                                          ),
                                          128,
                                        )),
                                      ]),
                                    ]),
                                    n.value === "employees"
                                      ? (openBlock(),
                                        createElementBlock("section", shared_Xt, [
                                          createElementVNode("div", shared_el, [
                                            createElementVNode("div", shared_tl, [
                                              createElementVNode("label", shared_ll, [
                                                t[22] || (t[22] = createTextVNode("查找员工", -1)),
                                                createElementVNode("span", null, [
                                                  createVNode(R, { name: "search", size: 17 }),
                                                  withDirectives(
                                                    createElementVNode(
                                                      "input",
                                                      {
                                                        "onUpdate:modelValue": t[2] || (t[2] = (a) => (O.value = a)),
                                                        type: "search",
                                                        placeholder: "姓名或账号",
                                                        onInput: t[3] || (t[3] = (a) => (f.value = 1)),
                                                      },
                                                      null,
                                                      544,
                                                    ),
                                                    [[vModelText, O.value]],
                                                  ),
                                                ]),
                                              ]),
                                              createElementVNode("label", null, [
                                                t[24] || (t[24] = createTextVNode("所属部门", -1)),
                                                withDirectives(
                                                  createElementVNode(
                                                    "select",
                                                    {
                                                      "onUpdate:modelValue": t[4] || (t[4] = (a) => (_.value = a)),
                                                      onChange: t[5] || (t[5] = (a) => (f.value = 1)),
                                                    },
                                                    [
                                                      t[23] ||
                                                        (t[23] = createElementVNode(
                                                          "option",
                                                          { value: "" },
                                                          "全部部门",
                                                          -1,
                                                        )),
                                                      (openBlock(!0),
                                                      createElementBlock(
                                                        Fragment,
                                                        null,
                                                        renderList(
                                                          X.value,
                                                          ({ department: a, depth: p }) => (
                                                            openBlock(),
                                                            createElementBlock(
                                                              "option",
                                                              { key: a.id, value: a.id },
                                                              toDisplayString("　".repeat(p) + a.name),
                                                              9,
                                                              shared_sl,
                                                            )
                                                          ),
                                                        ),
                                                        128,
                                                      )),
                                                    ],
                                                    544,
                                                  ),
                                                  [[vModelSelect, _.value]],
                                                ),
                                              ]),
                                              createElementVNode("label", null, [
                                                t[26] || (t[26] = createTextVNode("账号状态", -1)),
                                                withDirectives(
                                                  createElementVNode(
                                                    "select",
                                                    {
                                                      "onUpdate:modelValue": t[6] || (t[6] = (a) => (A.value = a)),
                                                      onChange: t[7] || (t[7] = (a) => (f.value = 1)),
                                                    },
                                                    [
                                                      ...(t[25] ||
                                                        (t[25] = [
                                                          createElementVNode("option", { value: "" }, "全部状态", -1),
                                                          createElementVNode("option", { value: "ACTIVE" }, "启用", -1),
                                                          createElementVNode(
                                                            "option",
                                                            { value: "DISABLED" },
                                                            "停用",
                                                            -1,
                                                          ),
                                                        ])),
                                                    ],
                                                    544,
                                                  ),
                                                  [[vModelSelect, A.value]],
                                                ),
                                              ]),
                                              createElementVNode(
                                                "button",
                                                { class: "identity-link", onClick: me },
                                                "清除",
                                              ),
                                            ]),
                                            createElementVNode("div", shared_al, [
                                              createElementVNode(
                                                "button",
                                                {
                                                  class: "secondary-action",
                                                  onClick: t[8] || (t[8] = (a) => (Y.value = !0)),
                                                },
                                                "批量创建",
                                              ),
                                              C.value
                                                ? createCommentVNode("", !0)
                                                : (openBlock(),
                                                  createElementBlock(
                                                    "button",
                                                    {
                                                      key: 0,
                                                      class: "primary-action",
                                                      onClick:
                                                        t[9] || (t[9] = (a) => (r.value = { kind: "employees" })),
                                                    },
                                                    [
                                                      createVNode(R, { name: "plus", size: 17 }),
                                                      t[27] || (t[27] = createTextVNode("新建员工", -1)),
                                                    ],
                                                  )),
                                            ]),
                                          ]),
                                          createElementVNode("div", shared_nl, [
                                            createElementVNode("span", null, [
                                              t[28] || (t[28] = createTextVNode("共 ", -1)),
                                              createElementVNode("strong", null, toDisplayString(J.value.length), 1),
                                              t[29] || (t[29] = createTextVNode(" 位员工", -1)),
                                            ]),
                                            createElementVNode("div", shared_ol, [
                                              createElementVNode(
                                                "button",
                                                {
                                                  "aria-label": "表格视图",
                                                  "aria-pressed": k.value === "table",
                                                  onClick: t[10] || (t[10] = (a) => (k.value = "table")),
                                                },
                                                [createVNode(R, { name: "list", size: 18 })],
                                                8,
                                                shared_il,
                                              ),
                                              createElementVNode(
                                                "button",
                                                {
                                                  "aria-label": "卡片视图",
                                                  "aria-pressed": k.value === "cards",
                                                  onClick: t[11] || (t[11] = (a) => (k.value = "cards")),
                                                },
                                                [createVNode(R, { name: "grid", size: 18 })],
                                                8,
                                                shared_rl,
                                              ),
                                            ]),
                                          ]),
                                          J.value.length
                                            ? k.value === "table"
                                              ? (openBlock(),
                                                createElementBlock("div", shared_dl, [
                                                  createElementVNode("table", shared_ul, [
                                                    t[31] ||
                                                      (t[31] = createElementVNode(
                                                        "thead",
                                                        null,
                                                        [
                                                          createElementVNode("tr", null, [
                                                            createElementVNode("th", { scope: "col" }, "员工 / 账号"),
                                                            createElementVNode("th", { scope: "col" }, "所属部门"),
                                                            createElementVNode("th", { scope: "col" }, "角色"),
                                                            createElementVNode("th", { scope: "col" }, "状态"),
                                                            createElementVNode("th", { scope: "col" }, "操作"),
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
                                                          ve.value,
                                                          (a) => (
                                                            openBlock(),
                                                            createElementBlock(
                                                              "tr",
                                                              { key: a.id, class: "employee-row" },
                                                              [
                                                                createElementVNode("td", null, [
                                                                  createElementVNode("div", shared_vl, [
                                                                    createElementVNode(
                                                                      "span",
                                                                      shared_ml,
                                                                      toDisplayString(
                                                                        Array.from(a.displayName.trim())[0] || "员",
                                                                      ),
                                                                      1,
                                                                    ),
                                                                    createElementVNode("div", null, [
                                                                      createElementVNode(
                                                                        "strong",
                                                                        null,
                                                                        toDisplayString(a.displayName),
                                                                        1,
                                                                      ),
                                                                      createElementVNode(
                                                                        "small",
                                                                        null,
                                                                        toDisplayString(a.username),
                                                                        1,
                                                                      ),
                                                                      a.passwordChangeRequired
                                                                        ? (openBlock(),
                                                                          createElementBlock(
                                                                            "small",
                                                                            shared_pl,
                                                                            "待修改临时密码",
                                                                          ))
                                                                        : createCommentVNode("", !0),
                                                                    ]),
                                                                  ]),
                                                                ]),
                                                                createElementVNode(
                                                                  "td",
                                                                  null,
                                                                  toDisplayString(se(a.departmentId)),
                                                                  1,
                                                                ),
                                                                createElementVNode("td", null, [
                                                                  createElementVNode(
                                                                    "span",
                                                                    shared_cl,
                                                                    toDisplayString(de(a.roleIds)),
                                                                    1,
                                                                  ),
                                                                ]),
                                                                createElementVNode("td", null, [
                                                                  createElementVNode(
                                                                    "span",
                                                                    {
                                                                      class: normalizeClass([
                                                                        "identity-status",
                                                                        { disabled: a.status === "DISABLED" },
                                                                      ]),
                                                                    },
                                                                    [
                                                                      t[30] ||
                                                                        (t[30] = createElementVNode(
                                                                          "i",
                                                                          null,
                                                                          null,
                                                                          -1,
                                                                        )),
                                                                      createTextVNode(
                                                                        toDisplayString(
                                                                          a.status === "ACTIVE" ? "启用" : "停用",
                                                                        ),
                                                                        1,
                                                                      ),
                                                                    ],
                                                                    2,
                                                                  ),
                                                                ]),
                                                                createElementVNode("td", null, [
                                                                  createElementVNode("div", shared_yl, [
                                                                    createElementVNode(
                                                                      "button",
                                                                      {
                                                                        class: "identity-link",
                                                                        onClick: (p) =>
                                                                          (r.value = { kind: "employees", record: a }),
                                                                      },
                                                                      "编辑资料",
                                                                      8,
                                                                      shared_fl,
                                                                    ),
                                                                    createVNode(
                                                                      U,
                                                                      {
                                                                        placement: "bottom-end",
                                                                        trigger: "click",
                                                                        width: 172,
                                                                      },
                                                                      {
                                                                        reference: withCtx(() => [
                                                                          createElementVNode(
                                                                            "button",
                                                                            {
                                                                              class: "secondary-action employee-more",
                                                                              "aria-label":
                                                                                a.displayName + "的账号操作",
                                                                            },
                                                                            [
                                                                              createVNode(R, {
                                                                                name: "more",
                                                                                size: 16,
                                                                              }),
                                                                            ],
                                                                            8,
                                                                            shared_kl,
                                                                          ),
                                                                        ]),
                                                                        default: withCtx(() => [
                                                                          createElementVNode("div", shared_bl, [
                                                                            a.id !== unref(S).user?.id
                                                                              ? (openBlock(),
                                                                                createElementBlock(
                                                                                  "button",
                                                                                  {
                                                                                    key: 0,
                                                                                    class: "identity-link",
                                                                                    onClick: (p) =>
                                                                                      (P.value = {
                                                                                        employee: a,
                                                                                        action: "password",
                                                                                      }),
                                                                                  },
                                                                                  "重置密码",
                                                                                  8,
                                                                                  shared_gl,
                                                                                ))
                                                                              : createCommentVNode("", !0),
                                                                            createElementVNode(
                                                                              "button",
                                                                              {
                                                                                class: "identity-link",
                                                                                onClick: (p) =>
                                                                                  (P.value = {
                                                                                    employee: a,
                                                                                    action: "sessions/revoke",
                                                                                  }),
                                                                              },
                                                                              "撤销登录会话",
                                                                              8,
                                                                              shared_Il,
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
                                                            )
                                                          ),
                                                        ),
                                                        128,
                                                      )),
                                                    ]),
                                                  ]),
                                                ]))
                                              : (openBlock(),
                                                createElementBlock("div", shared_$l, [
                                                  (openBlock(!0),
                                                  createElementBlock(
                                                    Fragment,
                                                    null,
                                                    renderList(
                                                      ve.value,
                                                      (a) => (
                                                        openBlock(),
                                                        createElementBlock(
                                                          "article",
                                                          { key: a.id, class: "team-card employee-row" },
                                                          [
                                                            createElementVNode("header", null, [
                                                              createElementVNode(
                                                                "span",
                                                                shared_wl,
                                                                toDisplayString(
                                                                  Array.from(a.displayName.trim())[0] || "员",
                                                                ),
                                                                1,
                                                              ),
                                                              createElementVNode("div", null, [
                                                                createElementVNode(
                                                                  "h3",
                                                                  null,
                                                                  toDisplayString(a.displayName),
                                                                  1,
                                                                ),
                                                                createElementVNode(
                                                                  "small",
                                                                  null,
                                                                  toDisplayString(a.username),
                                                                  1,
                                                                ),
                                                              ]),
                                                              createElementVNode(
                                                                "span",
                                                                {
                                                                  class: normalizeClass([
                                                                    "identity-status",
                                                                    { disabled: a.status === "DISABLED" },
                                                                  ]),
                                                                },
                                                                [
                                                                  t[32] ||
                                                                    (t[32] = createElementVNode("i", null, null, -1)),
                                                                  createTextVNode(
                                                                    toDisplayString(
                                                                      a.status === "ACTIVE" ? "启用" : "停用",
                                                                    ),
                                                                    1,
                                                                  ),
                                                                ],
                                                                2,
                                                              ),
                                                            ]),
                                                            createElementVNode("dl", shared_Cl, [
                                                              createElementVNode("div", null, [
                                                                t[33] ||
                                                                  (t[33] = createElementVNode(
                                                                    "dt",
                                                                    null,
                                                                    "所属部门",
                                                                    -1,
                                                                  )),
                                                                createElementVNode(
                                                                  "dd",
                                                                  null,
                                                                  toDisplayString(se(a.departmentId)),
                                                                  1,
                                                                ),
                                                              ]),
                                                              createElementVNode("div", null, [
                                                                t[34] ||
                                                                  (t[34] = createElementVNode(
                                                                    "dt",
                                                                    null,
                                                                    "分配角色",
                                                                    -1,
                                                                  )),
                                                                createElementVNode(
                                                                  "dd",
                                                                  null,
                                                                  toDisplayString(de(a.roleIds)),
                                                                  1,
                                                                ),
                                                              ]),
                                                            ]),
                                                            a.passwordChangeRequired
                                                              ? (openBlock(),
                                                                createElementBlock(
                                                                  "small",
                                                                  shared__l,
                                                                  "待修改临时密码",
                                                                ))
                                                              : createCommentVNode("", !0),
                                                            createElementVNode("footer", null, [
                                                              createElementVNode(
                                                                "button",
                                                                {
                                                                  class: "identity-link",
                                                                  onClick: (p) =>
                                                                    (r.value = { kind: "employees", record: a }),
                                                                },
                                                                "编辑资料",
                                                                8,
                                                                shared_El,
                                                              ),
                                                              createVNode(
                                                                U,
                                                                {
                                                                  placement: "bottom-end",
                                                                  trigger: "click",
                                                                  width: 172,
                                                                },
                                                                {
                                                                  reference: withCtx(() => [
                                                                    createElementVNode(
                                                                      "button",
                                                                      {
                                                                        class: "secondary-action employee-more",
                                                                        "aria-label": a.displayName + "的账号操作",
                                                                      },
                                                                      [createVNode(R, { name: "more", size: 16 })],
                                                                      8,
                                                                      shared_hl,
                                                                    ),
                                                                  ]),
                                                                  default: withCtx(() => [
                                                                    createElementVNode("div", shared_Al, [
                                                                      a.id !== unref(S).user?.id
                                                                        ? (openBlock(),
                                                                          createElementBlock(
                                                                            "button",
                                                                            {
                                                                              key: 0,
                                                                              class: "identity-link",
                                                                              onClick: (p) =>
                                                                                (P.value = {
                                                                                  employee: a,
                                                                                  action: "password",
                                                                                }),
                                                                            },
                                                                            "重置密码",
                                                                            8,
                                                                            shared_xl,
                                                                          ))
                                                                        : createCommentVNode("", !0),
                                                                      createElementVNode(
                                                                        "button",
                                                                        {
                                                                          class: "identity-link",
                                                                          onClick: (p) =>
                                                                            (P.value = {
                                                                              employee: a,
                                                                              action: "sessions/revoke",
                                                                            }),
                                                                        },
                                                                        "撤销登录会话",
                                                                        8,
                                                                        shared_Vl,
                                                                      ),
                                                                    ]),
                                                                  ]),
                                                                  _: 2,
                                                                },
                                                                1024,
                                                              ),
                                                            ]),
                                                          ],
                                                        )
                                                      ),
                                                    ),
                                                    128,
                                                  )),
                                                ]))
                                            : (openBlock(),
                                              createBlock(Z, {
                                                key: 0,
                                                kind: "empty",
                                                title: "暂无符合条件的员工",
                                                compact: "",
                                              })),
                                          J.value.length
                                            ? (openBlock(),
                                              createBlock(
                                                ge,
                                                {
                                                  key: 3,
                                                  page: f.value - 1,
                                                  "page-size": unref(d),
                                                  total: J.value.length,
                                                  busy: E.value,
                                                  onChange: l,
                                                },
                                                null,
                                                8,
                                                ["page", "page-size", "total", "busy"],
                                              ))
                                            : createCommentVNode("", !0),
                                        ]))
                                      : (openBlock(),
                                        createElementBlock("section", shared_Sl, [
                                          createElementVNode("div", shared_Nl, [
                                            t[36] || (t[36] = createElementVNode("h2", null, "部门明细", -1)),
                                            C.value
                                              ? createCommentVNode("", !0)
                                              : (openBlock(),
                                                createElementBlock(
                                                  "button",
                                                  {
                                                    key: 0,
                                                    class: "primary-action",
                                                    onClick:
                                                      t[12] || (t[12] = (a) => (r.value = { kind: "departments" })),
                                                  },
                                                  [
                                                    createVNode(R, { name: "plus", size: 17 }),
                                                    t[35] || (t[35] = createTextVNode("新建部门", -1)),
                                                  ],
                                                )),
                                          ]),
                                          X.value.length
                                            ? (openBlock(),
                                              createElementBlock("div", shared_Rl, [
                                                createElementVNode("table", shared_Dl, [
                                                  t[38] ||
                                                    (t[38] = createElementVNode(
                                                      "thead",
                                                      null,
                                                      [
                                                        createElementVNode("tr", null, [
                                                          createElementVNode("th", { scope: "col" }, "部门名称"),
                                                          createElementVNode("th", { scope: "col" }, "编码"),
                                                          createElementVNode("th", { scope: "col" }, "负责人"),
                                                          createElementVNode("th", { scope: "col" }, "直属员工"),
                                                          createElementVNode("th", { scope: "col" }, "状态"),
                                                          createElementVNode("th", { scope: "col" }, "操作"),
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
                                                        X.value,
                                                        ({ department: a, depth: p }) => (
                                                          openBlock(),
                                                          createElementBlock("tr", { key: a.id }, [
                                                            createElementVNode("td", null, [
                                                              createElementVNode(
                                                                "div",
                                                                {
                                                                  class: "org-dept-name",
                                                                  style: normalizeStyle({ "--depth": Math.min(p, 3) }),
                                                                },
                                                                [
                                                                  createVNode(
                                                                    R,
                                                                    { name: p ? "folder" : "building", size: 17 },
                                                                    null,
                                                                    8,
                                                                    ["name"],
                                                                  ),
                                                                  createElementVNode("div", null, [
                                                                    createElementVNode(
                                                                      "strong",
                                                                      null,
                                                                      toDisplayString(a.name),
                                                                      1,
                                                                    ),
                                                                    createElementVNode(
                                                                      "small",
                                                                      null,
                                                                      toDisplayString(
                                                                        a.parentId
                                                                          ? "上级：" + se(a.parentId)
                                                                          : "顶级组织",
                                                                      ),
                                                                      1,
                                                                    ),
                                                                  ]),
                                                                ],
                                                                4,
                                                              ),
                                                            ]),
                                                            createElementVNode("td", null, [
                                                              createElementVNode(
                                                                "span",
                                                                shared_Tl,
                                                                toDisplayString(a.code),
                                                                1,
                                                              ),
                                                            ]),
                                                            createElementVNode("td", null, [
                                                              createVNode(
                                                                Oe,
                                                                {
                                                                  name: a.managerEmployeeId
                                                                    ? we(a.managerEmployeeId)
                                                                    : void 0,
                                                                },
                                                                null,
                                                                8,
                                                                ["name"],
                                                              ),
                                                            ]),
                                                            createElementVNode(
                                                              "td",
                                                              null,
                                                              toDisplayString(
                                                                u.value.employees.filter((M) => M.departmentId === a.id)
                                                                  .length,
                                                              ) + " 人",
                                                              1,
                                                            ),
                                                            createElementVNode("td", null, [
                                                              createElementVNode(
                                                                "span",
                                                                {
                                                                  class: normalizeClass([
                                                                    "identity-status",
                                                                    { disabled: a.status === "DISABLED" },
                                                                  ]),
                                                                },
                                                                [
                                                                  t[37] ||
                                                                    (t[37] = createElementVNode("i", null, null, -1)),
                                                                  createTextVNode(
                                                                    toDisplayString(
                                                                      a.status === "ACTIVE" ? "启用" : "停用",
                                                                    ),
                                                                    1,
                                                                  ),
                                                                ],
                                                                2,
                                                              ),
                                                            ]),
                                                            createElementVNode("td", null, [
                                                              createElementVNode(
                                                                "button",
                                                                {
                                                                  class: "identity-link",
                                                                  "aria-label": "编辑" + a.name,
                                                                  onClick: (M) =>
                                                                    (r.value = { kind: "departments", record: a }),
                                                                },
                                                                "编辑",
                                                                8,
                                                                shared_zl,
                                                              ),
                                                            ]),
                                                          ])
                                                        ),
                                                      ),
                                                      128,
                                                    )),
                                                  ]),
                                                ]),
                                              ]))
                                            : (openBlock(),
                                              createBlock(Z, {
                                                key: 0,
                                                kind: "empty",
                                                title: "尚未建立部门",
                                                compact: "",
                                              })),
                                        ])),
                                  ]))
                                : n.value === "roles"
                                  ? (openBlock(),
                                    createElementBlock("div", shared_Ol, [
                                      createElementVNode("aside", shared_Pl, [
                                        createElementVNode("div", shared_Ul, [
                                          t[40] || (t[40] = createElementVNode("h2", null, "角色列表", -1)),
                                          C.value
                                            ? createCommentVNode("", !0)
                                            : (openBlock(),
                                              createElementBlock(
                                                "button",
                                                {
                                                  key: 0,
                                                  class: "identity-link",
                                                  "aria-label": "新建角色",
                                                  onClick: t[13] || (t[13] = (a) => (r.value = { kind: "roles" })),
                                                },
                                                [
                                                  createVNode(R, { name: "plus", size: 16 }),
                                                  t[39] || (t[39] = createTextVNode("新建", -1)),
                                                ],
                                              )),
                                        ]),
                                        (openBlock(),
                                        createElementBlock(
                                          Fragment,
                                          null,
                                          renderList(
                                            [!0, !1],
                                            (a) => (
                                              openBlock(),
                                              createElementBlock(
                                                Fragment,
                                                { key: String(a) },
                                                [
                                                  createElementVNode(
                                                    "h3",
                                                    shared_Ml,
                                                    toDisplayString(a ? "系统预设" : "自定义角色"),
                                                    1,
                                                  ),
                                                  createElementVNode("div", shared_ql, [
                                                    (openBlock(!0),
                                                    createElementBlock(
                                                      Fragment,
                                                      null,
                                                      renderList(
                                                        u.value.roles.filter((p) => p.systemRole === a),
                                                        (p) => (
                                                          openBlock(),
                                                          createElementBlock(
                                                            "button",
                                                            {
                                                              key: p.id,
                                                              class: normalizeClass([
                                                                "org-role-select",
                                                                { selected: z.value?.id === p.id },
                                                              ]),
                                                              "aria-current": z.value?.id === p.id ? "true" : void 0,
                                                              onClick: (M) => (v.value = p.id),
                                                            },
                                                            [
                                                              createElementVNode("span", shared_Ll, [
                                                                createVNode(
                                                                  R,
                                                                  { name: a ? "shield" : "user", size: 18 },
                                                                  null,
                                                                  8,
                                                                  ["name"],
                                                                ),
                                                              ]),
                                                              createElementVNode("span", null, [
                                                                createElementVNode(
                                                                  "strong",
                                                                  null,
                                                                  toDisplayString(p.name),
                                                                  1,
                                                                ),
                                                                createElementVNode(
                                                                  "small",
                                                                  null,
                                                                  toDisplayString(
                                                                    u.value.employees.filter((M) =>
                                                                      M.roleIds.includes(p.id),
                                                                    ).length,
                                                                  ) +
                                                                    " 位员工 · " +
                                                                    toDisplayString(
                                                                      p.status === "ACTIVE" ? "启用" : "停用",
                                                                    ),
                                                                  1,
                                                                ),
                                                              ]),
                                                              createVNode(R, { name: "chevron", size: 14 }),
                                                            ],
                                                            10,
                                                            shared_Bl,
                                                          )
                                                        ),
                                                      ),
                                                      128,
                                                    )),
                                                  ]),
                                                ],
                                                64,
                                              )
                                            ),
                                          ),
                                          64,
                                        )),
                                      ]),
                                      z.value
                                        ? (openBlock(),
                                          createElementBlock("section", shared_Fl, [
                                            createElementVNode("div", shared_Wl, [
                                              createElementVNode("div", null, [
                                                createElementVNode("div", shared_jl, [
                                                  createElementVNode(
                                                    "span",
                                                    shared_Yl,
                                                    toDisplayString(z.value.systemRole ? "系统预设" : "自定义角色"),
                                                    1,
                                                  ),
                                                  createElementVNode(
                                                    "span",
                                                    {
                                                      class: normalizeClass([
                                                        "identity-status",
                                                        { disabled: z.value.status === "DISABLED" },
                                                      ]),
                                                    },
                                                    [
                                                      t[41] || (t[41] = createElementVNode("i", null, null, -1)),
                                                      createTextVNode(
                                                        toDisplayString(z.value.status === "ACTIVE" ? "启用" : "停用"),
                                                        1,
                                                      ),
                                                    ],
                                                    2,
                                                  ),
                                                  z.value.importantRole
                                                    ? (openBlock(), createElementBlock("span", shared_Zl, "重要角色"))
                                                    : createCommentVNode("", !0),
                                                ]),
                                                createElementVNode("h2", null, toDisplayString(z.value.name), 1),
                                                z.value.description
                                                  ? (openBlock(),
                                                    createElementBlock(
                                                      "p",
                                                      shared_Gl,
                                                      toDisplayString(z.value.description),
                                                      1,
                                                    ))
                                                  : createCommentVNode("", !0),
                                                createElementVNode("span", shared_Jl, toDisplayString(z.value.code), 1),
                                              ]),
                                              createElementVNode(
                                                "button",
                                                {
                                                  class: "secondary-action",
                                                  "aria-label": "编辑" + z.value.name,
                                                  onClick:
                                                    t[14] ||
                                                    (t[14] = (a) => (r.value = { kind: "roles", record: z.value })),
                                                },
                                                "编辑角色",
                                                8,
                                                shared_Hl,
                                              ),
                                            ]),
                                            createElementVNode("div", shared_Kl, [
                                              t[42] || (t[42] = createElementVNode("h3", null, "菜单与操作权限", -1)),
                                              createElementVNode(
                                                "span",
                                                null,
                                                toDisplayString(z.value.permissionIds.length) + " 项已授予",
                                                1,
                                              ),
                                            ]),
                                            createElementVNode("div", shared_Ql, [
                                              (openBlock(!0),
                                              createElementBlock(
                                                Fragment,
                                                null,
                                                renderList(
                                                  _e.value,
                                                  (a) => (
                                                    openBlock(),
                                                    createElementBlock(
                                                      "section",
                                                      { key: a.name, class: "org-permission-group" },
                                                      [
                                                        createElementVNode("h4", null, [
                                                          createVNode(R, { name: a.icon, size: 17 }, null, 8, ["name"]),
                                                          createTextVNode(toDisplayString(a.name), 1),
                                                        ]),
                                                        (openBlock(!0),
                                                        createElementBlock(
                                                          Fragment,
                                                          null,
                                                          renderList(
                                                            a.items,
                                                            (p) => (
                                                              openBlock(),
                                                              createElementBlock(
                                                                "div",
                                                                {
                                                                  key: p.id,
                                                                  class: normalizeClass([
                                                                    "org-permission-row",
                                                                    { granted: z.value.permissionIds.includes(p.id) },
                                                                  ]),
                                                                },
                                                                [
                                                                  createElementVNode("span", shared_Xl, [
                                                                    z.value.permissionIds.includes(p.id)
                                                                      ? (openBlock(),
                                                                        createBlock(R, {
                                                                          key: 0,
                                                                          name: "check",
                                                                          size: 13,
                                                                        }))
                                                                      : (openBlock(),
                                                                        createElementBlock("span", shared_es, "—")),
                                                                  ]),
                                                                  createElementVNode("span", null, [
                                                                    createTextVNode(toDisplayString(p.description), 1),
                                                                    createElementVNode(
                                                                      "small",
                                                                      null,
                                                                      toDisplayString(p.code),
                                                                      1,
                                                                    ),
                                                                  ]),
                                                                  createElementVNode(
                                                                    "small",
                                                                    null,
                                                                    toDisplayString(
                                                                      z.value.permissionIds.includes(p.id)
                                                                        ? "已授予"
                                                                        : "未授予",
                                                                    ),
                                                                    1,
                                                                  ),
                                                                ],
                                                                2,
                                                              )
                                                            ),
                                                          ),
                                                          128,
                                                        )),
                                                      ],
                                                    )
                                                  ),
                                                ),
                                                128,
                                              )),
                                            ]),
                                          ]))
                                        : (openBlock(),
                                          createBlock(Z, {
                                            key: 1,
                                            kind: "empty",
                                            title: "尚未建立角色",
                                            compact: "",
                                          })),
                                    ]))
                                  : (openBlock(),
                                    createElementBlock("div", shared_ts, [createVNode(IdentityAuditPanel)])),
                            ])),
                          ]),
                          _: 1,
                        },
                      ),
                    ])),
              r.value
                ? (openBlock(),
                  createBlock(
                    IdentityEditor,
                    {
                      key: 5,
                      kind: r.value.kind,
                      record: r.value.record,
                      data: u.value,
                      onClose: t[15] || (t[15] = (a) => (r.value = void 0)),
                      onSaved: ae,
                    },
                    null,
                    8,
                    ["kind", "record", "data"],
                  ))
                : createCommentVNode("", !0),
              P.value
                ? (openBlock(),
                  createBlock(
                    EmployeeActionDialog,
                    {
                      key: 6,
                      employee: P.value.employee,
                      action: P.value.action,
                      onClose: t[16] || (t[16] = (a) => (P.value = void 0)),
                      onSaved: ae,
                    },
                    null,
                    8,
                    ["employee", "action"],
                  ))
                : createCommentVNode("", !0),
              Y.value
                ? (openBlock(),
                  createBlock(
                    EmployeeBatchDialog,
                    { key: 7, data: u.value, onClose: t[17] || (t[17] = (a) => (Y.value = !1)), onSaved: ae },
                    null,
                    8,
                    ["data"],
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
const IdentityView = re(IdentityViewDefinition, [["__scopeId", "data-v-e0c0e883"]]);

export default IdentityView;
</script>
