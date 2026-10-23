<script>
/** ProjectRosterPanel 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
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
  ApiError,
  downloadArchive,
  apiRequest,
  onBeforeUnmount,
} from "../../modules/runtime.js";
import { u as Te } from "../../modules/operation-message.js";
import { _ as ce } from "../../modules/page-state.js";
import { _ as be } from "../../modules/app-icon.js";
import { A as Ge } from "../../modules/action-menu.js";
import { _ as Oe } from "../../modules/component-options.js";
import { P as Ve } from "../../modules/pagination-control.js";
import { a as pt, r as st, b as mt, e as St } from "../../modules/activity-api.js";
import { u as Be } from "../../modules/form-exit.js";
import { O as Je, S as ut, _ as Tt } from "../../modules/resource-files-dialog.js";
import { R as Xe } from "../../modules/resource-picker.js";
import { r as At } from "../../modules/pagination.js";
import OnlineParticipationPanel from "./OnlineParticipationPanel.vue";
import AttendanceCheckInDialog from "./AttendanceCheckInDialog.vue";
import WechatBindingDialog from "./WechatBindingDialog.vue";
import GeneratedMaterialDialog from "./GeneratedMaterialDialog.vue";
import {
  shared_Rt,
  shared_od,
  shared_id,
  shared_ud,
  shared_rd,
  shared_dd,
  shared_vd,
  shared_cd,
  shared_pd,
  shared_md,
  shared_yd,
  shared_fd,
  shared_kd,
  shared_bd,
  shared_gd,
  shared_$d,
  shared_jd,
  shared_Cd,
  shared_Id,
  shared_Ed,
  shared_wd,
  shared_xd,
  shared_Sd,
  shared_Td,
  shared_Ad,
  shared_hd,
  shared_Nd,
  shared__d,
  shared_Dd,
  shared_Vd,
  shared_Ud,
  shared_Od,
  shared_Pd,
  shared_Rd,
  shared_Md,
  shared_Ld,
  shared_qd,
  shared_zd,
  shared_Bd,
  shared_Fd,
  shared_Gd,
  shared_Jd,
  shared_Kd,
  shared_Wd,
  shared_Xd,
  shared_Hd,
  shared_Yd,
  shared_Zd,
  shared_Qd,
  shared_ev,
  shared_tv,
  shared_lv,
  shared_av,
  shared_nv,
  shared_sv,
  shared_ov,
  shared_iv,
  shared_uv,
  shared_rv,
} from "../../modules/project-detail-view.js";
const ProjectRosterPanelDefinition = defineComponent({
  __name: "ProjectRosterPanel",
  props: { project: {}, attendanceMode: { type: Boolean }, embedded: { type: Boolean } },
  setup(i) {
    const h = useFormFeedback(),
      g = i,
      f = ref(!1),
      p = Te(),
      a = ref(!1),
      n = ref(!1),
      v = ref(!1),
      y = ref(),
      I = ref(),
      E = computed(() => {
        const ve = I.value?.registrationData;
        return (
          ve?.fields
            ?.filter((N) => N.id.startsWith("custom_"))
            .map((N) => ({
              label: `${N.scope === "ENTERPRISE" ? "企业" : "参会人"} · ${N.label}`,
              value: (N.scope === "ENTERPRISE" ? ve.enterprise : ve.person)?.[N.id],
            })) || []
        );
      });
    function j(ve) {
      return Array.isArray(ve) ? ve.join("、") : String(ve || "未填写");
    }
    const d = ref({}),
      $ = ref([]),
      x = ref(""),
      m = ref([]),
      k = ref(0),
      c = usePreferredPageSize(),
      w = ref(0),
      C = ref(""),
      S = ref(""),
      R = ref(!1),
      r = ref(""),
      z = ref([]),
      V = ref([]),
      O = ref(""),
      A = ref([]),
      _ = ref("PRESENT"),
      K = ref(""),
      Z = ref(!1),
      ie = ref(!1),
      M = ref(!1),
      oe = ref(),
      Q = ref(lt()),
      B = ref(),
      ae = ref("FORMAL"),
      le = ref(""),
      ee = ref(!1),
      ue = ref(""),
      U = ref(""),
      { requestClose: J, reset: Ce } = Be(
        () => Q.value,
        () => {
          M.value = !1;
        },
      ),
      Ae = computed(
        () =>
          g.project.canManage &&
          g.project.status === "ACTIVE" &&
          $.value.find((ve) => ve.id === x.value)?.status === "PLANNED",
      ),
      W = computed(() => g.project.canManage && g.project.status === "ACTIVE" && !!x.value),
      ne = computed(() => A.value.some((ve) => !!d.value[ve])),
      Ne = computed(() => `/projects/${g.project.id}/activities/${x.value}`);
    function lt() {
      return {
        name: "",
        phone: "",
        enterpriseId: null,
        enterpriseName: "",
        position: "",
        source: "",
        revision: 0,
        duplicateAcknowledged: !1,
        reason: "",
      };
    }
    let Fe = 0;
    async function qe() {
      const ve = ++Fe,
        N = Ne.value;
      if (((m.value = []), (w.value = 0), (A.value = []), (d.value = {}), (V.value = []), !x.value)) return;
      ((R.value = !0), (r.value = ""));
      const Me = new URLSearchParams({ search: C.value, status: S.value, page: String(k.value) });
      try {
        const Ee = await At(`${N}/roster?${Me}`, k.value, c.value);
        if (Ie || ve !== Fe) return;
        if (g.attendanceMode) {
          const _e = await apiRequest(`${N}/attendance`);
          if (Ie || ve !== Fe) return;
          const L = _e.nodes.some((Qe) => Qe.id === O.value) ? O.value : _e.nodes[0]?.id || "",
            we = L ? await ze(N, L, Me) : [];
          if (Ie || ve !== Fe) return;
          ((z.value = _e.nodes),
            (V.value = _e.counts),
            (O.value = L),
            (d.value = Object.fromEntries(we.map((Qe) => [Qe.roster_id, Qe]))));
        }
        ((m.value = Ee.items), (w.value = Ee.total));
      } catch (Ee) {
        !Ie && ve === Fe && (r.value = h.message(Ee, "名单读取失败。"));
      } finally {
        !Ie && ve === Fe && (R.value = !1);
      }
    }
    const dt = shared_Rt(x, de);
    async function bt() {
      R.value = !0;
      try {
        (($.value = await St.list(g.project.id)), dt($.value), await qe());
      } catch (ve) {
        r.value = h.message(ve, "活动读取失败。");
      } finally {
        R.value = !1;
      }
    }
    function vt(ve) {
      ((a.value = !1),
        (oe.value = ve?.id),
        (Q.value = ve
          ? {
              name: ve.name,
              phone: ve.phone,
              enterpriseId: ve.enterprise_id,
              enterpriseName: ve.enterprise_name,
              position: ve.position,
              source: ve.source,
              revision: ve.revision,
              duplicateAcknowledged: !1,
              reason: "",
            }
          : lt()),
        Ce(),
        (M.value = !0));
    }
    async function Ye(ve, N, Me = "POST") {
      if (!R.value) {
        ((R.value = !0), (r.value = ""));
        try {
          (await apiRequest(Ne.value + ve, { method: Me, body: JSON.stringify(N) }),
            (M.value = !1),
            (B.value = void 0),
            (ee.value = !1),
            (ie.value = !1),
            (p.value = "已保存。"),
            await qe());
        } catch (Ee) {
          (Ee instanceof ApiError && Ee.code === "ROSTER_DUPLICATE" && (a.value = !0),
            (r.value = h.message(Ee, "保存失败，请核对后重试。")));
        } finally {
          R.value = !1;
        }
      }
    }
    async function at() {
      ((R.value = !0), (r.value = ""));
      try {
        await downloadArchive(
          `/projects/${g.project.id}/export?${new URLSearchParams({ kind: g.attendanceMode ? "ATTENDANCE" : "ROSTER", activityId: x.value, search: C.value, status: S.value, ...(O.value ? { subjectId: O.value } : {}) })}`,
          g.attendanceMode ? "签到表.xlsx" : "活动名单.xlsx",
        );
      } catch (ve) {
        r.value = h.message(ve, "导出失败。");
      } finally {
        R.value = !1;
      }
    }
    function de() {
      ((f.value = !1),
        (p.value = ""),
        (M.value = !1),
        (B.value = void 0),
        (y.value = void 0),
        (n.value = !1),
        (v.value = !1),
        (ie.value = !1),
        (ee.value = !1),
        (k.value = 0),
        (O.value = ""),
        (z.value = []),
        (V.value = []),
        qe());
    }
    let F = !1,
      Ie = !1;
    async function ze(ve, N, Me) {
      const Ee = Math.floor((k.value * c.value) / 25),
        _e = Math.floor(((k.value + 1) * c.value - 1) / 25);
      return (
        await Promise.all(
          Array.from({ length: _e - Ee + 1 }, (we, Qe) => {
            const ht = new URLSearchParams(Me);
            return (ht.set("page", String(Ee + Qe)), apiRequest(`${ve}/attendance/${N}/records?${ht}`));
          }),
        )
      ).flat();
    }
    function G(ve, N) {
      ((k.value = ve), (c.value = N), qe());
    }
    function ye() {
      return JSON.stringify([x.value, O.value, k.value, c.value, C.value, S.value]);
    }
    async function Ze() {
      if (
        !g.attendanceMode ||
        !x.value ||
        !O.value ||
        document.visibilityState !== "visible" ||
        R.value ||
        F ||
        M.value ||
        B.value ||
        ie.value ||
        ee.value ||
        n.value ||
        v.value ||
        y.value ||
        f.value
      )
        return;
      const ve = ye(),
        N = Ne.value,
        Me = O.value;
      F = !0;
      try {
        const [Ee, _e] = await Promise.all([
          apiRequest(`${N}/attendance`),
          ze(N, Me, new URLSearchParams({ search: C.value, status: S.value })),
        ]);
        if (Ie || ve !== ye() || R.value) return;
        ((V.value = Ee.counts), (d.value = Object.fromEntries(_e.map((L) => [L.roster_id, L]))));
      } catch (Ee) {
        !Ie && ve === ye() && !R.value && (r.value = h.message(Ee, "签到刷新失败"));
      } finally {
        F = !1;
      }
    }
    let nt;
    return (
      onMounted(() => {
        (bt(),
          g.attendanceMode &&
            (nt = setInterval(() => {
              Ze();
            }, 5e3)));
      }),
      onBeforeUnmount(() => {
        ((Ie = !0), nt && clearInterval(nt));
      }),
      (ve, N) => {
        const Me = resolveComponent("el-popover"),
          Ee = resolveComponent("el-dialog"),
          _e = resolveDirective("field-errors");
        return (
          openBlock(),
          createElementBlock(
            "section",
            { class: "project-module", "aria-busy": R.value },
            [
              createElementVNode("header", shared_id, [
                i.embedded
                  ? createCommentVNode("", !0)
                  : (openBlock(),
                    createElementBlock("h2", shared_ud, [
                      createVNode(be, { name: i.attendanceMode ? "check-square" : "users", size: 20 }, null, 8, [
                        "name",
                      ]),
                      createTextVNode(toDisplayString(i.attendanceMode ? "线下签到" : "活动名单"), 1),
                    ])),
                createElementVNode("div", shared_rd, [
                  Ae.value && !i.embedded
                    ? (openBlock(),
                      createElementBlock(
                        "button",
                        {
                          key: 0,
                          class: "secondary-action",
                          disabled: R.value || (i.attendanceMode && !O.value),
                          onClick: N[0] || (N[0] = (L) => (n.value = !0)),
                        },
                        "Excel 导入",
                        8,
                        shared_dd,
                      ))
                    : createCommentVNode("", !0),
                  createVNode(ut, { kind: i.attendanceMode ? "ATTENDANCE" : "ROSTER" }, null, 8, ["kind"]),
                  i.embedded
                    ? createCommentVNode("", !0)
                    : (openBlock(),
                      createElementBlock(
                        "button",
                        {
                          key: 1,
                          class: "secondary-action",
                          disabled: R.value || !x.value || (i.attendanceMode && !O.value),
                          onClick: at,
                        },
                        [
                          createVNode(be, { name: "file", size: 15 }),
                          N[41] || (N[41] = createTextVNode("导出当前筛选", -1)),
                        ],
                        8,
                        shared_vd,
                      )),
                  W.value && !i.embedded
                    ? (openBlock(),
                      createElementBlock(
                        "button",
                        {
                          key: 2,
                          class: "secondary-action",
                          disabled: R.value || (i.attendanceMode && !O.value),
                          onClick: N[1] || (N[1] = (L) => (f.value = !0)),
                        },
                        "归档到项目材料",
                        8,
                        shared_cd,
                      ))
                    : createCommentVNode("", !0),
                  Ae.value && !i.attendanceMode
                    ? (openBlock(),
                      createElementBlock(
                        "button",
                        { key: 3, class: "primary-action", onClick: N[2] || (N[2] = (L) => vt()) },
                        [
                          createVNode(be, { name: "plus", size: 15 }),
                          N[42] || (N[42] = createTextVNode("录入人员", -1)),
                        ],
                      ))
                    : createCommentVNode("", !0),
                  Ae.value && i.attendanceMode
                    ? (openBlock(),
                      createElementBlock(
                        "button",
                        {
                          key: 4,
                          class: "primary-action",
                          onClick:
                            N[3] ||
                            (N[3] = (L) => {
                              ((ee.value = !0), (ue.value = ""), (U.value = ""), (le.value = ""));
                            }),
                        },
                        "添加签到节点",
                      ))
                    : createCommentVNode("", !0),
                  i.embedded
                    ? (openBlock(),
                      createBlock(
                        Me,
                        { key: 5, placement: "bottom-end", trigger: "click", width: 190 },
                        {
                          reference: withCtx(() => [
                            createElementVNode("button", shared_pd, [
                              createVNode(be, { name: "more", size: 16 }),
                              N[43] || (N[43] = createTextVNode("更多工具", -1)),
                            ]),
                          ]),
                          default: withCtx(() => [
                            createElementVNode("div", shared_md, [
                              Ae.value
                                ? (openBlock(),
                                  createElementBlock(
                                    "button",
                                    {
                                      key: 0,
                                      disabled: R.value || (i.attendanceMode && !O.value),
                                      onClick: N[4] || (N[4] = (L) => (n.value = !0)),
                                    },
                                    "Excel 导入",
                                    8,
                                    shared_yd,
                                  ))
                                : createCommentVNode("", !0),
                              createElementVNode(
                                "button",
                                { disabled: R.value || !x.value || (i.attendanceMode && !O.value), onClick: at },
                                "导出当前筛选",
                                8,
                                shared_fd,
                              ),
                              W.value
                                ? (openBlock(),
                                  createElementBlock(
                                    "button",
                                    {
                                      key: 1,
                                      disabled: R.value || (i.attendanceMode && !O.value),
                                      onClick: N[5] || (N[5] = (L) => (f.value = !0)),
                                    },
                                    "归档到项目材料",
                                    8,
                                    shared_kd,
                                  ))
                                : createCommentVNode("", !0),
                            ]),
                          ]),
                          _: 1,
                        },
                      ))
                    : createCommentVNode("", !0),
                ]),
              ]),
              withDirectives(
                (openBlock(),
                createElementBlock(
                  "form",
                  {
                    class: "identity-filters project-module-filters",
                    onSubmit:
                      N[9] ||
                      (N[9] = withModifiers(
                        (L) => {
                          ((k.value = 0), qe());
                        },
                        ["prevent"],
                      )),
                  },
                  [
                    i.embedded
                      ? createCommentVNode("", !0)
                      : (openBlock(),
                        createElementBlock("label", shared_bd, [
                          N[45] || (N[45] = createTextVNode("活动", -1)),
                          withDirectives(
                            createElementVNode(
                              "select",
                              {
                                name: "activity",
                                "onUpdate:modelValue": N[6] || (N[6] = (L) => (x.value = L)),
                                disabled: R.value,
                                onChange: de,
                              },
                              [
                                N[44] ||
                                  (N[44] = createElementVNode("option", { value: "", disabled: "" }, "请选择活动", -1)),
                                (openBlock(!0),
                                createElementBlock(
                                  Fragment,
                                  null,
                                  renderList(
                                    $.value,
                                    (L) => (
                                      openBlock(),
                                      createElementBlock(
                                        "option",
                                        { key: L.id, value: L.id },
                                        toDisplayString(L.name),
                                        9,
                                        shared_$d,
                                      )
                                    ),
                                  ),
                                  128,
                                )),
                              ],
                              40,
                              shared_gd,
                            ),
                            [[vModelSelect, x.value]],
                          ),
                        ])),
                    createElementVNode("label", shared_jd, [
                      N[46] || (N[46] = createTextVNode("姓名 / 手机号", -1)),
                      withDirectives(
                        createElementVNode(
                          "input",
                          {
                            name: "search",
                            "onUpdate:modelValue": N[7] || (N[7] = (L) => (C.value = L)),
                            maxlength: "100",
                            placeholder: "输入姓名或手机号",
                          },
                          null,
                          512,
                        ),
                        [[vModelText, C.value]],
                      ),
                    ]),
                    createElementVNode("label", null, [
                      N[48] || (N[48] = createTextVNode("名单状态", -1)),
                      withDirectives(
                        createElementVNode(
                          "select",
                          { name: "filter", "onUpdate:modelValue": N[8] || (N[8] = (L) => (S.value = L)) },
                          [
                            N[47] || (N[47] = createElementVNode("option", { value: "" }, "全部", -1)),
                            (openBlock(!0),
                            createElementBlock(
                              Fragment,
                              null,
                              renderList(
                                unref(st),
                                (L, we) => (
                                  openBlock(),
                                  createElementBlock("option", { key: we, value: we }, toDisplayString(L), 9, shared_Cd)
                                ),
                              ),
                              128,
                            )),
                          ],
                          512,
                        ),
                        [[vModelSelect, S.value]],
                      ),
                    ]),
                    createElementVNode(
                      "button",
                      { class: "secondary-action", disabled: R.value || !x.value },
                      [createVNode(be, { name: "search", size: 15 }), N[49] || (N[49] = createTextVNode("查询", -1))],
                      8,
                      shared_Id,
                    ),
                  ],
                  32,
                )),
                [[_e, unref(h)]],
              ),
              r.value
                ? (openBlock(), createElementBlock("p", shared_Ed, toDisplayString(r.value), 1))
                : createCommentVNode("", !0),
              i.attendanceMode && x.value
                ? (openBlock(),
                  createElementBlock(
                    Fragment,
                    { key: 1 },
                    [
                      createElementVNode("div", shared_wd, [
                        createElementVNode("label", null, [
                          N[51] || (N[51] = createTextVNode("签到节点", -1)),
                          withDirectives(
                            createElementVNode(
                              "select",
                              {
                                name: "node",
                                "onUpdate:modelValue": N[10] || (N[10] = (L) => (O.value = L)),
                                disabled: R.value,
                                onChange: qe,
                              },
                              [
                                N[50] ||
                                  (N[50] = createElementVNode("option", { value: "", disabled: "" }, "请选择节点", -1)),
                                (openBlock(!0),
                                createElementBlock(
                                  Fragment,
                                  null,
                                  renderList(
                                    z.value,
                                    (L) => (
                                      openBlock(),
                                      createElementBlock(
                                        "option",
                                        { key: L.id, value: L.id },
                                        toDisplayString(L.name),
                                        9,
                                        shared_Sd,
                                      )
                                    ),
                                  ),
                                  128,
                                )),
                              ],
                              40,
                              shared_xd,
                            ),
                            [[vModelSelect, O.value]],
                          ),
                        ]),
                        O.value
                          ? (openBlock(),
                            createElementBlock(
                              "button",
                              {
                                key: 0,
                                class: "secondary-action",
                                disabled: R.value,
                                onClick: N[11] || (N[11] = (L) => (v.value = !0)),
                              },
                              "签到码",
                              8,
                              shared_Td,
                            ))
                          : createCommentVNode("", !0),
                        Ae.value
                          ? (openBlock(),
                            createElementBlock(
                              "button",
                              {
                                key: 1,
                                class: "primary-action",
                                disabled: R.value || !O.value || !A.value.length,
                                onClick:
                                  N[12] ||
                                  (N[12] = (L) => {
                                    ((ie.value = !0), (K.value = ""), (Z.value = !1));
                                  }),
                              },
                              "登记选中 " + toDisplayString(A.value.length) + " 人",
                              9,
                              shared_Ad,
                            ))
                          : createCommentVNode("", !0),
                      ]),
                      O.value && V.value.some((L) => L.node_id === O.value)
                        ? (openBlock(),
                          createElementBlock("div", shared_hd, [
                            N[53] || (N[53] = createElementVNode("strong", null, "正式名单", -1)),
                            (openBlock(!0),
                            createElementBlock(
                              Fragment,
                              null,
                              renderList(
                                V.value.filter((L) => L.node_id === O.value),
                                (L) => (
                                  openBlock(),
                                  createElementBlock("span", { key: L.status }, [
                                    createTextVNode(toDisplayString(unref(pt)[L.status]), 1),
                                    createElementVNode("b", null, toDisplayString(L.total), 1),
                                    N[52] || (N[52] = createTextVNode("人", -1)),
                                  ])
                                ),
                              ),
                              128,
                            )),
                          ]))
                        : createCommentVNode("", !0),
                    ],
                    64,
                  ))
                : createCommentVNode("", !0),
              R.value
                ? (openBlock(), createBlock(ce, { key: 2, kind: "loading", title: "正在读取名单" }))
                : !x.value && !r.value
                  ? (openBlock(),
                    createBlock(ce, {
                      key: 3,
                      kind: "empty",
                      title: "暂无活动场次",
                      description: "请先在活动模块创建场次。",
                    }))
                  : x.value && !m.value.length && !r.value
                    ? (openBlock(), createBlock(ce, { key: 4, kind: "empty", title: "当前筛选下暂无人员" }))
                    : m.value.length
                      ? (openBlock(),
                        createElementBlock("div", shared_Nd, [
                          createElementVNode("table", shared__d, [
                            createElementVNode("thead", null, [
                              createElementVNode("tr", null, [
                                i.attendanceMode
                                  ? (openBlock(), createElementBlock("th", shared_Dd, "选择"))
                                  : createCommentVNode("", !0),
                                N[54] || (N[54] = createElementVNode("th", null, "姓名 / 联系方式", -1)),
                                N[55] || (N[55] = createElementVNode("th", null, "企业 / 职务", -1)),
                                N[56] || (N[56] = createElementVNode("th", null, "来源 / 状态", -1)),
                                i.attendanceMode
                                  ? (openBlock(), createElementBlock("th", shared_Vd, "当前节点记录"))
                                  : createCommentVNode("", !0),
                                i.attendanceMode
                                  ? createCommentVNode("", !0)
                                  : (openBlock(), createElementBlock("th", shared_Ud, "操作")),
                              ]),
                            ]),
                            createElementVNode("tbody", null, [
                              (openBlock(!0),
                              createElementBlock(
                                Fragment,
                                null,
                                renderList(
                                  m.value,
                                  (L) => (
                                    openBlock(),
                                    createElementBlock("tr", { key: L.id }, [
                                      i.attendanceMode
                                        ? (openBlock(),
                                          createElementBlock("td", shared_Od, [
                                            withDirectives(
                                              createElementVNode(
                                                "input",
                                                {
                                                  name: "checked",
                                                  "onUpdate:modelValue": N[13] || (N[13] = (we) => (A.value = we)),
                                                  class: "module-person-select",
                                                  type: "checkbox",
                                                  value: L.id,
                                                  "aria-label": "选择" + L.name,
                                                  disabled: !Ae.value || L.status !== "FORMAL",
                                                },
                                                null,
                                                8,
                                                shared_Pd,
                                              ),
                                              [[vModelCheckbox, A.value]],
                                            ),
                                          ]))
                                        : createCommentVNode("", !0),
                                      createElementVNode("td", null, [
                                        createElementVNode("strong", null, toDisplayString(L.name), 1),
                                        createElementVNode("p", null, toDisplayString(L.phone || "未填写手机号"), 1),
                                      ]),
                                      createElementVNode("td", null, [
                                        createTextVNode(toDisplayString(L.enterprise_name || "未填写企业"), 1),
                                        L.position
                                          ? (openBlock(),
                                            createElementBlock("p", shared_Rd, toDisplayString(L.position), 1))
                                          : createCommentVNode("", !0),
                                        L.registrationData?.fields?.some((we) => we.id.startsWith("custom_"))
                                          ? (openBlock(),
                                            createElementBlock(
                                              "button",
                                              { key: 1, class: "identity-link", onClick: (we) => (I.value = L) },
                                              "报名资料",
                                              8,
                                              shared_Md,
                                            ))
                                          : createCommentVNode("", !0),
                                      ]),
                                      createElementVNode("td", null, [
                                        createElementVNode(
                                          "span",
                                          { class: "module-status", "data-state": L.status },
                                          toDisplayString(unref(st)[L.status]),
                                          9,
                                          shared_Ld,
                                        ),
                                        L.source
                                          ? (openBlock(),
                                            createElementBlock("p", shared_qd, toDisplayString(L.source), 1))
                                          : createCommentVNode("", !0),
                                      ]),
                                      i.attendanceMode
                                        ? (openBlock(),
                                          createElementBlock("td", shared_zd, [
                                            createElementVNode(
                                              "span",
                                              { class: "module-status", "data-state": d.value[L.id]?.status },
                                              toDisplayString(
                                                d.value[L.id] ? unref(pt)[d.value[L.id].status] : "未登记",
                                              ),
                                              9,
                                              shared_Bd,
                                            ),
                                            d.value[L.id]
                                              ? (openBlock(),
                                                createElementBlock(
                                                  Fragment,
                                                  { key: 0 },
                                                  [
                                                    d.value[L.id].reason
                                                      ? (openBlock(),
                                                        createElementBlock(
                                                          "p",
                                                          shared_Fd,
                                                          toDisplayString(d.value[L.id].reason),
                                                          1,
                                                        ))
                                                      : createCommentVNode("", !0),
                                                    createElementVNode(
                                                      "small",
                                                      null,
                                                      toDisplayString(
                                                        new Date(d.value[L.id].updated_at).toLocaleString("zh-CN"),
                                                      ),
                                                      1,
                                                    ),
                                                  ],
                                                  64,
                                                ))
                                              : createCommentVNode("", !0),
                                          ]))
                                        : createCommentVNode("", !0),
                                      i.attendanceMode
                                        ? createCommentVNode("", !0)
                                        : (openBlock(),
                                          createElementBlock("td", shared_Gd, [
                                            Ae.value
                                              ? (openBlock(),
                                                createBlock(
                                                  Ge,
                                                  {
                                                    key: 0,
                                                    label: L.name + "的名单操作",
                                                    "has-more": ["PENDING", "FORMAL"].includes(L.status),
                                                  },
                                                  {
                                                    primary: withCtx(() => [
                                                      createElementVNode(
                                                        "button",
                                                        {
                                                          class: "identity-link",
                                                          onClick: (we) => {
                                                            ((B.value = L),
                                                              (ae.value =
                                                                L.status === "FORMAL" ? "CANCELLED" : "FORMAL"),
                                                              (le.value = ""));
                                                          },
                                                        },
                                                        "核验 / 变更",
                                                        8,
                                                        shared_Jd,
                                                      ),
                                                    ]),
                                                    default: withCtx(() => [
                                                      L.status === "PENDING"
                                                        ? (openBlock(),
                                                          createElementBlock(
                                                            "button",
                                                            { key: 0, class: "identity-link", onClick: (we) => vt(L) },
                                                            "编辑",
                                                            8,
                                                            shared_Kd,
                                                          ))
                                                        : createCommentVNode("", !0),
                                                      ["PENDING", "FORMAL"].includes(L.status)
                                                        ? (openBlock(),
                                                          createElementBlock(
                                                            "button",
                                                            {
                                                              key: 1,
                                                              class: "identity-link",
                                                              onClick: (we) => (y.value = L),
                                                            },
                                                            "微信绑定",
                                                            8,
                                                            shared_Wd,
                                                          ))
                                                        : createCommentVNode("", !0),
                                                    ]),
                                                    _: 2,
                                                  },
                                                  1032,
                                                  ["label", "has-more"],
                                                ))
                                              : (openBlock(), createElementBlock("span", shared_Xd, "只读")),
                                          ])),
                                    ])
                                  ),
                                ),
                                128,
                              )),
                            ]),
                          ]),
                        ]))
                      : createCommentVNode("", !0),
              x.value
                ? (openBlock(),
                  createBlock(
                    Ve,
                    {
                      key: 6,
                      "aria-label": i.attendanceMode ? "签到名单分页" : "活动名单分页",
                      page: k.value,
                      "page-size": unref(c),
                      total: w.value,
                      busy: R.value,
                      onChange: G,
                    },
                    null,
                    8,
                    ["aria-label", "page", "page-size", "total", "busy"],
                  ))
                : createCommentVNode("", !0),
              f.value
                ? (openBlock(),
                  createBlock(
                    GeneratedMaterialDialog,
                    {
                      key: 7,
                      "project-id": i.project.id,
                      "activity-id": x.value,
                      "activity-name": $.value.find((L) => L.id === x.value)?.name || "活动",
                      kind: i.attendanceMode ? "ATTENDANCE" : "ROSTER",
                      "subject-id": i.attendanceMode ? O.value : void 0,
                      search: C.value,
                      status: S.value,
                      onClose: N[14] || (N[14] = (L) => (f.value = !1)),
                      onSaved:
                        N[15] ||
                        (N[15] = (L) => {
                          ((f.value = !1), (p.value = "已归档到项目材料。"));
                        }),
                    },
                    null,
                    8,
                    ["project-id", "activity-id", "activity-name", "kind", "subject-id", "search", "status"],
                  ))
                : createCommentVNode("", !0),
              v.value && z.value.find((L) => L.id === O.value)
                ? (openBlock(),
                  createBlock(
                    AttendanceCheckInDialog,
                    {
                      key: 8,
                      "project-id": i.project.id,
                      "activity-id": x.value,
                      node: z.value.find((L) => L.id === O.value),
                      "can-manage": Ae.value,
                      onClose: N[16] || (N[16] = (L) => (v.value = !1)),
                    },
                    null,
                    8,
                    ["project-id", "activity-id", "node", "can-manage"],
                  ))
                : createCommentVNode("", !0),
              y.value
                ? (openBlock(),
                  createBlock(
                    WechatBindingDialog,
                    {
                      key: 9,
                      "project-id": i.project.id,
                      "activity-id": x.value,
                      person: y.value,
                      onClose: N[17] || (N[17] = (L) => (y.value = void 0)),
                    },
                    null,
                    8,
                    ["project-id", "activity-id", "person"],
                  ))
                : createCommentVNode("", !0),
              I.value
                ? (openBlock(),
                  createBlock(
                    Ee,
                    {
                      key: 10,
                      "model-value": !0,
                      title: "报名补充资料",
                      width: "min(560px, calc(100vw - 32px))",
                      onClose: N[18] || (N[18] = (L) => (I.value = void 0)),
                    },
                    {
                      default: withCtx(() => [
                        createElementVNode(
                          "p",
                          null,
                          toDisplayString(I.value.name) +
                            " · 报名页面 V" +
                            toDisplayString(I.value.registrationData?.version),
                          1,
                        ),
                        createElementVNode("dl", shared_Hd, [
                          (openBlock(!0),
                          createElementBlock(
                            Fragment,
                            null,
                            renderList(
                              E.value,
                              (L, we) => (
                                openBlock(),
                                createElementBlock(
                                  Fragment,
                                  { key: we },
                                  [
                                    createElementVNode("dt", null, toDisplayString(L.label), 1),
                                    createElementVNode("dd", null, toDisplayString(j(L.value)), 1),
                                  ],
                                  64,
                                )
                              ),
                            ),
                            128,
                          )),
                        ]),
                      ]),
                      _: 1,
                    },
                  ))
                : createCommentVNode("", !0),
              n.value
                ? (openBlock(),
                  createBlock(
                    Tt,
                    {
                      key: 11,
                      "project-id": i.project.id,
                      "activity-id": x.value,
                      kind: i.attendanceMode ? "ATTENDANCE" : "ROSTER",
                      "subject-id": i.attendanceMode ? O.value : void 0,
                      onClose: N[19] || (N[19] = (L) => (n.value = !1)),
                      onSaved: qe,
                    },
                    null,
                    8,
                    ["project-id", "activity-id", "kind", "subject-id"],
                  ))
                : createCommentVNode("", !0),
              i.attendanceMode &&
              x.value &&
              ["ONLINE", "HYBRID"].includes(unref(mt)($.value.find((L) => L.id === x.value)))
                ? (openBlock(),
                  createBlock(
                    OnlineParticipationPanel,
                    { key: x.value, "project-id": i.project.id, "activity-id": x.value, "can-edit": Ae.value },
                    null,
                    8,
                    ["project-id", "activity-id", "can-edit"],
                  ))
                : createCommentVNode("", !0),
              M.value
                ? (openBlock(),
                  createBlock(
                    Ee,
                    {
                      key: 13,
                      "before-close": unref(J),
                      "model-value": !0,
                      title: "维护活动名单",
                      width: "min(650px, calc(100vw - 32px))",
                      "close-on-click-modal": !1,
                      "close-on-press-escape": !R.value,
                      "show-close": !R.value,
                      onClose: N[28] || (N[28] = (L) => (M.value = !1)),
                    },
                    {
                      default: withCtx(() => [
                        withDirectives(
                          (openBlock(),
                          createElementBlock(
                            "form",
                            {
                              class: "identity-form",
                              onSubmit:
                                N[27] ||
                                (N[27] = withModifiers(
                                  (L) =>
                                    Ye(`/roster${oe.value ? `/${oe.value}` : ""}`, Q.value, oe.value ? "PUT" : "POST"),
                                  ["prevent"],
                                )),
                            },
                            [
                              r.value
                                ? (openBlock(), createElementBlock("p", shared_Yd, toDisplayString(r.value), 1))
                                : createCommentVNode("", !0),
                              createElementVNode("label", null, [
                                N[57] || (N[57] = createTextVNode("姓名", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      name: "name",
                                      "onUpdate:modelValue": N[20] || (N[20] = (L) => (Q.value.name = L)),
                                      required: "",
                                      maxlength: "100",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelText, Q.value.name]],
                                ),
                              ]),
                              createElementVNode("label", null, [
                                N[58] || (N[58] = createTextVNode("手机号", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      name: "phone",
                                      "onUpdate:modelValue": N[21] || (N[21] = (L) => (Q.value.phone = L)),
                                      maxlength: "40",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelText, Q.value.phone]],
                                ),
                              ]),
                              createVNode(
                                Xe,
                                {
                                  "selected-label": Q.value.enterpriseName,
                                  name: "enterpriseId",
                                  "project-id": i.project.id,
                                  modelValue: Q.value.enterpriseId,
                                  "onUpdate:modelValue": N[22] || (N[22] = (L) => (Q.value.enterpriseId = L)),
                                  onSelected:
                                    N[23] ||
                                    (N[23] = (L) => {
                                      L && (Q.value.enterpriseName = L.name);
                                    }),
                                  kind: "ENTERPRISE",
                                  label: "关联企业库",
                                },
                                null,
                                8,
                                ["selected-label", "project-id", "modelValue"],
                              ),
                              Q.value.enterpriseId
                                ? createCommentVNode("", !0)
                                : (openBlock(),
                                  createElementBlock("label", shared_Zd, [
                                    N[59] || (N[59] = createTextVNode("企业名称（未关联时填写）", -1)),
                                    withDirectives(
                                      createElementVNode(
                                        "input",
                                        {
                                          name: "enterpriseName",
                                          "onUpdate:modelValue": N[24] || (N[24] = (L) => (Q.value.enterpriseName = L)),
                                          maxlength: "160",
                                        },
                                        null,
                                        512,
                                      ),
                                      [[vModelText, Q.value.enterpriseName]],
                                    ),
                                  ])),
                              createElementVNode("label", null, [
                                N[60] || (N[60] = createTextVNode("来源", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      name: "source",
                                      "onUpdate:modelValue": N[25] || (N[25] = (L) => (Q.value.source = L)),
                                      maxlength: "100",
                                      placeholder: "商务局、商会、企业推荐、内部邀请等",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelText, Q.value.source]],
                                ),
                              ]),
                              a.value
                                ? (openBlock(),
                                  createElementBlock("label", shared_Qd, [
                                    withDirectives(
                                      createElementVNode(
                                        "input",
                                        {
                                          name: "duplicateAcknowledged",
                                          "onUpdate:modelValue":
                                            N[26] || (N[26] = (L) => (Q.value.duplicateAcknowledged = L)),
                                          type: "checkbox",
                                        },
                                        null,
                                        512,
                                      ),
                                      [[vModelCheckbox, Q.value.duplicateAcknowledged]],
                                    ),
                                    N[61] || (N[61] = createTextVNode("已核对当前活动重复手机号并确认保留", -1)),
                                  ]))
                                : createCommentVNode("", !0),
                              createElementVNode(
                                "button",
                                { class: "primary-action", disabled: R.value },
                                "保存为待核验名单",
                                8,
                                shared_ev,
                              ),
                            ],
                            32,
                          )),
                          [[_e, unref(h)]],
                        ),
                      ]),
                      _: 1,
                    },
                    8,
                    ["before-close", "close-on-press-escape", "show-close"],
                  ))
                : createCommentVNode("", !0),
              B.value
                ? (openBlock(),
                  createBlock(
                    Ee,
                    {
                      key: 14,
                      "model-value": !0,
                      title: "核验或变更名单",
                      width: "min(500px, calc(100vw - 32px))",
                      "close-on-click-modal": !1,
                      "close-on-press-escape": !R.value,
                      "show-close": !R.value,
                      onClose: N[31] || (N[31] = (L) => (B.value = void 0)),
                    },
                    {
                      default: withCtx(() => [
                        withDirectives(
                          (openBlock(),
                          createElementBlock(
                            "form",
                            {
                              class: "identity-form",
                              onSubmit:
                                N[30] ||
                                (N[30] = withModifiers(
                                  (L) =>
                                    Ye(`/roster/${B.value.id}/state`, {
                                      status: ae.value,
                                      revision: B.value.revision,
                                      result: "",
                                      reason: le.value,
                                    }),
                                  ["prevent"],
                                )),
                            },
                            [
                              r.value
                                ? (openBlock(), createElementBlock("p", shared_tv, toDisplayString(r.value), 1))
                                : createCommentVNode("", !0),
                              createElementVNode(
                                "p",
                                null,
                                toDisplayString(B.value.name) + " · 当前" + toDisplayString(unref(st)[B.value.status]),
                                1,
                              ),
                              createElementVNode("label", null, [
                                N[62] || (N[62] = createTextVNode("目标状态", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "select",
                                    { name: "status", "onUpdate:modelValue": N[29] || (N[29] = (L) => (ae.value = L)) },
                                    [
                                      (openBlock(!0),
                                      createElementBlock(
                                        Fragment,
                                        null,
                                        renderList(
                                          unref(st),
                                          (L, we) => (
                                            openBlock(),
                                            createElementBlock(
                                              "option",
                                              { key: we, value: we },
                                              toDisplayString(L),
                                              9,
                                              shared_lv,
                                            )
                                          ),
                                        ),
                                        128,
                                      )),
                                    ],
                                    512,
                                  ),
                                  [[vModelSelect, ae.value]],
                                ),
                              ]),
                              createElementVNode(
                                "button",
                                { class: "primary-action", disabled: R.value },
                                "确认变更",
                                8,
                                shared_av,
                              ),
                            ],
                            32,
                          )),
                          [[_e, unref(h)]],
                        ),
                      ]),
                      _: 1,
                    },
                    8,
                    ["close-on-press-escape", "show-close"],
                  ))
                : createCommentVNode("", !0),
              ee.value
                ? (openBlock(),
                  createBlock(
                    Ee,
                    {
                      key: 15,
                      "model-value": !0,
                      title: "添加签到节点",
                      width: "min(500px, calc(100vw - 32px))",
                      "close-on-click-modal": !1,
                      "close-on-press-escape": !R.value,
                      "show-close": !R.value,
                      onClose: N[35] || (N[35] = (L) => (ee.value = !1)),
                    },
                    {
                      default: withCtx(() => [
                        withDirectives(
                          (openBlock(),
                          createElementBlock(
                            "form",
                            {
                              class: "identity-form",
                              onSubmit:
                                N[34] ||
                                (N[34] = withModifiers(
                                  (L) =>
                                    Ye("/attendance", {
                                      name: ue.value,
                                      occursAt: new Date(U.value).toISOString(),
                                      reason: le.value,
                                    }),
                                  ["prevent"],
                                )),
                            },
                            [
                              r.value
                                ? (openBlock(), createElementBlock("p", shared_nv, toDisplayString(r.value), 1))
                                : createCommentVNode("", !0),
                              createElementVNode("label", null, [
                                N[63] || (N[63] = createTextVNode("节点名称", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      name: "name",
                                      "onUpdate:modelValue": N[32] || (N[32] = (L) => (ue.value = L)),
                                      required: "",
                                      maxlength: "100",
                                      placeholder: "入场、下午签到或签退",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelText, ue.value]],
                                ),
                              ]),
                              createElementVNode("label", null, [
                                N[64] || (N[64] = createTextVNode("节点时间", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      name: "occursAt",
                                      "onUpdate:modelValue": N[33] || (N[33] = (L) => (U.value = L)),
                                      type: "datetime-local",
                                      required: "",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelText, U.value]],
                                ),
                              ]),
                              createElementVNode(
                                "button",
                                { class: "primary-action", disabled: R.value },
                                "保存节点",
                                8,
                                shared_sv,
                              ),
                            ],
                            32,
                          )),
                          [[_e, unref(h)]],
                        ),
                      ]),
                      _: 1,
                    },
                    8,
                    ["close-on-press-escape", "show-close"],
                  ))
                : createCommentVNode("", !0),
              ie.value
                ? (openBlock(),
                  createBlock(
                    Ee,
                    {
                      key: 16,
                      "model-value": !0,
                      title: "确认人工签到范围",
                      width: "min(550px, calc(100vw - 32px))",
                      "close-on-click-modal": !1,
                      "close-on-press-escape": !R.value,
                      "show-close": !R.value,
                      onClose: N[40] || (N[40] = (L) => (ie.value = !1)),
                    },
                    {
                      default: withCtx(() => [
                        withDirectives(
                          (openBlock(),
                          createElementBlock(
                            "form",
                            {
                              class: "identity-form",
                              onSubmit:
                                N[39] ||
                                (N[39] = withModifiers(
                                  (L) =>
                                    Ye(`/attendance/${O.value}`, {
                                      rosterIds: A.value,
                                      status: _.value,
                                      reason: K.value,
                                      confirmed: Z.value,
                                    }),
                                  ["prevent"],
                                )),
                            },
                            [
                              r.value
                                ? (openBlock(), createElementBlock("p", shared_ov, toDisplayString(r.value), 1))
                                : createCommentVNode("", !0),
                              createElementVNode(
                                "p",
                                null,
                                toDisplayString(z.value.find((L) => L.id === O.value)?.name) +
                                  " · " +
                                  toDisplayString(A.value.length) +
                                  " 人：" +
                                  toDisplayString(
                                    m.value
                                      .filter((L) => A.value.includes(L.id))
                                      .map((L) => L.name)
                                      .join("、"),
                                  ),
                                1,
                              ),
                              createElementVNode("label", null, [
                                N[65] || (N[65] = createTextVNode("签到状态", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "select",
                                    { name: "status", "onUpdate:modelValue": N[36] || (N[36] = (L) => (_.value = L)) },
                                    [
                                      (openBlock(!0),
                                      createElementBlock(
                                        Fragment,
                                        null,
                                        renderList(
                                          unref(pt),
                                          (L, we) => (
                                            openBlock(),
                                            createElementBlock(
                                              "option",
                                              { key: we, value: we },
                                              toDisplayString(L),
                                              9,
                                              shared_iv,
                                            )
                                          ),
                                        ),
                                        128,
                                      )),
                                    ],
                                    512,
                                  ),
                                  [[vModelSelect, _.value]],
                                ),
                              ]),
                              ne.value
                                ? (openBlock(),
                                  createBlock(
                                    Je,
                                    {
                                      key: 1,
                                      modelValue: K.value,
                                      "onUpdate:modelValue": N[37] || (N[37] = (L) => (K.value = L)),
                                      options: ["更正签到状态", "补录签到", "核对后调整"],
                                    },
                                    null,
                                    8,
                                    ["modelValue"],
                                  ))
                                : createCommentVNode("", !0),
                              createElementVNode("label", shared_uv, [
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      name: "confirmed",
                                      "onUpdate:modelValue": N[38] || (N[38] = (L) => (Z.value = L)),
                                      required: "",
                                      type: "checkbox",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelCheckbox, Z.value]],
                                ),
                                N[66] || (N[66] = createTextVNode("已核实人员及节点范围，确认人工登记", -1)),
                              ]),
                              createElementVNode(
                                "button",
                                { class: "primary-action", disabled: R.value || !Z.value },
                                "确认登记",
                                8,
                                shared_rv,
                              ),
                            ],
                            32,
                          )),
                          [[_e, unref(h)]],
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
            shared_od,
          )
        );
      }
    );
  },
});
const ProjectRosterPanel = Oe(ProjectRosterPanelDefinition, [["__scopeId", "data-v-fc4b18ef"]]);

export default ProjectRosterPanel;
</script>
