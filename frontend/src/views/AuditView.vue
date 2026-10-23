<script>
/** AuditView 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../styles/online/AuditView.css";
import {
  defineComponent,
  useAuthStore,
  ref,
  usePreferredPageSize,
  onMounted,
  createElementBlock,
  createBlock,
  withCtx,
  createElementVNode,
  createVNode,
  createTextVNode,
  toDisplayString,
  normalizeClass,
  createCommentVNode,
  unref,
  withModifiers,
  withDirectives,
  vModelText,
  vModelSelect,
  Fragment,
  renderList,
  computed,
  ApiError,
  resolveComponent,
  openBlock,
} from "../modules/runtime.js";
import { W as Ee } from "../modules/workspace-page-header.js";
import { u as Se } from "../modules/appearance.js";
import { P as Ce } from "../modules/pagination-control.js";
import { i as we } from "../modules/identity-api.js";
import { p as re } from "../modules/project-api.js";
import { u as Ae } from "../modules/workspace-api.js";
import { _ as y } from "../modules/app-icon.js";
import { _ as B } from "../modules/page-state.js";
import { _ as De } from "../modules/component-options.js";
import {
  shared_Ne,
  shared_je,
  shared_Te,
  shared__e,
  shared_Ie,
  shared_Oe,
  shared_Re,
  shared_Pe,
  shared_he,
  shared_ze,
  shared_Le,
  shared_Ve,
  shared_xe,
  shared_Me,
  shared_$e,
  shared_qe,
  shared_Ue,
  shared_Be,
  shared_Je,
  shared_Fe,
  shared_We,
  shared_Ye,
  shared_He,
  shared_Ke,
  shared_Ge,
  shared_Qe,
  shared_Xe,
  shared_Ze,
  shared_et,
  shared_tt,
  shared_lt,
  shared_at,
  shared_nt,
  shared_st,
  shared_ot,
  shared_ut,
  shared_it,
  shared_rt,
} from "../modules/audit-view.js";
const AuditViewDefinition = defineComponent({
  __name: "AuditView",
  setup(vt) {
    const de = Se(),
      f = computed(() => de.value === "linear"),
      L = useAuthStore(),
      J = computed(() => !!L.user?.roles.includes("SYSTEM_ADMIN") && L.can("identity:manage")),
      p = ref(J.value ? "identity" : "project"),
      T = ref([]),
      g = ref(""),
      F = ref(""),
      W = ref(0),
      _ = ref([]),
      u = ref(),
      V = ref(0),
      b = ref(!1),
      I = ref(""),
      Y = ref(!1),
      x = ref(""),
      A = ref(""),
      D = ref(""),
      k = ref(""),
      E = ref(""),
      ve = {
        DEPARTMENT_CREATE: "新建部门",
        DEPARTMENT_UPDATE: "调整部门",
        EMPLOYEE_CREATE: "创建员工",
        EMPLOYEE_UPDATE: "调整员工",
        ROLE_CREATE: "创建角色",
        ROLE_UPDATE: "调整角色",
        PASSWORD_RESET: "重置密码",
        PASSWORD_CHANGE: "修改密码",
        SESSION_SELF_REVOKE: "退出本人其他设备",
        SESSIONS_REVOKE: "撤销会话",
        MFA_RESET: "重置验证器",
      },
      pe = {
        name: "名称",
        code: "编码",
        displayName: "姓名",
        username: "账号",
        departmentId: "部门标识",
        roleIds: "角色",
        permissionIds: "权限",
        status: "状态",
        description: "说明",
        passwordChangeRequired: "需要修改临时密码",
        passwordChanged: "密码已变更",
        revision: "修订号",
        importantRole: "重要角色",
        systemRole: "系统角色",
        managerEmployeeId: "部门总监",
        parentId: "上级部门",
        sortOrder: "排序",
      };
    function N(a) {
      return ve[a] || Ae(a);
    }
    const me = computed(() => [...new Set(_.value.map((a) => a.action))]),
      K = computed(() => !!k.value && !!E.value && k.value > E.value),
      O = computed(() =>
        _.value.filter(
          (a) =>
            !K.value &&
            (!A.value ||
              [a.actorName, a.resourceId, a.reason, N(a.action)].some((e) =>
                (e || "").toLowerCase().includes(A.value.toLowerCase()),
              )) &&
            (!D.value || a.action === D.value) &&
            (!k.value || X(a.occurredAt) >= k.value) &&
            (!E.value || X(a.occurredAt) <= E.value),
        ),
      ),
      G = computed(() => new Set(O.value.map((a) => a.actorName || "系统")).size),
      M = usePreferredPageSize(),
      Q = ref(!1),
      H = ref();
    let $ = 0;
    function X(a) {
      const e = new Date(a);
      return (
        e.getFullYear() + "-" + String(e.getMonth() + 1).padStart(2, "0") + "-" + String(e.getDate()).padStart(2, "0")
      );
    }
    function Z(a) {
      try {
        const e = JSON.parse(a);
        return Array.isArray(e)
          ? Object.fromEntries(e.map((i, m) => ["第 " + (m + 1) + " 项", i]))
          : e && typeof e == "object"
            ? e
            : {};
      } catch {
        return {};
      }
    }
    const R = computed(() => {
      if (!u.value) return [];
      const a = Z(u.value.beforeData),
        e = Z(u.value.afterData);
      return [...new Set([...Object.keys(a), ...Object.keys(e)])]
        .filter(
          (i) =>
            !/(password|secret|token|credential)/i.test(i) || ["passwordChangeRequired", "passwordChanged"].includes(i),
        )
        .map((i) => ({
          key: i,
          name: pe[i] || i,
          before: ee(a[i]),
          after: ee(e[i]),
          changed: JSON.stringify(a[i]) !== JSON.stringify(e[i]),
        }));
    });
    function ee(a) {
      return a == null
        ? "未设置"
        : a === !0
          ? "是"
          : a === !1
            ? "否"
            : a === "ACTIVE"
              ? "启用"
              : a === "DISABLED"
                ? "停用"
                : typeof a == "object"
                  ? JSON.stringify(a)
                  : String(a);
    }
    async function te() {
      ((Y.value = !0), (x.value = ""));
      try {
        const a = await re.list(F.value, "", 0);
        ((T.value = a.items), (W.value = a.total));
      } catch (a) {
        ((T.value = []), (x.value = a instanceof ApiError ? a.message : "项目查找失败。"));
      } finally {
        Y.value = !1;
      }
    }
    async function S(a = V.value) {
      const e = ++$;
      ((b.value = !0), (I.value = ""), (_.value = []), (u.value = void 0));
      try {
        let i = [];
        if (p.value === "identity" && J.value) {
          const m = await we.logPage(a, M.value);
          ((i = m.items), (Q.value = m.hasNext), (H.value = void 0));
        } else if (g.value) {
          const m = await re.logs(g.value, a, M.value);
          ((H.value = m.total),
            (i = m.items.map((l) => ({
              ...l,
              resourceType: "project",
              resourceId: g.value,
              beforeData: JSON.stringify(l.beforeData),
              afterData: JSON.stringify(l.afterData),
            }))));
        }
        e === $ && ((_.value = i), (V.value = a));
      } catch (i) {
        e === $ && (I.value = i instanceof ApiError ? i.message : "审计记录读取失败。");
      } finally {
        e === $ && (b.value = !1);
      }
    }
    function ce(a, e) {
      ((M.value = e), S(a));
    }
    function le(a) {
      ((p.value = a), (V.value = 0), (A.value = ""), (D.value = ""), S(0));
    }
    function ye() {
      ((A.value = ""), (D.value = ""), (k.value = ""), (E.value = ""));
    }
    return (
      onMounted(() => {
        (S(0), L.can("project:read") && te());
      }),
      (a, e) => {
        const i = resolveComponent("el-drawer"),
          m = resolveComponent("el-dialog");
        return (
          openBlock(),
          createElementBlock(
            "div",
            { class: normalizeClass(["page-wrap audit-page", { "audit-document": f.value }]) },
            [
              f.value
                ? (openBlock(),
                  createBlock(
                    Ee,
                    { key: 0, title: "审计记录", subtitle: "查看操作与字段变更，追溯每一次调整。" },
                    {
                      actions: withCtx(() => [
                        createElementVNode("span", shared_Ne, [
                          createVNode(y, { name: "shield", size: 14 }),
                          e[15] || (e[15] = createTextVNode("只读记录", -1)),
                        ]),
                        createElementVNode(
                          "button",
                          {
                            class: "secondary-action",
                            type: "button",
                            disabled: b.value,
                            onClick: e[0] || (e[0] = (l) => S()),
                          },
                          [
                            createVNode(y, { name: "refresh", size: 16 }),
                            e[16] || (e[16] = createTextVNode("刷新", -1)),
                          ],
                          8,
                          shared_je,
                        ),
                      ]),
                      _: 1,
                    },
                  ))
                : (openBlock(),
                  createElementBlock("header", shared_Te, [
                    e[18] || (e[18] = createElementVNode("h1", null, "审计记录", -1)),
                    createElementVNode("span", shared__e, [
                      createVNode(y, { name: "shield", size: 14 }),
                      e[17] || (e[17] = createTextVNode("只读", -1)),
                    ]),
                  ])),
              f.value
                ? (openBlock(),
                  createElementBlock("dl", shared_Ie, [
                    createElementVNode("div", null, [
                      e[19] || (e[19] = createElementVNode("dt", null, "本页记录", -1)),
                      createElementVNode("dd", null, toDisplayString(O.value.length) + " 条", 1),
                    ]),
                    createElementVNode("div", null, [
                      e[20] || (e[20] = createElementVNode("dt", null, "涉及操作者", -1)),
                      createElementVNode("dd", null, toDisplayString(G.value) + " 人", 1),
                    ]),
                    createElementVNode("div", null, [
                      e[21] || (e[21] = createElementVNode("dt", null, "当前范围", -1)),
                      createElementVNode(
                        "dd",
                        null,
                        toDisplayString(p.value === "identity" ? "身份变更" : "项目日志"),
                        1,
                      ),
                    ]),
                  ]))
                : (openBlock(),
                  createElementBlock("section", shared_Oe, [
                    createElementVNode("div", null, [
                      createVNode(y, { name: "file" }),
                      createElementVNode("span", null, [
                        e[23] || (e[23] = createElementVNode("small", null, "本页记录", -1)),
                        createElementVNode("strong", null, [
                          createTextVNode(toDisplayString(O.value.length) + " ", 1),
                          e[22] || (e[22] = createElementVNode("em", null, "条", -1)),
                        ]),
                      ]),
                    ]),
                    createElementVNode("div", null, [
                      createVNode(y, { name: "users" }),
                      createElementVNode("span", null, [
                        e[25] || (e[25] = createElementVNode("small", null, "涉及操作者", -1)),
                        createElementVNode("strong", null, [
                          createTextVNode(toDisplayString(G.value) + " ", 1),
                          e[24] || (e[24] = createElementVNode("em", null, "人", -1)),
                        ]),
                      ]),
                    ]),
                    createElementVNode("div", null, [
                      createVNode(y, { name: "clock" }),
                      createElementVNode("span", null, [
                        e[26] || (e[26] = createElementVNode("small", null, "记录范围", -1)),
                        createElementVNode(
                          "strong",
                          shared_Re,
                          toDisplayString(p.value === "identity" ? "身份变更" : "项目日志"),
                          1,
                        ),
                      ]),
                    ]),
                  ])),
              createElementVNode("section", shared_Pe, [
                createElementVNode("nav", shared_he, [
                  J.value
                    ? (openBlock(),
                      createElementBlock(
                        "button",
                        {
                          key: 0,
                          class: normalizeClass({ selected: p.value === "identity" }),
                          "aria-pressed": p.value === "identity",
                          onClick: e[1] || (e[1] = (l) => le("identity")),
                        },
                        "身份变更",
                        10,
                        shared_ze,
                      ))
                    : createCommentVNode("", !0),
                  unref(L).can("project:read")
                    ? (openBlock(),
                      createElementBlock(
                        "button",
                        {
                          key: 1,
                          class: normalizeClass({ selected: p.value === "project" }),
                          "aria-pressed": p.value === "project",
                          onClick: e[2] || (e[2] = (l) => le("project")),
                        },
                        "项目日志",
                        10,
                        shared_Le,
                      ))
                    : createCommentVNode("", !0),
                ]),
                createElementVNode("div", shared_Ve, [
                  p.value === "project"
                    ? (openBlock(),
                      createElementBlock("div", shared_xe, [
                        createElementVNode(
                          "form",
                          { onSubmit: withModifiers(te, ["prevent"]) },
                          [
                            createElementVNode("label", null, [
                              e[27] || (e[27] = createTextVNode("查找项目", -1)),
                              withDirectives(
                                createElementVNode(
                                  "input",
                                  {
                                    "onUpdate:modelValue": e[3] || (e[3] = (l) => (F.value = l)),
                                    placeholder: "项目名称或编号",
                                    maxlength: "160",
                                  },
                                  null,
                                  512,
                                ),
                                [[vModelText, F.value]],
                              ),
                            ]),
                            createElementVNode(
                              "button",
                              { class: "secondary-action", disabled: Y.value },
                              "查找",
                              8,
                              shared_Me,
                            ),
                          ],
                          32,
                        ),
                        createElementVNode("label", null, [
                          e[29] || (e[29] = createTextVNode("项目", -1)),
                          withDirectives(
                            createElementVNode(
                              "select",
                              {
                                "onUpdate:modelValue": e[4] || (e[4] = (l) => (g.value = l)),
                                onChange: e[5] || (e[5] = (l) => S(0)),
                              },
                              [
                                e[28] || (e[28] = createElementVNode("option", { value: "" }, "请选择项目", -1)),
                                (openBlock(!0),
                                createElementBlock(
                                  Fragment,
                                  null,
                                  renderList(
                                    T.value,
                                    (l) => (
                                      openBlock(),
                                      createElementBlock(
                                        "option",
                                        { key: l.id, value: l.id },
                                        toDisplayString(l.name),
                                        9,
                                        shared_$e,
                                      )
                                    ),
                                  ),
                                  128,
                                )),
                              ],
                              544,
                            ),
                            [[vModelSelect, g.value]],
                          ),
                        ]),
                        x.value
                          ? (openBlock(), createElementBlock("p", shared_qe, toDisplayString(x.value), 1))
                          : createCommentVNode("", !0),
                        W.value > 25
                          ? (openBlock(),
                            createElementBlock(
                              "p",
                              shared_Ue,
                              "共 " + toDisplayString(W.value) + " 个匹配项目，请缩小查找范围。",
                              1,
                            ))
                          : createCommentVNode("", !0),
                      ]))
                    : createCommentVNode("", !0),
                  createElementVNode(
                    "form",
                    { class: "audit-filter", onSubmit: e[11] || (e[11] = withModifiers(() => {}, ["prevent"])) },
                    [
                      createElementVNode("label", shared_Be, [
                        e[30] || (e[30] = createTextVNode("搜索本页", -1)),
                        withDirectives(
                          createElementVNode(
                            "input",
                            {
                              "onUpdate:modelValue": e[6] || (e[6] = (l) => (A.value = l)),
                              type: "search",
                              placeholder: "操作者、对象或原因",
                              maxlength: "160",
                            },
                            null,
                            512,
                          ),
                          [[vModelText, A.value]],
                        ),
                      ]),
                      createElementVNode("label", null, [
                        e[32] || (e[32] = createTextVNode("操作类型", -1)),
                        withDirectives(
                          createElementVNode(
                            "select",
                            { "onUpdate:modelValue": e[7] || (e[7] = (l) => (D.value = l)) },
                            [
                              e[31] || (e[31] = createElementVNode("option", { value: "" }, "全部操作", -1)),
                              (openBlock(!0),
                              createElementBlock(
                                Fragment,
                                null,
                                renderList(
                                  me.value,
                                  (l) => (
                                    openBlock(),
                                    createElementBlock(
                                      "option",
                                      { key: l, value: l },
                                      toDisplayString(N(l)),
                                      9,
                                      shared_Je,
                                    )
                                  ),
                                ),
                                128,
                              )),
                            ],
                            512,
                          ),
                          [[vModelSelect, D.value]],
                        ),
                      ]),
                      createElementVNode("label", null, [
                        e[33] || (e[33] = createTextVNode("开始日期", -1)),
                        withDirectives(
                          createElementVNode(
                            "input",
                            { "onUpdate:modelValue": e[8] || (e[8] = (l) => (k.value = l)), type: "date" },
                            null,
                            512,
                          ),
                          [[vModelText, k.value]],
                        ),
                      ]),
                      createElementVNode("label", null, [
                        e[34] || (e[34] = createTextVNode("结束日期", -1)),
                        withDirectives(
                          createElementVNode(
                            "input",
                            { "onUpdate:modelValue": e[9] || (e[9] = (l) => (E.value = l)), type: "date" },
                            null,
                            512,
                          ),
                          [[vModelText, E.value]],
                        ),
                      ]),
                      createElementVNode("button", { class: "identity-link", type: "button", onClick: ye }, "清除"),
                      f.value
                        ? createCommentVNode("", !0)
                        : (openBlock(),
                          createElementBlock(
                            "button",
                            {
                              key: 0,
                              class: "secondary-action",
                              type: "button",
                              disabled: b.value,
                              onClick: e[10] || (e[10] = (l) => S()),
                            },
                            "刷新",
                            8,
                            shared_Fe,
                          )),
                    ],
                    32,
                  ),
                  K.value
                    ? (openBlock(), createElementBlock("p", shared_We, "开始日期不能晚于结束日期。"))
                    : createCommentVNode("", !0),
                  b.value
                    ? (openBlock(), createBlock(B, { key: 2, kind: "loading", title: "正在读取审计记录", compact: "" }))
                    : I.value
                      ? (openBlock(),
                        createBlock(
                          B,
                          { key: 3, kind: "error", title: "未能读取审计记录", description: I.value, compact: "" },
                          {
                            default: withCtx(() => [
                              createElementVNode(
                                "button",
                                { class: "secondary-action", onClick: e[12] || (e[12] = (l) => S()) },
                                "重试",
                              ),
                            ]),
                            _: 1,
                          },
                          8,
                          ["description"],
                        ))
                      : p.value === "project" && !g.value
                        ? (openBlock(),
                          createBlock(B, { key: 4, kind: "empty", title: "选择项目查看日志", compact: "" }))
                        : O.value.length
                          ? (openBlock(),
                            createElementBlock("div", shared_Ye, [
                              createElementVNode("table", shared_He, [
                                e[36] ||
                                  (e[36] = createElementVNode(
                                    "thead",
                                    null,
                                    [
                                      createElementVNode("tr", null, [
                                        createElementVNode("th", null, "操作时间"),
                                        createElementVNode("th", null, "操作类型"),
                                        createElementVNode("th", null, "操作者"),
                                        createElementVNode("th", null, "操作对象"),
                                        createElementVNode("th", null, "原因"),
                                        createElementVNode("th", null, "详情"),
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
                                      (l) => (
                                        openBlock(),
                                        createElementBlock("tr", { key: l.id }, [
                                          createElementVNode(
                                            "td",
                                            null,
                                            toDisplayString(
                                              new Date(l.occurredAt).toLocaleString("zh-CN", { hour12: !1 }),
                                            ),
                                            1,
                                          ),
                                          createElementVNode("td", null, [
                                            createElementVNode("span", shared_Ke, toDisplayString(N(l.action)), 1),
                                          ]),
                                          createElementVNode("td", null, toDisplayString(l.actorName || "系统"), 1),
                                          createElementVNode("td", null, [
                                            createTextVNode(
                                              toDisplayString(
                                                l.resourceType === "project"
                                                  ? T.value.find((ae) => ae.id === l.resourceId)?.name || "项目"
                                                  : l.resourceType,
                                              ),
                                              1,
                                            ),
                                            createElementVNode("small", null, toDisplayString(l.resourceId), 1),
                                          ]),
                                          createElementVNode("td", null, toDisplayString(l.reason || "—"), 1),
                                          createElementVNode("td", null, [
                                            createElementVNode(
                                              "button",
                                              {
                                                class: "identity-link",
                                                "aria-label": "查看" + N(l.action) + "详情",
                                                onClick: (ae) => (u.value = l),
                                              },
                                              [
                                                e[35] || (e[35] = createTextVNode("查看", -1)),
                                                f.value
                                                  ? (openBlock(), createBlock(y, { key: 0, name: "arrow", size: 14 }))
                                                  : createCommentVNode("", !0),
                                              ],
                                              8,
                                              shared_Ge,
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
                            createBlock(
                              B,
                              {
                                key: 5,
                                kind: "empty",
                                title: _.value.length ? "没有符合筛选条件的记录" : "暂无记录",
                                compact: "",
                              },
                              null,
                              8,
                              ["title"],
                            )),
                  !b.value && !I.value && (p.value === "identity" || g.value)
                    ? (openBlock(),
                      createBlock(
                        Ce,
                        {
                          key: 7,
                          "aria-label": "审计分页",
                          page: V.value,
                          "page-size": unref(M),
                          total: H.value,
                          "has-next": Q.value,
                          busy: b.value,
                          onChange: ce,
                        },
                        null,
                        8,
                        ["page", "page-size", "total", "has-next", "busy"],
                      ))
                    : createCommentVNode("", !0),
                ]),
              ]),
              f.value && u.value
                ? (openBlock(),
                  createBlock(
                    i,
                    {
                      key: 4,
                      "model-value": !0,
                      title: "操作详情",
                      direction: "rtl",
                      size: "min(580px, 100vw)",
                      class: "audit-record-drawer",
                      onClose: e[13] || (e[13] = (l) => (u.value = void 0)),
                    },
                    {
                      default: withCtx(() => [
                        createElementVNode("div", shared_Qe, [
                          createElementVNode("header", shared_Xe, [
                            createElementVNode("span", shared_Ze, toDisplayString(N(u.value.action)), 1),
                            createElementVNode("h2", null, toDisplayString(u.value.actorName || "系统"), 1),
                            createElementVNode(
                              "p",
                              null,
                              toDisplayString(new Date(u.value.occurredAt).toLocaleString("zh-CN", { hour12: !1 })),
                              1,
                            ),
                          ]),
                          createElementVNode("dl", shared_et, [
                            createElementVNode("div", null, [
                              e[37] || (e[37] = createElementVNode("dt", null, "操作对象", -1)),
                              createElementVNode("dd", null, [
                                createTextVNode(
                                  toDisplayString(
                                    u.value.resourceType === "project"
                                      ? T.value.find((l) => l.id === u.value?.resourceId)?.name || "项目"
                                      : u.value.resourceType,
                                  ),
                                  1,
                                ),
                                createElementVNode("small", null, toDisplayString(u.value.resourceId), 1),
                              ]),
                            ]),
                            createElementVNode("div", null, [
                              e[38] || (e[38] = createElementVNode("dt", null, "操作原因", -1)),
                              createElementVNode("dd", null, toDisplayString(u.value.reason || "未填写"), 1),
                            ]),
                          ]),
                          createElementVNode("section", shared_tt, [
                            createElementVNode("h3", null, [
                              e[39] || (e[39] = createTextVNode("字段变更", -1)),
                              createElementVNode(
                                "span",
                                null,
                                toDisplayString(R.value.filter((l) => l.changed).length) + " 项调整",
                                1,
                              ),
                            ]),
                            (openBlock(!0),
                            createElementBlock(
                              Fragment,
                              null,
                              renderList(
                                R.value,
                                (l) => (
                                  openBlock(),
                                  createElementBlock(
                                    "article",
                                    { key: l.key, class: normalizeClass({ changed: l.changed }) },
                                    [
                                      createElementVNode("h4", null, [
                                        createTextVNode(toDisplayString(l.name), 1),
                                        l.changed
                                          ? createCommentVNode("", !0)
                                          : (openBlock(), createElementBlock("small", shared_lt, "未改变")),
                                      ]),
                                      createElementVNode("div", null, [
                                        createElementVNode("span", null, [
                                          e[40] || (e[40] = createElementVNode("small", null, "变更前", -1)),
                                          createTextVNode(toDisplayString(l.before), 1),
                                        ]),
                                        createVNode(y, { name: "arrow", size: 14 }),
                                        createElementVNode("span", null, [
                                          e[41] || (e[41] = createElementVNode("small", null, "变更后", -1)),
                                          createTextVNode(toDisplayString(l.after), 1),
                                        ]),
                                      ]),
                                    ],
                                    2,
                                  )
                                ),
                              ),
                              128,
                            )),
                            R.value.length
                              ? createCommentVNode("", !0)
                              : (openBlock(), createElementBlock("p", shared_at, "此操作没有字段快照。")),
                          ]),
                          createElementVNode("p", shared_nt, "请求编号：" + toDisplayString(u.value.requestId), 1),
                        ]),
                      ]),
                      _: 1,
                    },
                  ))
                : createCommentVNode("", !0),
              !f.value && u.value
                ? (openBlock(),
                  createBlock(
                    m,
                    {
                      key: 5,
                      "model-value": !0,
                      title: "操作详情",
                      width: "min(800px, calc(100vw - 24px))",
                      onClose: e[14] || (e[14] = (l) => (u.value = void 0)),
                    },
                    {
                      default: withCtx(() => [
                        createElementVNode("dl", shared_st, [
                          createElementVNode("div", null, [
                            e[42] || (e[42] = createElementVNode("dt", null, "操作", -1)),
                            createElementVNode("dd", null, toDisplayString(N(u.value.action)), 1),
                          ]),
                          createElementVNode("div", null, [
                            e[43] || (e[43] = createElementVNode("dt", null, "操作者", -1)),
                            createElementVNode("dd", null, toDisplayString(u.value.actorName || "系统"), 1),
                          ]),
                          createElementVNode("div", null, [
                            e[44] || (e[44] = createElementVNode("dt", null, "时间", -1)),
                            createElementVNode(
                              "dd",
                              null,
                              toDisplayString(new Date(u.value.occurredAt).toLocaleString("zh-CN", { hour12: !1 })),
                              1,
                            ),
                          ]),
                          createElementVNode("div", null, [
                            e[45] || (e[45] = createElementVNode("dt", null, "原因", -1)),
                            createElementVNode("dd", null, toDisplayString(u.value.reason || "—"), 1),
                          ]),
                        ]),
                        createElementVNode("div", shared_ot, [
                          createElementVNode("table", shared_ut, [
                            e[47] ||
                              (e[47] = createElementVNode(
                                "thead",
                                null,
                                [
                                  createElementVNode("tr", null, [
                                    createElementVNode("th", null, "字段"),
                                    createElementVNode("th", null, "变更前"),
                                    createElementVNode("th", null, "变更后"),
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
                                  R.value,
                                  (l) => (
                                    openBlock(),
                                    createElementBlock(
                                      "tr",
                                      { key: l.key, class: normalizeClass({ "audit-changed": l.changed }) },
                                      [
                                        createElementVNode("th", null, toDisplayString(l.name), 1),
                                        createElementVNode("td", null, toDisplayString(l.before), 1),
                                        createElementVNode("td", null, toDisplayString(l.after), 1),
                                      ],
                                      2,
                                    )
                                  ),
                                ),
                                128,
                              )),
                              R.value.length
                                ? createCommentVNode("", !0)
                                : (openBlock(),
                                  createElementBlock("tr", shared_it, [
                                    ...(e[46] ||
                                      (e[46] = [createElementVNode("td", { colspan: "3" }, "无字段快照", -1)])),
                                  ])),
                            ]),
                          ]),
                        ]),
                        createElementVNode("p", shared_rt, "请求编号：" + toDisplayString(u.value.requestId), 1),
                      ]),
                      _: 1,
                    },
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
const AuditView = De(AuditViewDefinition, [["__scopeId", "data-v-43f96300"]]);

export default AuditView;
</script>
