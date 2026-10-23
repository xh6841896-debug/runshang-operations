<script>
/** RaceEditor 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */

import {
  defineComponent,
  useAuthStore,
  ref,
  onMounted,
  createBlock,
  withCtx,
  resolveComponent,
  openBlock,
  createElementVNode,
  createElementBlock,
  toDisplayString,
  createCommentVNode,
  createTextVNode,
  withDirectives,
  vModelText,
  Fragment,
  vModelCheckbox,
  unref,
  vModelSelect,
  renderList,
  withModifiers,
  computed,
} from "../../modules/runtime.js";
import { r as D } from "../../modules/race-api.js";
import { p as Y } from "../../modules/project-api.js";
import {
  shared_Z,
  shared__,
  shared_ee,
  shared_se,
  shared_te,
  shared_oe,
  shared_ae,
  shared_le,
  shared_ne,
  shared_ie,
  shared_re,
  shared_ue,
  shared_de,
  shared_ve,
} from "../../modules/race-editor.js";
const RaceEditor = defineComponent({
  __name: "RaceEditor",
  props: { session: {}, mode: {} },
  emits: ["close", "saved"],
  setup(v, { emit: F }) {
    const a = v,
      M = F,
      L = a.session?.revision || 0,
      $ = useAuthStore(),
      k = ref(a.session?.projectId || ""),
      j = ref(a.session?.name || ""),
      r = ref(!1),
      g = ref(""),
      B = ref(
        a.session?.state.teams.map((o) => o.name).join(`
`) ||
          [
            "海峡先锋",
            "闽江竞锋",
            "凌云报关",
            "丝路领航",
            "逐浪精英",
            "远航通关",
            "榕城奋进",
            "同心致远",
            "蓝海破浪",
            "卓越同行",
          ].join(`
`),
      ),
      c = a.mode === "teams",
      I = ref(!1),
      N = ref(""),
      m = ref(0),
      w = ref(0),
      C = ref([]),
      h = ref(""),
      y = ref(!1),
      x = ref(a.session?.projectId ? { id: a.session.projectId, name: a.session.projectName || "已关联项目" } : void 0),
      q = computed(() => (x.value && !C.value.some((o) => o.id === x.value?.id) ? [x.value, ...C.value] : C.value));
    async function V(o = 0) {
      if ($.can("project:read")) {
        ((y.value = !0), (h.value = ""));
        try {
          const e = await Y.list(N.value, "", o);
          ((C.value = e.items), (w.value = e.total), (m.value = o));
        } catch {
          h.value = "关联项目暂时无法读取，可先独立创建比赛。";
        } finally {
          y.value = !1;
        }
      }
    }
    async function P() {
      if (!r.value) {
        ((r.value = !0), (g.value = ""));
        try {
          const o = c
            ? B.value
                .split(/\r?\n/)
                .map((u) => u.trim())
                .filter(Boolean)
            : a.session?.state.teams.map((u) => u.name) || [];
          if (c && (o.length < 6 || o.length > 20 || new Set(o).size !== o.length || o.some((u) => u.length > 32)))
            throw Error("请逐行填写 6 至 20 个不重复队名，每个不超过 32 个字符。");
          const e = !a.session && I.value ? `【彩排】${j.value.trim()}` : j.value.trim();
          if (e.length > 160) throw Error("比赛名称含彩排标识不能超过 160 个字符。");
          const E = { name: e, projectId: k.value || null, teams: o, revision: L },
            s = a.session ? (await D.update(a.session.id, E)).id : await D.create(E);
          M("saved", s);
        } catch (o) {
          g.value = o instanceof Error ? o.message : "保存失败，请重试。";
        } finally {
          r.value = !1;
        }
      }
    }
    return (
      onMounted(() => {
        a.session && !c && V();
      }),
      (o, e) => {
        const E = resolveComponent("el-dialog");
        return (
          openBlock(),
          createBlock(
            E,
            {
              "model-value": !0,
              title: c ? "设置参赛队伍" : v.session ? "比赛场次设置" : "新建比赛场次",
              width: "min(620px, calc(100vw - 32px))",
              "close-on-click-modal": !1,
              "close-on-press-escape": !r.value,
              "show-close": !r.value,
              onClose: e[10] || (e[10] = (s) => M("close")),
            },
            {
              default: withCtx(() => [
                createElementVNode(
                  "form",
                  { class: "identity-form race-editor", onSubmit: withModifiers(P, ["prevent"]) },
                  [
                    g.value
                      ? (openBlock(), createElementBlock("p", shared_Z, toDisplayString(g.value), 1))
                      : createCommentVNode("", !0),
                    c
                      ? (openBlock(),
                        createElementBlock(
                          Fragment,
                          { key: 1 },
                          [
                            createElementVNode("label", null, [
                              e[11] || (e[11] = createTextVNode("参赛队伍", -1)),
                              withDirectives(
                                createElementVNode(
                                  "textarea",
                                  {
                                    "onUpdate:modelValue": e[0] || (e[0] = (s) => (B.value = s)),
                                    required: "",
                                    rows: "10",
                                    "aria-describedby": "race-team-help",
                                  },
                                  null,
                                  512,
                                ),
                                [[vModelText, B.value]],
                              ),
                            ]),
                            e[12] ||
                              (e[12] = createElementVNode(
                                "p",
                                { id: "race-team-help", class: "race-help" },
                                "每行一支队伍，6 至 20 支；保存顺序就是计分区的固定队号。已有成绩时修改队名会保留分数，调整数量须先重置整场。",
                                -1,
                              )),
                          ],
                          64,
                        ))
                      : (openBlock(),
                        createElementBlock(
                          Fragment,
                          { key: 2 },
                          [
                            createElementVNode("label", null, [
                              e[13] || (e[13] = createTextVNode("比赛名称", -1)),
                              withDirectives(
                                createElementVNode(
                                  "input",
                                  {
                                    "onUpdate:modelValue": e[1] || (e[1] = (s) => (j.value = s)),
                                    required: "",
                                    maxlength: "160",
                                    autocomplete: "off",
                                  },
                                  null,
                                  512,
                                ),
                                [[vModelText, j.value]],
                              ),
                            ]),
                            v.session
                              ? createCommentVNode("", !0)
                              : (openBlock(),
                                createElementBlock("label", shared__, [
                                  withDirectives(
                                    createElementVNode(
                                      "input",
                                      {
                                        "onUpdate:modelValue": e[2] || (e[2] = (s) => (I.value = s)),
                                        type: "checkbox",
                                      },
                                      null,
                                      512,
                                    ),
                                    [[vModelCheckbox, I.value]],
                                  ),
                                  e[14] || (e[14] = createTextVNode("这是彩排场次", -1)),
                                ])),
                            v.session
                              ? createCommentVNode("", !0)
                              : (openBlock(),
                                createElementBlock(
                                  "p",
                                  shared_ee,
                                  "创建后先完成赛前设置。彩排请独立创建场次，正式比赛不复用彩排成绩。",
                                )),
                            v.session && unref($).can("project:read")
                              ? (openBlock(),
                                createElementBlock("section", shared_se, [
                                  e[18] || (e[18] = createElementVNode("h3", null, "项目关联", -1)),
                                  e[19] ||
                                    (e[19] = createElementVNode(
                                      "p",
                                      { class: "race-help" },
                                      "不关联也可以使用。关联后，场次访问同时受项目权限约束。",
                                      -1,
                                    )),
                                  unref($).can("project:read")
                                    ? (openBlock(),
                                      createElementBlock("div", shared_te, [
                                        createElementVNode("label", null, [
                                          e[15] || (e[15] = createTextVNode("搜索项目", -1)),
                                          withDirectives(
                                            createElementVNode(
                                              "input",
                                              {
                                                "onUpdate:modelValue": e[3] || (e[3] = (s) => (N.value = s)),
                                                maxlength: "160",
                                              },
                                              null,
                                              512,
                                            ),
                                            [[vModelText, N.value]],
                                          ),
                                        ]),
                                        createElementVNode(
                                          "button",
                                          {
                                            type: "button",
                                            class: "secondary-action",
                                            disabled: y.value,
                                            onClick: e[4] || (e[4] = (s) => V()),
                                          },
                                          "搜索",
                                          8,
                                          shared_oe,
                                        ),
                                      ]))
                                    : createCommentVNode("", !0),
                                  h.value
                                    ? (openBlock(), createElementBlock("p", shared_ae, toDisplayString(h.value), 1))
                                    : createCommentVNode("", !0),
                                  createElementVNode("label", null, [
                                    e[17] || (e[17] = createTextVNode("所属项目", -1)),
                                    withDirectives(
                                      createElementVNode(
                                        "select",
                                        {
                                          "onUpdate:modelValue": e[5] || (e[5] = (s) => (k.value = s)),
                                          onChange:
                                            e[6] || (e[6] = (s) => (x.value = q.value.find((u) => u.id === k.value))),
                                        },
                                        [
                                          e[16] ||
                                            (e[16] = createElementVNode("option", { value: "" }, "不关联项目", -1)),
                                          (openBlock(!0),
                                          createElementBlock(
                                            Fragment,
                                            null,
                                            renderList(
                                              q.value,
                                              (s) => (
                                                openBlock(),
                                                createElementBlock(
                                                  "option",
                                                  { key: s.id, value: s.id },
                                                  toDisplayString(s.name),
                                                  9,
                                                  shared_le,
                                                )
                                              ),
                                            ),
                                            128,
                                          )),
                                        ],
                                        544,
                                      ),
                                      [[vModelSelect, k.value]],
                                    ),
                                  ]),
                                  w.value > 25
                                    ? (openBlock(),
                                      createElementBlock("div", shared_ne, [
                                        createElementVNode(
                                          "button",
                                          {
                                            type: "button",
                                            class: "secondary-action",
                                            disabled: y.value || m.value === 0,
                                            onClick: e[7] || (e[7] = (s) => V(m.value - 1)),
                                          },
                                          "上一页项目",
                                          8,
                                          shared_ie,
                                        ),
                                        createElementVNode(
                                          "span",
                                          null,
                                          toDisplayString(m.value + 1) +
                                            " / " +
                                            toDisplayString(Math.ceil(w.value / 25)),
                                          1,
                                        ),
                                        createElementVNode(
                                          "button",
                                          {
                                            type: "button",
                                            class: "secondary-action",
                                            disabled: y.value || (m.value + 1) * 25 >= w.value,
                                            onClick: e[8] || (e[8] = (s) => V(m.value + 1)),
                                          },
                                          "下一页项目",
                                          8,
                                          shared_re,
                                        ),
                                      ]))
                                    : createCommentVNode("", !0),
                                ]))
                              : createCommentVNode("", !0),
                          ],
                          64,
                        )),
                    createElementVNode("div", shared_ue, [
                      createElementVNode(
                        "button",
                        {
                          type: "button",
                          class: "secondary-action",
                          disabled: r.value,
                          onClick: e[9] || (e[9] = (s) => M("close")),
                        },
                        "取消",
                        8,
                        shared_de,
                      ),
                      createElementVNode(
                        "button",
                        { type: "submit", class: "primary-action", disabled: r.value },
                        toDisplayString(r.value ? "正在保存…" : c ? "保存队伍" : v.session ? "保存设置" : "创建比赛"),
                        9,
                        shared_ve,
                      ),
                    ]),
                  ],
                  32,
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

export default RaceEditor;
</script>
