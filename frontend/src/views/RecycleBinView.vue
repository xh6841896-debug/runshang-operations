<script>
/** RecycleBinView 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../styles/online/RecycleBinView.css";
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
  toDisplayString,
  createCommentVNode,
  Fragment,
  renderList,
  unref,
  normalizeClass,
  computed,
  ApiError,
  openBlock,
  createVNode,
  createTextVNode,
} from "../modules/runtime.js";
import { W as K } from "../modules/workspace-page-header.js";
import { _ as T } from "../modules/app-icon.js";
import { u as G } from "../modules/appearance.js";
import { r as M } from "../modules/recycle.js";
import { u as Q } from "../modules/operation-message.js";
import { _ as w } from "../modules/page-state.js";
import { P as X } from "../modules/pagination-control.js";
import { r as j } from "../modules/resource-api.js";
import { _ as Z } from "../modules/component-options.js";
import {
  shared_ee,
  shared_ae,
  shared_le,
  shared_te,
  shared_ne,
  shared_se,
  shared_oe,
  shared_re,
  shared_ie,
  shared_ue,
  shared_de,
  shared_ce,
  shared_ve,
  shared_ye,
  shared__e,
  shared_pe,
  shared_ke,
  shared_fe,
  shared_he,
  shared_be,
  shared_ge,
} from "../modules/recycle-bin-view.js";
const RecycleBinViewDefinition = defineComponent({
  __name: "RecycleBinView",
  setup(Ce) {
    const c = useAuthStore(),
      J = G(),
      g = computed(() => J.value === "linear"),
      v = computed(() =>
        [
          {
            kind: "PROJECT",
            label: "项目",
            allowed: c.can("project:read") && (c.can("project:manage") || c.can("project:assigned-manage")),
          },
          { kind: "RESOURCE", label: "共享资源", allowed: c.can("resource:read") && c.can("resource:manage") },
          {
            kind: "PROJECT_TYPE",
            label: "项目类型",
            allowed: c.user?.roles.includes("SYSTEM_ADMIN") && c.can("template:manage"),
          },
        ].filter((t) => t.allowed),
      ),
      i = ref(v.value[0]?.kind || "PROJECT"),
      f = ref([]),
      _ = ref(!1),
      r = ref(""),
      h = ref(""),
      b = ref(""),
      L = Q(),
      p = ref(0),
      E = usePreferredPageSize(),
      m = ref(0),
      F = computed(() => v.value.find((t) => t.kind === i.value)?.label || "记录");
    let C = 0;
    async function u() {
      const t = ++C;
      ((_.value = !0), (h.value = ""));
      try {
        const n = await M.list(i.value, p.value, E.value);
        if (t !== C) return;
        ((f.value = n.items), (m.value = n.total), !f.value.length && p.value > 0 && (p.value--, await u()));
      } catch (n) {
        t === C && (h.value = n instanceof ApiError ? n.message : "回收站读取失败，请重试。");
      } finally {
        t === C && (_.value = !1);
      }
    }
    function I(t) {
      ((i.value = t), (p.value = 0), (b.value = ""), u());
    }
    function U(t, n) {
      ((p.value = t), (E.value = n), u());
    }
    async function N(t) {
      if (!r.value) {
        ((r.value = t.id), (b.value = ""));
        try {
          (await M.restore(i.value, t.id, t.revision), (L.value = `“${t.name}”已恢复。`), await u());
        } catch (n) {
          b.value = n instanceof ApiError ? n.message : "恢复失败，请重试。";
        } finally {
          r.value = "";
        }
      }
    }
    function O(t) {
      return new Date(t).toLocaleString("zh-CN", { hour12: !1 });
    }
    return (
      onMounted(() => {
        v.value.length && u();
      }),
      (t, n) => (
        openBlock(),
        createElementBlock(
          "div",
          { class: normalizeClass(["page-wrap identity-page", { "recycle-document": g.value }]) },
          [
            g.value
              ? (openBlock(),
                createBlock(
                  K,
                  { key: 0, title: "回收站", subtitle: "已移除的记录保留在这里，需要时可恢复。" },
                  {
                    actions: withCtx(() => [
                      createElementVNode(
                        "button",
                        { class: "secondary-action", disabled: _.value || !!r.value || !v.value.length, onClick: u },
                        [createVNode(T, { name: "refresh", size: 16 }), n[0] || (n[0] = createTextVNode("刷新", -1))],
                        8,
                        shared_ee,
                      ),
                    ]),
                    _: 1,
                  },
                ))
              : (openBlock(),
                createElementBlock("header", shared_ae, [
                  n[1] || (n[1] = createElementVNode("h1", null, "回收站", -1)),
                  createElementVNode(
                    "button",
                    { class: "secondary-action", disabled: _.value || !!r.value || !v.value.length, onClick: u },
                    "刷新",
                    8,
                    shared_le,
                  ),
                ])),
            b.value
              ? (openBlock(), createElementBlock("p", shared_te, toDisplayString(b.value), 1))
              : createCommentVNode("", !0),
            v.value.length
              ? (openBlock(),
                createElementBlock("section", shared_ne, [
                  createElementVNode("nav", shared_se, [
                    (openBlock(!0),
                    createElementBlock(
                      Fragment,
                      null,
                      renderList(
                        v.value,
                        (e) => (
                          openBlock(),
                          createElementBlock(
                            "button",
                            {
                              key: e.kind,
                              class: normalizeClass({ selected: i.value === e.kind }),
                              "aria-pressed": i.value === e.kind,
                              disabled: !!r.value,
                              onClick: (V) => I(e.kind),
                            },
                            toDisplayString(e.label),
                            11,
                            shared_oe,
                          )
                        ),
                      ),
                      128,
                    )),
                  ]),
                  createElementVNode("div", shared_re, [
                    g.value
                      ? (openBlock(),
                        createElementBlock("header", shared_ie, [
                          createElementVNode("div", null, [
                            createElementVNode("h2", null, toDisplayString(F.value), 1),
                            n[2] || (n[2] = createElementVNode("p", null, "恢复后可在原列表中继续查看与管理。", -1)),
                          ]),
                          createElementVNode("span", null, toDisplayString(m.value) + " 条已回收", 1),
                        ]))
                      : createCommentVNode("", !0),
                    _.value
                      ? (openBlock(), createBlock(w, { key: 1, kind: "loading", title: "正在读取回收站" }))
                      : h.value
                        ? (openBlock(),
                          createBlock(
                            w,
                            { key: 2, kind: "error", title: "回收站读取失败", description: h.value },
                            {
                              default: withCtx(() => [
                                createElementVNode("button", { class: "secondary-action", onClick: u }, "重试"),
                              ]),
                              _: 1,
                            },
                            8,
                            ["description"],
                          ))
                        : f.value.length
                          ? g.value
                            ? (openBlock(),
                              createElementBlock("ul", shared_ue, [
                                (openBlock(!0),
                                createElementBlock(
                                  Fragment,
                                  null,
                                  renderList(
                                    f.value,
                                    (e) => (
                                      openBlock(),
                                      createElementBlock("li", { key: e.id }, [
                                        createElementVNode("span", shared_de, [
                                          createVNode(
                                            T,
                                            {
                                              name:
                                                i.value === "PROJECT"
                                                  ? "folder"
                                                  : i.value === "RESOURCE"
                                                    ? "layers"
                                                    : "file",
                                              size: 19,
                                            },
                                            null,
                                            8,
                                            ["name"],
                                          ),
                                        ]),
                                        createElementVNode("div", shared_ce, [
                                          createElementVNode("h3", null, toDisplayString(e.name), 1),
                                          e.code || e.kind
                                            ? (openBlock(),
                                              createElementBlock("p", shared_ve, [
                                                createTextVNode(toDisplayString(e.code), 1),
                                                e.kind
                                                  ? (openBlock(),
                                                    createElementBlock(
                                                      "span",
                                                      shared_ye,
                                                      toDisplayString(unref(j)[e.kind]),
                                                      1,
                                                    ))
                                                  : createCommentVNode("", !0),
                                              ]))
                                            : createCommentVNode("", !0),
                                          createElementVNode(
                                            "small",
                                            null,
                                            "由 " + toDisplayString(e.deletedBy || "系统") + " 移入回收站",
                                            1,
                                          ),
                                        ]),
                                        createElementVNode(
                                          "time",
                                          { class: "recycle-record-time", datetime: e.deletedAt },
                                          toDisplayString(O(e.deletedAt)),
                                          9,
                                          shared__e,
                                        ),
                                        createElementVNode(
                                          "button",
                                          {
                                            class: "secondary-action",
                                            disabled: !!r.value,
                                            "aria-label": "恢复" + e.name,
                                            onClick: (V) => N(e),
                                          },
                                          [
                                            createVNode(T, { name: "refresh", size: 14 }),
                                            createTextVNode(toDisplayString(r.value === e.id ? "恢复中…" : "恢复"), 1),
                                          ],
                                          8,
                                          shared_pe,
                                        ),
                                      ])
                                    ),
                                  ),
                                  128,
                                )),
                              ]))
                            : (openBlock(),
                              createElementBlock("div", shared_ke, [
                                createElementVNode("table", shared_fe, [
                                  n[3] ||
                                    (n[3] = createElementVNode(
                                      "thead",
                                      null,
                                      [
                                        createElementVNode("tr", null, [
                                          createElementVNode("th", null, "名称"),
                                          createElementVNode("th", null, "回收时间"),
                                          createElementVNode("th", null, "操作人"),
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
                                        f.value,
                                        (e) => (
                                          openBlock(),
                                          createElementBlock("tr", { key: e.id }, [
                                            createElementVNode("td", null, [
                                              createElementVNode("strong", null, toDisplayString(e.name), 1),
                                              e.code
                                                ? (openBlock(),
                                                  createElementBlock("small", shared_he, toDisplayString(e.code), 1))
                                                : createCommentVNode("", !0),
                                              e.kind
                                                ? (openBlock(),
                                                  createElementBlock(
                                                    "small",
                                                    shared_be,
                                                    toDisplayString(unref(j)[e.kind]),
                                                    1,
                                                  ))
                                                : createCommentVNode("", !0),
                                            ]),
                                            createElementVNode("td", null, toDisplayString(O(e.deletedAt)), 1),
                                            createElementVNode("td", null, toDisplayString(e.deletedBy || "—"), 1),
                                            createElementVNode("td", null, [
                                              createElementVNode(
                                                "button",
                                                {
                                                  class: "identity-link",
                                                  disabled: !!r.value,
                                                  "aria-label": "恢复" + e.name,
                                                  onClick: (V) => N(e),
                                                },
                                                toDisplayString(r.value === e.id ? "恢复中…" : "恢复"),
                                                9,
                                                shared_ge,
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
                          : (openBlock(), createBlock(w, { key: 3, kind: "empty", title: "回收站为空" })),
                    !h.value && m.value > 0
                      ? (openBlock(),
                        createBlock(
                          X,
                          {
                            key: 6,
                            page: p.value,
                            "page-size": unref(E),
                            total: m.value,
                            busy: _.value || !!r.value,
                            onChange: U,
                          },
                          null,
                          8,
                          ["page", "page-size", "total", "busy"],
                        ))
                      : createCommentVNode("", !0),
                  ]),
                ]))
              : (openBlock(), createBlock(w, { key: 3, kind: "forbidden", title: "无回收站管理权限" })),
          ],
          2,
        )
      )
    );
  },
});
const RecycleBinView = Z(RecycleBinViewDefinition, [["__scopeId", "data-v-49f08861"]]);

export default RecycleBinView;
</script>
