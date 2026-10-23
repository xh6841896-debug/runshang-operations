<script>
/** ProjectMembersPanel 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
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
  createBlock,
  withCtx,
  withDirectives,
  createTextVNode,
  vModelCheckbox,
  normalizeClass,
  createVNode,
} from "../../modules/runtime.js";
import { u as He } from "../../modules/appearance.js";
import { _ as ce } from "../../modules/page-state.js";
import { _ as be } from "../../modules/app-icon.js";
import { A as Ge } from "../../modules/action-menu.js";
import { O as ot } from "../../modules/owner-badge.js";
import { _ as Oe } from "../../modules/component-options.js";
import ProjectMemberDialog from "./ProjectMemberDialog.vue";
import {
  shared_Ul,
  shared_Ol,
  shared_Pl,
  shared_Rl,
  shared_Ml,
  shared_Ll,
  shared_ql,
  shared_zl,
  shared_Bl,
  shared_Fl,
  shared_Gl,
  shared_Jl,
  shared_Kl,
  shared_Wl,
  shared_Xl,
  shared_Hl,
  shared_Yl,
  shared_Zl,
  shared_Ql,
  shared_ea,
  shared_ta,
  shared_la,
  shared_aa,
  shared_na,
} from "../../modules/project-detail-view.js";
const ProjectMembersPanelDefinition = defineComponent({
  __name: "ProjectMembersPanel",
  props: { project: {} },
  emits: ["changed"],
  setup(i, { emit: h }) {
    const g = i,
      f = He(),
      p = computed(() => f.value === "linear"),
      a = computed(() => g.project.members.filter((k) => k.leftAt === null)),
      n = h,
      v = ref(!1),
      y = ref(!1),
      I = ref(!1),
      E = ref(),
      j = computed(() => g.project.canManage && ["DRAFT", "ACTIVE"].includes(g.project.status)),
      d = computed(() => g.project.members.filter((k) => v.value || k.leftAt === null));
    function $(k, c = !1) {
      ((E.value = k), (I.value = c), (y.value = !0));
    }
    function x() {
      ((y.value = !1), n("changed"));
    }
    const m = (k) => new Date(k).toLocaleString("zh-CN");
    return (k, c) => (
      openBlock(),
      createElementBlock(
        "section",
        { class: normalizeClass(["project-module", { "members-directory": p.value }]) },
        [
          createElementVNode("header", shared_Ul, [
            createElementVNode("h2", shared_Ol, [
              createVNode(be, { name: "users", size: 20 }),
              c[5] || (c[5] = createTextVNode("项目成员", -1)),
            ]),
            createElementVNode("div", shared_Pl, [
              j.value
                ? (openBlock(),
                  createElementBlock(
                    "button",
                    { key: 0, class: "primary-action", onClick: c[0] || (c[0] = (w) => $()) },
                    "批量添加成员",
                  ))
                : createCommentVNode("", !0),
            ]),
          ]),
          p.value
            ? (openBlock(),
              createElementBlock("div", shared_Rl, [
                createElementVNode("p", null, [
                  createElementVNode("strong", null, toDisplayString(a.value.length), 1),
                  c[6] || (c[6] = createTextVNode(" 位有效成员", -1)),
                  createElementVNode(
                    "span",
                    null,
                    "管理职责 " + toDisplayString(a.value.filter((w) => w.responsibility === "MANAGER").length) + " 人",
                    1,
                  ),
                ]),
                createElementVNode("label", shared_Ml, [
                  withDirectives(
                    createElementVNode(
                      "input",
                      { "onUpdate:modelValue": c[1] || (c[1] = (w) => (v.value = w)), type: "checkbox" },
                      null,
                      512,
                    ),
                    [[vModelCheckbox, v.value]],
                  ),
                  c[7] || (c[7] = createTextVNode("显示退出记录", -1)),
                ]),
              ]))
            : (openBlock(),
              createElementBlock("label", shared_Ll, [
                withDirectives(
                  createElementVNode(
                    "input",
                    { "onUpdate:modelValue": c[2] || (c[2] = (w) => (v.value = w)), type: "checkbox" },
                    null,
                    512,
                  ),
                  [[vModelCheckbox, v.value]],
                ),
                c[8] || (c[8] = createTextVNode("显示历史退出记录", -1)),
              ])),
          d.value.length
            ? p.value
              ? (openBlock(),
                createElementBlock("ul", shared_ql, [
                  (openBlock(!0),
                  createElementBlock(
                    Fragment,
                    null,
                    renderList(
                      d.value,
                      (w) => (
                        openBlock(),
                        createElementBlock(
                          "li",
                          { key: w.id, class: normalizeClass({ "member-left": w.leftAt }) },
                          [
                            createElementVNode("div", shared_zl, [
                              createVNode(ot, { name: w.displayName }, null, 8, ["name"]),
                              createElementVNode("p", null, [
                                createTextVNode(toDisplayString(w.departmentName), 1),
                                w.employeeStatus === "DISABLED"
                                  ? (openBlock(), createElementBlock("span", shared_Bl, " · 账号已停用"))
                                  : createCommentVNode("", !0),
                              ]),
                            ]),
                            createElementVNode("div", shared_Fl, [
                              createElementVNode(
                                "strong",
                                null,
                                toDisplayString(
                                  w.employeeId === i.project.managerId && !w.leftAt
                                    ? "项目负责人"
                                    : w.responsibility === "MANAGER"
                                      ? "管理职责"
                                      : "普通成员",
                                ),
                                1,
                              ),
                              createElementVNode(
                                "small",
                                null,
                                toDisplayString(w.leftAt ? "已退出 · " + m(w.leftAt) : "加入于 " + m(w.joinedAt)),
                                1,
                              ),
                            ]),
                            j.value && !w.leftAt && w.employeeId !== i.project.managerId
                              ? (openBlock(),
                                createBlock(
                                  Ge,
                                  { key: 0, label: w.displayName + "的更多操作" },
                                  {
                                    primary: withCtx(() => [
                                      createElementVNode(
                                        "button",
                                        {
                                          class: "identity-link",
                                          disabled: w.employeeStatus === "DISABLED",
                                          onClick: (C) => $(w),
                                        },
                                        "调整职责",
                                        8,
                                        shared_Gl,
                                      ),
                                    ]),
                                    default: withCtx(() => [
                                      createElementVNode(
                                        "button",
                                        { class: "identity-link", onClick: (C) => $(w, !0) },
                                        "移出项目",
                                        8,
                                        shared_Jl,
                                      ),
                                    ]),
                                    _: 2,
                                  },
                                  1032,
                                  ["label"],
                                ))
                              : (openBlock(),
                                createElementBlock(
                                  "span",
                                  shared_Kl,
                                  toDisplayString(
                                    w.leftAt
                                      ? "历史记录"
                                      : j.value && i.project.status === "DRAFT"
                                        ? "通过编辑项目转交"
                                        : "",
                                  ),
                                  1,
                                )),
                          ],
                          2,
                        )
                      ),
                    ),
                    128,
                  )),
                ]))
              : (openBlock(),
                createElementBlock("div", shared_Wl, [
                  createElementVNode("table", shared_Xl, [
                    createElementVNode("thead", null, [
                      createElementVNode("tr", null, [
                        c[9] || (c[9] = createElementVNode("th", null, "员工 / 部门", -1)),
                        c[10] || (c[10] = createElementVNode("th", null, "职责", -1)),
                        c[11] || (c[11] = createElementVNode("th", null, "加入时间", -1)),
                        c[12] || (c[12] = createElementVNode("th", null, "当前状态", -1)),
                        j.value
                          ? (openBlock(), createElementBlock("th", shared_Hl, "操作"))
                          : createCommentVNode("", !0),
                      ]),
                    ]),
                    createElementVNode("tbody", null, [
                      (openBlock(!0),
                      createElementBlock(
                        Fragment,
                        null,
                        renderList(
                          d.value,
                          (w) => (
                            openBlock(),
                            createElementBlock("tr", { key: w.id }, [
                              createElementVNode("td", null, [
                                createVNode(ot, { name: w.displayName }, null, 8, ["name"]),
                                w.employeeId === i.project.managerId && !w.leftAt
                                  ? (openBlock(), createElementBlock("small", shared_Yl, "项目负责人"))
                                  : createCommentVNode("", !0),
                                createElementVNode(
                                  "small",
                                  null,
                                  toDisplayString(w.departmentName) +
                                    toDisplayString(w.employeeStatus === "DISABLED" ? " · 账号已停用" : ""),
                                  1,
                                ),
                              ]),
                              createElementVNode(
                                "td",
                                null,
                                toDisplayString(w.responsibility === "MANAGER" ? "管理职责" : "普通成员"),
                                1,
                              ),
                              createElementVNode("td", null, toDisplayString(m(w.joinedAt)), 1),
                              createElementVNode("td", null, [
                                createElementVNode(
                                  "span",
                                  { class: "module-status", "data-state": w.leftAt ? "DISABLED" : "ACTIVE" },
                                  toDisplayString(w.leftAt ? "已退出" : "有效成员"),
                                  9,
                                  shared_Zl,
                                ),
                                w.leftAt
                                  ? (openBlock(),
                                    createElementBlock("small", shared_Ql, toDisplayString(m(w.leftAt)), 1))
                                  : createCommentVNode("", !0),
                              ]),
                              j.value
                                ? (openBlock(),
                                  createElementBlock("td", shared_ea, [
                                    !w.leftAt && w.employeeId !== i.project.managerId
                                      ? (openBlock(),
                                        createElementBlock("div", shared_ta, [
                                          createElementVNode(
                                            "button",
                                            {
                                              class: "identity-link",
                                              disabled: w.employeeStatus === "DISABLED",
                                              onClick: (C) => $(w),
                                            },
                                            "调整职责",
                                            8,
                                            shared_la,
                                          ),
                                          createElementVNode(
                                            "button",
                                            { class: "identity-link", onClick: (C) => $(w, !0) },
                                            "移出项目",
                                            8,
                                            shared_aa,
                                          ),
                                        ]))
                                      : (openBlock(),
                                        createElementBlock(
                                          "span",
                                          shared_na,
                                          toDisplayString(
                                            w.leftAt
                                              ? "历史记录"
                                              : i.project.status === "DRAFT"
                                                ? "通过编辑项目转交"
                                                : "项目负责人",
                                          ),
                                          1,
                                        )),
                                  ]))
                                : createCommentVNode("", !0),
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
                ce,
                {
                  key: 2,
                  kind: "empty",
                  title: "暂无项目成员",
                  description: "添加参与项目的员工，再分配管理或执行职责。",
                },
                {
                  default: withCtx(() => [
                    j.value
                      ? (openBlock(),
                        createElementBlock(
                          "button",
                          { key: 0, class: "secondary-action", onClick: c[3] || (c[3] = (w) => $()) },
                          "添加项目成员",
                        ))
                      : createCommentVNode("", !0),
                  ]),
                  _: 1,
                },
              )),
          y.value
            ? (openBlock(),
              createBlock(
                ProjectMemberDialog,
                {
                  key: 5,
                  project: i.project,
                  member: E.value,
                  removing: I.value,
                  onClose: c[4] || (c[4] = (w) => (y.value = !1)),
                  onSaved: x,
                },
                null,
                8,
                ["project", "member", "removing"],
              ))
            : createCommentVNode("", !0),
        ],
        2,
      )
    );
  },
});
const ProjectMembersPanel = Oe(ProjectMembersPanelDefinition, [["__scopeId", "data-v-2a0b496d"]]);

export default ProjectMembersPanel;
</script>
