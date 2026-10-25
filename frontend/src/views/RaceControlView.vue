<script>
/** RaceControlView 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../styles/online/RaceControlView.css";
import {
  defineComponent,
  createElementBlock,
  createElementVNode,
  createCommentVNode,
  Fragment,
  renderList,
  computed,
  openBlock,
  normalizeClass,
  toDisplayString,
  createTextVNode,
  ref,
  watch,
  createVNode,
  withCtx,
  onBeforeUnmount,
  createBlock,
  resolveComponent,
  unref,
  useRouter,
  useRoute,
} from "../modules/runtime.js";
import { useWorkspaceTrail } from "../composables/useWorkspaceNavigation";
import { b as J, r as V, a as se } from "../modules/race-api.js";
import { u as we, a as Se } from "../modules/race-output.js";
import { _ as ue } from "../modules/page-state.js";
import { _ as Ce } from "../modules/race-editor.js";
import { _ as Z } from "../modules/component-options.js";
import { A as Ne } from "../modules/action-menu.js";
import RaceScorePanel from "../components/races/RaceScorePanel.vue";
import RacePreflightPanel from "../components/online/RacePreflightPanel.vue";
import RacePlaybackStatus from "../components/online/RacePlaybackStatus.vue";
import RaceBackgroundPanel from "../components/races/RaceBackgroundPanel.vue";
import RaceViewersDialog from "../components/races/RaceViewersDialog.vue";
import {
  shared_zs,
  shared_Ws,
  shared_Ys,
  shared_Qs,
  shared_Gs,
  shared_Xs,
  shared_Hs,
  shared_Js,
  shared_Ks,
  shared_Zs,
  shared_ea,
  shared_sa,
  shared_aa,
  shared_ta,
  shared_na,
  shared_la,
  shared_oa,
  shared_ia,
  shared_ua,
  shared_ra,
  shared_da,
  shared_ca,
  shared_va,
  shared_pa,
  shared_ya,
  shared_fa,
  shared_ba,
  shared_ka,
  shared_ma,
  shared_ha,
  shared_ga,
  shared__a,
  shared_$a,
  shared_Ra,
  shared_wa,
} from "../modules/race-control-view.js";
const RaceControlViewDefinition = defineComponent({
  __name: "RaceControlView",
  setup(m) {
    const U = useRoute(),
      f = useRouter(),
      $ = computed(() => String(U.params.id)),
      _ = [
        { id: "score", name: "比赛控制" },
        { id: "display", name: "屏幕管理" },
        { id: "preflight", name: "赛前配置" },
        { id: "history", name: "操作记录" },
      ],
      u = computed(() =>
        U.query.section === "assets"
          ? "preflight"
          : _.some((g) => g.id === U.query.section)
            ? String(U.query.section)
            : "score",
      ),
      {
        session: a,
        connected: r,
        loading: S,
        busy: b,
        error: k,
        lastSyncedAt: d,
        refresh: n,
        command: v,
        accept: L,
      } = we($),
      { backgrounds: R, backgroundError: h } = Se(a),
      c = ref(null),
      C = ref(!1),
      F = ref(""),
      q = ref(""),
      Y = ref([]),
      Q = ref(""),
      G = ref(!1),
      ee = ref(!1),
      E = computed(() => b.value || C.value || ee.value || !r.value || !a.value?.canManage),
      ne = computed(() => {
        if (!a.value || a.value.state.phase !== "ROUND2" || a.value.state.teams.length < 6) return !1;
        const g = J(a.value.state);
        return g[4]?.round2Score === g[5]?.round2Score;
      });
    useWorkspaceTrail(() => [{ label: "赛事大屏", to: "/races" }, { label: a.value?.name || "比赛控制台", to: { path: U.path, query: { section: "score" } } }, { label: _.find(item => item.id === u.value)?.name || "比赛控制" }]);
    let X = 0;
    (onBeforeUnmount(() => {
      X++;
    }),
      watch(
        () => [a.value?.id, a.value?.revision],
        async () => {
          const g = ++X,
            l = $.value;
          if (!a.value) {
            Y.value = [];
            return;
          }
          try {
            const D = await V.history(l);
            g === X && l === $.value && ((Y.value = D), (Q.value = ""));
          } catch {
            g === X && (Q.value = "计分记录暂时无法读取。");
          }
        },
        { immediate: !0 },
      ),
      watch($, () => {
        ((c.value = null), (q.value = ""), (F.value = ""), (Y.value = []));
      }));
    async function H(g) {
      if (
        E.value ||
        !a.value ||
        (g.action === "QUALIFY" &&
          !window.confirm(`确认晋级前五名？
${J(a.value.state)
  .slice(0, 5)
  .map((N) => `${N.no}号 ${N.name}：${N.round2Score}分`).join(`
`)}
确认后第二环节计分锁定。`)) ||
        (g.action === "START_FINAL" && !window.confirm("进入第三环节？晋级队伍本轮从 0 分开始，第二环节成绩保留。"))
      )
        return;
      const l = a.value.state.teams.find((N) => N.no === g.teamNo),
        D = ["ROUND3", "AWARDS"].includes(a.value.state.phase),
        y = l ? (D ? l.round3Score : l.round2Score) : 0;
      ((F.value = ""), (q.value = ""));
      try {
        await v(g);
        const N = a.value?.state.teams.find((be) => be.no === g.teamNo),
          oe = N ? (D ? N.round3Score : N.round2Score) : 0,
          ie = oe - y;
        q.value =
          g.action === "SCORE"
            ? `${String(g.teamNo).padStart(2, "0")}号队 · ${N?.name} ${ie > 0 ? "+" : ""}${ie} 分，当前 ${oe} 分。服务端已保存，播放端状态请看下方确认。`
            : "比赛状态已保存，请核对播放电脑状态。";
      } catch (N) {
        F.value = N instanceof Error ? N.message : "操作未确认，请核对最新成绩后再决定，系统不会自动重复计分。";
      }
    }
    function le(g = !1) {
      window.confirm(
        g ? "清空第三环节成绩并重新开始本轮？第二环节成绩和背景保留。" : "清空两轮成绩并返回第二环节？队名与背景保留。",
      ) && H({ action: g ? "RESET_FINAL" : "RESET", confirmed: !0 });
    }
    async function pe() {
      ((c.value = null), await n(), (q.value = "比赛设置已保存。"));
    }
    async function ye() {
      if (E.value || !a.value) return;
      const g = a.value;
      if (window.confirm(`删除比赛「${g.name}」？删除后场次列表和旧播放地址均不可访问，成绩及审计记录保留。`)) {
        ((ee.value = !0), (F.value = ""));
        try {
          (await V.remove(g.id, g.revision), await f.replace("/races"));
        } catch (l) {
          ((F.value = l instanceof Error ? l.message : "删除失败，请核对场次后重试。"), await n());
        } finally {
          ee.value = !1;
        }
      }
    }
    const fe = (g) =>
      g.action === "SCORE"
        ? `${g.teamName} ${g.delta > 0 ? "+" : ""}${g.delta} 分`
        : {
            QUALIFY: "确认晋级",
            START_FINAL: "进入第三环节",
            RESET: "重置整场",
            RESET_FINAL: "重播第三环节",
            MOTION: "调整动态效果",
          }[g.action] || g.action;
    return (g, l) => {
      const D = resolveComponent("RouterLink");
      return (
        openBlock(),
        createElementBlock("div", shared_zs, [
          unref(S) && !unref(a)
            ? (openBlock(), createBlock(ue, { key: 0, kind: "loading", title: "正在连接比赛" }))
            : unref(a)
              ? (openBlock(),
                createElementBlock(
                  Fragment,
                  { key: 2 },
                  [
                    createVNode(
                      D,
                      { class: "race-back", to: "/races" },
                      { default: withCtx(() => [...(l[15] || (l[15] = [createTextVNode("← 比赛场次", -1)]))]), _: 1 },
                    ),
                    createElementVNode("header", shared_Ws, [
                      createElementVNode("div", null, [
                        l[16] || (l[16] = createElementVNode("span", { class: "console-eyebrow" }, "赛事控制台", -1)),
                        createElementVNode("h1", null, toDisplayString(unref(a).name), 1),
                        createElementVNode("p", null, [
                          createElementVNode(
                            "span",
                            { class: normalizeClass(["race-connection", { online: unref(r) }]) },
                            toDisplayString(unref(r) ? "实时连接" : "连接中断"),
                            3,
                          ),
                          createTextVNode(
                            " · " +
                              toDisplayString(unref(a).state.teams.length) +
                              " 支队伍 · v" +
                              toDisplayString(unref(a).revision),
                            1,
                          ),
                          unref(a).name.startsWith("【彩排】")
                            ? (openBlock(), createElementBlock("span", shared_Ys, " · 彩排场次"))
                            : createCommentVNode("", !0),
                        ]),
                      ]),
                      unref(a).canManage
                        ? (openBlock(),
                          createBlock(
                            Ne,
                            { key: 0, label: "比赛维护" },
                            {
                              primary: withCtx(() => [
                                createElementVNode(
                                  "span",
                                  shared_Qs,
                                  toDisplayString(unref(se)[unref(a).state.phase]),
                                  1,
                                ),
                              ]),
                              default: withCtx(() => [
                                ["ROUND3", "AWARDS"].includes(unref(a).state.phase)
                                  ? (openBlock(),
                                    createElementBlock(
                                      "button",
                                      {
                                        key: 0,
                                        class: "secondary-action",
                                        disabled: E.value,
                                        onClick: l[1] || (l[1] = (y) => le(!0)),
                                      },
                                      "重置第三环节",
                                      8,
                                      shared_Gs,
                                    ))
                                  : createCommentVNode("", !0),
                                createElementVNode(
                                  "button",
                                  {
                                    class: "secondary-action",
                                    disabled: E.value,
                                    onClick: l[2] || (l[2] = (y) => le()),
                                  },
                                  "重置整场",
                                  8,
                                  shared_Xs,
                                ),
                                createElementVNode(
                                  "button",
                                  { class: "secondary-action", disabled: E.value, onClick: ye },
                                  "删除比赛场次",
                                  8,
                                  shared_Hs,
                                ),
                              ]),
                              _: 1,
                            },
                          ))
                        : createCommentVNode("", !0),
                    ]),
                    unref(a).canManage
                      ? createCommentVNode("", !0)
                      : (openBlock(),
                        createElementBlock("p", shared_Js, "当前账号只读，计分与配置由场次管理人员操作。")),
                    F.value
                      ? (openBlock(), createElementBlock("p", shared_Ks, toDisplayString(F.value), 1))
                      : createCommentVNode("", !0),
                    q.value
                      ? (openBlock(), createElementBlock("p", shared_Zs, toDisplayString(q.value), 1))
                      : createCommentVNode("", !0),
                    unref(r)
                      ? createCommentVNode("", !0)
                      : (openBlock(),
                        createElementBlock(
                          "p",
                          shared_ea,
                          "连接中断，已暂停计分。最后同步：" +
                            toDisplayString(
                              unref(d) ? new Date(unref(d)).toLocaleTimeString("zh-CN", { hour12: !1 }) : "尚未同步",
                            ) +
                            "。",
                          1,
                        )),
                    createElementVNode("nav", shared_sa, [
                      (openBlock(),
                      createElementBlock(
                        Fragment,
                        null,
                        renderList(_, (y) =>
                          createVNode(
                            D,
                            {
                              key: y.id,
                              to: { query: { section: y.id } },
                              "aria-current": u.value === y.id ? "page" : void 0,
                            },
                            { default: withCtx(() => [createTextVNode(toDisplayString(y.name), 1)]), _: 2 },
                            1032,
                            ["to", "aria-current"],
                          ),
                        ),
                        64,
                      )),
                    ]),
                    u.value === "score"
                      ? (openBlock(),
                        createElementBlock(
                          Fragment,
                          { key: 4 },
                          [
                            createElementVNode("section", shared_aa, [
                              createElementVNode("div", null, [
                                l[17] ||
                                  (l[17] = createElementVNode("span", { class: "console-eyebrow" }, "当前环节", -1)),
                                createElementVNode("strong", null, toDisplayString(unref(se)[unref(a).state.phase]), 1),
                                ne.value
                                  ? (openBlock(),
                                    createElementBlock("p", shared_ta, "第五、第六名同分，请处理同分后再确认晋级。"))
                                  : unref(a).state.phase === "QUALIFIED"
                                    ? (openBlock(),
                                      createElementBlock("p", shared_na, "前五名已确认，第三环节从 0 分开始。"))
                                    : unref(a).state.phase === "AWARDS"
                                      ? (openBlock(),
                                        createElementBlock("p", shared_la, "比赛结束：前两队一等奖，其余三队二等奖。"))
                                      : (openBlock(),
                                        createElementBlock(
                                          "p",
                                          shared_oa,
                                          "按固定队号计分，两块屏幕同步读取比赛数据。",
                                        )),
                              ]),
                              unref(a).state.phase === "ROUND2"
                                ? (openBlock(),
                                  createElementBlock(
                                    "button",
                                    {
                                      key: 0,
                                      class: "primary-action",
                                      disabled: E.value || ne.value || unref(a).state.teams.length < 6,
                                      onClick: l[3] || (l[3] = (y) => H({ action: "QUALIFY" })),
                                    },
                                    "确认前五名 → 晋级展示",
                                    8,
                                    shared_ia,
                                  ))
                                : createCommentVNode("", !0),
                              unref(a).state.phase === "QUALIFIED"
                                ? (openBlock(),
                                  createElementBlock(
                                    "button",
                                    {
                                      key: 1,
                                      class: "primary-action",
                                      disabled: E.value,
                                      onClick: l[4] || (l[4] = (y) => H({ action: "START_FINAL" })),
                                    },
                                    "开始第三环节",
                                    8,
                                    shared_ua,
                                  ))
                                : createCommentVNode("", !0),
                            ]),
                            createElementVNode("div", shared_ra, [
                              createVNode(
                                RaceScorePanel,
                                {
                                  session: unref(a),
                                  disabled: E.value,
                                  onCommand: H,
                                  onSetup: l[5] || (l[5] = (y) => (c.value = "teams")),
                                },
                                null,
                                8,
                                ["session", "disabled"],
                              ),
                              createElementVNode("aside", shared_da, [
                                unref(a).canManage
                                  ? (openBlock(),
                                    createBlock(
                                      RacePlaybackStatus,
                                      { key: 0, id: $.value, revision: unref(a).revision },
                                      null,
                                      8,
                                      ["id", "revision"],
                                    ))
                                  : createCommentVNode("", !0),
                                createElementVNode("section", shared_ca, [
                                  l[18] || (l[18] = createElementVNode("h2", null, "实时排名", -1)),
                                  createElementVNode("ol", null, [
                                    (openBlock(!0),
                                    createElementBlock(
                                      Fragment,
                                      null,
                                      renderList(
                                        unref(J)(unref(a).state),
                                        (y, N) => (
                                          openBlock(),
                                          createElementBlock("li", { key: y.no }, [
                                            createElementVNode("b", null, toDisplayString(N + 1), 1),
                                            createElementVNode("span", null, toDisplayString(y.name), 1),
                                            createElementVNode(
                                              "strong",
                                              null,
                                              toDisplayString(
                                                ["ROUND3", "AWARDS"].includes(unref(a).state.phase)
                                                  ? y.round3Score
                                                  : y.round2Score,
                                              ),
                                              1,
                                            ),
                                          ])
                                        ),
                                      ),
                                      128,
                                    )),
                                  ]),
                                ]),
                              ]),
                            ]),
                          ],
                          64,
                        ))
                      : createCommentVNode("", !0),
                    u.value === "display"
                      ? (openBlock(),
                        createElementBlock(
                          Fragment,
                          { key: 5 },
                          [
                            createVNode(
                              RacePreflightPanel,
                              {
                                session: unref(a),
                                backgrounds: unref(R),
                                disabled: E.value,
                                onBusy: l[6] || (l[6] = (y) => (C.value = y)),
                                onSaved: unref(L),
                              },
                              null,
                              8,
                              ["session", "backgrounds", "disabled", "onSaved"],
                            ),
                            unref(h)
                              ? (openBlock(), createElementBlock("p", shared_va, toDisplayString(unref(h)), 1))
                              : createCommentVNode("", !0),
                            unref(a).canManage
                              ? (openBlock(),
                                createBlock(
                                  RacePlaybackStatus,
                                  { key: 1, id: $.value, revision: unref(a).revision },
                                  null,
                                  8,
                                  ["id", "revision"],
                                ))
                              : createCommentVNode("", !0),
                          ],
                          64,
                        ))
                      : createCommentVNode("", !0),
                    u.value === "preflight"
                      ? (openBlock(),
                        createElementBlock("section", shared_pa, [
                          createElementVNode("div", shared_ya, [
                            createElementVNode("div", null, [
                              l[19] || (l[19] = createElementVNode("h2", null, "赛前配置", -1)),
                              createElementVNode(
                                "p",
                                shared_fa,
                                toDisplayString(unref(a).state.teams.length) +
                                  " 支队伍 · " +
                                  toDisplayString(
                                    unref(a).name.startsWith("【彩排】")
                                      ? "彩排场次，正式比赛请新建独立场次"
                                      : "正式场次",
                                  ),
                                1,
                              ),
                            ]),
                          ]),
                          createElementVNode("div", shared_ba, [
                            unref(a).canManage
                              ? (openBlock(),
                                createElementBlock(
                                  "button",
                                  { key: 0, disabled: E.value, onClick: l[7] || (l[7] = (y) => (c.value = "teams")) },
                                  [
                                    ...(l[20] ||
                                      (l[20] = [
                                        createElementVNode("strong", null, "参赛队伍", -1),
                                        createElementVNode("span", null, "设置队名、数量和固定队号", -1),
                                      ])),
                                  ],
                                  8,
                                  shared_ka,
                                ))
                              : createCommentVNode("", !0),
                            unref(a).canManage
                              ? (openBlock(),
                                createElementBlock(
                                  "button",
                                  {
                                    key: 1,
                                    disabled: E.value,
                                    onClick: l[8] || (l[8] = (y) => (c.value = "settings")),
                                  },
                                  [
                                    ...(l[21] ||
                                      (l[21] = [
                                        createElementVNode("strong", null, "场次资料", -1),
                                        createElementVNode("span", null, "修改比赛名称", -1),
                                      ])),
                                  ],
                                  8,
                                  shared_ma,
                                ))
                              : createCommentVNode("", !0),
                            unref(a).canManageViewers
                              ? (openBlock(),
                                createElementBlock(
                                  "button",
                                  { key: 2, disabled: E.value, onClick: l[9] || (l[9] = (y) => (G.value = !0)) },
                                  [
                                    ...(l[22] ||
                                      (l[22] = [
                                        createElementVNode("strong", null, "播放权限", -1),
                                        createElementVNode("span", null, "指定可以打开播放页的员工", -1),
                                      ])),
                                  ],
                                  8,
                                  shared_ha,
                                ))
                              : createCommentVNode("", !0),
                          ]),
                          createVNode(
                            RaceBackgroundPanel,
                            {
                              session: unref(a),
                              backgrounds: unref(R),
                              disabled: E.value,
                              onBusy: l[10] || (l[10] = (y) => (C.value = y)),
                              onSaved: unref(L),
                            },
                            null,
                            8,
                            ["session", "backgrounds", "disabled", "onSaved"],
                          ),
                        ]))
                      : createCommentVNode("", !0),
                    u.value === "history"
                      ? (openBlock(),
                        createElementBlock("section", shared_ga, [
                          l[23] ||
                            (l[23] = createElementVNode(
                              "div",
                              { class: "race-section-heading" },
                              [
                                createElementVNode("h2", null, "最近操作"),
                                createElementVNode("span", null, "最近 20 笔"),
                              ],
                              -1,
                            )),
                          Q.value
                            ? (openBlock(), createElementBlock("p", shared__a, toDisplayString(Q.value), 1))
                            : Y.value.length
                              ? (openBlock(),
                                createElementBlock("ol", shared_Ra, [
                                  (openBlock(!0),
                                  createElementBlock(
                                    Fragment,
                                    null,
                                    renderList(
                                      Y.value,
                                      (y, N) => (
                                        openBlock(),
                                        createElementBlock("li", { key: N }, [
                                          createElementVNode("strong", null, toDisplayString(fe(y)), 1),
                                          createElementVNode(
                                            "span",
                                            null,
                                            toDisplayString(unref(se)[y.phase]) +
                                              " · " +
                                              toDisplayString(y.actorName) +
                                              " · " +
                                              toDisplayString(new Date(y.occurredAt).toLocaleString("zh-CN")),
                                            1,
                                          ),
                                          y.reason
                                            ? (openBlock(),
                                              createElementBlock("p", shared_wa, toDisplayString(y.reason), 1))
                                            : createCommentVNode("", !0),
                                        ])
                                      ),
                                    ),
                                    128,
                                  )),
                                ]))
                              : (openBlock(), createElementBlock("p", shared_$a, "尚无计分或环节操作。")),
                        ]))
                      : createCommentVNode("", !0),
                    c.value
                      ? (openBlock(),
                        createBlock(
                          Ce,
                          {
                            key: 8,
                            session: unref(a),
                            mode: c.value,
                            onClose: l[11] || (l[11] = (y) => (c.value = null)),
                            onSaved: pe,
                          },
                          null,
                          8,
                          ["session", "mode"],
                        ))
                      : createCommentVNode("", !0),
                    G.value
                      ? (openBlock(),
                        createBlock(
                          RaceViewersDialog,
                          {
                            key: 9,
                            session: unref(a),
                            onClose: l[12] || (l[12] = (y) => (G.value = !1)),
                            onSaved:
                              l[13] ||
                              (l[13] = (y) => {
                                (unref(L)(y), (G.value = !1), (q.value = "播放权限已保存。"));
                              }),
                          },
                          null,
                          8,
                          ["session"],
                        ))
                      : createCommentVNode("", !0),
                  ],
                  64,
                ))
              : (openBlock(),
                createBlock(
                  ue,
                  { key: 1, kind: "error", title: "比赛暂不可访问", description: unref(k) },
                  {
                    default: withCtx(() => [
                      createElementVNode(
                        "button",
                        { class: "secondary-action", onClick: l[0] || (l[0] = (...y) => unref(n) && unref(n)(...y)) },
                        "重试连接",
                      ),
                      createVNode(
                        D,
                        { class: "secondary-action", to: "/races" },
                        {
                          default: withCtx(() => [...(l[14] || (l[14] = [createTextVNode("返回场次列表", -1)]))]),
                          _: 1,
                        },
                      ),
                    ]),
                    _: 1,
                  },
                  8,
                  ["description"],
                )),
        ])
      );
    };
  },
});
const RaceControlView = Z(RaceControlViewDefinition, [["__scopeId", "data-v-f9699415"]]);

export default RaceControlView;
</script>
