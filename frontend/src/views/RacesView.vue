<script>
/** RacesView 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */

import {
  defineComponent,
  useAuthStore,
  onMounted,
  createElementBlock,
  createBlock,
  withCtx,
  createElementVNode,
  unref,
  createVNode,
  createTextVNode,
  createCommentVNode,
  withDirectives,
  vModelText,
  withModifiers,
  Fragment,
  renderList,
  toDisplayString,
  ref,
  computed,
  openBlock,
  resolveComponent,
  useRouter,
} from "../modules/runtime.js";
import { r as W, a as B } from "../modules/race-api.js";
import { _ as H } from "../modules/race-editor.js";
import { _ as M } from "../modules/page-state.js";
import { _ as N } from "../modules/app-icon.js";
import { W as K } from "../modules/workspace-page-header.js";
import { u as U } from "../modules/appearance.js";
import {
  shared_G,
  shared_I,
  shared_J,
  shared_O,
  shared_Q,
  shared_X,
  shared_Y,
  shared_Z,
  shared_ee,
  shared_te,
  shared_ae,
  shared_le,
} from "../modules/races-view.js";
const RacesView = defineComponent({
  __name: "RacesView",
  setup(se) {
    const R = useRouter(),
      w = useAuthStore(),
      m = ref([]),
      v = ref(!0),
      k = ref(""),
      p = ref(!1),
      b = ref(""),
      o = ref(0),
      g = ref(0),
      S = U(),
      x = computed(() => S.value === "linear");
    async function u(c = 0) {
      ((v.value = !0), (k.value = ""));
      try {
        const e = await W.list(b.value, c);
        ((m.value = e.items), (o.value = c), (g.value = e.total));
      } catch (e) {
        ((m.value = []), (k.value = e instanceof Error ? e.message : "场次读取失败，请重试。"));
      } finally {
        v.value = !1;
      }
    }
    function j(c) {
      ((p.value = !1), R.push({ path: `/races/${c}`, query: { section: "preflight" } }));
    }
    return (
      onMounted(() => {
        u();
      }),
      (c, e) => {
        const h = resolveComponent("RouterLink");
        return (
          openBlock(),
          createElementBlock("div", shared_G, [
            x.value
              ? (openBlock(),
                createBlock(
                  K,
                  { key: 0, title: "赛事大屏", subtitle: "管理比赛场次、现场计分与屏幕播放。" },
                  {
                    actions: withCtx(() => [
                      unref(w).can("race:manage")
                        ? (openBlock(),
                          createElementBlock(
                            "button",
                            { key: 0, class: "primary-action", onClick: e[0] || (e[0] = (a) => (p.value = !0)) },
                            [
                              createVNode(N, { name: "plus", size: 16 }),
                              e[9] || (e[9] = createTextVNode("新建比赛场次", -1)),
                            ],
                          ))
                        : createCommentVNode("", !0),
                    ]),
                    _: 1,
                  },
                ))
              : (openBlock(),
                createElementBlock("header", shared_I, [
                  e[11] ||
                    (e[11] = createElementVNode(
                      "div",
                      null,
                      [
                        createElementVNode("h1", null, "赛事大屏"),
                        createElementVNode("p", null, "统一计分，1、3 号屏独立输出。"),
                      ],
                      -1,
                    )),
                  unref(w).can("race:manage")
                    ? (openBlock(),
                      createElementBlock(
                        "button",
                        { key: 0, class: "primary-action", onClick: e[1] || (e[1] = (a) => (p.value = !0)) },
                        [
                          createVNode(N, { name: "plus", size: 16 }),
                          e[10] || (e[10] = createTextVNode("新建比赛场次", -1)),
                        ],
                      ))
                    : createCommentVNode("", !0),
                ])),
            createElementVNode(
              "form",
              { class: "race-list-search", onSubmit: e[4] || (e[4] = withModifiers((a) => u(), ["prevent"])) },
              [
                createElementVNode("label", null, [
                  e[12] || (e[12] = createTextVNode("查找比赛", -1)),
                  withDirectives(
                    createElementVNode(
                      "input",
                      {
                        "onUpdate:modelValue": e[2] || (e[2] = (a) => (b.value = a)),
                        maxlength: "160",
                        placeholder: "输入比赛名称",
                      },
                      null,
                      512,
                    ),
                    [[vModelText, b.value]],
                  ),
                ]),
                createElementVNode(
                  "button",
                  { type: "submit", class: "secondary-action", disabled: v.value },
                  "搜索",
                  8,
                  shared_J,
                ),
                createElementVNode(
                  "button",
                  {
                    type: "button",
                    class: "secondary-action",
                    disabled: v.value,
                    onClick: e[3] || (e[3] = (a) => u(o.value)),
                  },
                  "刷新列表",
                  8,
                  shared_O,
                ),
              ],
              32,
            ),
            v.value
              ? (openBlock(), createBlock(M, { key: 2, kind: "loading", title: "正在读取比赛场次" }))
              : k.value
                ? (openBlock(),
                  createBlock(
                    M,
                    { key: 3, kind: "error", title: "场次加载失败", description: k.value },
                    {
                      default: withCtx(() => [
                        createElementVNode(
                          "button",
                          { class: "secondary-action", onClick: e[5] || (e[5] = (a) => u(o.value)) },
                          "重试",
                        ),
                      ]),
                      _: 1,
                    },
                    8,
                    ["description"],
                  ))
                : m.value.length
                  ? (openBlock(),
                    createElementBlock(
                      Fragment,
                      { key: 5 },
                      [
                        x.value
                          ? (openBlock(),
                            createElementBlock("ul", shared_Q, [
                              (openBlock(!0),
                              createElementBlock(
                                Fragment,
                                null,
                                renderList(
                                  m.value,
                                  (a) => (
                                    openBlock(),
                                    createElementBlock("li", { key: a.id }, [
                                      createElementVNode("span", shared_X, [
                                        createVNode(N, { name: "flag", size: 20 }),
                                      ]),
                                      createElementVNode("div", null, [
                                        createVNode(
                                          h,
                                          { class: "race-directory-name", to: `/races/${a.id}` },
                                          {
                                            default: withCtx(() => [createTextVNode(toDisplayString(a.name), 1)]),
                                            _: 2,
                                          },
                                          1032,
                                          ["to"],
                                        ),
                                        createElementVNode(
                                          "p",
                                          null,
                                          toDisplayString(a.projectName || "独立场次") +
                                            " · " +
                                            toDisplayString(
                                              a.state.teams.length ? a.state.teams.length + " 支队伍" : "待设置队伍",
                                            ),
                                          1,
                                        ),
                                      ]),
                                      createElementVNode("span", shared_Y, toDisplayString(unref(B)[a.state.phase]), 1),
                                      createVNode(
                                        h,
                                        { class: "identity-link", to: `/races/${a.id}` },
                                        {
                                          default: withCtx(() => [
                                            createTextVNode(
                                              toDisplayString(a.canManage ? "进入控制台" : "查看比赛"),
                                              1,
                                            ),
                                          ]),
                                          _: 2,
                                        },
                                        1032,
                                        ["to"],
                                      ),
                                    ])
                                  ),
                                ),
                                128,
                              )),
                            ]))
                          : (openBlock(),
                            createElementBlock("div", shared_Z, [
                              createElementVNode("table", shared_ee, [
                                e[13] ||
                                  (e[13] = createElementVNode(
                                    "thead",
                                    null,
                                    [
                                      createElementVNode("tr", null, [
                                        createElementVNode("th", null, "比赛名称"),
                                        createElementVNode("th", null, "当前环节"),
                                        createElementVNode("th", null, "队伍"),
                                        createElementVNode("th", null, "关联项目"),
                                        createElementVNode("th", null, "操作"),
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
                                      m.value,
                                      (a) => (
                                        openBlock(),
                                        createElementBlock("tr", { key: a.id }, [
                                          createElementVNode("td", null, [
                                            createElementVNode("strong", null, toDisplayString(a.name), 1),
                                          ]),
                                          createElementVNode("td", null, toDisplayString(unref(B)[a.state.phase]), 1),
                                          createElementVNode(
                                            "td",
                                            null,
                                            toDisplayString(
                                              a.state.teams.length ? a.state.teams.length + " 支" : "待设置队伍",
                                            ),
                                            1,
                                          ),
                                          createElementVNode(
                                            "td",
                                            null,
                                            toDisplayString(a.projectName || "独立场次"),
                                            1,
                                          ),
                                          createElementVNode("td", null, [
                                            createVNode(
                                              h,
                                              { class: "identity-link", to: `/races/${a.id}` },
                                              {
                                                default: withCtx(() => [
                                                  createTextVNode(
                                                    toDisplayString(a.canManage ? "进入控制台" : "查看比赛"),
                                                    1,
                                                  ),
                                                ]),
                                                _: 2,
                                              },
                                              1032,
                                              ["to"],
                                            ),
                                          ]),
                                        ])
                                      ),
                                    ),
                                    128,
                                  )),
                                ]),
                              ]),
                            ])),
                        createElementVNode("nav", shared_te, [
                          createElementVNode(
                            "span",
                            null,
                            "共 " +
                              toDisplayString(g.value) +
                              " 场 · 第 " +
                              toDisplayString(o.value + 1) +
                              " / " +
                              toDisplayString(Math.max(1, Math.ceil(g.value / 25))) +
                              " 页",
                            1,
                          ),
                          createElementVNode(
                            "button",
                            {
                              class: "secondary-action",
                              disabled: o.value === 0,
                              onClick: e[6] || (e[6] = (a) => u(o.value - 1)),
                            },
                            "上一页",
                            8,
                            shared_ae,
                          ),
                          createElementVNode(
                            "button",
                            {
                              class: "secondary-action",
                              disabled: (o.value + 1) * 25 >= g.value,
                              onClick: e[7] || (e[7] = (a) => u(o.value + 1)),
                            },
                            "下一页",
                            8,
                            shared_le,
                          ),
                        ]),
                      ],
                      64,
                    ))
                  : (openBlock(),
                    createBlock(
                      M,
                      {
                        key: 4,
                        kind: "empty",
                        title: b.value ? "没有匹配的比赛" : "暂无可查看的比赛场次",
                        description: "仅显示授权范围内的场次。跨部门比赛请联系管理员指定查看员工，再刷新列表。",
                      },
                      null,
                      8,
                      ["title"],
                    )),
            p.value
              ? (openBlock(), createBlock(H, { key: 6, onClose: e[8] || (e[8] = (a) => (p.value = !1)), onSaved: j }))
              : createCommentVNode("", !0),
          ])
        );
      }
    );
  },
});

export default RacesView;
</script>
