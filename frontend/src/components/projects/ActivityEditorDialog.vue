<script>
/** 活动表单先安排名称、时间和地点，报名限制可按需展开；原有草稿、校验及服务端授权继续生效。 */
import "../../styles/online/ProjectDetailView.css";
import { onMounted, watch } from "vue";
import { useFormDraft } from "../../composables/useFormDraft";
import FormDraftNotice from "../FormDraftNotice.vue";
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
  createBlock,
  withCtx,
  withDirectives,
  unref,
  withModifiers,
  createTextVNode,
  vModelSelect,
  vModelText,
  useFormFeedback,
  resolveComponent,
  resolveDirective,
  createVNode,
  apiRequest,
} from "../../modules/runtime.js";
import { l as We, b as mt, c as jt, d as Ct } from "../../modules/activity-api.js";
import { u as Be } from "../../modules/form-exit.js";
import { R as Xe } from "../../modules/resource-picker.js";
import { R as sl } from "../../modules/region-picker.js";
import {
  shared_uu,
  shared_ru,
  shared_du,
  shared_vu,
  shared_cu,
  shared_pu,
  shared_mu,
  shared_yu,
  shared_fu,
  shared_ku,
  shared_bu,
  shared_gu,
} from "../../modules/project-detail-view.js";
const ActivityEditorDialog = defineComponent({
  __name: "ActivityEditorDialog",
  props: { projectId: {}, defaultRegion: {}, item: {}, copy: { type: Boolean } },
  emits: ["close", "saved"],
  setup(i, { emit: h }) {
    const g = useFormFeedback(),
      f = i,
      p = h,
      a = f.item,
      n = ref({
        name: f.copy && a ? `${a.name}（副本）` : a?.name || "",
        kind: jt(a?.kind || "集中培训"),
        deliveryMode: mt(a),
        startsAt: We(a?.starts_at),
        endsAt: We(a?.ends_at),
        region: a?.region ?? f.defaultRegion ?? "",
        capacity: a?.capacity ?? null,
        rosterDeadline: We(a?.roster_deadline),
        venueId: a?.venue_id || null,
        venueDetails: a?.venue_details || "",
        logistics: a?.logistics || "",
        meetingUrl: a?.meeting_url || "",
        revision: a?.revision || 0,
      }),
      v = ref(!1),
      y = ref(""),
      { requestClose: I } = Be(
        () => n.value,
        () => p("close"),
      );
    // 复制与编辑分别保留草稿，复制默认留出重新安排日期和讲师的机会。
    const keepLecturers = ref(true);
    let automaticDeadline = n.value.rosterDeadline;
    const originalDuration = a ? new Date(a.ends_at).getTime() - new Date(a.starts_at).getTime() : 0;
    // 复制时改变开始时间，仍未手工改动的结束时间和报名截止时间跟随平移，保留原活动时长。
    watch(() => n.value.startsAt, (next, previous) => {
      if (!f.copy || !previous || !next || !originalDuration) return;
      const offset = new Date(next).getTime() - new Date(previous).getTime();
      if (!Number.isFinite(offset)) return;
      const previousEnd = We(new Date(new Date(previous).getTime() + originalDuration).toISOString());
      if (n.value.endsAt === previousEnd) n.value.endsAt = We(new Date(new Date(next).getTime() + originalDuration).toISOString());
      if (automaticDeadline && n.value.rosterDeadline === automaticDeadline) {
        automaticDeadline = We(new Date(new Date(automaticDeadline).getTime() + offset).toISOString());
        n.value.rosterDeadline = automaticDeadline;
      }
    });
    const draft = useFormDraft({
      key: () => f.copy ? `activity-copy:${f.projectId}:${a.id}` : a ? `activity-edit:${f.projectId}:${a.id}` : `activity-new:${f.projectId}`,
      value: () => ({ ...n.value, keepLecturers: keepLecturers.value }),
      apply: value => { const { keepLecturers: keep, ...fields } = value; n.value = fields; keepLecturers.value = keep !== false; },
    });
    onMounted(draft.load);
    async function closeForm() { await draft.flush(); if (draft.isSaved()) p("close"); else await I(); }
    async function E() {
      if (!v.value) {
        ((v.value = !0), (y.value = ""));
        try {
          const j = n.value.venueId,
            d = j ? (j === a?.venue_id && a?.venue_details) || "" : n.value.venueDetails,
            $ = await apiRequest(
              `/projects/${f.projectId}/activities${f.copy && a ? `/${a.id}/copy?keepLecturers=${keepLecturers.value}` : a ? `/${a.id}` : ""}`,
              {
                method: a && !f.copy ? "PUT" : "POST",
                body: JSON.stringify({
                  ...n.value,
                  venueId: j,
                  venueDetails: d,
                  capacity: n.value.capacity === null || n.value.capacity === "" ? null : Number(n.value.capacity),
                  startsAt: new Date(n.value.startsAt).toISOString(),
                  endsAt: new Date(n.value.endsAt).toISOString(),
                  rosterDeadline: n.value.rosterDeadline ? new Date(n.value.rosterDeadline).toISOString() : null,
                }),
              },
            );
          await draft.clear();
          p("saved", $);
        } catch (j) {
          y.value = g.message(j, "活动保存失败，请检查日期。");
        } finally {
          v.value = !1;
        }
      }
    }
    return (j, d) => {
      const $ = resolveComponent("el-dialog"),
        x = resolveDirective("field-errors");
      return (
        openBlock(),
        createBlock(
          $,
          {
            "before-close": closeForm,
            "model-value": !0,
            title: i.copy ? "复制活动计划" : unref(a) ? "编辑活动" : "新建活动",
            width: "min(720px, calc(100vw - 32px))",
            "close-on-click-modal": !1,
            "close-on-press-escape": !v.value,
            "show-close": !v.value,
            onClose: d[12] || (d[12] = (m) => p("close")),
          },
          {
            default: withCtx(() => [
              withDirectives(
                (openBlock(),
                createElementBlock(
                  "form",
                  { class: "identity-form", onSubmit: withModifiers(E, ["prevent"]) },
                  [
                    createVNode(FormDraftNotice, { draft }),
                    f.copy ? createElementVNode("label", { class: "identity-checkbox" }, [
                      createElementVNode("input", { type: "checkbox", checked: keepLecturers.value,
                        onChange: event => { keepLecturers.value = event.target.checked; } }),
                      "保留原讲师安排（仍检查时间冲突）",
                    ]) : createCommentVNode("", true),
                    y.value
                      ? (openBlock(), createElementBlock("p", shared_uu, toDisplayString(y.value), 1))
                      : createCommentVNode("", !0),
                    createElementVNode("label", null, [
                      d[13] || (d[13] = createTextVNode("活动名称", -1)),
                      withDirectives(
                        createElementVNode(
                          "input",
                          {
                            name: "name",
                            "onUpdate:modelValue": d[0] || (d[0] = (m) => (n.value.name = m)),
                            required: "",
                            maxlength: "160",
                          },
                          null,
                          512,
                        ),
                        [[vModelText, n.value.name]],
                      ),
                    ]),
                    createElementVNode("div", shared_ru, [
                      createElementVNode("label", null, [
                        d[14] || (d[14] = createTextVNode("活动类型", -1)),
                        withDirectives(
                          createElementVNode(
                            "input",
                            {
                              name: "kind",
                              "onUpdate:modelValue": d[1] || (d[1] = (m) => (n.value.kind = m)),
                              list: "activity-kind-options",
                              maxlength: "100",
                            },
                            null,
                            512,
                          ),
                          [[vModelText, n.value.kind]],
                        ),
                        d[15] ||
                          (d[15] = createElementVNode(
                            "datalist",
                            { id: "activity-kind-options" },
                            [
                              createElementVNode("option", { value: "集中培训" }),
                              createElementVNode("option", { value: "上门辅导" }),
                              createElementVNode("option", { value: "交流研讨" }),
                              createElementVNode("option", { value: "项目会议" }),
                            ],
                            -1,
                          )),
                      ]),
                      createElementVNode("label", null, [
                        d[16] || (d[16] = createTextVNode("举办方式", -1)),
                        withDirectives(
                          createElementVNode(
                            "select",
                            {
                              name: "deliveryMode",
                              "onUpdate:modelValue": d[2] || (d[2] = (m) => (n.value.deliveryMode = m)),
                            },
                            [
                              (openBlock(!0),
                              createElementBlock(
                                Fragment,
                                null,
                                renderList(
                                  unref(Ct),
                                  (m, k) => (
                                    openBlock(),
                                    createElementBlock("option", { key: k, value: k }, toDisplayString(m), 9, shared_du)
                                  ),
                                ),
                                128,
                              )),
                            ],
                            512,
                          ),
                          [[vModelSelect, n.value.deliveryMode]],
                        ),
                      ]),
                      createElementVNode("label", null, [
                        d[17] || (d[17] = createTextVNode("开始时间", -1)),
                        withDirectives(
                          createElementVNode(
                            "input",
                            {
                              name: "startsAt",
                              "onUpdate:modelValue": d[3] || (d[3] = (m) => (n.value.startsAt = m)),
                              type: "datetime-local",
                              step: "60",
                              required: "",
                            },
                            null,
                            512,
                          ),
                          [[vModelText, n.value.startsAt]],
                        ),
                      ]),
                      createElementVNode("label", null, [
                        d[18] || (d[18] = createTextVNode("结束时间", -1)),
                        withDirectives(
                          createElementVNode(
                            "input",
                            {
                              name: "endsAt",
                              "onUpdate:modelValue": d[4] || (d[4] = (m) => (n.value.endsAt = m)),
                              min: n.value.startsAt || void 0,
                              type: "datetime-local",
                              step: "60",
                              required: "",
                            },
                            null,
                            8,
                            shared_vu,
                          ),
                          [[vModelText, n.value.endsAt]],
                        ),
                      ]),
                    ]),
                    ["ONLINE", "HYBRID"].includes(n.value.deliveryMode)
                      ? (openBlock(),
                        createElementBlock("label", shared_cu, [
                          d[19] || (d[19] = createTextVNode("会议 / 直播链接", -1)),
                          withDirectives(
                            createElementVNode(
                              "input",
                              {
                                name: "meetingUrl",
                                "onUpdate:modelValue": d[5] || (d[5] = (m) => (n.value.meetingUrl = m)),
                                type: "url",
                                maxlength: "1000",
                                placeholder: "https://",
                              },
                              null,
                              512,
                            ),
                            [[vModelText, n.value.meetingUrl]],
                          ),
                        ]))
                      : createCommentVNode("", !0),
                    createElementVNode("div", shared_pu, [
                      createElementVNode("label", null, [
                        d[20] || (d[20] = createTextVNode("地区", -1)),
                        createVNode(
                          sl,
                          {
                            name: "region",
                            modelValue: n.value.region,
                            "onUpdate:modelValue": d[6] || (d[6] = (m) => (n.value.region = m)),
                          },
                          null,
                          8,
                          ["modelValue"],
                        ),
                      ]),
                      n.value.deliveryMode !== "ONLINE"
                        ? (openBlock(),
                          createBlock(
                            Xe,
                            {
                              key: 0,
                              name: "venueId",
                              "project-id": i.projectId,
                              modelValue: n.value.venueId,
                              "onUpdate:modelValue": d[9] || (d[9] = (m) => (n.value.venueId = m)),
                              kind: "VENUE",
                              label: "地点",
                            },
                            null,
                            8,
                            ["project-id", "modelValue"],
                          ))
                        : createCommentVNode("", !0),
                      n.value.deliveryMode !== "ONLINE" && !n.value.venueId
                        ? (openBlock(),
                          createElementBlock("label", shared_fu, [
                            d[23] || (d[23] = createTextVNode("地点名称 / 地址", -1)),
                            withDirectives(
                              createElementVNode(
                                "input",
                                {
                                  name: "venueDetails",
                                  "onUpdate:modelValue": d[10] || (d[10] = (m) => (n.value.venueDetails = m)),
                                  maxlength: "2000",
                                },
                                null,
                                512,
                              ),
                              [[vModelText, n.value.venueDetails]],
                            ),
                          ]))
                        : createCommentVNode("", !0),
                    ]),
                      createElementVNode("details", { class: "form-optional-section activity-registration-options", open: !!a }, [
                        createElementVNode("summary", null, "报名设置"),
                        createElementVNode("div", shared_mu, [
                        createElementVNode("label", null, [
                          d[21] || (d[21] = createTextVNode("人数上限", -1)),
                          withDirectives(
                            createElementVNode(
                              "input",
                              {
                                name: "capacity",
                                "onUpdate:modelValue": d[7] || (d[7] = (m) => (n.value.capacity = m)),
                                type: "number",
                                min: "0",
                                max: "100000",
                                placeholder: "不限",
                              },
                              null,
                              512,
                            ),
                            [[vModelText, n.value.capacity, void 0, { number: !0 }]],
                          ),
                        ]),
                        createElementVNode("label", null, [
                          d[22] || (d[22] = createTextVNode("名单收集截止", -1)),
                          withDirectives(
                            createElementVNode(
                              "input",
                              {
                                name: "rosterDeadline",
                                "onUpdate:modelValue": d[8] || (d[8] = (m) => (n.value.rosterDeadline = m)),
                                max: n.value.startsAt || void 0,
                                type: "datetime-local",
                                step: "60",
                              },
                              null,
                              8,
                              shared_yu,
                            ),
                            [[vModelText, n.value.rosterDeadline]],
                          ),
                        ]),
                        ]),
                      ]),
                    createElementVNode("div", shared_ku, [
                      createElementVNode(
                        "button",
                        {
                          type: "button",
                          class: "secondary-action",
                          disabled: v.value,
                          onClick: closeForm,
                        },
                        "关闭",
                        8,
                        shared_bu,
                      ),
                      createElementVNode(
                        "button",
                        { class: "primary-action", disabled: v.value },
                        toDisplayString(v.value ? "保存中…" : "保存并安排议程"),
                        9,
                        shared_gu,
                      ),
                    ]),
                  ],
                  32,
                )),
                [[x, unref(g)]],
              ),
            ]),
            _: 1,
          },
          8,
          ["before-close", "title", "close-on-press-escape", "show-close"],
        )
      );
    };
  },
});

export default ActivityEditorDialog;
</script>
