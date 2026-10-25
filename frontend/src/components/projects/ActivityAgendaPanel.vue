<script>
/** ActivityAgendaPanel 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/ProjectDetailView.css";
import {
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
  createVNode,
  ApiError,
  apiRequest,
} from "../../modules/runtime.js";
import { u as Te } from "../../modules/operation-message.js";
import { _ as ce } from "../../modules/page-state.js";
import { _ as be } from "../../modules/app-icon.js";
import { A as Ge } from "../../modules/action-menu.js";
import { l as We } from "../../modules/activity-api.js";
import { R as Xe } from "../../modules/resource-picker.js";
import ActivityPartnersPanel from "./ActivityPartnersPanel.vue";
import AgendaCourseware from "./AgendaCourseware.vue";
import {
  shared_Mt,
  shared__u,
  shared_Du,
  shared_Vu,
  shared_Uu,
  shared_Ou,
  shared_Pu,
  shared_Ru,
  shared_Mu,
  shared_Lu,
  shared_qu,
  shared_zu,
  shared_Bu,
  shared_Fu,
  shared_Gu,
  shared_Ju,
  shared_Ku,
  shared_Wu,
  shared_Xu,
  shared_Hu,
  shared_Yu,
  shared_Zu,
  shared_Qu,
} from "../../modules/project-detail-view.js";
const ActivityAgendaPanel = defineComponent({
  __name: "ActivityAgendaPanel",
  props: { project: {}, activity: {} },
  setup(i) {
    const h = Te(),
      g = useFormFeedback(),
      f = i,
      p = ref([]),
      a = ref(!1),
      n = ref(""),
      v = ref(!1),
      y = ref(),
      I = computed(() => f.project.canManage && f.project.status === "ACTIVE" && f.activity.status === "PLANNED"),
      E = computed(() => f.project.enabledModules.includes("lecturers")),
      j = { CHECKIN: "签到", SPEECH: "致辞", POLICY: "政策宣讲", COURSE: "课程", INTERACTION: "互动" },
      d = ref(),
      $ = ref(""),
      x = ref(!1),
      m = ref(S()),
      k = ref(),
      c = ref(""),
      w = ref([]),
      C = ref([]);
    function S() {
      return {
        name: "",
        kind: "COURSE",
        sortOrder: 0,
        startsAt: We(f.activity.starts_at),
        endsAt: We(f.activity.ends_at),
        lecturerId: null,
        description: "",
        revision: 0,
        conflictAcknowledged: !1,
        reason: "",
      };
    }
    async function R() {
      ((a.value = !0), (n.value = ""));
      try {
        const _ = await apiRequest(`/projects/${f.project.id}/activities/${f.activity.id}`);
        ((p.value = _.agenda), (C.value = _.resources), (w.value = _.materials));
      } catch (_) {
        n.value = g.message(_, "议程读取失败。");
      } finally {
        a.value = !1;
      }
    }
    function r(_) {
      ((x.value = !1),
        (y.value = _?.id),
        (m.value = _
          ? {
              name: _.name,
              kind: _.kind,
              sortOrder: _.sort_order,
              startsAt: We(_.starts_at),
              endsAt: We(_.ends_at),
              lecturerId: _.lecturer_id,
              description: _.description,
              revision: _.revision,
              conflictAcknowledged: !1,
              reason: "",
            }
          : S()),
        (v.value = !0));
    }
    async function z() {
      if (!a.value) {
        ((a.value = !0), (n.value = ""));
        try {
          (await apiRequest(
            `/projects/${f.project.id}/activities/${f.activity.id}/agenda${y.value ? `/${y.value}` : ""}`,
            {
              method: y.value ? "PUT" : "POST",
              body: JSON.stringify({
                ...m.value,
                startsAt: new Date(m.value.startsAt).toISOString(),
                endsAt: new Date(m.value.endsAt).toISOString(),
              }),
            },
          ),
            (v.value = !1),
            (h.value = "议程已保存。"),
            await R());
        } catch (_) {
          (_ instanceof ApiError && _.code === "LECTURER_CONFLICT" && (x.value = !0),
            (n.value = g.message(_, "议程保存失败。")));
        } finally {
          a.value = !1;
        }
      }
    }
    async function V() {
      if (!(!k.value || a.value)) {
        ((a.value = !0), (n.value = ""));
        try {
          (await apiRequest(`/projects/${f.project.id}/activities/${f.activity.id}/agenda/${k.value.id}/confirm`, {
            method: "POST",
            body: JSON.stringify({ revision: k.value.revision, reason: c.value }),
          }),
            (k.value = void 0),
            (h.value = "授课已确认。"),
            await R());
        } catch (_) {
          n.value = g.message(_, "授课确认失败。");
        } finally {
          a.value = !1;
        }
      }
    }
    async function O() {
      if (!(!d.value || a.value)) {
        ((a.value = !0), (n.value = ""));
        try {
          (await apiRequest(`/projects/${f.project.id}/activities/${f.activity.id}/agenda/${d.value.id}/cancel`, {
            method: "POST",
            body: JSON.stringify({ revision: d.value.revision, reason: $.value }),
          }),
            (d.value = void 0),
            await R());
        } catch (_) {
          n.value = g.message(_, "取消议程失败。");
        } finally {
          a.value = !1;
        }
      }
    }
    function A(_) {
      const K = JSON.parse(_);
      return `${K.name} · ${K.region} · ${K.profile.contact} ${K.profile.phone} ${K.profile.address}`;
    }
    return (
      onMounted(R),
      (_, K) => {
        const Z = resolveComponent("el-dialog"),
          ie = resolveDirective("field-errors");
        return (
          openBlock(),
          createElementBlock(
            "section",
            { class: "project-module project-module-subsection", "aria-busy": a.value },
            [
              createVNode(
                ActivityPartnersPanel,
                { "project-id": i.project.id, "activity-id": i.activity.id, "can-edit": I.value },
                null,
                8,
                ["project-id", "activity-id", "can-edit"],
              ),
              createElementVNode("header", shared_Du, [
                createElementVNode("h3", shared_Vu, [
                  createVNode(be, { name: "list", size: 19 }),
                  K[11] || (K[11] = createTextVNode("议程安排", -1)),
                ]),
                createElementVNode("div", shared_Uu, [
                  I.value
                    ? (openBlock(),
                      createElementBlock(
                        "button",
                        { key: 0, class: "secondary-action", onClick: K[0] || (K[0] = (M) => r()) },
                        "添加议程",
                      ))
                    : createCommentVNode("", !0),
                ]),
              ]),
              n.value
                ? (openBlock(), createElementBlock("p", shared_Ou, toDisplayString(n.value), 1))
                : createCommentVNode("", !0),
              a.value
                ? (openBlock(), createBlock(ce, { key: 1, compact: "", kind: "loading", title: "正在读取议程" }))
                : !p.value.length && !n.value
                  ? (openBlock(), createBlock(ce, { key: 2, compact: "", kind: "empty", title: "尚未安排议程" }))
                  : createCommentVNode("", !0),
              p.value.length
                ? (openBlock(),
                  createElementBlock("ul", shared_Pu, [
                    (openBlock(!0),
                    createElementBlock(
                      Fragment,
                      null,
                      renderList(
                        p.value,
                        (M) => (
                          openBlock(),
                          createElementBlock("li", { key: M.id }, [
                            createElementVNode("div", shared_Ru, [
                              createElementVNode("span", null, toDisplayString(M.sort_order), 1),
                              createElementVNode("strong", null, toDisplayString(M.name), 1),
                              createElementVNode("small", null, toDisplayString(j[M.kind]), 1),
                            ]),
                            M.cancelled
                              ? (openBlock(),
                                createElementBlock(
                                  "p",
                                  shared_Mu,
                                  "已取消：" + toDisplayString(M.cancellation_reason),
                                  1,
                                ))
                              : createCommentVNode("", !0),
                            createElementVNode(
                              "p",
                              null,
                              toDisplayString(new Date(M.starts_at).toLocaleString("zh-CN")) +
                                " — " +
                                toDisplayString(new Date(M.ends_at).toLocaleString("zh-CN")),
                              1,
                            ),
                            createElementVNode("p", null, toDisplayString(M.description), 1),
                            M.lecturer_id
                              ? (openBlock(),
                                createElementBlock(
                                  "p",
                                  shared_Lu,
                                  "授课" +
                                    toDisplayString(M.confirmed_at ? "已确认" : "待确认") +
                                    "；聘请依据在项目材料中维护。",
                                  1,
                                ))
                              : createCommentVNode("", !0),
                            // 议程已包含项目和讲师，课件直接在本行关联并同步到项目材料。
                            M.lecturer_id && E.value ? createVNode(AgendaCourseware, {
                              projectId: f.project.id, activityId: f.activity.id, agendaId: M.id,
                              canEdit: I.value && !M.cancelled, onUpdated: R,
                            }) : null,
                            createElementVNode("ul", null, [
                              (openBlock(!0),
                              createElementBlock(
                                Fragment,
                                null,
                                renderList(
                                  w.value.filter((oe) => oe.agenda_id === M.id),
                                  (oe) => (
                                    openBlock(),
                                    createElementBlock(
                                      "li",
                                      { key: oe.id },
                                      toDisplayString(oe.name) +
                                        " · " +
                                        toDisplayString(unref(shared_Mt)[oe.status] || oe.status),
                                      1,
                                    )
                                  ),
                                ),
                                128,
                              )),
                            ]),
                            I.value && !M.cancelled
                              ? (openBlock(),
                                createBlock(
                                  Ge,
                                  { key: 2, label: M.name + "的议程操作" },
                                  {
                                    primary: withCtx(() => [
                                      createElementVNode(
                                        "button",
                                        { class: "identity-link", onClick: (oe) => r(M) },
                                        "编辑议程",
                                        8,
                                        shared_qu,
                                      ),
                                    ]),
                                    default: withCtx(() => [
                                      E.value && M.lecturer_id
                                        ? (openBlock(),
                                          createElementBlock(
                                            "button",
                                            {
                                              key: 0,
                                              class: "identity-link",
                                              onClick: (oe) => {
                                                ((k.value = M), (c.value = ""));
                                              },
                                            },
                                            "登记授课确认",
                                            8,
                                            shared_zu,
                                          ))
                                        : createCommentVNode("", !0),
                                      createElementVNode(
                                        "button",
                                        {
                                          class: "identity-link",
                                          onClick: (oe) => {
                                            ((d.value = M), ($.value = ""));
                                          },
                                        },
                                        "取消议程",
                                        8,
                                        shared_Bu,
                                      ),
                                    ]),
                                    _: 2,
                                  },
                                  1032,
                                  ["label"],
                                ))
                              : createCommentVNode("", !0),
                          ])
                        ),
                      ),
                      128,
                    )),
                  ]))
                : createCommentVNode("", !0),
              C.value.length
                ? (openBlock(),
                  createElementBlock("details", shared_Fu, [
                    K[12] || (K[12] = createElementVNode("summary", null, "本场资源历史快照", -1)),
                    (openBlock(!0),
                    createElementBlock(
                      Fragment,
                      null,
                      renderList(
                        C.value,
                        (M, oe) => (
                          openBlock(),
                          createElementBlock("p", { key: oe }, toDisplayString(A(M.snapshot)), 1)
                        ),
                      ),
                      128,
                    )),
                  ]))
                : createCommentVNode("", !0),
              v.value
                ? (openBlock(),
                  createBlock(
                    Z,
                    {
                      key: 5,
                      "model-value": !0,
                      title: "维护议程",
                      width: "min(650px, calc(100vw - 32px))",
                      "close-on-click-modal": !1,
                      "close-on-press-escape": !a.value,
                      "show-close": !a.value,
                      onClose: K[8] || (K[8] = (M) => (v.value = !1)),
                    },
                    {
                      default: withCtx(() => [
                        withDirectives(
                          (openBlock(),
                          createElementBlock(
                            "form",
                            { class: "identity-form", onSubmit: withModifiers(z, ["prevent"]) },
                            [
                              n.value
                                ? (openBlock(), createElementBlock("p", shared_Gu, toDisplayString(n.value), 1))
                                : createCommentVNode("", !0),
                              createElementVNode("label", null, [
                                K[13] || (K[13] = createTextVNode("名称", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      name: "name",
                                      "onUpdate:modelValue": K[1] || (K[1] = (M) => (m.value.name = M)),
                                      required: "",
                                      maxlength: "160",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelText, m.value.name]],
                                ),
                              ]),
                              createElementVNode("div", shared_Ju, [
                                createElementVNode("label", null, [
                                  K[14] || (K[14] = createTextVNode("类型", -1)),
                                  withDirectives(
                                    createElementVNode(
                                      "select",
                                      {
                                        name: "kind",
                                        "onUpdate:modelValue": K[2] || (K[2] = (M) => (m.value.kind = M)),
                                      },
                                      [
                                        (openBlock(),
                                        createElementBlock(
                                          Fragment,
                                          null,
                                          renderList(j, (M, oe) =>
                                            createElementVNode(
                                              "option",
                                              { key: oe, value: oe },
                                              toDisplayString(M),
                                              9,
                                              shared_Ku,
                                            ),
                                          ),
                                          64,
                                        )),
                                      ],
                                      512,
                                    ),
                                    [[vModelSelect, m.value.kind]],
                                  ),
                                ]),
                                createElementVNode("label", null, [
                                  K[15] || (K[15] = createTextVNode("顺序", -1)),
                                  withDirectives(
                                    createElementVNode(
                                      "input",
                                      {
                                        name: "sortOrder",
                                        "onUpdate:modelValue": K[3] || (K[3] = (M) => (m.value.sortOrder = M)),
                                        type: "number",
                                        min: "0",
                                        max: "10000",
                                        required: "",
                                      },
                                      null,
                                      512,
                                    ),
                                    [[vModelText, m.value.sortOrder, void 0, { number: !0 }]],
                                  ),
                                ]),
                                createElementVNode("label", null, [
                                  K[16] || (K[16] = createTextVNode("开始", -1)),
                                  withDirectives(
                                    createElementVNode(
                                      "input",
                                      {
                                        name: "startsAt",
                                        "onUpdate:modelValue": K[4] || (K[4] = (M) => (m.value.startsAt = M)),
                                        type: "datetime-local",
                                        required: "",
                                      },
                                      null,
                                      512,
                                    ),
                                    [[vModelText, m.value.startsAt]],
                                  ),
                                ]),
                                createElementVNode("label", null, [
                                  K[17] || (K[17] = createTextVNode("结束", -1)),
                                  withDirectives(
                                    createElementVNode(
                                      "input",
                                      {
                                        name: "endsAt",
                                        "onUpdate:modelValue": K[5] || (K[5] = (M) => (m.value.endsAt = M)),
                                        type: "datetime-local",
                                        required: "",
                                      },
                                      null,
                                      512,
                                    ),
                                    [[vModelText, m.value.endsAt]],
                                  ),
                                ]),
                              ]),
                              E.value
                                ? (openBlock(),
                                  createBlock(
                                    Xe,
                                    {
                                      key: 1,
                                      name: "lecturerId",
                                      "project-id": i.project.id,
                                      modelValue: m.value.lecturerId,
                                      "onUpdate:modelValue": K[6] || (K[6] = (M) => (m.value.lecturerId = M)),
                                      kind: "LECTURER",
                                      label: "授课讲师 / 机构（可不选）",
                                    },
                                    null,
                                    8,
                                    ["project-id", "modelValue"],
                                  ))
                                : createCommentVNode("", !0),
                              E.value && x.value
                                ? (openBlock(),
                                  createElementBlock("label", shared_Wu, [
                                    withDirectives(
                                      createElementVNode(
                                        "input",
                                        {
                                          name: "conflictAcknowledged",
                                          "onUpdate:modelValue":
                                            K[7] || (K[7] = (M) => (m.value.conflictAcknowledged = M)),
                                          type: "checkbox",
                                        },
                                        null,
                                        512,
                                      ),
                                      [[vModelCheckbox, m.value.conflictAcknowledged]],
                                    ),
                                    K[18] || (K[18] = createTextVNode("已线下核对并接受讲师时段冲突", -1)),
                                  ]))
                                : createCommentVNode("", !0),
                              createElementVNode(
                                "button",
                                { class: "primary-action", disabled: a.value },
                                "保存议程",
                                8,
                                shared_Xu,
                              ),
                            ],
                            32,
                          )),
                          [[ie, unref(g)]],
                        ),
                      ]),
                      _: 1,
                    },
                    8,
                    ["close-on-press-escape", "show-close"],
                  ))
                : createCommentVNode("", !0),
              k.value
                ? (openBlock(),
                  createBlock(
                    Z,
                    {
                      key: 6,
                      "model-value": !0,
                      title: "登记授课确认",
                      width: "min(500px, calc(100vw - 32px))",
                      "close-on-click-modal": !1,
                      "close-on-press-escape": !a.value,
                      "show-close": !a.value,
                      onClose: K[9] || (K[9] = (M) => (k.value = void 0)),
                    },
                    {
                      default: withCtx(() => [
                        withDirectives(
                          (openBlock(),
                          createElementBlock(
                            "form",
                            { class: "identity-form", onSubmit: withModifiers(V, ["prevent"]) },
                            [
                              n.value
                                ? (openBlock(), createElementBlock("p", shared_Hu, toDisplayString(n.value), 1))
                                : createCommentVNode("", !0),
                              createElementVNode(
                                "button",
                                { class: "primary-action", disabled: a.value },
                                "确认授课安排",
                                8,
                                shared_Yu,
                              ),
                            ],
                            32,
                          )),
                          [[ie, unref(g)]],
                        ),
                      ]),
                      _: 1,
                    },
                    8,
                    ["close-on-press-escape", "show-close"],
                  ))
                : createCommentVNode("", !0),
              d.value
                ? (openBlock(),
                  createBlock(
                    Z,
                    {
                      key: 7,
                      "model-value": !0,
                      title: "取消议程",
                      "close-on-click-modal": !1,
                      "close-on-press-escape": !a.value,
                      "show-close": !a.value,
                      onClose: K[10] || (K[10] = (M) => (d.value = void 0)),
                    },
                    {
                      default: withCtx(() => [
                        withDirectives(
                          (openBlock(),
                          createElementBlock(
                            "form",
                            { class: "identity-form", onSubmit: withModifiers(O, ["prevent"]) },
                            [
                              K[19] ||
                                (K[19] = createElementVNode(
                                  "p",
                                  null,
                                  "释放本议程讲师排期，保留已有文件与评价，停止接收关联问卷。",
                                  -1,
                                )),
                              n.value
                                ? (openBlock(), createElementBlock("p", shared_Zu, toDisplayString(n.value), 1))
                                : createCommentVNode("", !0),
                              createElementVNode(
                                "button",
                                { class: "primary-action", disabled: a.value },
                                "确认取消",
                                8,
                                shared_Qu,
                              ),
                            ],
                            32,
                          )),
                          [[ie, unref(g)]],
                        ),
                      ]),
                      _: 1,
                    },
                    8,
                    ["close-on-press-escape", "show-close"],
                  ))
                : createCommentVNode("", !0),
            ],
            8,
            shared__u,
          )
        );
      }
    );
  },
});

export default ActivityAgendaPanel;
</script>
