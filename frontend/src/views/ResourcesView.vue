<script>
/** ResourcesView 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../styles/online/ResourcesView.css";
import {
  defineComponent,
  openBlock,
  createElementBlock,
  createElementVNode,
  unref,
  Fragment,
  renderList,
  toDisplayString,
  watch,
  createBlock,
  withCtx,
  ref,
  resolveComponent,
  createVNode,
  normalizeClass,
  createCommentVNode,
  createTextVNode,
  computed,
  apiRequest,
  withDirectives,
  withModifiers,
  useFormFeedback,
  resolveDirective,
  useAuthStore,
  usePreferredPageSize,
  onMounted,
  vModelText,
  useRoute,
  useRouter,
  nextTick,
} from "../modules/runtime.js";
import { u as we } from "../modules/appearance.js";
import { W as Me } from "../modules/workspace-page-header.js";
import { u as Ae } from "../modules/operation-message.js";
import { u as Be } from "../modules/form-exit.js";
import { useWorkspaceTrail } from "../composables/useWorkspaceNavigation";
import { useFormDraft } from "../composables/useFormDraft";
import FormDraftNotice from "../components/FormDraftNotice.vue";
import { P as qe } from "../modules/pagination-control.js";
import { r as W, b as te, e as Le, a as Fe } from "../modules/resource-api.js";
import { _ as ie } from "../modules/page-state.js";
import { _ as T } from "../modules/app-icon.js";
import { _ as Oe } from "../modules/recycle-action.js";
import { _ as We, R as He } from "../modules/resource-files-dialog.js";
import { _ as ve } from "../modules/component-options.js";
import { a as Ye } from "../modules/resource-picker.js";
import ResourceDetailDrawer from "../components/projects/ResourceDetailDrawer.vue";
import EnterpriseMergeDialog from "../components/projects/EnterpriseMergeDialog.vue";
import {
  shared_Os,
  shared_Ks,
  shared_Gs,
  shared_js,
  shared_Ws,
  shared_Hs,
  shared_Js,
  shared_Ys,
  shared_Zs,
  shared_Qs,
  shared_Xs,
  shared_et,
  shared_st,
  shared_tt,
  shared_lt,
  shared_at,
  shared_rt,
  shared_ot,
  shared_nt,
  shared_ut,
  shared_it,
  shared_dt,
  shared_ct,
  shared_vt,
  shared_ft,
  shared_yt,
  shared_mt,
  shared_kt,
  shared_pt,
  shared_bt,
  shared_gt,
  shared_Et,
} from "../modules/resources-view.js";
const ResourcesViewDefinition = defineComponent({
  __name: "ResourcesView",
  setup(n) {
    const q = Ae(),
      p = useFormFeedback(),
      m = useAuthStore(),
      E = computed(() => !!m.user?.roles.includes("SYSTEM_ADMIN")),
      x = we(),
      b = computed(() => x.value === "linear"),
      k = computed(() => m.can("resource:manage")),
      $ = useRoute(),
      router = useRouter(),
      _ = () => (typeof $.query.kind == "string" && $.query.kind in W ? $.query.kind : "ENTERPRISE"),
      f = ref(_()),
      I = ref(typeof $.query.search == "string" ? $.query.search : ""),
      R = ref(Math.max(0, Number($.query.page) || 0)),
      L = usePreferredPageSize(),
      w = ref(0),
      j = ref([]),
      h = ref(!1),
      y = ref(""),
      A = ref(!1),
      J = ref(),
      Y = ref(!1),
      N = ref(!1),
      F = ref(),
      H = ref(),
      O = ref(pe()),
      { requestClose: ae, reset: ee } = Be(
        () => O.value,
        () => {
          A.value = !1;
        },
      ),
      d = ref(),
      l = ref(),
      V = ref(0);
    useWorkspaceTrail(() => [
      { label: "共享资源", to: "/resources" },
      { label: W[f.value], to: { path: "/resources", query: { ...$.query, resource: undefined } } },
      ...(l.value ? [{ label: l.value.name }] : []),
      ...(A.value ? [{ label: J.value ? "编辑资料" : "新建资源" }] : []),
    ]);
    // 资源详情写入地址，查看历史活动后返回可恢复同一抽屉及列表位置。
    watch(() => $.query.resource, value => { l.value = j.value.find(item => item.id === value); });
    // 编辑器在本页反复打开：关闭后暂停监听，避免把下一位资源的初值保存到上一份草稿。
    const draft = useFormDraft({ key: () => J.value ? `resource-edit:${J.value}` : `resource-new:${f.value}`,
      value: () => O.value, apply: value => { O.value = value; } });
    async function closeResource() {
      await draft.flush();
      if (draft.isSaved()) A.value = false; else await ae();
      if (!A.value) draft.pause();
    }
    let i;
    function Z(u, s) {
      ((l.value = u), (i = s.currentTarget));
      void router.replace({ query: { ...$.query, resource: u.id } });
    }
    function fe() {
      // 抽屉退场可能晚于路由切换，不能用旧资源回调修改新页面的返回上下文。
      if ($.path === "/resources") void router.replace({ query: { ...$.query, resource: undefined } });
      ((l.value = void 0),
        nextTick(() => {
          i?.isConnected && i.focus();
        }));
    }
    function re(u) {
      return { ENTERPRISE: "building", LECTURER: "user", PARTNER: "briefcase", VENUE: "pin" }[u];
    }
    function ye(u) {
      const s = u.profile;
      return u.kind === "ENTERPRISE"
        ? s.businessStatus || s.industry
        : u.kind === "VENUE"
          ? s.facilities.replace(/^布局：[^；]+；/, "") || s.address
          : s.expertise || s.organization;
    }
    function me(u) {
      return u.kind === "VENUE"
        ? u.profile.capacity + " 人"
        : u.kind === "LECTURER"
          ? u.profile.organization || u.profile.resourceType
          : te(u);
    }
    function ke(u) {
      return { ACTIVE: "启用", DISABLED: "停用", REVIEW: "待复核", MERGED: "已合并" }[u.status] || u.status;
    }
    function pe() {
      return {
        kind: f.value,
        name: "",
        region: "",
        creditCode: "",
        profile: Le(),
        status: "ACTIVE",
        revision: 0,
        duplicateReviewed: !1,
        reason: "",
      };
    }
    let se = 0;
    watch(
      () => [$.query.search, $.query.kind, $.query.page],
      () => {
        ((f.value = _()), (I.value = typeof $.query.search == "string" ? $.query.search : ""), (R.value = Math.max(0, Number($.query.page) || 0)), P(true));
      },
    );
    async function P(fromRoute = false) {
      // 资源类别、搜索和页码写入地址，回到列表时保持用户刚才的位置。
      if (!fromRoute) {
        const query = { kind: f.value, ...(f.value === $.query.kind && $.query.resource ? { resource: $.query.resource } : {}), ...(I.value ? { search: I.value } : {}), ...(R.value ? { page: String(R.value) } : {}) };
        if (JSON.stringify($.query) !== JSON.stringify(query)) { await router.replace({ path: $.path, query }); return; }
      }
      const u = ++se;
      ((h.value = !0), (y.value = ""), (j.value = []), (w.value = 0));
      try {
        const s = await Fe.list(f.value, I.value, R.value, L.value);
        u === se &&
          ((j.value = s.items),
          (w.value = s.total),
          (l.value = s.items.find((ne) => ne.id === $.query.resource) || (l.value?.id === $.query.resource ? l.value : undefined)));
      } catch (s) {
        u === se && (y.value = p.message(s, "资源读取失败。"));
      } finally {
        u === se && (h.value = !1);
      }
    }
    async function oe(u) {
      draft.pause();
      ((J.value = u?.id),
        (O.value = u
          ? {
              ...u,
              creditCode: u.creditCode || "",
              profile: { ...u.profile },
              status: u.status === "DISABLED" ? "DISABLED" : "ACTIVE",
              duplicateReviewed: !1,
              reason: "",
            }
          : pe()),
        (N.value = !1),
        ee(),
        (A.value = !0),
        (y.value = ""));
      await draft.load();
    }
    async function Ce() {
      if (!h.value) {
        ((h.value = !0), (y.value = ""));
        try {
          const u = await apiRequest(`/resources${J.value ? `/${J.value}` : ""}`, {
            method: J.value ? "PUT" : "POST",
            body: JSON.stringify({ ...O.value, reason: O.value.reason.trim() }),
          });
          await draft.clear();
          ((A.value = !1), (q.value = "资源已保存。"));
          const s = { ...O.value, id: u };
          (await P(), N.value && (F.value = s));
        } catch (u) {
          y.value = p.message(u, "资源保存失败。");
        } finally {
          h.value = !1;
        }
      }
    }
    function be(u) {
      ((f.value = u), (R.value = 0), P());
    }
    onMounted(P);
    function xe(u, s) {
      ((R.value = u), (L.value = s), P());
    }
    return (u, s) => {
      const ne = resolveComponent("el-dialog"),
        ge = resolveDirective("field-errors");
      return (
        openBlock(),
        createElementBlock(
          "div",
          { class: normalizeClass(["page-wrap identity-page resource-page", { "directory-page": b.value }]) },
          [
            b.value
              ? (openBlock(),
                createBlock(
                  Me,
                  { key: 0, title: "共享资源" },
                  {
                    actions: withCtx(() => [
                      E.value && k.value && f.value === "ENTERPRISE"
                        ? (openBlock(),
                          createElementBlock(
                            "button",
                            {
                              key: 0,
                              class: "secondary-action",
                              disabled: h.value,
                              onClick: s[0] || (s[0] = (a) => (Y.value = !0)),
                            },
                            [
                              createVNode(T, { name: "file", size: 16 }),
                              s[21] || (s[21] = createTextVNode("导入企业", -1)),
                            ],
                            8,
                            shared_Os,
                          ))
                        : createCommentVNode("", !0),
                      k.value
                        ? (openBlock(),
                          createElementBlock(
                            "button",
                            { key: 1, class: "primary-action", onClick: s[1] || (s[1] = (a) => oe()) },
                            [
                              createVNode(T, { name: "plus", size: 16 }),
                              createTextVNode("新增" + toDisplayString(unref(W)[f.value]), 1),
                            ],
                          ))
                        : createCommentVNode("", !0),
                    ]),
                    _: 1,
                  },
                ))
              : (openBlock(),
                createElementBlock("header", shared_Ks, [
                  s[23] || (s[23] = createElementVNode("div", null, [createElementVNode("h1", null, "共享资源")], -1)),
                  createElementVNode("div", shared_Gs, [
                    E.value && k.value && f.value === "ENTERPRISE"
                      ? (openBlock(),
                        createElementBlock(
                          "button",
                          {
                            key: 0,
                            class: "secondary-action",
                            disabled: h.value,
                            onClick: s[2] || (s[2] = (a) => (Y.value = !0)),
                          },
                          [
                            createVNode(T, { name: "file", size: 16 }),
                            s[22] || (s[22] = createTextVNode("Excel 导入企业", -1)),
                          ],
                          8,
                          shared_js,
                        ))
                      : createCommentVNode("", !0),
                    k.value
                      ? (openBlock(),
                        createElementBlock(
                          "button",
                          { key: 1, class: "primary-action", onClick: s[3] || (s[3] = (a) => oe()) },
                          [
                            createVNode(T, { name: "plus", size: 16 }),
                            createTextVNode("新增" + toDisplayString(unref(W)[f.value]), 1),
                          ],
                        ))
                      : createCommentVNode("", !0),
                  ]),
                ])),
            createElementVNode("div", shared_Ws, [
              b.value
                ? (openBlock(),
                  createElementBlock("nav", shared_Hs, [
                    s[24] || (s[24] = createElementVNode("span", null, "资源目录", -1)),
                    (openBlock(!0),
                    createElementBlock(
                      Fragment,
                      null,
                      renderList(
                        unref(W),
                        (a, S) => (
                          openBlock(),
                          createElementBlock(
                            "button",
                            {
                              key: S,
                              class: normalizeClass({ selected: f.value === S }),
                              "aria-pressed": f.value === S,
                              disabled: A.value,
                              onClick: (ue) => be(S),
                            },
                            [
                              createVNode(T, { name: re(S), size: 17 }, null, 8, ["name"]),
                              createElementVNode("span", null, toDisplayString(a), 1),
                            ],
                            10,
                            shared_Js,
                          )
                        ),
                      ),
                      128,
                    )),
                  ]))
                : createCommentVNode("", !0),
              createElementVNode("section", shared_Ys, [
                b.value
                  ? createCommentVNode("", !0)
                  : (openBlock(),
                    createElementBlock("nav", shared_Zs, [
                      (openBlock(!0),
                      createElementBlock(
                        Fragment,
                        null,
                        renderList(
                          unref(W),
                          (a, S) => (
                            openBlock(),
                            createElementBlock(
                              "button",
                              {
                                key: S,
                                class: normalizeClass({ selected: f.value === S }),
                                "aria-pressed": f.value === S,
                                disabled: A.value,
                                onClick: (ue) => be(S),
                              },
                              toDisplayString(a),
                              11,
                              shared_Qs,
                            )
                          ),
                        ),
                        128,
                      )),
                    ])),
                createElementVNode("div", shared_Xs, [
                  withDirectives(
                    (openBlock(),
                    createElementBlock(
                      "form",
                      {
                        class: "resource-toolbar",
                        onSubmit:
                          s[6] ||
                          (s[6] = withModifiers(
                            (a) => {
                              ((R.value = 0), P());
                            },
                            ["prevent"],
                          )),
                      },
                      [
                        createElementVNode("label", shared_et, [
                          s[25] ||
                            (s[25] = createElementVNode("span", { class: "resource-visually-hidden" }, "搜索资源", -1)),
                          createVNode(T, { name: "search", size: 16 }),
                          withDirectives(
                            createElementVNode(
                              "input",
                              {
                                name: "search",
                                "onUpdate:modelValue": s[4] || (s[4] = (a) => (I.value = a)),
                                type: "search",
                                placeholder: "搜索名称、地区…",
                                maxlength: "160",
                              },
                              null,
                              512,
                            ),
                            [[vModelText, I.value]],
                          ),
                        ]),
                        createElementVNode(
                          "button",
                          { class: "secondary-action", disabled: h.value },
                          toDisplayString(h.value ? "搜索中…" : "搜索"),
                          9,
                          shared_st,
                        ),
                        I.value
                          ? (openBlock(),
                            createElementBlock(
                              "button",
                              {
                                key: 0,
                                type: "button",
                                class: "identity-link",
                                disabled: h.value,
                                onClick:
                                  s[5] ||
                                  (s[5] = (a) => {
                                    ((I.value = ""), (R.value = 0), P());
                                  }),
                              },
                              "清除",
                              8,
                              shared_tt,
                            ))
                          : createCommentVNode("", !0),
                        !h.value && !y.value
                          ? (openBlock(),
                            createElementBlock(
                              "span",
                              shared_lt,
                              toDisplayString(w.value) + " 个" + toDisplayString(unref(W)[f.value]) + "资源",
                              1,
                            ))
                          : createCommentVNode("", !0),
                      ],
                      32,
                    )),
                    [[ge, unref(p)]],
                  ),
                  h.value
                    ? (openBlock(), createBlock(ie, { key: 0, kind: "loading", title: "正在读取资源" }))
                    : y.value
                      ? (openBlock(),
                        createBlock(
                          ie,
                          { key: 1, kind: "error", title: "资源加载失败", description: y.value },
                          {
                            default: withCtx(() => [
                              createElementVNode("button", { class: "secondary-action", onClick: P }, "重试"),
                            ]),
                            _: 1,
                          },
                          8,
                          ["description"],
                        ))
                      : j.value.length
                        ? b.value
                          ? (openBlock(),
                            createElementBlock("div", shared_at, [
                              (openBlock(!0),
                              createElementBlock(
                                Fragment,
                                null,
                                renderList(
                                  j.value,
                                  (a) => (
                                    openBlock(),
                                    createElementBlock("article", { key: a.id, class: "resource-record" }, [
                                      createElementVNode("span", shared_rt, [
                                        createVNode(T, { name: re(a.kind), size: 18 }, null, 8, ["name"]),
                                      ]),
                                      createElementVNode("div", shared_ot, [
                                        createElementVNode(
                                          "button",
                                          {
                                            class: "resource-record-name",
                                            "aria-label": "查看" + a.name + "详情",
                                            onClick: (S) => Z(a, S),
                                          },
                                          toDisplayString(a.name),
                                          9,
                                          shared_nt,
                                        ),
                                        createElementVNode("p", null, toDisplayString(ye(a) || unref(te)(a)), 1),
                                        createElementVNode("span", null, [
                                          createTextVNode(toDisplayString(a.region || "未填地区"), 1),
                                          s[26] || (s[26] = createElementVNode("i", null, "·", -1)),
                                          createTextVNode(toDisplayString(me(a) || unref(W)[f.value]), 1),
                                        ]),
                                      ]),
                                      createElementVNode("div", shared_ut, [
                                        createElementVNode(
                                          "span",
                                          null,
                                          toDisplayString(a.profile.contact || "未填联系人"),
                                          1,
                                        ),
                                        createElementVNode(
                                          "small",
                                          null,
                                          toDisplayString(a.profile.phone || "未填电话"),
                                          1,
                                        ),
                                      ]),
                                      createElementVNode(
                                        "span",
                                        {
                                          class: normalizeClass([
                                            "resource-status",
                                            { disabled: a.status !== "ACTIVE" },
                                          ]),
                                        },
                                        toDisplayString(ke(a)),
                                        3,
                                      ),
                                      createElementVNode(
                                        "button",
                                        {
                                          class: "resource-record-open",
                                          "aria-label": "打开" + a.name + "详情",
                                          onClick: (S) => Z(a, S),
                                        },
                                        [createVNode(T, { name: "chevron", size: 16 })],
                                        8,
                                        shared_it,
                                      ),
                                    ])
                                  ),
                                ),
                                128,
                              )),
                            ]))
                          : (openBlock(),
                            createElementBlock("div", shared_dt, [
                              (openBlock(!0),
                              createElementBlock(
                                Fragment,
                                null,
                                renderList(
                                  j.value,
                                  (a, S) => (
                                    openBlock(),
                                    createElementBlock("article", { key: a.id, class: "resource-card" }, [
                                      createElementVNode("div", shared_ct, [
                                        createElementVNode(
                                          "span",
                                          { class: normalizeClass(["resource-symbol", { purple: S % 2 === 1 }]) },
                                          [createVNode(T, { name: re(a.kind) }, null, 8, ["name"])],
                                          2,
                                        ),
                                        createElementVNode("span", shared_vt, toDisplayString(unref(te)(a)), 1),
                                      ]),
                                      createElementVNode("h2", null, toDisplayString(a.name), 1),
                                      createElementVNode("p", shared_ft, toDisplayString(ye(a) || "—"), 1),
                                      createElementVNode("div", shared_yt, [
                                        createElementVNode("span", null, [
                                          createVNode(T, { name: "pin", size: 14 }),
                                          createElementVNode("span", null, toDisplayString(a.region || "—"), 1),
                                        ]),
                                        createElementVNode("span", null, [
                                          createVNode(T, { name: "user", size: 14 }),
                                          createElementVNode(
                                            "span",
                                            null,
                                            toDisplayString(a.profile.contact || "—"),
                                            1,
                                          ),
                                        ]),
                                        createElementVNode("span", null, [
                                          createVNode(T, { name: "folder", size: 14 }),
                                          createElementVNode("span", null, toDisplayString(me(a) || "—"), 1),
                                        ]),
                                      ]),
                                      createElementVNode("div", shared_mt, [
                                        createElementVNode(
                                          "span",
                                          {
                                            class: normalizeClass([
                                              "resource-status",
                                              { disabled: a.status !== "ACTIVE" },
                                            ]),
                                          },
                                          toDisplayString(ke(a)),
                                          3,
                                        ),
                                        createElementVNode(
                                          "button",
                                          {
                                            class: "identity-link resource-detail-link",
                                            "aria-label": "查看" + a.name + "详情",
                                            onClick: (ue) => Z(a, ue),
                                          },
                                          [
                                            s[27] || (s[27] = createTextVNode("查看详情", -1)),
                                            createVNode(T, { name: "arrow", size: 15 }),
                                          ],
                                          8,
                                          shared_kt,
                                        ),
                                      ]),
                                    ])
                                  ),
                                ),
                                128,
                              )),
                            ]))
                        : (openBlock(), createBlock(ie, { key: 2, kind: "empty", title: "暂无匹配资源" })),
                  createVNode(
                    qe,
                    { page: R.value, "page-size": unref(L), total: w.value, busy: h.value, onChange: xe },
                    null,
                    8,
                    ["page", "page-size", "total", "busy"],
                  ),
                ]),
              ]),
            ]),
            d.value
              ? (openBlock(),
                createBlock(
                  Oe,
                  {
                    key: 2,
                    kind: "RESOURCE",
                    id: d.value.id,
                    name: d.value.name,
                    revision: d.value.revision,
                    onClose: s[7] || (s[7] = (a) => (d.value = void 0)),
                    onSaved:
                      s[8] ||
                      (s[8] = (a) => {
                        ((d.value = void 0), fe(), (q.value = "资源已移入回收站。"), P());
                      }),
                  },
                  null,
                  8,
                  ["id", "name", "revision"],
                ))
              : createCommentVNode("", !0),
            l.value
              ? (openBlock(),
                createBlock(
                  ResourceDetailDrawer,
                  {
                    key: 3,
                    resource: l.value,
                    "can-edit": k.value,
                    "can-merge": E.value && k.value,
                    "refresh-key": V.value,
                    onClose: fe,
                    onEdit: oe,
                    onFiles: s[9] || (s[9] = (a) => (F.value = a)),
                    onMerge: s[10] || (s[10] = (a) => (H.value = a)),
                    onTrash: s[11] || (s[11] = (a) => (d.value = a)),
                  },
                  null,
                  8,
                  ["resource", "can-edit", "can-merge", "refresh-key"],
                ))
              : createCommentVNode("", !0),
            Y.value && E.value && k.value
              ? (openBlock(),
                createBlock(We, {
                  key: 4,
                  kind: "ENTERPRISE",
                  onClose: s[12] || (s[12] = (a) => (Y.value = !1)),
                  onSaved: P,
                }))
              : createCommentVNode("", !0),
            H.value
              ? (openBlock(),
                createBlock(
                  EnterpriseMergeDialog,
                  {
                    key: 5,
                    source: H.value,
                    onClose: s[13] || (s[13] = (a) => (H.value = void 0)),
                    onSaved:
                      s[14] ||
                      (s[14] = (a) => {
                        ((H.value = void 0), (q.value = "企业已合并。"), P());
                      }),
                  },
                  null,
                  8,
                  ["source"],
                ))
              : createCommentVNode("", !0),
            F.value
              ? (openBlock(),
                createBlock(
                  He,
                  {
                    key: 6,
                    "resource-id": F.value.id,
                    "resource-kind": F.value.kind,
                    "can-edit": k.value,
                    onUpdated:
                      s[15] ||
                      (s[15] = (a) => {
                        (P(), V.value++);
                      }),
                    onClose: s[16] || (s[16] = (a) => (F.value = void 0)),
                  },
                  null,
                  8,
                  ["resource-id", "resource-kind", "can-edit"],
                ))
              : createCommentVNode("", !0),
            A.value
              ? (openBlock(),
                createBlock(
                  ne,
                  {
                    key: 7,
                    "before-close": closeResource,
                    "model-value": !0,
                    title: `${J.value ? "编辑" : "新增"}${unref(W)[f.value]}`,
                    width: "min(760px, calc(100vw - 32px))",
                    "close-on-click-modal": !1,
                    "close-on-press-escape": !h.value,
                    "show-close": !h.value,
                    onClose: s[20] || (s[20] = (a) => (A.value = !1)),
                  },
                  {
                    default: withCtx(() => [
                      withDirectives(
                        (openBlock(),
                        createElementBlock(
                          "form",
                          { class: "identity-form", onSubmit: withModifiers(Ce, ["prevent"]) },
                          [
                            createVNode(FormDraftNotice, { draft }),
                            y.value
                              ? (openBlock(), createElementBlock("p", shared_pt, toDisplayString(y.value), 1))
                              : createCommentVNode("", !0),
                            createVNode(
                              Ye,
                              {
                                modelValue: O.value,
                                "onUpdate:modelValue": s[17] || (s[17] = (a) => (O.value = a)),
                                kind: f.value,
                              },
                              null,
                              8,
                              ["modelValue", "kind"],
                            ),
                            createElementVNode("div", shared_bt, [
                              createElementVNode(
                                "button",
                                {
                                  type: "submit",
                                  class: "primary-action",
                                  disabled: h.value,
                                  onClick: s[18] || (s[18] = (a) => (N.value = !1)),
                                },
                                "保存资源",
                                8,
                                shared_gt,
                              ),
                              createElementVNode(
                                "button",
                                {
                                  type: "submit",
                                  class: "secondary-action",
                                  disabled: h.value,
                                  onClick: s[19] || (s[19] = (a) => (N.value = !0)),
                                },
                                "保存并添加附件",
                                8,
                                shared_Et,
                              ),
                            ]),
                          ],
                          32,
                        )),
                        [[ge, unref(p)]],
                      ),
                    ]),
                    _: 1,
                  },
                  8,
                  ["before-close", "title", "close-on-press-escape", "show-close"],
                ))
              : createCommentVNode("", !0),
          ],
          2,
        )
      );
    };
  },
});
const ResourcesView = ve(ResourcesViewDefinition, [["__scopeId", "data-v-d294cbad"]]);

export default ResourcesView;
</script>
