<script>
/** 项目基础字段共用原校验；首次创建折叠非必填资料，编辑及立项仍展示完整字段。 */
import "../../styles/online/ProjectDetailsFields.css";
import {
  defineComponent,
  openBlock,
  createElementBlock,
  createElementVNode,
  toDisplayString,
  createTextVNode,
  unref,
  useModel,
  Fragment,
  withDirectives,
  vModelText,
  renderList,
  vModelSelect,
  createVNode,
  withCtx,
  createBlock,
  createCommentVNode,
  mergeModels,
} from "../../modules/runtime.js";
// 负责人使用选择器包住选项；恢复源码中的两个别名原先相反，会导致下拉无法正常渲染。
import { a as k, E as M, R as S } from "../../modules/region-picker.js";
import { shared_$, shared_q, shared_O, shared_A, shared_R, shared_z } from "../../modules/project-details-fields.js";
const ProjectDetailsFields = defineComponent({
  __name: "ProjectDetailsFields",
  props: mergeModels(
    { options: {}, editing: { type: Boolean }, initiation: { type: Boolean }, compact: { type: Boolean } },
    { modelValue: { required: !0 }, modelModifiers: {} },
  ),
  emits: ["update:modelValue"],
  setup(l) {
    const a = useModel(l, "modelValue");
    function fieldGroups(children) {
      return l.compact ? [
        ...children.slice(0, 2),
        createElementVNode("details", { class: "project-optional-fields" }, [
          createElementVNode("summary", null, "补充项目资料（可稍后填写）"),
          createElementVNode("div", { class: "identity-fields" }, children.slice(2)),
        ]),
      ] : children;
    }
    return (r, e) => (
      openBlock(),
      createElementBlock(
        Fragment,
        null,
        [
          createElementVNode("label", null, [
            e[8] || (e[8] = createTextVNode("项目名称", -1)),
            withDirectives(
              createElementVNode(
                "input",
                {
                  name: "name",
                  "onUpdate:modelValue": e[0] || (e[0] = (t) => (a.value.name = t)),
                  required: "",
                  maxlength: "160",
                },
                null,
                512,
              ),
              [[vModelText, a.value.name]],
            ),
          ]),
          createElementVNode("div", shared_$, fieldGroups([
            createElementVNode("label", null, [
              e[10] || (e[10] = createTextVNode("所属部门", -1)),
              withDirectives(
                createElementVNode(
                  "select",
                  {
                    name: "departmentId",
                    "onUpdate:modelValue": e[1] || (e[1] = (t) => (a.value.departmentId = t)),
                    required: "",
                    disabled: l.initiation || !l.options.administrator,
                  },
                  [
                    e[9] || (e[9] = createElementVNode("option", { value: "" }, "请选择部门", -1)),
                    (openBlock(!0),
                    createElementBlock(
                      Fragment,
                      null,
                      renderList(
                        l.options.departments,
                        (t) => (
                          openBlock(),
                          createElementBlock("option", { key: t.id, value: t.id }, toDisplayString(t.name), 9, shared_O)
                        ),
                      ),
                      128,
                    )),
                  ],
                  8,
                  shared_q,
                ),
                [[vModelSelect, a.value.departmentId]],
              ),
            ]),
            createElementVNode("label", null, [
              e[11] || (e[11] = createTextVNode("项目负责人", -1)),
              createVNode(
                unref(M),
                {
                  filterable: "",
                  "aria-label": "项目负责人",
                  name: "managerId",
                  modelValue: a.value.managerId,
                  "onUpdate:modelValue": e[2] || (e[2] = (t) => (a.value.managerId = t)),
                  required: "",
                  disabled: l.initiation || (!l.editing && !l.options.administrator),
                },
                {
                  default: withCtx(() => [
                    (openBlock(!0),
                    createElementBlock(
                      Fragment,
                      null,
                      renderList(
                        l.options.employees.filter((t) => t.canManage),
                        (t) => (
                          openBlock(),
                          createBlock(
                            unref(k),
                            {
                              key: t.id,
                              value: t.id,
                              label:
                                t.displayName +
                                " · " +
                                (l.options.departments.find((D) => D.id === t.departmentId)?.name || ""),
                            },
                            null,
                            8,
                            ["value", "label"],
                          )
                        ),
                      ),
                      128,
                    )),
                  ]),
                  _: 1,
                },
                8,
                ["modelValue", "disabled"],
              ),
              l.editing
                ? (openBlock(),
                  createElementBlock("small", shared_A, "转交后，原负责人保留普通成员身份，管理职责撤销。"))
                : createCommentVNode("", !0),
            ]),
            createElementVNode("label", null, [
              e[12] || (e[12] = createTextVNode("委托或服务单位", -1)),
              withDirectives(
                createElementVNode(
                  "input",
                  {
                    name: "serviceUnit",
                    "onUpdate:modelValue": e[3] || (e[3] = (t) => (a.value.serviceUnit = t)),
                    maxlength: "200",
                  },
                  null,
                  512,
                ),
                [[vModelText, a.value.serviceUnit]],
              ),
            ]),
            createElementVNode("label", null, [
              e[13] || (e[13] = createTextVNode("所属区域", -1)),
              createVNode(
                S,
                {
                  name: "region",
                  modelValue: a.value.region,
                  "onUpdate:modelValue": e[4] || (e[4] = (t) => (a.value.region = t)),
                },
                null,
                8,
                ["modelValue"],
              ),
            ]),
            createElementVNode("label", null, [
              e[14] || (e[14] = createTextVNode("计划开始时间", -1)),
              withDirectives(
                createElementVNode(
                  "input",
                  {
                    name: "startDate",
                    "onUpdate:modelValue": e[5] || (e[5] = (t) => (a.value.startDate = t)),
                    type: "datetime-local",
                    step: "60",
                  },
                  null,
                  512,
                ),
                [[vModelText, a.value.startDate]],
              ),
            ]),
            createElementVNode("label", null, [
              e[15] || (e[15] = createTextVNode("计划结束时间", -1)),
              withDirectives(
                createElementVNode(
                  "input",
                  {
                    name: "endDate",
                    "onUpdate:modelValue": e[6] || (e[6] = (t) => (a.value.endDate = t)),
                    type: "datetime-local",
                    step: "60",
                    min: a.value.startDate || void 0,
                  },
                  null,
                  8,
                  shared_R,
                ),
                [[vModelText, a.value.endDate]],
              ),
            ]),
            createElementVNode("label", shared_z, [
              e[16] || (e[16] = createTextVNode("项目目标", -1)),
              withDirectives(
                createElementVNode(
                  "textarea",
                  {
                    name: "objective",
                    "onUpdate:modelValue": e[7] || (e[7] = (t) => (a.value.objective = t)),
                    maxlength: "3000",
                    rows: "3",
                  },
                  null,
                  512,
                ),
                [[vModelText, a.value.objective]],
              ),
            ]),
          ])),
        ],
        64,
      )
    );
  },
});

export default ProjectDetailsFields;
</script>
