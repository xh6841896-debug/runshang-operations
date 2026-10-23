<script>
/** RaceViewersDialog 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/RaceControlView.css";
import {
  defineComponent,
  createElementBlock,
  createElementVNode,
  createCommentVNode,
  Fragment,
  renderList,
  computed,
  openBlock,
  toDisplayString,
  createTextVNode,
  ref,
  withModifiers,
  withCtx,
  withDirectives,
  vModelText,
  onMounted,
  createBlock,
  resolveComponent,
  vModelCheckbox,
} from "../../modules/runtime.js";
import { r as V } from "../../modules/race-api.js";
import { _ as Z } from "../../modules/component-options.js";
import {
  shared_As,
  shared_Es,
  shared_xs,
  shared_Ts,
  shared_Is,
  shared_Vs,
  shared_Ds,
  shared_Ms,
  shared_Os,
  shared_Bs,
  shared_Ps,
  shared_Fs,
} from "../../modules/race-control-view.js";
const RaceViewersDialogDefinition = defineComponent({
  __name: "RaceViewersDialog",
  props: { session: {} },
  emits: ["close", "saved"],
  setup(m, { emit: U }) {
    const f = m,
      $ = U,
      _ = ref(),
      u = ref([]),
      a = ref(""),
      r = ref(!1),
      S = ref(""),
      b = computed(
        () =>
          _.value?.employees.filter((n) =>
            `${n.displayName} ${n.departmentName}`.toLowerCase().includes(a.value.trim().toLowerCase()),
          ) || [],
      );
    async function k() {
      ((r.value = !0), (S.value = ""));
      try {
        ((_.value = await V.viewers(f.session.id)), (u.value = [..._.value.employeeIds]));
      } catch (n) {
        S.value = n instanceof Error ? n.message : "查看员工名单读取失败。";
      } finally {
        r.value = !1;
      }
    }
    async function d() {
      if (!(r.value || !_.value)) {
        ((r.value = !0), (S.value = ""));
        try {
          $("saved", await V.saveViewers(f.session.id, _.value.revision, u.value));
        } catch (n) {
          S.value = n instanceof Error ? n.message : "查看权限保存失败，请核对后重试。";
        } finally {
          r.value = !1;
        }
      }
    }
    return (
      onMounted(() => {
        k();
      }),
      (n, v) => {
        const L = resolveComponent("el-dialog");
        return (
          openBlock(),
          createBlock(
            L,
            {
              "model-value": !0,
              title: "指定查看员工",
              width: "min(620px, calc(100vw - 32px))",
              "close-on-click-modal": !1,
              "close-on-press-escape": !r.value,
              "show-close": !r.value,
              onClose: v[3] || (v[3] = (R) => $("close")),
            },
            {
              default: withCtx(() => [
                createElementVNode(
                  "form",
                  { class: "identity-form", onSubmit: withModifiers(d, ["prevent"]) },
                  [
                    v[5] ||
                      (v[5] = createElementVNode(
                        "p",
                        { class: "race-help" },
                        "选中的员工可跨部门查看和播放本场比赛，不因此获得计分或设置权限。同部门、创建人及管理员的原有访问权限仍然有效。",
                        -1,
                      )),
                    m.session.projectId
                      ? (openBlock(),
                        createElementBlock(
                          "p",
                          shared_As,
                          "本场比赛已关联项目，仅列出同时具有该项目查看权限的员工；退出项目后自动停止访问。",
                        ))
                      : createCommentVNode("", !0),
                    S.value
                      ? (openBlock(),
                        createElementBlock("p", shared_Es, [
                          createTextVNode(toDisplayString(S.value) + " ", 1),
                          createElementVNode(
                            "button",
                            { type: "button", class: "identity-link", disabled: r.value, onClick: k },
                            "重新读取名单",
                            8,
                            shared_xs,
                          ),
                        ]))
                      : createCommentVNode("", !0),
                    r.value && !_.value
                      ? (openBlock(), createElementBlock("p", shared_Ts, "正在读取员工名单…"))
                      : createCommentVNode("", !0),
                    _.value
                      ? (openBlock(),
                        createElementBlock(
                          "fieldset",
                          { key: 3, class: "race-viewer-picker", disabled: r.value },
                          [
                            createElementVNode(
                              "legend",
                              null,
                              "可查看员工 · 已选 " + toDisplayString(u.value.length) + " 人",
                              1,
                            ),
                            createElementVNode("label", null, [
                              v[4] || (v[4] = createTextVNode("查找员工", -1)),
                              withDirectives(
                                createElementVNode(
                                  "input",
                                  {
                                    "onUpdate:modelValue": v[0] || (v[0] = (R) => (a.value = R)),
                                    type: "search",
                                    maxlength: "160",
                                    placeholder: "姓名或部门",
                                  },
                                  null,
                                  512,
                                ),
                                [[vModelText, a.value]],
                              ),
                            ]),
                            createElementVNode("div", shared_Vs, [
                              (openBlock(!0),
                              createElementBlock(
                                Fragment,
                                null,
                                renderList(
                                  b.value,
                                  (R) => (
                                    openBlock(),
                                    createElementBlock("label", { key: R.id }, [
                                      withDirectives(
                                        createElementVNode(
                                          "input",
                                          {
                                            "onUpdate:modelValue": v[1] || (v[1] = (h) => (u.value = h)),
                                            type: "checkbox",
                                            value: R.id,
                                            disabled: !R.available && !u.value.includes(R.id),
                                          },
                                          null,
                                          8,
                                          shared_Ds,
                                        ),
                                        [[vModelCheckbox, u.value]],
                                      ),
                                      createElementVNode("span", null, [
                                        createTextVNode(
                                          toDisplayString(R.displayName) + " · " + toDisplayString(R.departmentName),
                                          1,
                                        ),
                                        R.available
                                          ? createCommentVNode("", !0)
                                          : (openBlock(),
                                            createElementBlock("small", shared_Ms, "已失去查看资格，请取消勾选")),
                                      ]),
                                    ])
                                  ),
                                ),
                                128,
                              )),
                            ]),
                            b.value.length
                              ? createCommentVNode("", !0)
                              : (openBlock(), createElementBlock("p", shared_Os, "没有符合条件的员工。")),
                          ],
                          8,
                          shared_Is,
                        ))
                      : createCommentVNode("", !0),
                    createElementVNode("div", shared_Bs, [
                      createElementVNode(
                        "button",
                        {
                          type: "button",
                          class: "secondary-action",
                          disabled: r.value,
                          onClick: v[2] || (v[2] = (R) => $("close")),
                        },
                        "取消",
                        8,
                        shared_Ps,
                      ),
                      createElementVNode(
                        "button",
                        { type: "submit", class: "primary-action", disabled: r.value || !_.value },
                        toDisplayString(r.value ? "处理中…" : "保存查看权限"),
                        9,
                        shared_Fs,
                      ),
                    ]),
                  ],
                  32,
                ),
              ]),
              _: 1,
            },
            8,
            ["close-on-press-escape", "show-close"],
          )
        );
      }
    );
  },
});
const RaceViewersDialog = Z(RaceViewersDialogDefinition, [["__scopeId", "data-v-a2f1c201"]]);

export default RaceViewersDialog;
</script>
