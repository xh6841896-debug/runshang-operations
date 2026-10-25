<script>
/** ResourceDetailDrawer 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/ResourcesView.css";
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
  RouterLink,
  computed,
  apiRequest,
  useRoute,
  ApiError,
} from "../../modules/runtime.js";
import { u as we } from "../../modules/appearance.js";
import { r as W, b as te } from "../../modules/resource-api.js";
import { _ as T } from "../../modules/app-icon.js";
import { A as Ke } from "../../modules/action-menu.js";
import { P as Ge } from "../../modules/resource-files-dialog.js";
import { _ as ve } from "../../modules/component-options.js";
import VenueSketch from "./VenueSketch.vue";
import LecturerProfile from "./LecturerProfile.vue";
import {
  shared_ds,
  shared_cs,
  shared_vs,
  shared_fs,
  shared_ys,
  shared_ms,
  shared_ks,
  shared_ps,
  shared_bs,
  shared_gs,
  shared_Es,
  shared_hs,
  shared_$s,
  shared_Rs,
  shared_ws,
  shared_Cs,
  shared_xs,
  shared_Ss,
  shared_Ts,
  shared__s,
  shared_Is,
  shared_Ns,
  shared_Vs,
  shared_Ds,
  shared_Ps,
  shared_zs,
} from "../../modules/resources-view.js";
const ResourceDetailDrawerDefinition = defineComponent({
  __name: "ResourceDetailDrawer",
  props: { resource: {}, canEdit: { type: Boolean }, canMerge: { type: Boolean }, refreshKey: {} },
  emits: ["close", "edit", "files", "merge", "trash"],
  setup(n, { emit: q }) {
    const route = useRoute();
    const p = n,
      m = q,
      E = ref(!0),
      x = ref([]),
      b = ref([]),
      k = ref(!1),
      $ = ref(!1),
      _ = ref(""),
      f = ref(""),
      I = ref(""),
      R = computed(() => p.resource.profile),
      L = computed(
        () => ({ ENTERPRISE: "building", LECTURER: "user", PARTNER: "briefcase", VENUE: "pin" })[p.resource.kind],
      ),
      w = computed(() => te(p.resource)),
      j = we(),
      h = computed(() => j.value === "linear"),
      y = computed(() =>
        p.resource.kind === "ENTERPRISE"
          ? R.value.businessStatus || R.value.industry
          : p.resource.kind === "VENUE"
            ? R.value.facilities.replace(/^布局：[^；]+；/, "")
            : R.value.expertise,
      ),
      A = computed(() => R.value.facilities.match(/^布局：([^；]+)；/)?.[1] || ""),
      J = computed(() => {
        const d = R.value,
          l = p.resource,
          V = [
            ["所在地区", l.region],
            [
              l.kind === "ENTERPRISE" ? "行业 / 资源类型" : "资源类型",
              (l.kind === "ENTERPRISE" && d.industry) || d.resourceType,
            ],
            ["联系人", d.contact],
            ["联系电话", d.phone],
            ["地址", d.address],
          ];
        return (
          l.kind === "ENTERPRISE" && V.push(["统一社会信用代码", l.creditCode || ""]),
          l.kind === "LECTURER" && V.push(["所属机构", d.organization]),
          l.kind === "VENUE" && V.push(["容量", d.capacity + " 人"], ["场地布局", A.value]),
          V.filter(([, i]) => i?.trim())
        );
      }),
      Y = computed(
        () =>
          ({ ACTIVE: "启用", DISABLED: "停用", REVIEW: "待复核", MERGED: "已合并" })[p.resource.status] ||
          p.resource.status,
      );
    let N = 0;
    function F(d, l) {
      return d instanceof ApiError ? d.message : l;
    }
    async function H(d = N) {
      ((k.value = !0), (_.value = ""), (x.value = []));
      try {
        const l = await apiRequest("/resources/" + p.resource.id + "/files");
        d === N && (x.value = l);
      } catch (l) {
        d === N && (_.value = F(l, "资料读取失败。"));
      } finally {
        d === N && (k.value = !1);
      }
    }
    async function O(d = N) {
      (($.value = !0), (f.value = ""), (b.value = []));
      try {
        const l = await apiRequest("/resources/" + p.resource.id + "/history");
        d === N && (b.value = l);
      } catch (l) {
        d === N && (f.value = F(l, "使用记录读取失败。"));
      } finally {
        d === N && ($.value = !1);
      }
    }
    async function ae(d) {
      if (!I.value) {
        ((I.value = d.id), (_.value = ""));
        try {
          const l = await apiRequest("/resources/" + p.resource.id + "/files/" + d.id + "/download", {
              method: "POST",
            }),
            V = document.createElement("a");
          ((V.href = l.url), (V.rel = "noreferrer"), (V.referrerPolicy = "no-referrer"), V.click());
        } catch (l) {
          _.value = F(l, "下载失败，请重试。");
        } finally {
          I.value = "";
        }
      }
    }
    function ee(d) {
      const l = new Date(d);
      return Number.isNaN(l.getTime()) ? "—" : l.toLocaleDateString("zh-CN");
    }
    return (
      watch(
        () => [p.resource.id, p.refreshKey],
        () => {
          (++N, (E.value = !0), H(), O());
        },
        { immediate: !0 },
      ),
      (d, l) => {
        const V = resolveComponent("el-drawer");
        return (
          openBlock(),
          createBlock(
            V,
            {
              modelValue: E.value,
              "onUpdate:modelValue": l[7] || (l[7] = (i) => (E.value = i)),
              title: unref(W)[n.resource.kind] + "详情",
              direction: "rtl",
              size: "min(520px, 100vw)",
              class: "resource-detail-drawer",
              "close-on-click-modal": !0,
              "destroy-on-close": "",
              onClosed: l[8] || (l[8] = (i) => m("close")),
            },
            {
              footer: withCtx(() => [
                createElementVNode("div", shared_zs, [
                  createVNode(
                    Ke,
                    {
                      label: "资源更多操作",
                      "has-more":
                        n.canEdit || (n.canMerge && n.resource.kind === "ENTERPRISE" && n.resource.status !== "MERGED"),
                    },
                    {
                      primary: withCtx(() => [
                        n.canEdit && n.resource.status !== "MERGED"
                          ? (openBlock(),
                            createElementBlock(
                              "button",
                              {
                                key: 0,
                                class: normalizeClass(h.value ? "primary-action" : "secondary-action"),
                                onClick: l[3] || (l[3] = (i) => m("edit", n.resource)),
                              },
                              "编辑资料",
                              2,
                            ))
                          : createCommentVNode("", !0),
                      ]),
                      default: withCtx(() => [
                        n.canMerge && n.resource.kind === "ENTERPRISE" && n.resource.status !== "MERGED"
                          ? (openBlock(),
                            createElementBlock(
                              "button",
                              {
                                key: 0,
                                class: "identity-link",
                                onClick: l[4] || (l[4] = (i) => m("merge", n.resource)),
                              },
                              "合并企业",
                            ))
                          : createCommentVNode("", !0),
                        n.canEdit
                          ? (openBlock(),
                            createElementBlock(
                              "button",
                              {
                                key: 1,
                                class: "identity-link",
                                onClick: l[5] || (l[5] = (i) => m("trash", n.resource)),
                              },
                              "删除资源",
                            ))
                          : createCommentVNode("", !0),
                      ]),
                      _: 1,
                    },
                    8,
                    ["has-more"],
                  ),
                  createElementVNode(
                    "button",
                    {
                      class: normalizeClass(h.value ? "secondary-action" : "primary-action"),
                      onClick: l[6] || (l[6] = (i) => (E.value = !1)),
                    },
                    "关闭详情",
                    2,
                  ),
                ]),
              ]),
              default: withCtx(() => [
                // 讲师使用活动与课件视图，其余资源保留原详情、合并和附件操作。
                n.resource.kind === "LECTURER" ? createVNode(LecturerProfile, {
                  resource: n.resource, files: x.value, history: b.value, returnTo: route.fullPath,
                  filesLoading: k.value, historyLoading: $.value, filesError: _.value, historyError: f.value,
                  onFiles: () => m("files"), onRetryFiles: () => H(), onRetryHistory: () => O(),
                }) : createElementVNode("div", shared_ds, [
                  createElementVNode("div", shared_cs, [
                    createElementVNode("span", shared_vs, [createVNode(T, { name: L.value }, null, 8, ["name"])]),
                    createElementVNode("span", shared_fs, toDisplayString(w.value), 1),
                    createElementVNode(
                      "span",
                      { class: normalizeClass(["resource-status", { disabled: n.resource.status !== "ACTIVE" }]) },
                      toDisplayString(Y.value),
                      3,
                    ),
                  ]),
                  createElementVNode("h2", shared_ys, toDisplayString(n.resource.name), 1),
                  y.value
                    ? (openBlock(), createElementBlock("p", shared_ms, toDisplayString(y.value), 1))
                    : createCommentVNode("", !0),
                  n.resource.coverId
                    ? (openBlock(),
                      createBlock(
                        Ge,
                        {
                          key: 1,
                          root: "/resources/" + n.resource.id + "/files",
                          "file-id": n.resource.coverId,
                          alt: n.resource.name,
                        },
                        null,
                        8,
                        ["root", "file-id", "alt"],
                      ))
                    : n.resource.kind === "VENUE" && A.value
                      ? (openBlock(), createBlock(VenueSketch, { key: 2, layout: A.value }, null, 8, ["layout"]))
                      : createCommentVNode("", !0),
                  createElementVNode("dl", shared_ks, [
                    (openBlock(!0),
                    createElementBlock(
                      Fragment,
                      null,
                      renderList(
                        J.value,
                        ([i, Z]) => (
                          openBlock(),
                          createElementBlock(
                            "div",
                            { key: i, class: normalizeClass({ full: ["地址", "统一社会信用代码"].includes(i) }) },
                            [
                              createElementVNode("dt", null, toDisplayString(i), 1),
                              createElementVNode("dd", null, toDisplayString(Z), 1),
                            ],
                            2,
                          )
                        ),
                      ),
                      128,
                    )),
                  ]),
                  n.resource.kind === "VENUE" && R.value.logistics
                    ? (openBlock(),
                      createElementBlock("section", shared_ps, [
                        l[9] || (l[9] = createElementVNode("h3", null, "交通与保障", -1)),
                        createElementVNode("p", null, toDisplayString(R.value.logistics), 1),
                      ]))
                    : createCommentVNode("", !0),
                  n.resource.kind === "VENUE"
                    ? (openBlock(),
                      createElementBlock("section", shared_bs, [
                        l[11] || (l[11] = createElementVNode("h3", null, "底图与布置方案", -1)),
                        l[12] ||
                          (l[12] = createElementVNode(
                            "p",
                            { class: "drawer-muted" },
                            "按真实尺寸设计桌椅、桌签和设备，保存为活动可复用的底图与模板。",
                            -1,
                          )),
                        createVNode(
                          unref(RouterLink),
                          { class: "secondary-action", to: `/resources/${n.resource.id}/layout` },
                          {
                            default: withCtx(() => [...(l[10] || (l[10] = [createTextVNode("打开场地编辑器", -1)]))]),
                            _: 1,
                          },
                          8,
                          ["to"],
                        ),
                      ]))
                    : createCommentVNode("", !0),
                  R.value.notes
                    ? (openBlock(),
                      createElementBlock("section", shared_gs, [
                        l[13] || (l[13] = createElementVNode("h3", null, "内部备注", -1)),
                        createElementVNode("p", null, toDisplayString(R.value.notes), 1),
                      ]))
                    : createCommentVNode("", !0),
                  createElementVNode("section", shared_Es, [
                    createElementVNode("div", shared_hs, [
                      l[14] || (l[14] = createElementVNode("h3", null, "相关资料", -1)),
                      createElementVNode(
                        "button",
                        { class: "identity-link", onClick: l[0] || (l[0] = (i) => m("files", n.resource)) },
                        toDisplayString(n.resource.kind === "LECTURER" ? "照片与课件" : "图片与资料"),
                        1,
                      ),
                    ]),
                    k.value
                      ? (openBlock(), createElementBlock("p", shared_$s, "正在读取资料…"))
                      : createCommentVNode("", !0),
                    _.value
                      ? (openBlock(),
                        createElementBlock("p", shared_Rs, [
                          createTextVNode(toDisplayString(_.value) + " ", 1),
                          createElementVNode(
                            "button",
                            { class: "identity-link", onClick: l[1] || (l[1] = (i) => H()) },
                            "重试",
                          ),
                        ]))
                      : createCommentVNode("", !0),
                    !k.value && !_.value && !x.value.length
                      ? (openBlock(), createElementBlock("p", shared_ws, "暂无相关资料"))
                      : createCommentVNode("", !0),
                    x.value.length
                      ? (openBlock(),
                        createElementBlock("ul", shared_Cs, [
                          (openBlock(!0),
                          createElementBlock(
                            Fragment,
                            null,
                            renderList(
                              x.value,
                              (i) => (
                                openBlock(),
                                createElementBlock("li", { key: i.id }, [
                                  createVNode(T, { name: "file", size: 20 }),
                                  createElementVNode("div", null, [
                                    createElementVNode("strong", null, toDisplayString(i.name), 1),
                                    createElementVNode(
                                      "small",
                                      null,
                                      toDisplayString(i.category) +
                                        " · " +
                                        toDisplayString(Math.ceil(i.size_bytes / 1024)) +
                                        " KB · " +
                                        toDisplayString(ee(i.uploaded_at)),
                                      1,
                                    ),
                                  ]),
                                  createElementVNode(
                                    "button",
                                    {
                                      class: "identity-link",
                                      "aria-label": "下载" + i.name,
                                      disabled: !!I.value,
                                      onClick: (Z) => ae(i),
                                    },
                                    toDisplayString(I.value === i.id ? "下载中…" : "下载"),
                                    9,
                                    shared_xs,
                                  ),
                                ])
                              ),
                            ),
                            128,
                          )),
                        ]))
                      : createCommentVNode("", !0),
                  ]),
                  createElementVNode("section", shared_Ss, [
                    createElementVNode("div", shared_Ts, [
                      l[15] || (l[15] = createElementVNode("h3", null, "使用记录", -1)),
                      !$.value && !f.value
                        ? (openBlock(),
                          createElementBlock("span", shared__s, toDisplayString(b.value.length) + " 条", 1))
                        : createCommentVNode("", !0),
                    ]),
                    $.value
                      ? (openBlock(), createElementBlock("p", shared_Is, "正在读取使用记录…"))
                      : f.value
                        ? (openBlock(),
                          createElementBlock("p", shared_Ns, [
                            createTextVNode(toDisplayString(f.value) + " ", 1),
                            createElementVNode(
                              "button",
                              { class: "identity-link", onClick: l[2] || (l[2] = (i) => O()) },
                              "重试",
                            ),
                          ]))
                        : b.value.length
                          ? (openBlock(),
                            createElementBlock("ul", shared_Ds, [
                              (openBlock(!0),
                              createElementBlock(
                                Fragment,
                                null,
                                renderList(
                                  b.value,
                                  (i) => (
                                    openBlock(),
                                    createElementBlock("li", { key: i.id }, [
                                      createVNode(
                                        unref(RouterLink),
                                        { to: { path: `/resources/${p.resource.id}/projects/${i.projectId}`, query: { returnTo: route.fullPath } } },
                                        {
                                          default: withCtx(() => [
                                            createVNode(T, { name: "folder", size: 16 }),
                                            createTextVNode(toDisplayString(i.projectName), 1),
                                          ]),
                                          _: 2,
                                        },
                                        1032,
                                        ["to"],
                                      ),
                                      createElementVNode("small", null, toDisplayString(ee(i.createdAt)), 1),
                                      i.internalReview
                                        ? (openBlock(),
                                          createElementBlock("p", shared_Ps, toDisplayString(i.internalReview), 1))
                                        : createCommentVNode("", !0),
                                    ])
                                  ),
                                ),
                                128,
                              )),
                            ]))
                          : (openBlock(), createElementBlock("p", shared_Vs, "暂无可见使用记录")),
                  ]),
                ]),
              ]),
              _: 1,
            },
            8,
            ["modelValue", "title"],
          )
        );
      }
    );
  },
});
const ResourceDetailDrawer = ve(ResourceDetailDrawerDefinition, [["__scopeId", "data-v-ac66a9e3"]]);

export default ResourceDetailDrawer;
</script>
