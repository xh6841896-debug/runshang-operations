<script>
/** OnlineParticipationPanel 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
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
  onMounted,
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
  usePreferredPageSize,
  downloadArchive,
  apiRequest,
} from "../../modules/runtime.js";
import { u as Te } from "../../modules/operation-message.js";
import { _ as ce } from "../../modules/page-state.js";
import { _ as be } from "../../modules/app-icon.js";
import { P as Ve } from "../../modules/pagination-control.js";
import { O as Je, S as ut, _ as Tt } from "../../modules/resource-files-dialog.js";
import { a as Ot } from "../../modules/pagination.js";
import {
  shared_yr,
  shared_fr,
  shared_kr,
  shared_br,
  shared_gr,
  shared_$r,
  shared_jr,
  shared_Cr,
  shared_Ir,
  shared_Er,
  shared_wr,
  shared_xr,
  shared_Sr,
  shared_Tr,
  shared_Ar,
  shared_hr,
} from "../../modules/project-detail-view.js";
const OnlineParticipationPanel = defineComponent({
  __name: "OnlineParticipationPanel",
  props: { projectId: {}, activityId: {}, canEdit: { type: Boolean } },
  setup(i) {
    const h = Te(),
      g = useFormFeedback(),
      f = i,
      p = ref([]),
      a = ref(0),
      n = usePreferredPageSize(),
      v = ref(0),
      y = ref(0),
      I = ref(!1),
      E = ref(""),
      j = ref(!1),
      d = ref(),
      $ = ref(""),
      x = ref([]),
      m = ref(""),
      k = ref(""),
      c = `/projects/${f.projectId}/activities/${f.activityId}`;
    async function w() {
      ((I.value = !0), (E.value = ""));
      try {
        let z = 0;
        const V = await Ot(
          async (O) => {
            const A = await apiRequest(`${c}/online?page=${O}`);
            return ((z = A.matchedFormal), A);
          },
          a.value,
          n.value,
        );
        ((p.value = V.items), (v.value = V.total), (y.value = z));
      } catch (z) {
        E.value = g.message(z, "线上记录读取失败。");
      } finally {
        I.value = !1;
      }
    }
    async function C() {
      ((I.value = !0), (E.value = ""));
      try {
        const z = await apiRequest(`${c}/roster?${new URLSearchParams({ search: $.value })}`);
        x.value = z.items;
      } catch (z) {
        E.value = g.message(z, "名单搜索失败。");
      } finally {
        I.value = !1;
      }
    }
    async function S() {
      if (!(!d.value || I.value)) {
        ((I.value = !0), (E.value = ""));
        try {
          (await apiRequest(`${c}/online/${d.value.id}/match`, {
            method: "POST",
            body: JSON.stringify({ rosterId: m.value, revision: d.value.revision, reason: k.value }),
          }),
            (d.value = void 0),
            (h.value = "参与记录已匹配。"),
            await w());
        } catch (z) {
          E.value = g.message(z, "匹配失败。");
        } finally {
          I.value = !1;
        }
      }
    }
    async function R() {
      ((I.value = !0), (E.value = ""));
      try {
        await downloadArchive(
          `/projects/${f.projectId}/export?${new URLSearchParams({ kind: "ONLINE", activityId: f.activityId })}`,
          "线上参与记录.xlsx",
        );
      } catch (z) {
        E.value = g.message(z, "线上记录导出失败。");
      } finally {
        I.value = !1;
      }
    }
    function r(z, V) {
      ((a.value = z), (n.value = V), w());
    }
    return (
      onMounted(w),
      (z, V) => {
        const O = resolveComponent("el-dialog"),
          A = resolveDirective("field-errors");
        return (
          openBlock(),
          createElementBlock(
            "section",
            { class: "project-module project-module-subsection", "aria-busy": I.value },
            [
              createElementVNode("header", shared_fr, [
                createElementVNode("h3", shared_kr, [
                  createVNode(be, { name: "users", size: 19 }),
                  V[6] || (V[6] = createTextVNode("线上参与记录", -1)),
                ]),
                createElementVNode("div", shared_br, [
                  createVNode(ut, { kind: "ONLINE" }),
                  createElementVNode(
                    "button",
                    { class: "secondary-action", disabled: I.value, onClick: R },
                    "导出线上记录",
                    8,
                    shared_gr,
                  ),
                  i.canEdit
                    ? (openBlock(),
                      createElementBlock(
                        "button",
                        { key: 0, class: "secondary-action", onClick: V[0] || (V[0] = (_) => (j.value = !0)) },
                        "导入线上记录",
                      ))
                    : createCommentVNode("", !0),
                ]),
              ]),
              createElementVNode(
                "p",
                null,
                "已匹配正式名单 " + toDisplayString(y.value) + " 人；未匹配或非正式人员不计出勤。",
                1,
              ),
              E.value
                ? (openBlock(), createElementBlock("p", shared_$r, toDisplayString(E.value), 1))
                : createCommentVNode("", !0),
              I.value
                ? (openBlock(),
                  createBlock(ce, { key: 1, compact: "", kind: "loading", title: "正在读取线上参与记录" }))
                : !p.value.length && !E.value
                  ? (openBlock(), createBlock(ce, { key: 2, compact: "", kind: "empty", title: "暂无线上记录" }))
                  : createCommentVNode("", !0),
              p.value.length
                ? (openBlock(),
                  createElementBlock("div", shared_jr, [
                    createElementVNode("table", shared_Cr, [
                      createElementVNode("thead", null, [
                        createElementVNode("tr", null, [
                          V[7] || (V[7] = createElementVNode("th", null, "姓名 / 企业", -1)),
                          V[8] || (V[8] = createElementVNode("th", null, "参与时长", -1)),
                          V[9] || (V[9] = createElementVNode("th", null, "匹配情况", -1)),
                          i.canEdit
                            ? (openBlock(), createElementBlock("th", shared_Ir, "操作"))
                            : createCommentVNode("", !0),
                        ]),
                      ]),
                      createElementVNode("tbody", null, [
                        (openBlock(!0),
                        createElementBlock(
                          Fragment,
                          null,
                          renderList(
                            p.value,
                            (_) => (
                              openBlock(),
                              createElementBlock("tr", { key: _.id }, [
                                createElementVNode("td", null, [
                                  createElementVNode("strong", null, toDisplayString(_.name), 1),
                                  createElementVNode("p", null, toDisplayString(_.enterprise_name || "未填写企业"), 1),
                                ]),
                                createElementVNode("td", null, toDisplayString(_.minutes) + " 分钟", 1),
                                createElementVNode("td", null, [
                                  createElementVNode(
                                    "span",
                                    { class: "module-status", "data-state": _.matched_name ? "ACTIVE" : "PENDING" },
                                    toDisplayString(_.matched_name || "未匹配"),
                                    9,
                                    shared_Er,
                                  ),
                                ]),
                                i.canEdit
                                  ? (openBlock(),
                                    createElementBlock("td", shared_wr, [
                                      createElementVNode(
                                        "button",
                                        {
                                          class: "identity-link",
                                          onClick: (K) => {
                                            ((d.value = _),
                                              ($.value = _.name),
                                              (x.value = []),
                                              (m.value = ""),
                                              (k.value = ""));
                                          },
                                        },
                                        "人工匹配 / 修正",
                                        8,
                                        shared_xr,
                                      ),
                                    ]))
                                  : createCommentVNode("", !0),
                              ])
                            ),
                          ),
                          128,
                        )),
                      ]),
                    ]),
                  ]))
                : createCommentVNode("", !0),
              createVNode(
                Ve,
                { page: a.value, "page-size": unref(n), total: v.value, busy: I.value, onChange: r },
                null,
                8,
                ["page", "page-size", "total", "busy"],
              ),
              j.value
                ? (openBlock(),
                  createBlock(
                    Tt,
                    {
                      key: 4,
                      "project-id": i.projectId,
                      "activity-id": i.activityId,
                      kind: "ONLINE",
                      onClose: V[1] || (V[1] = (_) => (j.value = !1)),
                      onSaved: w,
                    },
                    null,
                    8,
                    ["project-id", "activity-id"],
                  ))
                : createCommentVNode("", !0),
              d.value
                ? (openBlock(),
                  createBlock(
                    O,
                    {
                      key: 5,
                      "model-value": !0,
                      title: "匹配当前活动名单",
                      width: "min(600px, calc(100vw - 32px))",
                      "close-on-click-modal": !1,
                      "close-on-press-escape": !I.value,
                      "show-close": !I.value,
                      onClose: V[5] || (V[5] = (_) => (d.value = void 0)),
                    },
                    {
                      default: withCtx(() => [
                        createElementVNode(
                          "p",
                          null,
                          "原始记录：" +
                            toDisplayString(d.value.name) +
                            " · " +
                            toDisplayString(d.value.phone) +
                            " · " +
                            toDisplayString(d.value.enterprise_name) +
                            " · " +
                            toDisplayString(d.value.meeting_account),
                          1,
                        ),
                        E.value
                          ? (openBlock(), createElementBlock("p", shared_Sr, toDisplayString(E.value), 1))
                          : createCommentVNode("", !0),
                        withDirectives(
                          (openBlock(),
                          createElementBlock(
                            "form",
                            { class: "identity-form", onSubmit: withModifiers(C, ["prevent"]) },
                            [
                              createElementVNode("label", null, [
                                V[10] || (V[10] = createTextVNode("姓名 / 手机号", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "input",
                                    {
                                      name: "search",
                                      "onUpdate:modelValue": V[2] || (V[2] = (_) => ($.value = _)),
                                      maxlength: "100",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelText, $.value]],
                                ),
                              ]),
                              createElementVNode(
                                "button",
                                { class: "secondary-action", disabled: I.value },
                                "搜索本活动名单",
                                8,
                                shared_Tr,
                              ),
                            ],
                            32,
                          )),
                          [[A, unref(g)]],
                        ),
                        withDirectives(
                          (openBlock(),
                          createElementBlock(
                            "form",
                            { class: "identity-form", onSubmit: withModifiers(S, ["prevent"]) },
                            [
                              createElementVNode("label", null, [
                                V[12] || (V[12] = createTextVNode("确认关联人员", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "select",
                                    {
                                      name: "selected",
                                      "onUpdate:modelValue": V[3] || (V[3] = (_) => (m.value = _)),
                                      required: "",
                                    },
                                    [
                                      V[11] ||
                                        (V[11] = createElementVNode(
                                          "option",
                                          { value: "", disabled: "" },
                                          "请选择人员",
                                          -1,
                                        )),
                                      (openBlock(!0),
                                      createElementBlock(
                                        Fragment,
                                        null,
                                        renderList(
                                          x.value,
                                          (_) => (
                                            openBlock(),
                                            createElementBlock(
                                              "option",
                                              { key: _.id, value: _.id },
                                              toDisplayString(_.name) + " · " + toDisplayString(_.enterprise_name),
                                              9,
                                              shared_Ar,
                                            )
                                          ),
                                        ),
                                        128,
                                      )),
                                    ],
                                    512,
                                  ),
                                  [[vModelSelect, m.value]],
                                ),
                              ]),
                              createVNode(
                                Je,
                                {
                                  modelValue: k.value,
                                  "onUpdate:modelValue": V[4] || (V[4] = (_) => (k.value = _)),
                                  options: ["名单匹配修正", "重复记录处理", "线下核实后修正"],
                                },
                                null,
                                8,
                                ["modelValue"],
                              ),
                              createElementVNode(
                                "button",
                                { class: "primary-action", disabled: I.value || !m.value },
                                "确认关联并重新统计",
                                8,
                                shared_hr,
                              ),
                            ],
                            32,
                          )),
                          [[A, unref(g)]],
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
            shared_yr,
          )
        );
      }
    );
  },
});

export default OnlineParticipationPanel;
</script>
