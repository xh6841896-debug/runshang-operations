<script>
/** ProjectOverviewPanel 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/ProjectDetailView.css";
import {
  defineComponent,
  openBlock,
  createElementBlock,
  Fragment,
  renderList,
  createElementVNode,
  toDisplayString,
  createCommentVNode,
  computed,
  createBlock,
  withCtx,
  unref,
  createTextVNode,
  resolveComponent,
  normalizeClass,
  createVNode,
} from "../../modules/runtime.js";
import { u as He } from "../../modules/appearance.js";
import { b as et } from "../../modules/project-details-fields.js";
import { c as Qt, m as wt } from "../../modules/project-api.js";
import { _ as be } from "../../modules/app-icon.js";
import { O as ot } from "../../modules/owner-badge.js";
import { _ as Oe } from "../../modules/component-options.js";
import { W as al, P as nl } from "../../modules/workspace-panels.js";
import ProjectStagesTimeline from "./ProjectStagesTimeline.vue";
import ProjectRiskPanel from "./ProjectRiskPanel.vue";
import {
  shared_ro,
  shared_vo,
  shared_co,
  shared_po,
  shared_mo,
  shared_yo,
  shared_fo,
  shared_ko,
  shared_bo,
  shared_go,
  shared_$o,
  shared_jo,
  shared_Co,
  shared_Io,
  shared_Eo,
  shared_wo,
  shared_xo,
  shared_So,
} from "../../modules/project-detail-view.js";
const ProjectOverviewPanelDefinition = defineComponent({
  __name: "ProjectOverviewPanel",
  props: { project: {} },
  emits: ["edit"],
  setup(i, { emit: h }) {
    const g = h,
      f = He(),
      p = computed(() => f.value === "linear");
    return (a, n) => {
      const v = resolveComponent("RouterLink");
      return (
        openBlock(),
        createElementBlock(
          "div",
          { class: normalizeClass(["project-overview-stack", { "project-overview-workspace": p.value }]) },
          [
            createElementVNode("div", shared_ro, [
              i.project.status === "DRAFT"
                ? (openBlock(),
                  createElementBlock("section", shared_vo, [
                    n[4] || (n[4] = createElementVNode("h2", null, "立项准备", -1)),
                    createElementVNode("dl", null, [
                      n[1] || (n[1] = createElementVNode("dt", null, "负责人", -1)),
                      createElementVNode("dd", null, toDisplayString(i.project.managerName), 1),
                      n[2] || (n[2] = createElementVNode("dt", null, "项目周期", -1)),
                      createElementVNode(
                        "dd",
                        null,
                        toDisplayString(unref(et)(i.project.startDate)) +
                          " 至 " +
                          toDisplayString(unref(et)(i.project.endDate)),
                        1,
                      ),
                      n[3] || (n[3] = createElementVNode("dt", null, "项目类型", -1)),
                      createElementVNode("dd", null, toDisplayString(i.project.snapshot.typeName), 1),
                    ]),
                    i.project.canManage
                      ? (openBlock(),
                        createElementBlock(
                          "button",
                          { key: 0, class: "secondary-action", onClick: n[0] || (n[0] = (y) => g("edit")) },
                          "完善项目资料",
                        ))
                      : createCommentVNode("", !0),
                    n[5] || (n[5] = createElementVNode("p", null, "资料核对后，在上方提交立项并指定确认人。", -1)),
                  ]))
                : createCommentVNode("", !0),
              ["CLOSED", "PENDING_CLOSE"].includes(i.project.status)
                ? (openBlock(),
                  createElementBlock("section", shared_co, [
                    createElementVNode(
                      "h2",
                      null,
                      toDisplayString(i.project.status === "CLOSED" ? "结项归档" : "等待结项确认"),
                      1,
                    ),
                    createVNode(
                      v,
                      { class: "primary-action", to: { query: { tab: "materials" } } },
                      { default: withCtx(() => [...(n[6] || (n[6] = [createTextVNode("查看归档材料", -1)]))]), _: 1 },
                    ),
                    createVNode(
                      v,
                      { class: "secondary-action", to: { query: { tab: "audit" } } },
                      { default: withCtx(() => [...(n[7] || (n[7] = [createTextVNode("查看项目日志", -1)]))]), _: 1 },
                    ),
                  ]))
                : createCommentVNode("", !0),
              ["ACTIVE", "PENDING_CONFIRMATION", "PENDING_CLOSE"].includes(i.project.status)
                ? (openBlock(),
                  createBlock(al, { key: i.project.id, "project-id": i.project.id }, null, 8, ["project-id"]))
                : createCommentVNode("", !0),
              i.project.status === "ACTIVE" && i.project.executionInitialized
                ? (openBlock(),
                  createElementBlock("section", shared_po, [
                    (openBlock(),
                    createBlock(ProjectRiskPanel, { key: i.project.id, "project-id": i.project.id }, null, 8, [
                      "project-id",
                    ])),
                  ]))
                : createCommentVNode("", !0),
              i.project.executionInitialized
                ? (openBlock(),
                  createElementBlock("section", shared_mo, [
                    (openBlock(),
                    createBlock(nl, { key: i.project.id, "project-id": i.project.id }, null, 8, ["project-id"])),
                    createVNode(
                      ProjectStagesTimeline,
                      { "project-id": i.project.id, "execution-initialized": i.project.executionInitialized },
                      null,
                      8,
                      ["project-id", "execution-initialized"],
                    ),
                  ]))
                : createCommentVNode("", !0),
            ]),
            createElementVNode("aside", shared_yo, [
              createElementVNode("section", shared_fo, [
                createElementVNode("header", shared_ko, [
                  createElementVNode("h2", shared_bo, [
                    createVNode(be, { name: "file", size: 17 }),
                    n[8] || (n[8] = createTextVNode("基本信息", -1)),
                  ]),
                ]),
                createElementVNode("div", shared_go, [
                  createElementVNode("p", shared_$o, toDisplayString(i.project.objective || "暂无项目介绍"), 1),
                  createElementVNode("dl", shared_jo, [
                    createElementVNode("div", null, [
                      n[9] || (n[9] = createElementVNode("dt", null, "项目类型", -1)),
                      createElementVNode("dd", null, toDisplayString(i.project.snapshot.typeName), 1),
                    ]),
                    createElementVNode("div", null, [
                      n[10] || (n[10] = createElementVNode("dt", null, "负责人", -1)),
                      createElementVNode("dd", null, [
                        createVNode(ot, { name: i.project.managerName }, null, 8, ["name"]),
                      ]),
                    ]),
                    createElementVNode("div", null, [
                      n[11] || (n[11] = createElementVNode("dt", null, "负责部门", -1)),
                      createElementVNode("dd", null, toDisplayString(i.project.departmentName || "未填写"), 1),
                    ]),
                    createElementVNode("div", null, [
                      n[12] || (n[12] = createElementVNode("dt", null, "所属区域", -1)),
                      createElementVNode("dd", null, toDisplayString(i.project.region || "未填写"), 1),
                    ]),
                    createElementVNode("div", null, [
                      n[13] || (n[13] = createElementVNode("dt", null, "委托或服务单位", -1)),
                      createElementVNode("dd", null, toDisplayString(i.project.serviceUnit || "未填写"), 1),
                    ]),
                    createElementVNode("div", null, [
                      n[14] || (n[14] = createElementVNode("dt", null, "服务对象", -1)),
                      createElementVNode("dd", null, toDisplayString(i.project.targetAudience || "未填写"), 1),
                    ]),
                    createElementVNode("div", shared_Co, [
                      n[15] || (n[15] = createElementVNode("dt", null, "项目周期", -1)),
                      createElementVNode(
                        "dd",
                        null,
                        toDisplayString(unref(et)(i.project.startDate)) +
                          " 至 " +
                          toDisplayString(unref(et)(i.project.endDate)),
                        1,
                      ),
                    ]),
                    i.project.snapshot.templateId
                      ? (openBlock(),
                        createElementBlock("div", shared_Io, [
                          n[16] || (n[16] = createElementVNode("dt", null, "历史模板", -1)),
                          createElementVNode(
                            "dd",
                            null,
                            toDisplayString(i.project.snapshot.templateName) +
                              " · V" +
                              toDisplayString(i.project.snapshot.version),
                            1,
                          ),
                        ]))
                      : createCommentVNode("", !0),
                    createElementVNode("div", null, [
                      n[17] || (n[17] = createElementVNode("dt", null, "默认确认角色", -1)),
                      createElementVNode(
                        "dd",
                        null,
                        toDisplayString(unref(Qt)[i.project.snapshot.definition.confirmationRole]),
                        1,
                      ),
                    ]),
                    createElementVNode("div", null, [
                      n[18] || (n[18] = createElementVNode("dt", null, "指定立项确认人", -1)),
                      createElementVNode("dd", null, toDisplayString(i.project.confirmerName || "尚未指定"), 1),
                    ]),
                    i.project.confirmedAt
                      ? (openBlock(),
                        createElementBlock("div", shared_Eo, [
                          n[19] || (n[19] = createElementVNode("dt", null, "立项确认时间", -1)),
                          createElementVNode(
                            "dd",
                            null,
                            toDisplayString(new Date(i.project.confirmedAt).toLocaleString("zh-CN")),
                            1,
                          ),
                        ]))
                      : createCommentVNode("", !0),
                    createElementVNode("div", shared_wo, [
                      n[20] || (n[20] = createElementVNode("dt", null, "已启用模块", -1)),
                      createElementVNode("dd", shared_xo, [
                        (openBlock(!0),
                        createElementBlock(
                          Fragment,
                          null,
                          renderList(
                            i.project.enabledModules,
                            (y) => (
                              openBlock(),
                              createElementBlock("span", { key: y }, toDisplayString(unref(wt)[y]), 1)
                            ),
                          ),
                          128,
                        )),
                        i.project.enabledModules.length
                          ? createCommentVNode("", !0)
                          : (openBlock(), createElementBlock("span", shared_So, "通用项目模块")),
                      ]),
                    ]),
                  ]),
                ]),
              ]),
            ]),
          ],
          2,
        )
      );
    };
  },
});
const ProjectOverviewPanel = Oe(ProjectOverviewPanelDefinition, [["__scopeId", "data-v-256be619"]]);

export default ProjectOverviewPanel;
</script>
