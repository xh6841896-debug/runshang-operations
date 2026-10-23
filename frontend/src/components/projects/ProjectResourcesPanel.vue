<script>
/** ProjectResourcesPanel 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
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
  vModelText,
  useFormFeedback,
  resolveComponent,
  resolveDirective,
  createVNode,
  usePreferredPageSize,
  apiRequest,
} from "../../modules/runtime.js";
import { u as He } from "../../modules/appearance.js";
import { u as Te } from "../../modules/operation-message.js";
import { _ as ce } from "../../modules/page-state.js";
import { _ as be } from "../../modules/app-icon.js";
import { P as Ve } from "../../modules/pagination-control.js";
import { R as ll } from "../../modules/resource-files-dialog.js";
import { b as Pt } from "../../modules/pagination.js";
import {
  shared_kp,
  shared_bp,
  shared_gp,
  shared_$p,
  shared_jp,
  shared_Cp,
  shared_Ip,
  shared_Ep,
  shared_wp,
  shared_xp,
  shared_Sp,
  shared_Tp,
  shared_Ap,
  shared_hp,
  shared_Np,
} from "../../modules/project-detail-view.js";
const ProjectResourcesPanel = defineComponent({
  __name: "ProjectResourcesPanel",
  props: { project: {} },
  setup(i) {
    const h = Te(),
      g = useFormFeedback(),
      f = i,
      p = ref([]),
      a = ref(!1),
      n = ref(""),
      v = ref(0),
      y = usePreferredPageSize(),
      I = ref(!1),
      E = ref(),
      j = ref(),
      d = ref(""),
      $ = ref(""),
      x = He(),
      m = computed(() => x.value === "linear"),
      k = computed(() => f.project.canManage && f.project.status === "ACTIVE"),
      c = {
        ACTIVITY_VENUE: "场地使用",
        AGENDA_LECTURER: "讲师授课",
        ACTIVITY_PARTNER: "组织单位",
        ROSTER_ENTERPRISE: "参训企业",
        SERVICE_ENTERPRISE: "服务企业",
        SERVICE_EXPERT: "参与专家",
      };
    async function w() {
      ((a.value = !0), (n.value = ""));
      try {
        const R = await Pt((r) => apiRequest(`/projects/${f.project.id}/resource-usages?page=${r}`), v.value, y.value);
        ((p.value = R.items), (I.value = R.hasNext));
      } catch (R) {
        n.value = g.message(R, "资源快照读取失败。");
      } finally {
        a.value = !1;
      }
    }
    async function C() {
      if (!(!j.value || a.value)) {
        ((a.value = !0), (n.value = ""));
        try {
          (await apiRequest(`/projects/${f.project.id}/resource-usages/${j.value.id}/review`, {
            method: "POST",
            body: JSON.stringify({ review: d.value, reason: $.value }),
          }),
            (j.value = void 0),
            (h.value = "资源评价已保存。"),
            await w());
        } catch (R) {
          n.value = g.message(R, "评价保存失败。");
        } finally {
          a.value = !1;
        }
      }
    }
    function S(R, r) {
      ((v.value = R), (y.value = r), w());
    }
    return (
      onMounted(w),
      (R, r) => {
        const z = resolveComponent("el-dialog"),
          V = resolveDirective("field-errors");
        return (
          openBlock(),
          createElementBlock(
            "section",
            { class: "project-module", "aria-busy": a.value },
            [
              createElementVNode("header", shared_bp, [
                createElementVNode("h2", shared_gp, [
                  createVNode(be, { name: "layers", size: 20 }),
                  r[3] || (r[3] = createTextVNode("项目资源快照", -1)),
                ]),
              ]),
              n.value
                ? (openBlock(), createElementBlock("p", shared_$p, toDisplayString(n.value), 1))
                : createCommentVNode("", !0),
              a.value
                ? (openBlock(), createBlock(ce, { key: 1, kind: "loading", title: "正在读取资源使用历史" }))
                : !p.value.length && !n.value
                  ? (openBlock(), createBlock(ce, { key: 2, kind: "empty", title: "暂无资源关联记录" }))
                  : createCommentVNode("", !0),
              m.value
                ? (openBlock(),
                  createElementBlock("ul", shared_jp, [
                    (openBlock(!0),
                    createElementBlock(
                      Fragment,
                      null,
                      renderList(
                        p.value,
                        (O) => (
                          openBlock(),
                          createElementBlock("li", { key: O.id }, [
                            createElementVNode("header", null, [
                              createElementVNode("h3", null, toDisplayString(O.snapshot.name), 1),
                              createElementVNode("span", null, toDisplayString(c[O.subject_kind] || O.subject_kind), 1),
                              createElementVNode(
                                "time",
                                { datetime: O.created_at },
                                toDisplayString(new Date(O.created_at).toLocaleDateString("zh-CN")),
                                9,
                                shared_Cp,
                              ),
                            ]),
                            createElementVNode(
                              "p",
                              null,
                              toDisplayString(O.snapshot.region) +
                                " · " +
                                toDisplayString(O.snapshot.profile.contact) +
                                " " +
                                toDisplayString(O.snapshot.profile.phone),
                              1,
                            ),
                            createElementVNode("details", null, [
                              r[4] || (r[4] = createElementVNode("summary", null, "查看使用时资料", -1)),
                              createElementVNode(
                                "p",
                                null,
                                toDisplayString(O.snapshot.profile.address || "未登记地址"),
                                1,
                              ),
                              createElementVNode(
                                "p",
                                null,
                                toDisplayString(
                                  O.snapshot.profile.expertise || O.snapshot.profile.facilities || "未登记详细介绍",
                                ),
                                1,
                              ),
                            ]),
                            createElementVNode(
                              "p",
                              shared_Ip,
                              toDisplayString(O.internal_review || "尚未填写内部评价"),
                              1,
                            ),
                            createElementVNode("div", shared_Ep, [
                              createElementVNode(
                                "button",
                                { class: "identity-link", onClick: (A) => (E.value = O) },
                                "使用时的资质 / 照片",
                                8,
                                shared_wp,
                              ),
                              k.value
                                ? (openBlock(),
                                  createElementBlock(
                                    "button",
                                    {
                                      key: 0,
                                      class: "identity-link",
                                      onClick: (A) => {
                                        ((j.value = O), (d.value = O.internal_review), ($.value = ""));
                                      },
                                    },
                                    "维护内部评价",
                                    8,
                                    shared_xp,
                                  ))
                                : createCommentVNode("", !0),
                            ]),
                          ])
                        ),
                      ),
                      128,
                    )),
                  ]))
                : (openBlock(!0),
                  createElementBlock(
                    Fragment,
                    { key: 4 },
                    renderList(
                      p.value,
                      (O) => (
                        openBlock(),
                        createElementBlock("article", { key: O.id, class: "project-preset-row" }, [
                          createElementVNode(
                            "h3",
                            null,
                            toDisplayString(O.snapshot.name) +
                              " · " +
                              toDisplayString(c[O.subject_kind] || O.subject_kind),
                            1,
                          ),
                          createElementVNode(
                            "p",
                            null,
                            toDisplayString(O.snapshot.region) +
                              " · " +
                              toDisplayString(O.snapshot.profile.contact) +
                              " " +
                              toDisplayString(O.snapshot.profile.phone),
                            1,
                          ),
                          createElementVNode("p", null, toDisplayString(O.snapshot.profile.address), 1),
                          createElementVNode(
                            "p",
                            null,
                            toDisplayString(O.snapshot.profile.expertise || O.snapshot.profile.facilities),
                            1,
                          ),
                          createElementVNode(
                            "p",
                            null,
                            "使用时间：" + toDisplayString(new Date(O.created_at).toLocaleString("zh-CN")),
                            1,
                          ),
                          createElementVNode(
                            "p",
                            null,
                            "内部评价：" + toDisplayString(O.internal_review || "尚未评价"),
                            1,
                          ),
                          createElementVNode("div", shared_Sp, [
                            createElementVNode(
                              "button",
                              { class: "identity-link", onClick: (A) => (E.value = O) },
                              "使用时的资质 / 照片",
                              8,
                              shared_Tp,
                            ),
                            k.value
                              ? (openBlock(),
                                createElementBlock(
                                  "button",
                                  {
                                    key: 0,
                                    class: "identity-link",
                                    onClick: (A) => {
                                      ((j.value = O), (d.value = O.internal_review), ($.value = ""));
                                    },
                                  },
                                  "维护内部评价",
                                  8,
                                  shared_Ap,
                                ))
                              : createCommentVNode("", !0),
                          ]),
                        ])
                      ),
                    ),
                    128,
                  )),
              createVNode(
                Ve,
                { page: v.value, "page-size": unref(y), "has-next": I.value, busy: a.value, onChange: S },
                null,
                8,
                ["page", "page-size", "has-next", "busy"],
              ),
              E.value
                ? (openBlock(),
                  createBlock(
                    ll,
                    {
                      key: 5,
                      "project-id": i.project.id,
                      "usage-id": E.value.id,
                      "can-edit": !1,
                      onClose: r[0] || (r[0] = (O) => (E.value = void 0)),
                    },
                    null,
                    8,
                    ["project-id", "usage-id"],
                  ))
                : createCommentVNode("", !0),
              j.value
                ? (openBlock(),
                  createBlock(
                    z,
                    {
                      key: 6,
                      "model-value": !0,
                      title: "资源使用评价",
                      width: "min(550px, calc(100vw - 32px))",
                      "close-on-click-modal": !1,
                      "close-on-press-escape": !a.value,
                      "show-close": !a.value,
                      onClose: r[2] || (r[2] = (O) => (j.value = void 0)),
                    },
                    {
                      default: withCtx(() => [
                        withDirectives(
                          (openBlock(),
                          createElementBlock(
                            "form",
                            { class: "identity-form", onSubmit: withModifiers(C, ["prevent"]) },
                            [
                              n.value
                                ? (openBlock(), createElementBlock("p", shared_hp, toDisplayString(n.value), 1))
                                : createCommentVNode("", !0),
                              createElementVNode("label", null, [
                                r[5] || (r[5] = createTextVNode("内部评价", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "textarea",
                                    {
                                      name: "review",
                                      "onUpdate:modelValue": r[1] || (r[1] = (O) => (d.value = O)),
                                      required: "",
                                      maxlength: "1000",
                                    },
                                    null,
                                    512,
                                  ),
                                  [[vModelText, d.value]],
                                ),
                              ]),
                              createElementVNode(
                                "button",
                                { class: "primary-action", disabled: a.value },
                                "保存评价",
                                8,
                                shared_Np,
                              ),
                            ],
                            32,
                          )),
                          [[V, unref(g)]],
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
            shared_kp,
          )
        );
      }
    );
  },
});

export default ProjectResourcesPanel;
</script>
