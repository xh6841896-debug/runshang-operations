<script>
/** ResourcePicker 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/ResourcePicker.css";
import {
  defineComponent,
  useModel,
  openBlock,
  createElementBlock,
  Fragment,
  createElementVNode,
  createTextVNode,
  withDirectives,
  renderList,
  toDisplayString,
  createVNode,
  createCommentVNode,
  mergeModels,
  computed,
  useAuthStore,
  ref,
  unref,
  withCtx,
  createBlock,
  ApiError,
  resolveComponent,
  withModifiers,
  useFormFeedback,
  apiRequest,
  resolveDirective,
} from "../../modules/runtime.js";
import { a as fe, E as G } from "../../modules/region-picker.js";
import { e as ce, r as H, a as K } from "../../modules/resource-api.js";
import { u as ye } from "../../modules/form-exit.js";
import { _ as Z } from "../../modules/component-options.js";
import ResourceFields from "./ResourceFields.vue";
import {
  shared_qe,
  shared_Se,
  shared_Ae,
  shared_Me,
  shared_Pe,
  shared_Fe,
  shared_Le,
  shared_je,
} from "../../modules/resource-picker.js";
const ResourcePickerDefinition = defineComponent({
  __name: "ResourcePicker",
  props: mergeModels(
    { kind: {}, label: {}, projectId: {}, name: {}, selectedLabel: {} },
    { modelValue: { required: !0 }, modelModifiers: {} },
  ),
  emits: mergeModels(["selected"], ["update:modelValue"]),
  setup(n, { emit: a }) {
    const f = n,
      T = a,
      e = useModel(n, "modelValue"),
      t = useAuthStore(),
      w = computed(() => t.can("resource:read") && t.can("resource:manage")),
      I = ref(""),
      c = ref([]),
      A = ref(),
      N = ref(!1),
      x = ref(""),
      M = ref(0),
      D = ref(0);
    let $ = 0;
    async function q(d = I.value, s = !1) {
      const V = ++$;
      I.value = d;
      const U = s ? M.value + 1 : 0;
      ((N.value = !0), (x.value = ""));
      try {
        const o = await (f.projectId ? K.projectOptions(f.projectId, f.kind, d, U, 25) : K.list(f.kind, d, U, 25));
        if (V !== $) return;
        ((c.value = (s ? c.value : []).concat(o.items.filter((le) => le.status === "ACTIVE"))),
          (M.value = U),
          (D.value = o.total));
      } catch (o) {
        V === $ && (s || (c.value = []), (x.value = o instanceof ApiError ? o.message : "资源搜索失败。"));
      } finally {
        V === $ && (N.value = !1);
      }
    }
    function O(d) {
      ((e.value = d || null), (A.value = c.value.find((s) => s.id === d)), T("selected", A.value));
    }
    const C = ref(!1),
      b = ref(!1),
      R = ref(""),
      g = ref(z());
    function z() {
      return {
        kind: f.kind,
        name: "",
        region: "",
        creditCode: "",
        profile: ce(),
        status: "ACTIVE",
        revision: 0,
        duplicateReviewed: !1,
        reason: "",
      };
    }
    const J = useFormFeedback(),
      { requestClose: P, reset: h } = ye(
        () => g.value,
        () => {
          C.value = !1;
        },
      );
    function _() {
      ((g.value = { ...z(), name: I.value }), (R.value = ""), h(), (C.value = !0));
    }
    async function ee() {
      if (!(b.value || !w.value)) {
        ((b.value = !0), (R.value = ""));
        try {
          const d = await apiRequest("/resources", { method: "POST", body: JSON.stringify(g.value) }),
            s = { id: d, kind: f.kind, name: g.value.name, region: g.value.region, status: g.value.status };
          ((C.value = !1),
            s.status === "ACTIVE"
              ? ((c.value = [s, ...c.value.filter((V) => V.id !== d)]), O(d))
              : (x.value = "资源已保存为停用状态，请选择启用的资源。"));
        } catch (d) {
          R.value = J.message(d, "资源保存失败，请检查填写内容。");
        } finally {
          b.value = !1;
        }
      }
    }
    return (d, s) => {
      const V = resolveComponent("el-dialog"),
        U = resolveDirective("field-errors");
      return (
        openBlock(),
        createElementBlock("fieldset", shared_qe, [
          createElementVNode("legend", null, toDisplayString(n.label), 1),
          createElementVNode("div", shared_Se, [
            createVNode(
              unref(fe),
              {
                "model-value": e.value,
                name: n.name,
                "aria-label": n.label,
                filterable: "",
                remote: "",
                clearable: "",
                "remote-method": q,
                loading: N.value,
                placeholder: "输入名称或地区搜索",
                onVisibleChange:
                  s[1] ||
                  (s[1] = (o) => {
                    o && !c.value.length && q();
                  }),
                onChange: O,
              },
              {
                footer: withCtx(() => [
                  (M.value + 1) * 25 < D.value
                    ? (openBlock(),
                      createElementBlock(
                        "button",
                        {
                          key: 0,
                          type: "button",
                          class: "identity-link",
                          disabled: N.value,
                          onClick: s[0] || (s[0] = (o) => q(I.value, !0)),
                        },
                        "加载更多结果",
                        8,
                        shared_Ae,
                      ))
                    : createCommentVNode("", !0),
                ]),
                default: withCtx(() => [
                  e.value && !c.value.some((o) => o.id === e.value)
                    ? (openBlock(),
                      createBlock(
                        unref(G),
                        { key: 0, value: e.value, label: A.value?.name || n.selectedLabel || "当前已关联资源" },
                        null,
                        8,
                        ["value", "label"],
                      ))
                    : createCommentVNode("", !0),
                  (openBlock(!0),
                  createElementBlock(
                    Fragment,
                    null,
                    renderList(
                      c.value,
                      (o) => (
                        openBlock(),
                        createBlock(
                          unref(G),
                          { key: o.id, value: o.id, label: o.name + (o.region ? " · " + o.region : "") },
                          null,
                          8,
                          ["value", "label"],
                        )
                      ),
                    ),
                    128,
                  )),
                ]),
                _: 1,
              },
              8,
              ["model-value", "name", "aria-label", "loading"],
            ),
            w.value
              ? (openBlock(),
                createElementBlock(
                  "button",
                  { key: 0, type: "button", class: "identity-link", onClick: _ },
                  "新建" + toDisplayString(unref(H)[n.kind]),
                  1,
                ))
              : createCommentVNode("", !0),
          ]),
          x.value
            ? (openBlock(),
              createElementBlock("p", shared_Me, [
                createTextVNode(toDisplayString(x.value) + " ", 1),
                createElementVNode(
                  "button",
                  { type: "button", class: "identity-link", onClick: s[2] || (s[2] = (o) => q()) },
                  "重试",
                ),
              ]))
            : createCommentVNode("", !0),
          C.value
            ? (openBlock(),
              createBlock(
                V,
                {
                  key: 1,
                  "append-to-body": "",
                  "model-value": !0,
                  "before-close": unref(P),
                  title: "新建" + unref(H)[n.kind],
                  width: "min(700px, calc(100vw - 32px))",
                  "close-on-click-modal": !1,
                  "close-on-press-escape": !b.value,
                  "show-close": !b.value,
                  onClose: s[5] || (s[5] = (o) => (C.value = !1)),
                },
                {
                  default: withCtx(() => [
                    withDirectives(
                      (openBlock(),
                      createElementBlock(
                        "form",
                        { class: "identity-form", onSubmit: withModifiers(ee, ["prevent"]) },
                        [
                          R.value
                            ? (openBlock(), createElementBlock("p", shared_Pe, toDisplayString(R.value), 1))
                            : createCommentVNode("", !0),
                          createVNode(
                            ResourceFields,
                            {
                              modelValue: g.value,
                              "onUpdate:modelValue": s[3] || (s[3] = (o) => (g.value = o)),
                              kind: n.kind,
                            },
                            null,
                            8,
                            ["modelValue", "kind"],
                          ),
                          createElementVNode("div", shared_Fe, [
                            createElementVNode(
                              "button",
                              {
                                type: "button",
                                class: "secondary-action",
                                disabled: b.value,
                                onClick: s[4] || (s[4] = (...o) => unref(P) && unref(P)(...o)),
                              },
                              "取消",
                              8,
                              shared_Le,
                            ),
                            createElementVNode(
                              "button",
                              { class: "primary-action", disabled: b.value },
                              toDisplayString(b.value ? "保存中…" : "保存并选用"),
                              9,
                              shared_je,
                            ),
                          ]),
                        ],
                        32,
                      )),
                      [[U, unref(J)]],
                    ),
                  ]),
                  _: 1,
                },
                8,
                ["before-close", "title", "close-on-press-escape", "show-close"],
              ))
            : createCommentVNode("", !0),
        ])
      );
    };
  },
});
const ResourcePicker = Z(ResourcePickerDefinition, [["__scopeId", "data-v-008dbf4c"]]);

export default ResourcePicker;
</script>
