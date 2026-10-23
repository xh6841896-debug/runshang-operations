<script>
/** RaceScorePanel 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/RaceControlView.css";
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
} from "../../modules/runtime.js";
import { b as J } from "../../modules/race-api.js";
import {
  shared_Ue,
  shared_Le,
  shared_Ae,
  shared_Ee,
  shared_xe,
  shared_Te,
  shared_Ie,
  shared_Ve,
  shared_De,
  shared_Me,
  shared_Oe,
} from "../../modules/race-control-view.js";
const RaceScorePanel = defineComponent({
  __name: "RaceScorePanel",
  props: { session: {}, disabled: { type: Boolean } },
  emits: ["command", "setup"],
  setup(m, { emit: U }) {
    const f = m,
      $ = U,
      _ = computed(() => ["ROUND3", "AWARDS"].includes(f.session.state.phase)),
      u = computed(() => J(f.session.state)),
      a = computed(() => [...u.value].sort((d, n) => d.no - n.no)),
      r = computed(() => new Map(u.value.map((d, n) => [d.no, n + 1]))),
      S = (d) => (_.value ? d.round3Score : d.round2Score),
      b = (d) =>
        f.disabled || !["ROUND2", "ROUND3"].includes(f.session.state.phase) || f.session.state.finishers.includes(d.no);
    function k(d, n) {
      b(d) || (n < 0 && S(d) === 0) || $("command", { action: "SCORE", teamNo: d.no, delta: n });
    }
    return (d, n) => (
      openBlock(),
      createElementBlock("section", shared_Ue, [
        n[4] ||
          (n[4] = createElementVNode(
            "div",
            { class: "race-section-heading" },
            [
              createElementVNode("div", null, [
                createElementVNode("h2", null, "现场计分"),
                createElementVNode("p", { class: "race-help" }, "按队号固定排列 · 当前排名随成绩更新 · 扣分最低为 0"),
              ]),
            ],
            -1,
          )),
        a.value.length
          ? (openBlock(),
            createElementBlock("ol", shared_Ee, [
              (openBlock(!0),
              createElementBlock(
                Fragment,
                null,
                renderList(
                  a.value,
                  (v) => (
                    openBlock(),
                    createElementBlock(
                      "li",
                      {
                        key: v.no,
                        class: normalizeClass(["race-score-row", { locked: m.session.state.finishers.includes(v.no) }]),
                        "data-team": v.no,
                      },
                      [
                        createElementVNode("span", shared_Te, toDisplayString(String(v.no).padStart(2, "0")), 1),
                        createElementVNode("div", shared_Ie, [
                          createElementVNode("strong", null, toDisplayString(v.name), 1),
                          createElementVNode(
                            "span",
                            null,
                            toDisplayString(
                              m.session.state.finishers.includes(v.no)
                                ? "已达线 · 锁定计分"
                                : "当前第 " + r.value.get(v.no) + " 名",
                            ),
                            1,
                          ),
                        ]),
                        createElementVNode("strong", shared_Ve, [
                          createTextVNode(toDisplayString(S(v)), 1),
                          n[3] || (n[3] = createElementVNode("small", null, "分", -1)),
                        ]),
                        createElementVNode("div", shared_De, [
                          (openBlock(),
                          createElementBlock(
                            Fragment,
                            null,
                            renderList([10, 30, -10, -30], (L) =>
                              createElementVNode(
                                "button",
                                {
                                  key: L,
                                  type: "button",
                                  class: normalizeClass(L > 0 ? "race-add-score" : "race-deduct-score"),
                                  "aria-label": `${v.no}号队 ${v.name} ${L > 0 ? "加" : "减"}${Math.abs(L)}分`,
                                  disabled: b(v) || (L < 0 && S(v) === 0),
                                  onClick: (R) => k(v, L),
                                },
                                toDisplayString(L > 0 ? "+" : "−") + toDisplayString(Math.abs(L)),
                                11,
                                shared_Me,
                              ),
                            ),
                            64,
                          )),
                        ]),
                      ],
                      10,
                      shared_xe,
                    )
                  ),
                ),
                128,
              )),
            ]))
          : (openBlock(),
            createElementBlock("div", shared_Le, [
              n[1] || (n[1] = createElementVNode("h3", null, "比赛场次已创建，请设置参赛队伍", -1)),
              n[2] ||
                (n[2] = createElementVNode("p", { class: "race-help" }, "保存队伍后，就可以逐队直接加减分。", -1)),
              m.session.canManage
                ? (openBlock(),
                  createElementBlock(
                    "button",
                    {
                      key: 0,
                      class: "primary-action",
                      disabled: m.disabled,
                      onClick: n[0] || (n[0] = (v) => $("setup")),
                    },
                    "设置参赛队伍",
                    8,
                    shared_Ae,
                  ))
                : createCommentVNode("", !0),
            ])),
        _.value
          ? (openBlock(),
            createElementBlock(
              "p",
              shared_Oe,
              "150 分达线。首队达线时其余四队无同分即结束；有同分则继续至第二队达线。",
            ))
          : createCommentVNode("", !0),
      ])
    );
  },
});

export default RaceScorePanel;
</script>
