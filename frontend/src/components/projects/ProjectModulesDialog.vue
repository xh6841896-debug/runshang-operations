<script>
/** ProjectModulesDialog 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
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
  createBlock,
  withCtx,
  withDirectives,
  unref,
  withModifiers,
  createTextVNode,
  vModelCheckbox,
  useFormFeedback,
  resolveComponent,
  resolveDirective,
  apiRequest,
} from "../../modules/runtime.js";
import { m as wt } from "../../modules/project-api.js";
import { shared_Fp, shared_Gp, shared_Jp } from "../../modules/project-detail-view.js";
const ProjectModulesDialog = defineComponent({
  __name: "ProjectModulesDialog",
  props: { project: {} },
  emits: ["close", "saved"],
  setup(i, { emit: h }) {
    const g = useFormFeedback(),
      f = i,
      p = h,
      a = ref([...f.project.enabledModules]),
      n = ref(""),
      v = ref(!1),
      y = ref("");
    async function I() {
      if (!v.value) {
        ((v.value = !0), (y.value = ""));
        try {
          (await apiRequest(`/projects/${f.project.id}/modules`, {
            method: "PUT",
            body: JSON.stringify({ modules: a.value, revision: f.project.revision, reason: n.value }),
          }),
            p("saved"));
        } catch (E) {
          y.value = g.message(E, "模块调整失败。");
        } finally {
          v.value = !1;
        }
      }
    }
    return (E, j) => {
      const d = resolveComponent("el-dialog"),
        $ = resolveDirective("field-errors");
      return (
        openBlock(),
        createBlock(
          d,
          {
            "model-value": !0,
            title: "调整当前项目模块",
            width: "min(560px, calc(100vw - 32px))",
            "close-on-click-modal": !1,
            "close-on-press-escape": !v.value,
            "show-close": !v.value,
            onClose: j[1] || (j[1] = (x) => p("close")),
          },
          {
            default: withCtx(() => [
              withDirectives(
                (openBlock(),
                createElementBlock(
                  "form",
                  { class: "identity-form", onSubmit: withModifiers(I, ["prevent"]) },
                  [
                    y.value
                      ? (openBlock(), createElementBlock("p", shared_Fp, toDisplayString(y.value), 1))
                      : createCommentVNode("", !0),
                    (openBlock(!0),
                    createElementBlock(
                      Fragment,
                      null,
                      renderList(
                        unref(wt),
                        (x, m) => (
                          openBlock(),
                          createElementBlock("label", { key: m, class: "project-check" }, [
                            withDirectives(
                              createElementVNode(
                                "input",
                                {
                                  name: "modules",
                                  "onUpdate:modelValue": j[0] || (j[0] = (k) => (a.value = k)),
                                  type: "checkbox",
                                  value: m,
                                },
                                null,
                                8,
                                shared_Gp,
                              ),
                              [[vModelCheckbox, a.value]],
                            ),
                            createTextVNode(toDisplayString(x), 1),
                          ])
                        ),
                      ),
                      128,
                    )),
                    createElementVNode(
                      "button",
                      { class: "primary-action", disabled: v.value },
                      "保存项目模块",
                      8,
                      shared_Jp,
                    ),
                  ],
                  32,
                )),
                [[$, unref(g)]],
              ),
            ]),
            _: 1,
          },
          8,
          ["close-on-press-escape", "show-close"],
        )
      );
    };
  },
});

export default ProjectModulesDialog;
</script>
