<script>
/** IdentityAuditPanel 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/IdentityView.css";
import {
  defineComponent,
  createBlock,
  withCtx,
  ref,
  computed,
  openBlock,
  unref,
  createElementBlock,
  toDisplayString,
  createCommentVNode,
  createElementVNode,
  createTextVNode,
  Fragment,
  renderList,
  createVNode,
  usePreferredPageSize,
  onMounted,
  normalizeClass,
  resolveDynamicComponent,
  ElDrawer,
  ElDialog,
  ApiError,
} from "../../modules/runtime.js";
import { u as be } from "../../modules/appearance.js";
import { P as ge } from "../../modules/pagination-control.js";
import { i as Q } from "../../modules/identity-api.js";
import { _ as R } from "../../modules/app-icon.js";
import { _ as Z } from "../../modules/page-state.js";
import { _ as re } from "../../modules/component-options.js";
import {
  shared_Nt,
  shared_Rt,
  shared_Dt,
  shared_Tt,
  shared_zt,
  shared_Ot,
  shared_Pt,
  shared_Ut,
} from "../../modules/identity-view.js";
const IdentityAuditPanelDefinition = defineComponent({
  __name: "IdentityAuditPanel",
  setup(w) {
    const W = be(),
      S = computed(() => W.value === "linear"),
      b = ref([]),
      C = ref(),
      u = ref(0),
      E = usePreferredPageSize(),
      T = ref(!1),
      $ = ref(!0),
      I = ref(""),
      n = {
        DEPARTMENT_CREATE: "新建部门",
        DEPARTMENT_UPDATE: "调整部门",
        EMPLOYEE_CREATE: "创建员工",
        EMPLOYEE_UPDATE: "调整员工",
        ROLE_CREATE: "创建角色",
        ROLE_UPDATE: "调整角色",
        PASSWORD_RESET: "重置密码",
        PASSWORD_CHANGE: "本人修改密码",
        SESSIONS_REVOKE: "撤销会话",
        MFA_RESET: "重置验证器",
        MFA_ENROLL: "绑定验证器",
        MFA_RECOVERY_USED: "使用恢复码",
        MFA_RECOVERY_REGENERATE: "更换恢复码",
      },
      O = {
        id: "记录标识",
        code: "编码",
        name: "名称",
        username: "账号",
        displayName: "姓名",
        departmentId: "部门标识",
        parentId: "上级部门",
        managerEmployeeId: "部门总监",
        status: "状态",
        sortOrder: "排序",
        revision: "修订号",
        roleIds: "角色标识",
        permissionIds: "权限标识",
        description: "职责说明",
        importantRole: "重要角色",
        systemRole: "预设角色",
        passwordChangeRequired: "需修改临时密码",
        mfaEnrolled: "已绑定验证器",
        enrolled: "已绑定验证器",
        recoveryCodeConsumed: "恢复码已使用",
        previousCodesRevoked: "旧恢复码已撤销",
        passwordChanged: "密码已变更",
      };
    function _(l) {
      return JSON.parse(l) || {};
    }
    function A(l) {
      return l === !0
        ? "是"
        : l === !1
          ? "否"
          : l === "ACTIVE"
            ? "启用"
            : l === "DISABLED"
              ? "停用"
              : Array.isArray(l)
                ? l.join("、")
                : String(l ?? "未设置");
    }
    async function f(l = u.value) {
      (($.value = !0), (I.value = ""));
      try {
        const k = await Q.logPage(l, E.value);
        ((b.value = k.items), (T.value = k.hasNext), (u.value = l));
      } catch (k) {
        I.value = k instanceof ApiError ? k.message : "操作记录加载失败，请重试。";
      } finally {
        $.value = !1;
      }
    }
    function d(l, k) {
      ((E.value = k), f(l));
    }
    return (
      onMounted(() => f()),
      (l, k) => (
        openBlock(),
        createElementBlock(
          Fragment,
          null,
          [
            S.value
              ? (openBlock(),
                createElementBlock("header", shared_Nt, [
                  k[4] ||
                    (k[4] = createElementVNode(
                      "div",
                      null,
                      [
                        createElementVNode("h2", null, "操作记录"),
                        createElementVNode("p", null, "查看组织、员工与角色的调整记录。"),
                      ],
                      -1,
                    )),
                  createElementVNode(
                    "button",
                    { class: "secondary-action", disabled: $.value, onClick: k[0] || (k[0] = (v) => f()) },
                    [createVNode(R, { name: "refresh", size: 14 }), k[3] || (k[3] = createTextVNode("刷新", -1))],
                    8,
                    shared_Rt,
                  ),
                ]))
              : createCommentVNode("", !0),
            $.value
              ? (openBlock(), createBlock(Z, { key: 1, kind: "loading", title: "正在读取操作记录", compact: "" }))
              : I.value
                ? (openBlock(),
                  createBlock(
                    Z,
                    { key: 2, kind: "error", title: "未能加载操作记录", description: I.value, compact: "" },
                    {
                      default: withCtx(() => [
                        createElementVNode(
                          "button",
                          { class: "secondary-action", onClick: k[1] || (k[1] = (v) => f()) },
                          "重试",
                        ),
                      ]),
                      _: 1,
                    },
                    8,
                    ["description"],
                  ))
                : (openBlock(),
                  createElementBlock(
                    Fragment,
                    { key: 3 },
                    [
                      b.value.length
                        ? (openBlock(),
                          createElementBlock("div", shared_Dt, [
                            createElementVNode("table", shared_Tt, [
                              k[5] ||
                                (k[5] = createElementVNode(
                                  "thead",
                                  null,
                                  [
                                    createElementVNode("tr", null, [
                                      createElementVNode("th", { scope: "col" }, "操作时间"),
                                      createElementVNode("th", { scope: "col" }, "操作"),
                                      createElementVNode("th", { scope: "col" }, "操作者"),
                                      createElementVNode("th", { scope: "col" }, "原因"),
                                      createElementVNode("th", { scope: "col" }, "详情"),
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
                                    b.value,
                                    (v) => (
                                      openBlock(),
                                      createElementBlock("tr", { key: v.id }, [
                                        createElementVNode(
                                          "td",
                                          null,
                                          toDisplayString(
                                            new Date(v.occurredAt).toLocaleString("zh-CN", { hour12: !1 }),
                                          ),
                                          1,
                                        ),
                                        createElementVNode("td", null, toDisplayString(n[v.action] || v.action), 1),
                                        createElementVNode("td", null, toDisplayString(v.actorName || "系统"), 1),
                                        createElementVNode("td", null, toDisplayString(v.reason), 1),
                                        createElementVNode("td", null, [
                                          createElementVNode(
                                            "button",
                                            {
                                              class: "identity-link",
                                              onClick: (r) => (C.value = v),
                                              "aria-label": `查看${n[v.action] || v.action}详情`,
                                            },
                                            "查看",
                                            8,
                                            shared_zt,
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
                        : (openBlock(), createBlock(Z, { key: 0, kind: "empty", title: "暂无操作记录", compact: "" })),
                      createVNode(
                        ge,
                        { page: u.value, "page-size": unref(E), "has-next": T.value, busy: $.value, onChange: d },
                        null,
                        8,
                        ["page", "page-size", "has-next", "busy"],
                      ),
                    ],
                    64,
                  )),
            C.value
              ? (openBlock(),
                createBlock(
                  resolveDynamicComponent(S.value ? unref(ElDrawer) : unref(ElDialog)),
                  {
                    key: 4,
                    "model-value": !0,
                    title: "操作详情",
                    width: "min(760px, calc(100vw - 32px))",
                    size: "min(560px, 100vw)",
                    class: normalizeClass({ "identity-audit-inspector": S.value }),
                    onClose: k[2] || (k[2] = (v) => (C.value = void 0)),
                  },
                  {
                    default: withCtx(() => [
                      createElementVNode(
                        "p",
                        null,
                        toDisplayString(n[C.value.action]) +
                          " · " +
                          toDisplayString(C.value.actorName) +
                          " · " +
                          toDisplayString(C.value.reason),
                        1,
                      ),
                      createElementVNode(
                        "div",
                        {
                          class: normalizeClass(["identity-audit-snapshots", { "identity-audit-documents": S.value }]),
                        },
                        [
                          (openBlock(!0),
                          createElementBlock(
                            Fragment,
                            null,
                            renderList(
                              [C.value.beforeData, C.value.afterData],
                              (v, r) => (
                                openBlock(),
                                createElementBlock("section", { key: r }, [
                                  createElementVNode("h3", null, toDisplayString(r ? "变更后" : "变更前"), 1),
                                  Object.keys(_(v)).length
                                    ? (openBlock(),
                                      createElementBlock("dl", shared_Pt, [
                                        (openBlock(!0),
                                        createElementBlock(
                                          Fragment,
                                          null,
                                          renderList(
                                            _(v),
                                            (P, Y) => (
                                              openBlock(),
                                              createElementBlock(
                                                Fragment,
                                                { key: Y },
                                                [
                                                  createElementVNode("dt", null, toDisplayString(O[Y] || Y), 1),
                                                  createElementVNode("dd", null, toDisplayString(A(P)), 1),
                                                ],
                                                64,
                                              )
                                            ),
                                          ),
                                          128,
                                        )),
                                      ]))
                                    : (openBlock(), createElementBlock("p", shared_Ot, "无记录")),
                                ])
                              ),
                            ),
                            128,
                          )),
                        ],
                        2,
                      ),
                      createElementVNode("p", shared_Ut, "请求编号：" + toDisplayString(C.value.requestId), 1),
                    ]),
                    _: 1,
                  },
                  40,
                  ["class"],
                ))
              : createCommentVNode("", !0),
          ],
          64,
        )
      )
    );
  },
});
const IdentityAuditPanel = re(IdentityAuditPanelDefinition, [["__scopeId", "data-v-24a75687"]]);

export default IdentityAuditPanel;
</script>
