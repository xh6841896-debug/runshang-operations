<script>
/** WorkspaceSearch 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/AppShell.css";
import {
  defineComponent,
  useAuthStore,
  watch,
  resolveComponent,
  openBlock,
  createBlock,
  withCtx,
  createElementVNode,
  withModifiers,
  toDisplayString,
  unref,
  createVNode,
  createTextVNode,
  ref,
  computed,
  withDirectives,
  vModelText,
  normalizeClass,
  createElementBlock,
  createCommentVNode,
  vModelSelect,
  Fragment,
  renderList,
  ApiError,
} from "../../modules/runtime.js";
import { _ as w } from "../../modules/app-icon.js";
import { p as me } from "../../modules/project-api.js";
import { r as ae, a as ke } from "../../modules/resource-api.js";
import { _ as X } from "../../modules/component-options.js";
import {
  shared_je,
  shared_Le,
  shared_Te,
  shared_ze,
  shared_Ee,
  shared_Re,
  shared_Ae,
  shared_Ie,
  shared_Ne,
  shared_qe,
  shared_Oe,
  shared_Pe,
} from "../../modules/app-shell.js";
const WorkspaceSearchDefinition = defineComponent({
  __name: "WorkspaceSearch",
  props: { open: { type: Boolean } },
  emits: ["close"],
  setup(D, { emit: A }) {
    const _ = D,
      r = A,
      $ = useAuthStore(),
      n = ref(""),
      k = ref("projects"),
      y = ref("ENTERPRISE"),
      C = ref([]),
      x = ref([]),
      S = ref(!1),
      L = ref(!1),
      f = ref(""),
      T = ref(0),
      l = ref(),
      I = computed(() => $.can("resource:read"));
    let R = 0;
    async function z() {
      const o = ++R;
      ((S.value = !0), (L.value = !0), (f.value = ""), (C.value = []), (x.value = []), (T.value = 0));
      try {
        if (k.value === "projects") {
          const s = await me.list(n.value.trim(), "", 0);
          R === o && ((C.value = s.items.slice(0, 10)), (T.value = s.total));
        } else if (I.value) {
          const s = await ke.list(y.value, n.value.trim(), 0);
          R === o && ((x.value = s.items.slice(0, 10)), (T.value = s.total));
        }
      } catch (s) {
        R === o && (f.value = s instanceof ApiError ? s.message : "搜索失败，请重试。");
      } finally {
        R === o && (S.value = !1);
      }
    }
    function d(o) {
      ((k.value = o), z());
    }
    return (
      watch(
        () => _.open,
        (o) => {
          (++R,
            (S.value = !1),
            o &&
              ((n.value = ""), (k.value = "projects"), (L.value = !1), (C.value = []), (x.value = []), (f.value = "")));
        },
      ),
      (o, s) => {
        const b = resolveComponent("RouterLink"),
          a = resolveComponent("el-dialog");
        return (
          openBlock(),
          createBlock(
            a,
            {
              "model-value": D.open,
              title: "搜索工作空间",
              width: "min(680px, calc(100vw - 24px))",
              class: "workspace-search-dialog",
              onClose: s[7] || (s[7] = (i) => r("close")),
              onOpened: s[8] || (s[8] = (i) => l.value?.focus()),
            },
            {
              default: withCtx(() => [
                createElementVNode(
                  "form",
                  { class: "workspace-search-form", onSubmit: withModifiers(z, ["prevent"]) },
                  [
                    createElementVNode("label", shared_je, [
                      createVNode(w, { name: "search" }),
                      withDirectives(
                        createElementVNode(
                          "input",
                          {
                            ref_key: "input",
                            ref: l,
                            "onUpdate:modelValue": s[0] || (s[0] = (i) => (n.value = i)),
                            "aria-label": "项目名称、编号或资源名称",
                            placeholder: "搜索项目、资源…",
                            maxlength: "160",
                            autocomplete: "off",
                          },
                          null,
                          512,
                        ),
                        [[vModelText, n.value]],
                      ),
                    ]),
                    createElementVNode(
                      "button",
                      { class: "primary-action", disabled: S.value },
                      toDisplayString(S.value ? "搜索中…" : "搜索"),
                      9,
                      shared_Le,
                    ),
                  ],
                  32,
                ),
                createElementVNode("div", shared_Te, [
                  createElementVNode(
                    "button",
                    {
                      class: normalizeClass({ selected: k.value === "projects" }),
                      "aria-pressed": k.value === "projects",
                      onClick: s[1] || (s[1] = (i) => d("projects")),
                    },
                    "项目",
                    10,
                    shared_ze,
                  ),
                  I.value
                    ? (openBlock(),
                      createElementBlock(
                        "button",
                        {
                          key: 0,
                          class: normalizeClass({ selected: k.value === "resources" }),
                          "aria-pressed": k.value === "resources",
                          onClick: s[2] || (s[2] = (i) => d("resources")),
                        },
                        "共享资源",
                        10,
                        shared_Ee,
                      ))
                    : createCommentVNode("", !0),
                  k.value === "resources"
                    ? withDirectives(
                        (openBlock(),
                        createElementBlock(
                          "select",
                          {
                            key: 1,
                            "onUpdate:modelValue": s[3] || (s[3] = (i) => (y.value = i)),
                            "aria-label": "资源分类",
                            onChange: z,
                          },
                          [
                            (openBlock(!0),
                            createElementBlock(
                              Fragment,
                              null,
                              renderList(
                                unref(ae),
                                (i, K) => (
                                  openBlock(),
                                  createElementBlock("option", { key: K, value: K }, toDisplayString(i), 9, shared_Re)
                                ),
                              ),
                              128,
                            )),
                          ],
                          544,
                        )),
                        [[vModelSelect, y.value]],
                      )
                    : createCommentVNode("", !0),
                ]),
                f.value
                  ? (openBlock(),
                    createElementBlock("p", shared_Ae, [
                      createTextVNode(toDisplayString(f.value) + " ", 1),
                      createElementVNode("button", { class: "identity-link", onClick: z }, "重试"),
                    ]))
                  : S.value
                    ? (openBlock(), createElementBlock("p", shared_Ie, "正在搜索…"))
                    : L.value
                      ? (openBlock(),
                        createElementBlock(
                          Fragment,
                          { key: 2 },
                          [
                            createElementVNode(
                              "p",
                              shared_Ne,
                              toDisplayString(T.value ? "共 " + T.value + " 项结果" : "没有符合条件的结果"),
                              1,
                            ),
                            createElementVNode("div", shared_qe, [
                              (openBlock(!0),
                              createElementBlock(
                                Fragment,
                                null,
                                renderList(
                                  C.value,
                                  (i) => (
                                    openBlock(),
                                    createBlock(
                                      b,
                                      {
                                        key: i.id,
                                        to: "/projects/" + i.id,
                                        onClick: s[4] || (s[4] = (K) => r("close")),
                                      },
                                      {
                                        default: withCtx(() => [
                                          createElementVNode("span", shared_Oe, [createVNode(w, { name: "folder" })]),
                                          createElementVNode("span", null, [
                                            createElementVNode("strong", null, toDisplayString(i.name), 1),
                                            createElementVNode(
                                              "small",
                                              null,
                                              toDisplayString(i.code) + " · " + toDisplayString(i.snapshot.typeName),
                                              1,
                                            ),
                                          ]),
                                          createVNode(w, { name: "chevron", size: 16 }),
                                        ]),
                                        _: 2,
                                      },
                                      1032,
                                      ["to"],
                                    )
                                  ),
                                ),
                                128,
                              )),
                              (openBlock(!0),
                              createElementBlock(
                                Fragment,
                                null,
                                renderList(
                                  x.value,
                                  (i) => (
                                    openBlock(),
                                    createBlock(
                                      b,
                                      {
                                        key: i.id,
                                        to: { path: "/resources", query: { kind: i.kind, search: n.value } },
                                        onClick: s[5] || (s[5] = (K) => r("close")),
                                      },
                                      {
                                        default: withCtx(() => [
                                          createElementVNode("span", shared_Pe, [createVNode(w, { name: "users" })]),
                                          createElementVNode("span", null, [
                                            createElementVNode("strong", null, toDisplayString(i.name), 1),
                                            createElementVNode(
                                              "small",
                                              null,
                                              toDisplayString(unref(ae)[i.kind]) +
                                                " · " +
                                                toDisplayString(i.region || "未设地区"),
                                              1,
                                            ),
                                          ]),
                                          createVNode(w, { name: "chevron", size: 16 }),
                                        ]),
                                        _: 2,
                                      },
                                      1032,
                                      ["to"],
                                    )
                                  ),
                                ),
                                128,
                              )),
                            ]),
                            T.value > 10
                              ? (openBlock(),
                                createBlock(
                                  b,
                                  {
                                    key: 0,
                                    class: "search-more identity-link",
                                    to: {
                                      path: k.value === "projects" ? "/projects" : "/resources",
                                      query: { search: n.value, ...(k.value === "resources" ? { kind: y.value } : {}) },
                                    },
                                    onClick: s[6] || (s[6] = (i) => r("close")),
                                  },
                                  {
                                    default: withCtx(() => [
                                      ...(s[9] || (s[9] = [createTextVNode("查看全部结果 →", -1)])),
                                    ]),
                                    _: 1,
                                  },
                                  8,
                                  ["to"],
                                ))
                              : createCommentVNode("", !0),
                          ],
                          64,
                        ))
                      : createCommentVNode("", !0),
              ]),
              _: 1,
            },
            8,
            ["model-value"],
          )
        );
      }
    );
  },
});
const WorkspaceSearch = X(WorkspaceSearchDefinition, [["__scopeId", "data-v-03533c41"]]);

export default WorkspaceSearch;
</script>
