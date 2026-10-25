<script>
/** ProjectCreateWizard 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/ProjectCreateWizard.css";
import { useFormDraft } from "../../composables/useFormDraft";
import FormDraftNotice from "../FormDraftNotice.vue";
import { _ as ne } from "../../modules/project-details-fields.js";
import {
  defineComponent,
  createElementBlock,
  Fragment,
  renderList,
  openBlock,
  createVNode,
  withCtx,
  createElementVNode,
  unref,
  toDisplayString,
  createTextVNode,
  createCommentVNode,
  resolveComponent,
  useAuthStore,
  onMounted,
  createBlock,
  ref,
  withDirectives,
  vShow,
  normalizeClass,
  withModifiers,
  useFormFeedback,
  computed,
  ApiError,
  nextTick,
  resolveDirective,
  useRouter,
} from "../../modules/runtime.js";
import { _ as H } from "../../modules/component-options.js";
import { u as ge } from "../../modules/form-exit.js";
import { p as I, m as be } from "../../modules/project-api.js";
import { _ as Ce, T as he } from "../../modules/templates-view.js";
import { _ as F } from "../../modules/page-state.js";
import {
  shared_xe,
  shared_Pe,
  shared_Ee,
  shared_Be,
  shared_Se,
  shared_Ae,
  shared_Ne,
  shared_Ve,
  shared_ze,
  shared_Fe,
  shared_Le,
  shared_Me,
  shared_Re,
} from "../../modules/project-create-wizard.js";
const ProjectCreateWizardDefinition = defineComponent({
  __name: "ProjectCreateWizard",
  emits: ["close"],
  setup(M, { emit: R }) {
    const v = useFormFeedback(),
      h = R,
      l = useRouter(),
      O = useAuthStore(),
      $ = computed(() => O.user?.roles.includes("SYSTEM_ADMIN") && O.can("template:manage")),
      m = ref(!1),
      y = ref(!1),
      k = ref(!1),
      g = ref(""),
      E = ref(""),
      U = ref(!1);
    let T = "";
    async function B(o) {
      (o && (T = o), (k.value = !0), (g.value = ""));
      try {
        b.value = await I.catalog();
        const e = T || i.value;
        ((i.value = b.value.types.some((z) => z.id === e) ? e : ""),
          (E.value = T ? (i.value ? "类型已保存并选中。" : "类型已保存，但未启用，请选择可用类型。") : ""),
          (T = ""));
      } catch {
        g.value = "类型列表更新失败，请重试。";
      } finally {
        k.value = !1;
      }
    }
    function Q(o) {
      ((m.value = !1), B(o));
    }
    const i = ref(""),
      S = computed(() => b.value.types.find((o) => o.id === i.value)),
      d = ref(!1),
      A = ref(!0),
      w = ref(""),
      j = ref(""),
      q = ref(),
      b = ref({ types: [], versions: [] }),
      D = ref(),
      p = ref({
        name: "",
        departmentId: "",
        managerId: "",
        serviceUnit: "",
        region: "",
        targetAudience: "",
        objective: "",
        startDate: null,
        endDate: null,
      }),
      { requestClose: N, reset: X } = ge(
        () => ({ form: p.value, typeId: i.value }),
        () => h("close"),
      );
    // 类型与项目资料一并恢复，恢复前仍由员工确认；草稿不创建项目或占用编号。
    const draft = useFormDraft({ key: () => "project-create", value: () => ({ form: p.value, typeId: i.value }),
      apply: (value) => { p.value = value.form; i.value = b.value.types.some(type => type.id === value.typeId) ? value.typeId : ""; } });
    async function closeForm() { await draft.flush(); if (draft.isSaved()) h("close"); else await N(); }
    async function V() {
      ((A.value = !0), (j.value = ""));
      try {
        const [o, e] = await Promise.all([I.catalog(), I.options()]);
        ((b.value = o),
          (D.value = e),
          (p.value.departmentId ||= e.departmentId),
          (p.value.managerId ||= e.employeeId),
          X());
        await draft.load();
      } catch (o) {
        j.value = v.message(o, "创建资料加载失败，请重试。");
      } finally {
        A.value = !1;
      }
    }
    function Z(o) {
      i.value = o;
    }
    async function ee() {
      if (!(d.value || k.value || g.value || !i.value || !D.value)) {
        ((d.value = !0), (w.value = ""));
        try {
          const o = await I.create({
            typeId: i.value,
            details: { ...p.value, startDate: p.value.startDate || null, endDate: p.value.endDate || null },
          });
          await draft.clear();
          (h("close"), await l.push({ name: "project-detail", params: { id: o }, query: { created: "1" } }));
        } catch (o) {
          ((w.value = v.message(o, "请求未完成，请先核对项目列表后再重试。")),
            o instanceof ApiError && o.code === "PROJECT_TYPE_UNAVAILABLE" && ((i.value = ""), await V()),
            await nextTick(),
            w.value && !Object.keys(v.errors.value).length && q.value?.focus());
        } finally {
          d.value = !1;
        }
      }
    }
    return (
      onMounted(V),
      (o, e) => {
        const z = resolveComponent("el-dialog"),
          te = resolveDirective("field-errors");
        return (
          openBlock(),
          createBlock(
            z,
            {
              "before-close": closeForm,
              "model-value": !0,
              title: m.value ? "新建项目类型" : y.value ? "管理项目类型" : "新建项目",
              width: "min(760px, calc(100vw - 32px))",
              "close-on-click-modal": !1,
              "close-on-press-escape": !d.value && !m.value && !y.value,
              "show-close": !d.value && !m.value && !y.value,
              onClose: e[9] || (e[9] = (a) => h("close")),
            },
            {
              default: withCtx(() => [
                A.value
                  ? (openBlock(), createBlock(F, { key: 0, kind: "loading", title: "正在准备创建资料" }))
                  : j.value
                    ? (openBlock(),
                      createBlock(
                        F,
                        { key: 1, kind: "error", title: "加载失败", description: j.value },
                        {
                          default: withCtx(() => [
                            createElementVNode("button", { class: "secondary-action", onClick: V }, "重试"),
                          ]),
                          _: 1,
                        },
                        8,
                        ["description"],
                      ))
                    : withDirectives(
                        (openBlock(),
                        createElementBlock(
                          "form",
                          {
                            key: 2,
                            class: "identity-form",
                            "aria-busy": d.value,
                            onSubmit: withModifiers(ee, ["prevent"]),
                          },
                          [
                            createVNode(FormDraftNotice, { draft }),
                            w.value
                              ? (openBlock(),
                                createElementBlock(
                                  "p",
                                  {
                                    key: 0,
                                    ref_key: "errorBox",
                                    ref: q,
                                    role: "alert",
                                    tabindex: "-1",
                                    class: "identity-error",
                                  },
                                  toDisplayString(w.value),
                                  513,
                                ))
                              : createCommentVNode("", !0),
                            createElementVNode(
                              "fieldset",
                              { class: "create-choice-group", disabled: d.value || k.value },
                              [
                                e[10] || (e[10] = createElementVNode("legend", null, "项目类型", -1)),
                                $.value
                                  ? (openBlock(),
                                    createElementBlock("div", shared_Ee, [
                                      createElementVNode(
                                        "button",
                                        {
                                          type: "button",
                                          class: "identity-link",
                                          onClick: e[0] || (e[0] = (a) => (m.value = !0)),
                                        },
                                        "新建类型",
                                      ),
                                      createElementVNode(
                                        "button",
                                        {
                                          type: "button",
                                          class: "identity-link",
                                          onClick: e[1] || (e[1] = (a) => (y.value = !0)),
                                        },
                                        "管理类型",
                                      ),
                                    ]))
                                  : createCommentVNode("", !0),
                                createElementVNode("div", shared_Be, [
                                  (openBlock(!0),
                                  createElementBlock(
                                    Fragment,
                                    null,
                                    renderList(
                                      b.value.types,
                                      (a) => (
                                        openBlock(),
                                        createElementBlock(
                                          "button",
                                          {
                                            key: a.id,
                                            type: "button",
                                            class: normalizeClass(["project-choice", { selected: i.value === a.id }]),
                                            "aria-pressed": i.value === a.id,
                                            onClick: (Ue) => Z(a.id),
                                          },
                                          toDisplayString(a.name),
                                          11,
                                          shared_Se,
                                        )
                                      ),
                                    ),
                                    128,
                                  )),
                                ]),
                              ],
                              8,
                              shared_Pe,
                            ),
                            S.value?.modules
                              ? (openBlock(),
                                createElementBlock(
                                  "p",
                                  shared_Ae,
                                  "默认启用：" +
                                    toDisplayString(
                                      S.value.modules.length
                                        ? S.value.modules.map((a) => unref(be)[a]).join("、")
                                        : "通用项目模块",
                                    ),
                                  1,
                                ))
                              : createCommentVNode("", !0),
                            k.value
                              ? (openBlock(), createElementBlock("p", shared_Ne, "正在更新类型…"))
                              : createCommentVNode("", !0),
                            E.value
                              ? (openBlock(), createElementBlock("p", shared_Ve, toDisplayString(E.value), 1))
                              : createCommentVNode("", !0),
                            g.value
                              ? (openBlock(),
                                createElementBlock("p", shared_ze, [
                                  createTextVNode(toDisplayString(g.value) + " ", 1),
                                  createElementVNode(
                                    "button",
                                    { type: "button", class: "identity-link", onClick: e[2] || (e[2] = (a) => B()) },
                                    "重试加载类型",
                                  ),
                                ]))
                              : createCommentVNode("", !0),
                            b.value.types.length
                              ? createCommentVNode("", !0)
                              : (openBlock(),
                                createBlock(
                                  F,
                                  {
                                    key: 5,
                                    kind: "empty",
                                    title: "暂无可用项目类型",
                                    description: $.value ? "请先新建类型。" : "请联系管理员配置项目类型。",
                                  },
                                  null,
                                  8,
                                  ["description"],
                                )),
                            D.value
                              ? (openBlock(),
                                createBlock(
                                  ne,
                                  {
                                    key: 6,
                                    modelValue: p.value,
                                    "onUpdate:modelValue": e[3] || (e[3] = (a) => (p.value = a)),
                                    options: D.value,
                                    compact: true,
                                  },
                                  null,
                                  8,
                                  ["modelValue", "options"],
                                ))
                              : createCommentVNode("", !0),
                            createElementVNode("div", shared_Fe, [
                              createElementVNode(
                                "button",
                                {
                                  type: "button",
                                  class: "secondary-action",
                                  disabled: d.value,
                                  onClick: closeForm,
                                },
                                "关闭",
                                8,
                                shared_Le,
                              ),
                              createElementVNode(
                                "button",
                                {
                                  class: "primary-action",
                                  disabled: d.value || k.value || !!g.value || !i.value || !p.value.name.trim(),
                                },
                                toDisplayString(d.value ? "创建中…" : "创建项目"),
                                9,
                                shared_Me,
                              ),
                            ]),
                          ],
                          40,
                          shared_xe,
                        )),
                        [
                          [vShow, !m.value && !y.value],
                          [te, unref(v)],
                        ],
                      ),
                $.value && m.value
                  ? (openBlock(),
                    createBlock(Ce, {
                      key: 3,
                      embedded: "",
                      onClose: e[5] || (e[5] = (a) => (m.value = !1)),
                      onSaved: Q,
                    }))
                  : createCommentVNode("", !0),
                $.value && y.value
                  ? (openBlock(),
                    createElementBlock(
                      Fragment,
                      { key: 4 },
                      [
                        createVNode(he, {
                          embedded: "",
                          onEditingChange: e[6] || (e[6] = (a) => (U.value = a)),
                          onChanged: e[7] || (e[7] = (a) => B()),
                        }),
                        U.value
                          ? createCommentVNode("", !0)
                          : (openBlock(),
                            createElementBlock("div", shared_Re, [
                              createElementVNode(
                                "button",
                                {
                                  type: "button",
                                  class: "secondary-action",
                                  onClick: e[8] || (e[8] = (a) => (y.value = !1)),
                                },
                                "返回新建项目",
                              ),
                            ])),
                      ],
                      64,
                    ))
                  : createCommentVNode("", !0),
              ]),
              _: 1,
            },
            8,
            ["before-close", "title", "close-on-press-escape", "show-close"],
          )
        );
      }
    );
  },
});
const ProjectCreateWizard = H(ProjectCreateWizardDefinition, [["__scopeId", "data-v-047d6023"]]);

export default ProjectCreateWizard;
</script>
