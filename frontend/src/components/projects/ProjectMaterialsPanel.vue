<script>
/** ProjectMaterialsPanel 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/ProjectDetailView.css";
import {
  inject,
  ref,
  defineComponent,
  openBlock,
  createElementBlock,
  Fragment,
  renderList,
  createElementVNode,
  toDisplayString,
  createCommentVNode,
  computed,
  onMounted,
  createBlock,
  withCtx,
  withDirectives,
  unref,
  withModifiers,
  createTextVNode,
  vModelSelect,
  vModelText,
  vModelCheckbox,
  useFormFeedback,
  resolveComponent,
  resolveDirective,
  normalizeClass,
  createVNode,
  usePreferredPageSize,
  downloadArchive,
  apiRequest,
  useAuthStore,
  useRoute,
} from "../../modules/runtime.js";
import { u as Te } from "../../modules/operation-message.js";
import { _ as ce } from "../../modules/page-state.js";
import { _ as be } from "../../modules/app-icon.js";
import { A as Ge } from "../../modules/action-menu.js";
import { O as ot } from "../../modules/owner-badge.js";
import { P as Ve } from "../../modules/pagination-control.js";
import { e as he } from "../../modules/execution-api.js";
import { u as Be } from "../../modules/form-exit.js";
import { O as Je } from "../../modules/resource-files-dialog.js";
import MaterialCategoriesDialog from "./MaterialCategoriesDialog.vue";
import MaterialFilesDialog from "./MaterialFilesDialog.vue";
import SupplementMaterialDialog from "./SupplementMaterialDialog.vue";
import {
  shared_kt,
  shared_yt,
  shared_rt,
  shared_Mt,
  shared_Le,
  shared_di,
  shared_vi,
  shared_ci,
  shared_pi,
  shared_mi,
  shared_yi,
  shared_fi,
  shared_ki,
  shared_bi,
  shared_gi,
  shared_$i,
  shared_ji,
  shared_Ci,
  shared_Ii,
  shared_Ei,
  shared_wi,
  shared_xi,
  shared_Si,
  shared_Ti,
  shared_Ai,
  shared_hi,
  shared_Ni,
  shared__i,
  shared_Di,
  shared_Vi,
  shared_Ui,
  shared_Oi,
  shared_Pi,
  shared_Ri,
  shared_Mi,
  shared_Li,
  shared_qi,
  shared_zi,
} from "../../modules/project-detail-view.js";
const ProjectMaterialsPanel = defineComponent({
  __name: "ProjectMaterialsPanel",
  props: { project: {}, recordId: String, activityId: String },
  emits: ["context"],
  setup(i, { emit }) {
    const route = useRoute();
    let createPending = route?.query.create === "1";
    const h = useFormFeedback(),
      g = i,
      f = useAuthStore(),
      p = inject(shared_kt, ref("")),
      a = ref(!1),
      n = ref([]),
      v = ref([]),
      y = ref([]),
      I = ref(0),
      E = usePreferredPageSize(),
      j = ref(0),
      d = ref(!1),
      $ = ref(""),
      x = Te(),
      m = ref(!1),
      k = ref(),
      c = ref(),
      w = ref(""),
      C = ref(!1),
      S = ref([]),
      R = ref([]),
      r = ref(),
      z = ref(!1),
      V = ref(oe()),
      O = shared_rt(d);
    let A = !0;
    const _ = computed(() => g.project.canManage && ["DRAFT", "ACTIVE"].includes(g.project.status)),
      K = computed({
        get: () =>
          V.value.workId
            ? `work:${V.value.workId}`
            : V.value.activityId
              ? `activity:${V.value.activityId}`
              : V.value.serviceId
                ? `service:${V.value.serviceId}`
                : "",
        set: (U) => {
          const [J, Ce] = U.split(":");
          ((V.value.workId = J === "work" ? Ce : null),
            (V.value.activityId = J === "activity" ? Ce : null),
            (V.value.serviceId = J === "service" ? Ce : null));
        },
      }),
      Z = computed(
        () =>
          !!K.value &&
          ![
            ...y.value.map((U) => `work:${U.id}`),
            ...S.value.map((U) => `activity:${U.id}`),
            ...R.value.map((U) => `service:${U.id}`),
          ].includes(K.value),
      ),
      { requestClose: ie, reset: M } = Be(
        () => V.value,
        () => {
          m.value = !1;
        },
      );
    function oe() {
      return {
        name: "",
        description: "",
        required: !1,
        categoryId: null,
        workId: null,
        activityId: S.value.some((U) => U.id === p.value) ? p.value : null,
        serviceId: null,
        ownerId: null,
        dueDate: null,
        directoryName: "项目材料",
        revision: 0,
        reason: "",
      };
    }
    async function Q() {
      ((d.value = !0), ($.value = ""));
      try {
        const [U, J, Ce] = await Promise.all([
          shared_yt((Ae) => shared_Le.list(g.project.id, Ae, E.value), g.activityId ? 0 : I.value, E.value, g.recordId || (A ? O() : void 0)),
          shared_Le.categories(),
          he.options(g.project.id),
        ]);
        // 独立材料详情只展示目标项，活动材料从完整分页中过滤，不能只筛当前页。
        let items = U.data.items;
        if (g.activityId) {
          for (let page = 0; page < Math.ceil(U.data.total / E.value); page++) {
            if (page !== U.page) items.push(...(await shared_Le.list(g.project.id, page, E.value)).items);
          }
          items = items.filter(item => item.activityId === g.activityId);
        }
        if (g.recordId) items = items.filter(item => item.id === g.recordId);
        const filteredTotal = items.length;
        const currentPage = g.activityId ? Math.min(I.value, Math.max(0, Math.ceil(filteredTotal / E.value) - 1)) : U.page;
        if (g.activityId) items = items.slice(currentPage * E.value, (currentPage + 1) * E.value);
        ((n.value = items),
          (j.value = g.recordId || g.activityId ? filteredTotal : U.data.total),
          (I.value = g.recordId ? 0 : currentPage),
          (A = !1),
          (v.value = J),
          (y.value = [...Ce.stages, ...Ce.executions]),
          g.project.enabledModules.includes("activities") &&
            (S.value = await apiRequest(`/projects/${g.project.id}/activities`)),
          g.project.enabledModules.includes("enterpriseService") &&
            (R.value = await apiRequest(`/projects/${g.project.id}/enterprise-services`)));
        emit("context", g.recordId ? n.value[0] : undefined);
        if (createPending && !g.recordId && _.value) { createPending = false; B(); }
      } catch (U) {
        $.value = h.message(U, "材料清单读取失败，请重试。");
      } finally {
        d.value = !1;
      }
    }
    function B(U) {
      ((k.value = U?.id),
        (V.value = U
          ? {
              name: U.name,
              description: U.description,
              required: U.required,
              categoryId: U.categoryId,
              workId: U.workId,
              activityId: U.activityId,
              serviceId: U.serviceId,
              ownerId: U.ownerId,
              dueDate: U.dueDate,
              directoryName: U.directoryName,
              revision: U.revision,
              reason: "",
            }
          : {
              ...oe(),
              categoryId:
                v.value.find((J) => J.status === "ACTIVE" && J.name === "过程记录")?.id ||
                v.value.find((J) => J.status === "ACTIVE")?.id ||
                null,
            }),
        (a.value = !1),
        M(),
        (m.value = !0),
        ($.value = ""));
    }
    async function ae() {
      if (!d.value) {
        ((d.value = !0), ($.value = ""));
        try {
          const U = await shared_Le.save(g.project.id, k.value, { ...V.value, dueDate: V.value.dueDate || null });
          if (((m.value = !1), (x.value = "材料清单已保存。"), a.value)) {
            const J = await shared_yt((Ce) => shared_Le.list(g.project.id, Ce, E.value), 0, E.value, U);
            r.value = J.data.items.find((Ce) => Ce.id === U);
          }
          await Q();
        } catch (U) {
          $.value = h.message(U, "材料保存失败。");
        } finally {
          d.value = !1;
        }
      }
    }
    async function le() {
      if (!(!c.value || d.value)) {
        ((d.value = !0), ($.value = ""));
        try {
          (await shared_Le.exemption(g.project.id, c.value, c.value.status !== "EXEMPT", w.value),
            (c.value = void 0),
            (x.value = "豁免状态已保存。"),
            await Q());
        } catch (U) {
          $.value = h.message(U, "豁免操作失败。");
        } finally {
          d.value = !1;
        }
      }
    }
    async function ee() {
      if (!d.value) {
        ((d.value = !0), ($.value = ""));
        try {
          await downloadArchive(`/projects/${g.project.id}/material-archive`, `材料包-${g.project.code}.zip`);
        } catch (U) {
          $.value = h.message(U, "材料包导出失败。");
        } finally {
          d.value = !1;
        }
      }
    }
    onMounted(Q);
    function ue(U, J) {
      ((I.value = U), (E.value = J), Q());
    }
    return (U, J) => {
      const Ce = resolveComponent("el-dialog"),
        Ae = resolveDirective("field-errors");
      return (
        openBlock(),
        createElementBlock(
          "section",
          { class: "project-module", "aria-busy": d.value },
          [
            createElementVNode("header", shared_vi, [
              createElementVNode("h2", shared_ci, [
                createVNode(be, { name: "file", size: 20 }),
                J[21] || (J[21] = createTextVNode("材料清单", -1)),
              ]),
              createVNode(
                Ge,
                { label: "材料清单更多操作" },
                {
                  primary: withCtx(() => [
                    i.project.canManage && i.project.status === "CLOSED"
                      ? (openBlock(),
                        createElementBlock(
                          "button",
                          { key: 0, class: "primary-action", onClick: J[0] || (J[0] = (W) => (z.value = !0)) },
                          "补充归档",
                        ))
                      : createCommentVNode("", !0),
                    _.value && !g.recordId
                      ? (openBlock(),
                        createElementBlock(
                          "button",
                          { key: 1, class: "primary-action", onClick: J[1] || (J[1] = (W) => B()) },
                          "新增材料项",
                        ))
                      : createCommentVNode("", !0),
                  ]),
                  default: withCtx(() => [
                    createElementVNode(
                      "button",
                      { class: "identity-link", disabled: d.value, onClick: ee },
                      "导出材料包",
                      8,
                      shared_pi,
                    ),
                    unref(f).user?.roles.includes("SYSTEM_ADMIN")
                      ? (openBlock(),
                        createElementBlock(
                          "button",
                          { key: 0, class: "identity-link", onClick: J[2] || (J[2] = (W) => (C.value = !0)) },
                          "管理类别",
                        ))
                      : createCommentVNode("", !0),
                    createElementVNode(
                      "button",
                      { disabled: d.value, class: "identity-link", onClick: Q },
                      "刷新",
                      8,
                      shared_mi,
                    ),
                  ]),
                  _: 1,
                },
              ),
            ]),
            $.value
              ? (openBlock(), createElementBlock("p", shared_yi, toDisplayString($.value), 1))
              : createCommentVNode("", !0),
            d.value
              ? (openBlock(), createBlock(ce, { key: 1, kind: "loading", title: "正在读取材料清单" }))
              : !n.value.length && !$.value
                ? (openBlock(), createBlock(ce, { key: 2, kind: "empty", title: "暂无材料项" }))
                : (openBlock(),
                  createElementBlock("div", shared_fi, [
                    createElementVNode("table", shared_ki, [
                      J[22] ||
                        (J[22] = createElementVNode(
                          "thead",
                          null,
                          [
                            createElementVNode("tr", null, [
                              createElementVNode("th", null, "材料 / 归属"),
                              createElementVNode("th", null, "类别"),
                              createElementVNode("th", null, "负责人 / 期限"),
                              createElementVNode("th", null, "状态"),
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
                            n.value,
                            (W) => (
                              openBlock(),
                              createElementBlock(
                                "tr",
                                {
                                  key: W.id,
                                  id: "record-" + W.id,
                                  class: normalizeClass({ "focused-record": unref(O)() === W.id }),
                                },
                                [
                                  createElementVNode("td", null, [
                                    createElementVNode("strong", null, toDisplayString(W.name), 1),
                                    createElementVNode(
                                      "p",
                                      null,
                                      toDisplayString(
                                        W.workName ||
                                          S.value.find((ne) => ne.id === W.activityId)?.name ||
                                          R.value.find((ne) => ne.id === W.serviceId)?.name ||
                                          "项目级",
                                      ) +
                                        " · " +
                                        toDisplayString(W.required ? "必交" : "选交"),
                                      1,
                                    ),
                                    createElementVNode("p", null, toDisplayString(W.description), 1),
                                  ]),
                                  createElementVNode("td", null, [
                                    createTextVNode(toDisplayString(W.categoryName || "待分类"), 1),
                                    createElementVNode("p", null, toDisplayString(W.directoryName), 1),
                                  ]),
                                  createElementVNode("td", null, [
                                    createVNode(ot, { name: W.ownerName }, null, 8, ["name"]),
                                    createElementVNode("p", null, toDisplayString(W.dueDate || "未设期限"), 1),
                                  ]),
                                  createElementVNode("td", null, [
                                    createElementVNode(
                                      "span",
                                      { class: "module-status", "data-state": W.status },
                                      toDisplayString(unref(shared_Mt)[W.status] || W.status),
                                      9,
                                      shared_gi,
                                    ),
                                    W.status === "EXEMPT"
                                      ? (openBlock(),
                                        createElementBlock(
                                          "p",
                                          shared_$i,
                                          toDisplayString(W.exemptionReason) +
                                            " · " +
                                            toDisplayString(W.exemptedByName),
                                          1,
                                        ))
                                      : createCommentVNode("", !0),
                                  ]),
                                  createElementVNode("td", null, [
                                    createVNode(
                                      Ge,
                                      {
                                        label: W.name + "的材料操作",
                                        "has-more":
                                          _.value &&
                                          ((!W.supplementary && !["EXEMPT", "COMPLETED"].includes(W.status)) ||
                                            ["MISSING", "EXEMPT"].includes(W.status)),
                                      },
                                      {
                                        primary: withCtx(() => [
                                          createElementVNode(
                                            "button",
                                            { class: "identity-link", onClick: (ne) => (r.value = W) },
                                            toDisplayString(W.canUpload ? "上传与文件" : "查看文件"),
                                            9,
                                            shared_ji,
                                          ),
                                          !_.value && !W.canUpload
                                            ? (openBlock(), createElementBlock("span", shared_Ci, "只读"))
                                            : createCommentVNode("", !0),
                                        ]),
                                        default: withCtx(() => [
                                          _.value
                                            ? (openBlock(),
                                              createElementBlock(
                                                Fragment,
                                                { key: 0 },
                                                [
                                                  !W.supplementary && !["EXEMPT", "COMPLETED"].includes(W.status)
                                                    ? (openBlock(),
                                                      createElementBlock(
                                                        "button",
                                                        { key: 0, class: "identity-link", onClick: (ne) => B(W) },
                                                        "编辑",
                                                        8,
                                                        shared_Ii,
                                                      ))
                                                    : createCommentVNode("", !0),
                                                  ["MISSING", "EXEMPT"].includes(W.status)
                                                    ? (openBlock(),
                                                      createElementBlock(
                                                        "button",
                                                        {
                                                          key: 1,
                                                          class: "identity-link",
                                                          onClick: (ne) => {
                                                            ((c.value = W), (w.value = ""), ($.value = ""));
                                                          },
                                                        },
                                                        toDisplayString(W.status === "EXEMPT" ? "撤销豁免" : "豁免"),
                                                        9,
                                                        shared_Ei,
                                                      ))
                                                    : createCommentVNode("", !0),
                                                ],
                                                64,
                                              ))
                                            : createCommentVNode("", !0),
                                        ]),
                                        _: 2,
                                      },
                                      1032,
                                      ["label", "has-more"],
                                    ),
                                  ]),
                                ],
                                10,
                                shared_bi,
                              )
                            ),
                          ),
                          128,
                        )),
                      ]),
                    ]),
                  ])),
            createVNode(
              Ve,
              { style: g.recordId ? { display: "none" } : undefined, page: I.value, "page-size": unref(E), total: j.value, busy: d.value, onChange: ue },
              null,
              8,
              ["style", "page", "page-size", "total", "busy"],
            ),
            m.value
              ? (openBlock(),
                createBlock(
                  Ce,
                  {
                    key: 4,
                    "before-close": unref(ie),
                    "model-value": !0,
                    title: "维护材料清单",
                    width: "min(680px, calc(100vw - 32px))",
                    "close-on-click-modal": !1,
                    "close-on-press-escape": !d.value,
                    "show-close": !d.value,
                    onClose: J[14] || (J[14] = (W) => (m.value = !1)),
                  },
                  {
                    default: withCtx(() => [
                      withDirectives(
                        (openBlock(),
                        createElementBlock(
                          "form",
                          { class: "identity-form", onSubmit: withModifiers(ae, ["prevent"]) },
                          [
                            $.value
                              ? (openBlock(), createElementBlock("p", shared_wi, toDisplayString($.value), 1))
                              : createCommentVNode("", !0),
                            createElementVNode("label", null, [
                              J[23] || (J[23] = createTextVNode("材料名称", -1)),
                              withDirectives(
                                createElementVNode(
                                  "input",
                                  {
                                    name: "name",
                                    "onUpdate:modelValue": J[3] || (J[3] = (W) => (V.value.name = W)),
                                    required: "",
                                    maxlength: "160",
                                  },
                                  null,
                                  512,
                                ),
                                [[vModelText, V.value.name]],
                              ),
                            ]),
                            createElementVNode("label", null, [
                              J[24] || (J[24] = createTextVNode("材料要求", -1)),
                              withDirectives(
                                createElementVNode(
                                  "textarea",
                                  {
                                    name: "description",
                                    "onUpdate:modelValue": J[4] || (J[4] = (W) => (V.value.description = W)),
                                    maxlength: "1000",
                                  },
                                  null,
                                  512,
                                ),
                                [[vModelText, V.value.description]],
                              ),
                            ]),
                            createElementVNode("div", shared_xi, [
                              createElementVNode("label", null, [
                                J[26] || (J[26] = createTextVNode("类别", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "select",
                                    {
                                      name: "categoryId",
                                      "onUpdate:modelValue": J[5] || (J[5] = (W) => (V.value.categoryId = W)),
                                    },
                                    [
                                      J[25] || (J[25] = createElementVNode("option", { value: null }, "待分类", -1)),
                                      (openBlock(!0),
                                      createElementBlock(
                                        Fragment,
                                        null,
                                        renderList(
                                          v.value.filter((W) => W.status === "ACTIVE" || W.id === V.value.categoryId),
                                          (W) => (
                                            openBlock(),
                                            createElementBlock(
                                              "option",
                                              { key: W.id, value: W.id },
                                              toDisplayString(W.name) +
                                                toDisplayString(W.status === "DISABLED" ? "（已停用）" : ""),
                                              9,
                                              shared_Si,
                                            )
                                          ),
                                        ),
                                        128,
                                      )),
                                    ],
                                    512,
                                  ),
                                  [[vModelSelect, V.value.categoryId]],
                                ),
                              ]),
                              createElementVNode("label", null, [
                                J[28] || (J[28] = createTextVNode("材料归属", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "select",
                                    {
                                      name: "affiliation",
                                      "onUpdate:modelValue": J[6] || (J[6] = (W) => (K.value = W)),
                                    },
                                    [
                                      J[27] || (J[27] = createElementVNode("option", { value: "" }, "项目整体", -1)),
                                      Z.value
                                        ? (openBlock(),
                                          createElementBlock(
                                            "option",
                                            { key: 0, value: K.value },
                                            "原关联记录（当前不可选）",
                                            8,
                                            shared_Ti,
                                          ))
                                        : createCommentVNode("", !0),
                                      S.value.length
                                        ? (openBlock(),
                                          createElementBlock("optgroup", shared_Ai, [
                                            (openBlock(!0),
                                            createElementBlock(
                                              Fragment,
                                              null,
                                              renderList(
                                                S.value,
                                                (W) => (
                                                  openBlock(),
                                                  createElementBlock(
                                                    "option",
                                                    { key: W.id, value: "activity:" + W.id },
                                                    toDisplayString(W.name),
                                                    9,
                                                    shared_hi,
                                                  )
                                                ),
                                              ),
                                              128,
                                            )),
                                          ]))
                                        : createCommentVNode("", !0),
                                      y.value.length
                                        ? (openBlock(),
                                          createElementBlock("optgroup", shared_Ni, [
                                            (openBlock(!0),
                                            createElementBlock(
                                              Fragment,
                                              null,
                                              renderList(
                                                y.value,
                                                (W) => (
                                                  openBlock(),
                                                  createElementBlock(
                                                    "option",
                                                    { key: W.id, value: "work:" + W.id },
                                                    toDisplayString(W.name),
                                                    9,
                                                    shared__i,
                                                  )
                                                ),
                                              ),
                                              128,
                                            )),
                                          ]))
                                        : createCommentVNode("", !0),
                                      R.value.length
                                        ? (openBlock(),
                                          createElementBlock("optgroup", shared_Di, [
                                            (openBlock(!0),
                                            createElementBlock(
                                              Fragment,
                                              null,
                                              renderList(
                                                R.value,
                                                (W) => (
                                                  openBlock(),
                                                  createElementBlock(
                                                    "option",
                                                    { key: W.id, value: "service:" + W.id },
                                                    toDisplayString(W.name),
                                                    9,
                                                    shared_Vi,
                                                  )
                                                ),
                                              ),
                                              128,
                                            )),
                                          ]))
                                        : createCommentVNode("", !0),
                                    ],
                                    512,
                                  ),
                                  [[vModelSelect, K.value]],
                                ),
                              ]),
                              createElementVNode("label", null, [
                                J[30] || (J[30] = createTextVNode("负责人", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "select",
                                    {
                                      name: "ownerId",
                                      "onUpdate:modelValue": J[7] || (J[7] = (W) => (V.value.ownerId = W)),
                                    },
                                    [
                                      J[29] || (J[29] = createElementVNode("option", { value: null }, "待分配", -1)),
                                      (openBlock(!0),
                                      createElementBlock(
                                        Fragment,
                                        null,
                                        renderList(
                                          i.project.members.filter((W) => !W.leftAt && W.employeeStatus === "ACTIVE"),
                                          (W) => (
                                            openBlock(),
                                            createElementBlock(
                                              "option",
                                              { key: W.id, value: W.employeeId },
                                              toDisplayString(W.displayName),
                                              9,
                                              shared_Ui,
                                            )
                                          ),
                                        ),
                                        128,
                                      )),
                                    ],
                                    512,
                                  ),
                                  [[vModelSelect, V.value.ownerId]],
                                ),
                              ]),
                              createElementVNode("label", null, [
                                J[31] || (J[31] = createTextVNode("截止日期", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      name: "dueDate",
                                      "onUpdate:modelValue": J[8] || (J[8] = (W) => (V.value.dueDate = W)),
                                      type: "date",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelText, V.value.dueDate]],
                                ),
                              ]),
                            ]),
                            createElementVNode("label", null, [
                              J[32] || (J[32] = createTextVNode("归档目录", -1)),
                              withDirectives(
                                createElementVNode(
                                  "input",
                                  {
                                    name: "directoryName",
                                    "onUpdate:modelValue": J[9] || (J[9] = (W) => (V.value.directoryName = W)),
                                    required: "",
                                    maxlength: "100",
                                  },
                                  null,
                                  512,
                                ),
                                [[vModelText, V.value.directoryName]],
                              ),
                            ]),
                            createElementVNode("label", shared_Oi, [
                              withDirectives(
                                createElementVNode(
                                  "input",
                                  {
                                    name: "required",
                                    "onUpdate:modelValue": J[10] || (J[10] = (W) => (V.value.required = W)),
                                    type: "checkbox",
                                  },
                                  null,
                                  512,
                                ),
                                [[vModelCheckbox, V.value.required]],
                              ),
                              J[33] || (J[33] = createTextVNode("结项前必交", -1)),
                            ]),
                            createElementVNode("div", shared_Pi, [
                              createElementVNode(
                                "button",
                                {
                                  type: "button",
                                  class: "secondary-action",
                                  disabled: d.value,
                                  onClick: J[11] || (J[11] = (...W) => unref(ie) && unref(ie)(...W)),
                                },
                                "取消",
                                8,
                                shared_Ri,
                              ),
                              createElementVNode(
                                "button",
                                {
                                  class: "secondary-action",
                                  disabled: d.value,
                                  onClick: J[12] || (J[12] = (W) => (a.value = !1)),
                                },
                                "保存清单",
                                8,
                                shared_Mi,
                              ),
                              createElementVNode(
                                "button",
                                {
                                  class: "primary-action",
                                  disabled: d.value,
                                  onClick: J[13] || (J[13] = (W) => (a.value = !0)),
                                },
                                toDisplayString(d.value ? "保存中…" : "保存并上传文件"),
                                9,
                                shared_Li,
                              ),
                            ]),
                          ],
                          32,
                        )),
                        [[Ae, unref(h)]],
                      ),
                    ]),
                    _: 1,
                  },
                  8,
                  ["before-close", "close-on-press-escape", "show-close"],
                ))
              : createCommentVNode("", !0),
            c.value
              ? (openBlock(),
                createBlock(
                  Ce,
                  {
                    key: 5,
                    "model-value": !0,
                    title: c.value.status === "EXEMPT" ? "撤销材料豁免" : "确认材料豁免",
                    width: "min(520px, calc(100vw - 32px))",
                    "close-on-click-modal": !1,
                    "close-on-press-escape": !d.value,
                    "show-close": !d.value,
                    onClose: J[16] || (J[16] = (W) => (c.value = void 0)),
                  },
                  {
                    default: withCtx(() => [
                      withDirectives(
                        (openBlock(),
                        createElementBlock(
                          "form",
                          { class: "identity-form", onSubmit: withModifiers(le, ["prevent"]) },
                          [
                            createElementVNode(
                              "p",
                              null,
                              toDisplayString(c.value.name) + "：豁免后不再作为必交缺失项。",
                              1,
                            ),
                            $.value
                              ? (openBlock(), createElementBlock("p", shared_qi, toDisplayString($.value), 1))
                              : createCommentVNode("", !0),
                            createVNode(
                              Je,
                              {
                                modelValue: w.value,
                                "onUpdate:modelValue": J[15] || (J[15] = (W) => (w.value = W)),
                                options:
                                  c.value.status === "EXEMPT"
                                    ? ["恢复收集要求", "更正豁免"]
                                    : ["本项目不适用", "材料要求已调整", "另有等效材料"],
                              },
                              null,
                              8,
                              ["modelValue", "options"],
                            ),
                            createElementVNode(
                              "button",
                              { class: "primary-action", disabled: d.value },
                              "确认操作",
                              8,
                              shared_zi,
                            ),
                          ],
                          32,
                        )),
                        [[Ae, unref(h)]],
                      ),
                    ]),
                    _: 1,
                  },
                  8,
                  ["title", "close-on-press-escape", "show-close"],
                ))
              : createCommentVNode("", !0),
            r.value
              ? (openBlock(),
                createBlock(
                  MaterialFilesDialog,
                  {
                    key: 6,
                    "project-id": i.project.id,
                    item: r.value,
                    "can-edit": _.value,
                    onClose:
                      J[17] ||
                      (J[17] = (W) => {
                        ((r.value = void 0), Q());
                      }),
                  },
                  null,
                  8,
                  ["project-id", "item", "can-edit"],
                ))
              : createCommentVNode("", !0),
            z.value
              ? (openBlock(),
                createBlock(
                  SupplementMaterialDialog,
                  {
                    key: 7,
                    "project-id": i.project.id,
                    categories: v.value,
                    onClose: J[18] || (J[18] = (W) => (z.value = !1)),
                    onSaved:
                      J[19] ||
                      (J[19] = (W) => {
                        ((z.value = !1), (x.value = "补充材料已归档。"), Q());
                      }),
                  },
                  null,
                  8,
                  ["project-id", "categories"],
                ))
              : createCommentVNode("", !0),
            C.value
              ? (openBlock(),
                createBlock(MaterialCategoriesDialog, {
                  key: 8,
                  onClose:
                    J[20] ||
                    (J[20] = (W) => {
                      ((C.value = !1), Q());
                    }),
                }))
              : createCommentVNode("", !0),
          ],
          8,
          shared_di,
        )
      );
    };
  },
});

export default ProjectMaterialsPanel;
</script>
