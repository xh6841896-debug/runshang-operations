<script>
/** RegistrationDesignerView 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */

import {
  defineComponent,
  onMounted,
  createElementBlock,
  createElementVNode,
  createVNode,
  withCtx,
  unref,
  RouterLink,
  createTextVNode,
  toDisplayString,
  createCommentVNode,
  Fragment,
  withDirectives,
  vModelSelect,
  renderList,
  normalizeStyle,
  normalizeClass,
  vModelText,
  vModelCheckbox,
  useRoute,
  ref,
  computed,
  ApiError,
  openBlock,
  withModifiers,
  withKeys,
} from "../modules/runtime.js";
import { activityLocation, sectionLabels, useWorkspaceTrail, workspaceReturn, workspaceSection } from "../composables/useWorkspaceNavigation";
import { E as z } from "../modules/message-box.js";
import { p as we } from "../modules/project-api.js";
import { e as Ce } from "../modules/activity-api.js";
import { f as H, r as xe, c as Ve, a as h, R as Y, d as Ee } from "../modules/registration-field-input.js";
import { u as _e } from "../modules/editor-state.js";
import { b as $e } from "../modules/brand-logo.js";
import {
  shared_he,
  shared_Ne,
  shared_Re,
  shared_Se,
  shared_Ue,
  shared_Te,
  shared_Ie,
  shared_De,
  shared_Be,
  shared_Ae,
  shared_Le,
  shared_Oe,
  shared_Pe,
  shared_Me,
  shared_Ke,
  shared_je,
  shared_qe,
  shared_Fe,
  shared_ze,
  shared_He,
  shared_Xe,
  shared_Je,
  shared_Ze,
  shared_Ge,
  shared_Qe,
  shared_We,
  shared_Ye,
  shared_el,
  shared_ll,
  shared_tl,
  shared_al,
  shared_sl,
  shared_il,
  shared_ol,
  shared_nl,
  shared_ul,
  shared_dl,
  shared_rl,
  shared_vl,
  shared_pl,
  shared_bl,
  shared_ml,
  shared_fl,
  shared_yl,
  shared_cl,
  shared_gl,
  shared_kl,
  shared_wl,
  shared_Cl,
  shared_xl,
  shared_Vl,
  shared_El,
  shared__l,
  shared_$l,
  shared_hl,
  shared_Nl,
  shared_Rl,
  shared_Sl,
  shared_Ul,
  shared_Tl,
  shared_Il,
  shared_Dl,
  shared_Bl,
  shared_Al,
  shared_Ll,
  shared_Ol,
  shared_Pl,
  shared_Ml,
  shared_Kl,
  shared_jl,
  shared_ql,
} from "../modules/registration-designer-view.js";
const RegistrationDesignerView = defineComponent({
  __name: "RegistrationDesignerView",
  setup(Fl) {
    const X = useRoute(),
      C = String(X.params.project),
      V = String(X.params.activity),
      a = ref(Ee()),
      m = ref(),
      S = ref([]),
      y = ref("enterpriseName"),
      p = ref("field"),
      g = ref(!1),
      E = ref(!0),
      N = ref(""),
      _ = ref(""),
      c = ref(!1),
      B = ref("活动报名"),
      O = ref("PERSON"),
      U = ref(""),
      T = ref(""),
      d = computed(() => a.value.fields.find((s) => s.id === y.value)),
      ee = computed(() => a.value.fields.filter((s) => s.scope === "ENTERPRISE")),
      le = computed(() => a.value.fields.filter((s) => s.scope === "PERSON")),
      { dirty: te, reset: ae, confirmDiscard: P } = _e(() => a.value),
      J = (s) => JSON.parse(JSON.stringify(s));
    function I(s) {
      ((m.value = s), (a.value = J(s.draft)), ae());
    }
    useWorkspaceTrail(() => [{ label: sectionLabels[workspaceSection(X)] || "项目管理", to: workspaceReturn(X) }, { label: B.value, to: activityLocation(X, C, V) }, { label: "报名页面设计" }]);
    async function Z() {
      ((E.value = !0), (N.value = ""));
      try {
        const [s, e, l, n] = await Promise.all([h.get(C, V), h.templates(), we.detail(C), Ce.list(C)]);
        (I(s), (S.value = e));
        const D = n.find((K) => K.id === V);
        ((B.value = D?.name || "活动报名"),
          (c.value = l.canManage && l.status === "ACTIVE" && D?.status === "PLANNED"));
      } catch (s) {
        N.value = s instanceof ApiError ? s.message : "无法加载报名设计";
      } finally {
        E.value = !1;
      }
    }
    async function A(s) {
      if (!(g.value || E.value)) {
        ((g.value = !0), (N.value = ""), (_.value = ""));
        try {
          await s();
        } catch (e) {
          N.value = e instanceof ApiError ? e.message : "操作未完成，请重试";
        } finally {
          g.value = !1;
        }
      }
    }
    async function se() {
      await A(async () => {
        (I(await h.save(C, V, m.value.revision, a.value)), (_.value = "草稿已保存，公开页面仍使用已发布版本"));
      });
    }
    async function ie() {
      try {
        await z.confirm("保存当前设计并发布后，新打开的报名页将使用此版本。已提交资料保持原样。", "发布报名页面", {
          confirmButtonText: "保存并发布",
          cancelButtonText: "继续编辑",
        });
      } catch {
        return;
      }
      await A(async () => {
        (I(await h.save(C, V, m.value.revision, a.value)),
          I(await h.publish(C, V, m.value.revision)),
          (_.value = `已发布 V${m.value.publishedVersion}`));
      });
    }
    async function oe(s) {
      if (await P()) {
        try {
          await z.confirm(`将 V${s} 的配置重新发布为新版本，历史报名保留原字段。`, "恢复发布版本", {
            confirmButtonText: "恢复并发布",
            cancelButtonText: "取消",
          });
        } catch {
          return;
        }
        await A(async () => {
          (I(await h.restore(C, V, m.value.revision, s)), (_.value = `已恢复并发布 V${m.value.publishedVersion}`));
        });
      }
    }
    async function ne() {
      let s;
      try {
        s = (
          await z.prompt("模板可由本部门人员复用，保存的是当前设计。", "保存报名模板", {
            inputPlaceholder: "例如：企业培训报名",
            inputValidator: (l) => (!!l?.trim() && l.trim().length <= 100) || "请输入1至100字的模板名称",
            confirmButtonText: "保存模板",
            cancelButtonText: "取消",
          })
        ).value.trim();
      } catch {
        return;
      }
      await A(async () => {
        (await h.template(C, V, s, a.value), (S.value = await h.templates()), (_.value = "模板已保存"));
      });
    }
    async function ue() {
      if (!U.value || !(await P())) return;
      const s = S.value.find((e) => e.id === U.value);
      (s &&
        ((a.value = J(s.definition)),
        (y.value = a.value.fields[0].id),
        (_.value = "模板已应用到草稿，请保存并发布后使用")),
        (U.value = ""));
    }
    function de(s) {
      if (!c.value || a.value.fields.length >= 40) return;
      const e = `custom_${crypto.getRandomValues(new Uint32Array(3)).join("")}`;
      (a.value.fields.push({
        id: e,
        type: s,
        scope: O.value,
        label: H[s],
        placeholder: "",
        required: !1,
        options: ["SELECT", "RADIO", "CHECKBOX"].includes(s) ? ["选项一", "选项二"] : [],
      }),
        (y.value = e),
        (p.value = "field"));
    }
    function M(s, e) {
      const l = a.value.fields.findIndex((K) => K.id === s),
        n = l + e;
      if (n < 0 || n >= a.value.fields.length) return;
      const [D] = a.value.fields.splice(l, 1);
      a.value.fields.splice(n, 0, D);
    }
    function re(s) {
      if (!c.value || !T.value) return;
      const e = a.value.fields.findIndex((n) => n.id === T.value),
        l = a.value.fields.findIndex((n) => n.id === s);
      (e >= 0 && l >= 0 && M(T.value, l - e), (T.value = ""));
    }
    function ve() {
      d.value &&
        !["enterpriseName", "name", "phone"].includes(d.value.id) &&
        ((a.value.fields = a.value.fields.filter((s) => s.id !== y.value)), (y.value = a.value.fields[0].id));
    }
    function pe(s) {
      d.value &&
        (d.value.options = s.target.value
          .split(
            `
`,
          )
          .map((e) => e.trim())
          .filter(Boolean));
    }
    async function be() {
      (await P()) && (await Z());
    }
    return (
      onMounted(Z),
      (s, e) => (
        openBlock(),
        createElementBlock("div", shared_he, [
          createElementVNode("header", shared_Ne, [
            createElementVNode("div", null, [
              createVNode(
                unref(RouterLink),
                { to: activityLocation(X, C, V) },
                { default: withCtx(() => [...(e[24] || (e[24] = [createTextVNode("← 返回活动", -1)]))]), _: 1 },
                8,
                ["to"],
              ),
              createElementVNode("h1", null, [
                e[25] || (e[25] = createTextVNode("报名页面设计 ", -1)),
                createElementVNode(
                  "span",
                  shared_Re,
                  toDisplayString(m.value?.publishedVersion ? `已发布 V${m.value.publishedVersion}` : "使用默认报名页"),
                  1,
                ),
              ]),
              createElementVNode("p", null, toDisplayString(B.value) + " · 企业填写一次资料，可统一添加多位参会人", 1),
            ]),
            createElementVNode("div", shared_Se, [
              unref(te)
                ? (openBlock(), createElementBlock("span", shared_Ue, "有未保存修改"))
                : createCommentVNode("", !0),
              createElementVNode(
                "button",
                { class: "secondary-action", disabled: g.value || E.value, onClick: be },
                "重新读取",
                8,
                shared_Te,
              ),
              c.value
                ? (openBlock(),
                  createElementBlock(
                    Fragment,
                    { key: 1 },
                    [
                      createElementVNode(
                        "button",
                        { class: "secondary-action", disabled: g.value || E.value, onClick: ne },
                        "保存为模板",
                        8,
                        shared_Ie,
                      ),
                      createElementVNode(
                        "button",
                        { class: "secondary-action", disabled: g.value || E.value, onClick: se },
                        "保存草稿",
                        8,
                        shared_De,
                      ),
                      createElementVNode(
                        "button",
                        { class: "primary-action", disabled: g.value || E.value, onClick: ie },
                        "保存并发布",
                        8,
                        shared_Be,
                      ),
                    ],
                    64,
                  ))
                : createCommentVNode("", !0),
            ]),
          ]),
          N.value
            ? (openBlock(), createElementBlock("p", shared_Ae, toDisplayString(N.value), 1))
            : createCommentVNode("", !0),
          _.value
            ? (openBlock(), createElementBlock("p", shared_Le, toDisplayString(_.value), 1))
            : createCommentVNode("", !0),
          E.value
            ? (openBlock(), createElementBlock("div", shared_Oe, "正在读取报名设计…"))
            : m.value
              ? (openBlock(),
                createElementBlock("div", shared_Pe, [
                  createElementVNode("aside", shared_Me, [
                    e[32] || (e[32] = createElementVNode("h2", null, "字段与模板", -1)),
                    createElementVNode("label", shared_Ke, [
                      e[27] || (e[27] = createTextVNode("复用模板", -1)),
                      withDirectives(
                        createElementVNode(
                          "select",
                          {
                            "onUpdate:modelValue": e[0] || (e[0] = (l) => (U.value = l)),
                            disabled: !c.value || g.value,
                            onChange: ue,
                          },
                          [
                            e[26] || (e[26] = createElementVNode("option", { value: "" }, "选择部门模板…", -1)),
                            (openBlock(!0),
                            createElementBlock(
                              Fragment,
                              null,
                              renderList(
                                S.value,
                                (l) => (
                                  openBlock(),
                                  createElementBlock(
                                    "option",
                                    { key: l.id, value: l.id },
                                    toDisplayString(l.name),
                                    9,
                                    shared_qe,
                                  )
                                ),
                              ),
                              128,
                            )),
                          ],
                          40,
                          shared_je,
                        ),
                        [[vModelSelect, U.value]],
                      ),
                    ]),
                    S.value.length
                      ? createCommentVNode("", !0)
                      : (openBlock(), createElementBlock("p", shared_Fe, "保存设计为模板后，可在其他活动直接复用。")),
                    createElementVNode(
                      "fieldset",
                      { disabled: !c.value || g.value },
                      [
                        e[30] || (e[30] = createElementVNode("legend", null, "添加字段", -1)),
                        createElementVNode("label", shared_He, [
                          e[29] || (e[29] = createTextVNode("资料归属", -1)),
                          withDirectives(
                            createElementVNode(
                              "select",
                              { "onUpdate:modelValue": e[1] || (e[1] = (l) => (O.value = l)) },
                              [
                                ...(e[28] ||
                                  (e[28] = [
                                    createElementVNode("option", { value: "ENTERPRISE" }, "企业资料（只填一次）", -1),
                                    createElementVNode("option", { value: "PERSON" }, "参会人资料（每人填写）", -1),
                                  ])),
                              ],
                              512,
                            ),
                            [[vModelSelect, O.value]],
                          ),
                        ]),
                        createElementVNode("div", shared_Xe, [
                          (openBlock(!0),
                          createElementBlock(
                            Fragment,
                            null,
                            renderList(
                              unref(H),
                              (l, n) => (
                                openBlock(),
                                createElementBlock(
                                  "button",
                                  {
                                    key: n,
                                    type: "button",
                                    disabled: a.value.fields.length >= 40,
                                    onClick: (D) => de(n),
                                  },
                                  "＋ " + toDisplayString(l),
                                  9,
                                  shared_Je,
                                )
                              ),
                            ),
                            128,
                          )),
                        ]),
                      ],
                      8,
                      shared_ze,
                    ),
                    createElementVNode("h3", null, [
                      e[31] || (e[31] = createTextVNode("字段顺序 ", -1)),
                      createElementVNode("small", null, toDisplayString(a.value.fields.length) + "/40", 1),
                    ]),
                    e[33] ||
                      (e[33] = createElementVNode(
                        "p",
                        { class: "editor-hint" },
                        "拖动调整，或用上下按钮。企业与参会人分别呈现。",
                        -1,
                      )),
                    createElementVNode("div", shared_Ze, [
                      (openBlock(!0),
                      createElementBlock(
                        Fragment,
                        null,
                        renderList(
                          a.value.fields,
                          (l) => (
                            openBlock(),
                            createElementBlock(
                              "div",
                              {
                                key: l.id,
                                draggable: c.value,
                                class: normalizeClass({ selected: y.value === l.id }),
                                onDragstart: (n) => (T.value = l.id),
                                onDragover: e[2] || (e[2] = withModifiers(() => {}, ["prevent"])),
                                onDrop: withModifiers((n) => re(l.id), ["prevent"]),
                              },
                              [
                                createElementVNode(
                                  "button",
                                  {
                                    class: "editor-field-name",
                                    onClick: (n) => {
                                      ((y.value = l.id), (p.value = "field"));
                                    },
                                  },
                                  [
                                    createElementVNode(
                                      "span",
                                      null,
                                      toDisplayString(l.scope === "ENTERPRISE" ? "企" : "人"),
                                      1,
                                    ),
                                    createTextVNode(
                                      toDisplayString(l.label) + toDisplayString(l.required ? " *" : ""),
                                      1,
                                    ),
                                  ],
                                  8,
                                  shared_Qe,
                                ),
                                createElementVNode(
                                  "button",
                                  {
                                    disabled: !c.value || a.value.fields[0]?.id === l.id,
                                    "aria-label": `上移${l.label}`,
                                    onClick: (n) => M(l.id, -1),
                                  },
                                  "↑",
                                  8,
                                  shared_We,
                                ),
                                createElementVNode(
                                  "button",
                                  {
                                    disabled: !c.value || a.value.fields.at(-1)?.id === l.id,
                                    "aria-label": `下移${l.label}`,
                                    onClick: (n) => M(l.id, 1),
                                  },
                                  "↓",
                                  8,
                                  shared_Ye,
                                ),
                              ],
                              42,
                              shared_Ge,
                            )
                          ),
                        ),
                        128,
                      )),
                    ]),
                  ]),
                  createElementVNode("section", shared_el, [
                    e[39] ||
                      (e[39] = createElementVNode(
                        "div",
                        { class: "editor-preview-title" },
                        [createTextVNode("手机预览 "), createElementVNode("small", null, "编辑草稿 · 不提交报名")],
                        -1,
                      )),
                    createElementVNode(
                      "div",
                      { class: "registration-phone", style: normalizeStyle(unref(xe)(a.value)) },
                      [
                        a.value.showLogo
                          ? (openBlock(),
                            createElementBlock("header", shared_ll, [
                              createElementVNode("img", { src: unref($e), alt: "润商网络" }, null, 8, shared_tl),
                            ]))
                          : createCommentVNode("", !0),
                        createElementVNode("div", shared_al, [
                          createElementVNode("h2", null, toDisplayString(a.value.title || B.value), 1),
                          a.value.intro
                            ? (openBlock(), createElementBlock("p", shared_sl, toDisplayString(a.value.intro), 1))
                            : createCommentVNode("", !0),
                          a.value.showEventInfo
                            ? (openBlock(), createElementBlock("p", shared_il, "活动时间、地点和截止时间将自动显示"))
                            : createCommentVNode("", !0),
                        ]),
                        createElementVNode(
                          "div",
                          { class: normalizeClass(["preview-form", a.value.layout]) },
                          [
                            createElementVNode("p", shared_ol, toDisplayString(a.value.notice), 1),
                            e[34] || (e[34] = createElementVNode("h3", null, "企业资料", -1)),
                            (openBlock(!0),
                            createElementBlock(
                              Fragment,
                              null,
                              renderList(
                                ee.value,
                                (l) => (
                                  openBlock(),
                                  createElementBlock(
                                    "div",
                                    {
                                      key: l.id,
                                      class: normalizeClass([
                                        "preview-field",
                                        { selected: y.value === l.id && p.value === "field" },
                                      ]),
                                      role: "button",
                                      tabindex: "0",
                                      "aria-label": `编辑${l.label}`,
                                      onClick: (n) => {
                                        ((y.value = l.id), (p.value = "field"));
                                      },
                                      onKeydown: withKeys(
                                        (n) => {
                                          ((y.value = l.id), (p.value = "field"));
                                        },
                                        ["enter"],
                                      ),
                                    },
                                    [createVNode(Y, { field: l, disabled: "" }, null, 8, ["field"])],
                                    42,
                                    shared_nl,
                                  )
                                ),
                              ),
                              128,
                            )),
                            e[35] || (e[35] = createElementVNode("h3", null, "参会人 1", -1)),
                            (openBlock(!0),
                            createElementBlock(
                              Fragment,
                              null,
                              renderList(
                                le.value,
                                (l) => (
                                  openBlock(),
                                  createElementBlock(
                                    "div",
                                    {
                                      key: l.id,
                                      class: normalizeClass([
                                        "preview-field",
                                        { selected: y.value === l.id && p.value === "field" },
                                      ]),
                                      role: "button",
                                      tabindex: "0",
                                      "aria-label": `编辑${l.label}`,
                                      onClick: (n) => {
                                        ((y.value = l.id), (p.value = "field"));
                                      },
                                      onKeydown: withKeys(
                                        (n) => {
                                          ((y.value = l.id), (p.value = "field"));
                                        },
                                        ["enter"],
                                      ),
                                    },
                                    [createVNode(Y, { field: l, disabled: "" }, null, 8, ["field"])],
                                    42,
                                    shared_ul,
                                  )
                                ),
                              ),
                              128,
                            )),
                            e[36] || (e[36] = createElementVNode("p", { class: "preview-add" }, "＋ 添加参会人", -1)),
                            e[37] || (e[37] = createElementVNode("small", null, "□ 同意将报名资料用于本次活动", -1)),
                            e[38] ||
                              (e[38] = createElementVNode(
                                "button",
                                { type: "button", class: "preview-submit", disabled: "" },
                                "提交报名",
                                -1,
                              )),
                          ],
                          2,
                        ),
                      ],
                      4,
                    ),
                  ]),
                  createElementVNode("aside", shared_dl, [
                    createElementVNode("nav", shared_rl, [
                      createElementVNode(
                        "button",
                        { "aria-pressed": p.value === "field", onClick: e[3] || (e[3] = (l) => (p.value = "field")) },
                        "字段",
                        8,
                        shared_vl,
                      ),
                      createElementVNode(
                        "button",
                        { "aria-pressed": p.value === "page", onClick: e[4] || (e[4] = (l) => (p.value = "page")) },
                        "页面",
                        8,
                        shared_pl,
                      ),
                      createElementVNode(
                        "button",
                        {
                          "aria-pressed": p.value === "versions",
                          onClick: e[5] || (e[5] = (l) => (p.value = "versions")),
                        },
                        "发布记录",
                        8,
                        shared_bl,
                      ),
                    ]),
                    p.value === "field" && d.value
                      ? (openBlock(),
                        createElementBlock(
                          "fieldset",
                          { key: 0, disabled: !c.value || g.value },
                          [
                            e[47] || (e[47] = createElementVNode("legend", null, "字段属性", -1)),
                            createElementVNode("label", shared_fl, [
                              e[40] || (e[40] = createTextVNode("标题", -1)),
                              withDirectives(
                                createElementVNode(
                                  "input",
                                  {
                                    "onUpdate:modelValue": e[6] || (e[6] = (l) => (d.value.label = l)),
                                    maxlength: "80",
                                    required: "",
                                  },
                                  null,
                                  512,
                                ),
                                [[vModelText, d.value.label]],
                              ),
                            ]),
                            createElementVNode("label", shared_yl, [
                              e[41] || (e[41] = createTextVNode("提示文字", -1)),
                              withDirectives(
                                createElementVNode(
                                  "input",
                                  {
                                    "onUpdate:modelValue": e[7] || (e[7] = (l) => (d.value.placeholder = l)),
                                    maxlength: "160",
                                  },
                                  null,
                                  512,
                                ),
                                [[vModelText, d.value.placeholder]],
                              ),
                            ]),
                            createElementVNode("label", shared_cl, [
                              withDirectives(
                                createElementVNode(
                                  "input",
                                  {
                                    "onUpdate:modelValue": e[8] || (e[8] = (l) => (d.value.required = l)),
                                    type: "checkbox",
                                    disabled: ["enterpriseName", "name", "phone"].includes(d.value.id),
                                  },
                                  null,
                                  8,
                                  shared_gl,
                                ),
                                [[vModelCheckbox, d.value.required]],
                              ),
                              e[42] || (e[42] = createTextVNode("必填", -1)),
                            ]),
                            unref(Ve).has(d.value.id)
                              ? (openBlock(),
                                createElementBlock("p", shared_kl, "基础字段关联名单核验，保留类型及资料归属。"))
                              : (openBlock(),
                                createElementBlock(
                                  Fragment,
                                  { key: 1 },
                                  [
                                    createElementVNode("label", shared_wl, [
                                      e[44] || (e[44] = createTextVNode("资料归属", -1)),
                                      withDirectives(
                                        createElementVNode(
                                          "select",
                                          { "onUpdate:modelValue": e[9] || (e[9] = (l) => (d.value.scope = l)) },
                                          [
                                            ...(e[43] ||
                                              (e[43] = [
                                                createElementVNode("option", { value: "ENTERPRISE" }, "企业资料", -1),
                                                createElementVNode("option", { value: "PERSON" }, "参会人资料", -1),
                                              ])),
                                          ],
                                          512,
                                        ),
                                        [[vModelSelect, d.value.scope]],
                                      ),
                                    ]),
                                    createElementVNode("label", shared_Cl, [
                                      e[45] || (e[45] = createTextVNode("输入类型", -1)),
                                      withDirectives(
                                        createElementVNode(
                                          "select",
                                          {
                                            "onUpdate:modelValue": e[10] || (e[10] = (l) => (d.value.type = l)),
                                            onChange:
                                              e[11] ||
                                              (e[11] = (l) =>
                                                ["SELECT", "RADIO", "CHECKBOX"].includes(d.value.type) &&
                                                !d.value.options.length &&
                                                (d.value.options = ["选项一", "选项二"])),
                                          },
                                          [
                                            (openBlock(!0),
                                            createElementBlock(
                                              Fragment,
                                              null,
                                              renderList(
                                                unref(H),
                                                (l, n) => (
                                                  openBlock(),
                                                  createElementBlock(
                                                    "option",
                                                    { value: n, key: n },
                                                    toDisplayString(l),
                                                    9,
                                                    shared_xl,
                                                  )
                                                ),
                                              ),
                                              128,
                                            )),
                                          ],
                                          544,
                                        ),
                                        [[vModelSelect, d.value.type]],
                                      ),
                                    ]),
                                  ],
                                  64,
                                )),
                            ["SELECT", "RADIO", "CHECKBOX"].includes(d.value.type)
                              ? (openBlock(),
                                createElementBlock("label", shared_Vl, [
                                  e[46] || (e[46] = createTextVNode("选项（每行一项，最多30项）", -1)),
                                  createElementVNode(
                                    "textarea",
                                    {
                                      value: d.value.options.join(`
`),
                                      rows: "7",
                                      onChange: pe,
                                    },
                                    null,
                                    40,
                                    shared_El,
                                  ),
                                ]))
                              : createCommentVNode("", !0),
                            ["enterpriseName", "name", "phone"].includes(d.value.id)
                              ? createCommentVNode("", !0)
                              : (openBlock(),
                                createElementBlock(
                                  "button",
                                  { key: 3, class: "secondary-action danger-text", onClick: ve },
                                  "移除字段",
                                )),
                          ],
                          8,
                          shared_ml,
                        ))
                      : p.value === "page"
                        ? (openBlock(),
                          createElementBlock(
                            "fieldset",
                            { key: 1, disabled: !c.value || g.value },
                            [
                              e[60] || (e[60] = createElementVNode("legend", null, "页面内容与样式", -1)),
                              createElementVNode("label", shared_$l, [
                                e[48] || (e[48] = createTextVNode("页面标题", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      "onUpdate:modelValue": e[12] || (e[12] = (l) => (a.value.title = l)),
                                      placeholder: B.value,
                                      maxlength: "160",
                                    },
                                    null,
                                    8,
                                    shared_hl,
                                  ),
                                  [[vModelText, a.value.title]],
                                ),
                              ]),
                              createElementVNode("label", shared_Nl, [
                                e[49] || (e[49] = createTextVNode("活动介绍", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "textarea",
                                    {
                                      "onUpdate:modelValue": e[13] || (e[13] = (l) => (a.value.intro = l)),
                                      rows: "4",
                                      maxlength: "2000",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelText, a.value.intro]],
                                ),
                              ]),
                              createElementVNode("label", shared_Rl, [
                                e[50] || (e[50] = createTextVNode("报名说明", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "textarea",
                                    {
                                      "onUpdate:modelValue": e[14] || (e[14] = (l) => (a.value.notice = l)),
                                      rows: "3",
                                      maxlength: "2000",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelText, a.value.notice]],
                                ),
                              ]),
                              createElementVNode("label", shared_Sl, [
                                e[51] || (e[51] = createTextVNode("成功提示", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "textarea",
                                    {
                                      "onUpdate:modelValue": e[15] || (e[15] = (l) => (a.value.successMessage = l)),
                                      rows: "2",
                                      maxlength: "2000",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelText, a.value.successMessage]],
                                ),
                              ]),
                              createElementVNode("label", shared_Ul, [
                                e[52] || (e[52] = createTextVNode("主题色", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      "onUpdate:modelValue": e[16] || (e[16] = (l) => (a.value.primaryColor = l)),
                                      type: "color",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelText, a.value.primaryColor]],
                                ),
                              ]),
                              createElementVNode("label", shared_Tl, [
                                e[53] || (e[53] = createTextVNode("页面背景", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      "onUpdate:modelValue": e[17] || (e[17] = (l) => (a.value.backgroundColor = l)),
                                      type: "color",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelText, a.value.backgroundColor]],
                                ),
                              ]),
                              createElementVNode("label", shared_Il, [
                                e[54] || (e[54] = createTextVNode("标题区背景", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      "onUpdate:modelValue": e[18] || (e[18] = (l) => (a.value.coverColor = l)),
                                      type: "color",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelText, a.value.coverColor]],
                                ),
                              ]),
                              createElementVNode("label", shared_Dl, [
                                createTextVNode("圆角 " + toDisplayString(a.value.radius) + "px", 1),
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      "onUpdate:modelValue": e[19] || (e[19] = (l) => (a.value.radius = l)),
                                      type: "range",
                                      min: "0",
                                      max: "24",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelText, a.value.radius, void 0, { number: !0 }]],
                                ),
                              ]),
                              createElementVNode("label", shared_Bl, [
                                e[55] || (e[55] = createTextVNode("字号", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "select",
                                    { "onUpdate:modelValue": e[20] || (e[20] = (l) => (a.value.fontSize = l)) },
                                    [
                                      (openBlock(),
                                      createElementBlock(
                                        Fragment,
                                        null,
                                        renderList([14, 15, 16, 17, 18, 19, 20], (l) =>
                                          createElementVNode(
                                            "option",
                                            { key: l, value: l },
                                            toDisplayString(l) + "px",
                                            9,
                                            shared_Al,
                                          ),
                                        ),
                                        64,
                                      )),
                                    ],
                                    512,
                                  ),
                                  [[vModelSelect, a.value.fontSize, void 0, { number: !0 }]],
                                ),
                              ]),
                              createElementVNode("label", shared_Ll, [
                                e[57] || (e[57] = createTextVNode("表单容器", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "select",
                                    { "onUpdate:modelValue": e[21] || (e[21] = (l) => (a.value.layout = l)) },
                                    [
                                      ...(e[56] ||
                                        (e[56] = [
                                          createElementVNode("option", { value: "card" }, "卡片", -1),
                                          createElementVNode("option", { value: "plain" }, "平铺", -1),
                                        ])),
                                    ],
                                    512,
                                  ),
                                  [[vModelSelect, a.value.layout]],
                                ),
                              ]),
                              createElementVNode("label", shared_Ol, [
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      "onUpdate:modelValue": e[22] || (e[22] = (l) => (a.value.showLogo = l)),
                                      type: "checkbox",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelCheckbox, a.value.showLogo]],
                                ),
                                e[58] || (e[58] = createTextVNode("显示品牌图标", -1)),
                              ]),
                              createElementVNode("label", shared_Pl, [
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      "onUpdate:modelValue": e[23] || (e[23] = (l) => (a.value.showEventInfo = l)),
                                      type: "checkbox",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelCheckbox, a.value.showEventInfo]],
                                ),
                                e[59] || (e[59] = createTextVNode("显示活动时间和地点", -1)),
                              ]),
                            ],
                            8,
                            shared__l,
                          ))
                        : p.value === "versions"
                          ? (openBlock(),
                            createElementBlock("section", shared_Ml, [
                              e[61] || (e[61] = createElementVNode("h2", null, "发布记录", -1)),
                              e[62] ||
                                (e[62] = createElementVNode(
                                  "p",
                                  { class: "editor-hint" },
                                  "保存草稿不会改变公开页面。恢复旧版会生成一次新发布，历史资料保持不变。",
                                  -1,
                                )),
                              m.value.history.length
                                ? createCommentVNode("", !0)
                                : (openBlock(),
                                  createElementBlock("p", shared_Kl, "尚未发布自定义设计，当前使用默认报名表。")),
                              (openBlock(!0),
                              createElementBlock(
                                Fragment,
                                null,
                                renderList(
                                  m.value.history,
                                  (l) => (
                                    openBlock(),
                                    createElementBlock("div", { key: l.version, class: "editor-version" }, [
                                      createElementVNode("div", null, [
                                        createElementVNode(
                                          "strong",
                                          null,
                                          "V" +
                                            toDisplayString(l.version) +
                                            " " +
                                            toDisplayString(l.version === m.value.publishedVersion ? "· 使用中" : ""),
                                          1,
                                        ),
                                        createElementVNode(
                                          "small",
                                          null,
                                          toDisplayString(new Date(l.publishedAt).toLocaleString("zh-CN")),
                                          1,
                                        ),
                                      ]),
                                      c.value && l.version !== m.value.publishedVersion
                                        ? (openBlock(),
                                          createElementBlock(
                                            "button",
                                            {
                                              key: 0,
                                              class: "secondary-action",
                                              disabled: g.value,
                                              onClick: (n) => oe(l.version),
                                            },
                                            "恢复发布",
                                            8,
                                            shared_jl,
                                          ))
                                        : createCommentVNode("", !0),
                                    ])
                                  ),
                                ),
                                128,
                              )),
                            ]))
                          : createCommentVNode("", !0),
                    c.value
                      ? createCommentVNode("", !0)
                      : (openBlock(),
                        createElementBlock("p", shared_ql, "当前为只读预览。仅计划中活动的项目管理人员可以修改。")),
                  ]),
                ]))
              : createCommentVNode("", !0),
        ])
      )
    );
  },
});

export default RegistrationDesignerView;
</script>
