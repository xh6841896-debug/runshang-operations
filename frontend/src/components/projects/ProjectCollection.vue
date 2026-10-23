<script>
/** ProjectCollection 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/ProjectCreateWizard.css";
import { p as ae, P as se, a as oe, b as le } from "../../modules/project-details-fields.js";
import { _ as W } from "../../modules/app-icon.js";
import { O as re } from "../../modules/owner-badge.js";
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
} from "../../modules/runtime.js";
import { _ as H } from "../../modules/component-options.js";
import { shared_we, shared_$e, shared_Te, shared_je, shared_De } from "../../modules/project-create-wizard.js";
const ProjectCollectionDefinition = defineComponent({
  __name: "ProjectCollection",
  props: { projects: {} },
  setup(M) {
    return (R, v) => {
      const h = resolveComponent("RouterLink");
      return (
        openBlock(),
        createElementBlock("ul", shared_we, [
          (openBlock(!0),
          createElementBlock(
            Fragment,
            null,
            renderList(
              M.projects,
              (l) => (
                openBlock(),
                createElementBlock("li", { key: l.id }, [
                  createVNode(
                    h,
                    { class: "project-collection-row", to: "/projects/" + l.id },
                    {
                      default: withCtx(() => [
                        createElementVNode("span", shared_$e, [
                          createVNode(W, { name: unref(ae)(l), size: 18 }, null, 8, ["name"]),
                        ]),
                        createElementVNode("span", shared_Te, [
                          createElementVNode("strong", null, toDisplayString(l.name), 1),
                          createElementVNode("span", null, [
                            createTextVNode(toDisplayString(l.code), 1),
                            v[1] || (v[1] = createElementVNode("i", null, "·", -1)),
                            createTextVNode(toDisplayString(l.snapshot.typeName), 1),
                            l.region
                              ? (openBlock(),
                                createElementBlock(
                                  Fragment,
                                  { key: 0 },
                                  [
                                    v[0] || (v[0] = createElementVNode("i", null, "·", -1)),
                                    createTextVNode(toDisplayString(l.region), 1),
                                  ],
                                  64,
                                ))
                              : createCommentVNode("", !0),
                          ]),
                        ]),
                        createElementVNode("span", shared_je, [
                          createVNode(se, { status: l.status }, null, 8, ["status"]),
                          createVNode(oe, { value: l.progress }, null, 8, ["value"]),
                        ]),
                        createElementVNode("span", shared_De, [
                          createVNode(re, { name: l.managerName }, null, 8, ["name"]),
                          createElementVNode(
                            "small",
                            null,
                            toDisplayString(l.endDate ? unref(le)(l.endDate) + " 截止" : "未设截止日期"),
                            1,
                          ),
                        ]),
                        createVNode(W, { name: "chevron", class: "collection-project-arrow", size: 16 }),
                      ]),
                      _: 2,
                    },
                    1032,
                    ["to"],
                  ),
                ])
              ),
            ),
            128,
          )),
        ])
      );
    };
  },
});
const ProjectCollection = H(ProjectCollectionDefinition, [["__scopeId", "data-v-b2f0e775"]]);

export default ProjectCollection;
</script>
