<script>
/** ResourceFields 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/ResourcePicker.css";
import {
  defineComponent,
  useModel,
  openBlock,
  createElementBlock,
  Fragment,
  createElementVNode,
  createTextVNode,
  withDirectives,
  vModelText,
  renderList,
  vModelRadio,
  toDisplayString,
  normalizeClass,
  createVNode,
  createCommentVNode,
  vModelSelect,
  vModelCheckbox,
  mergeModels,
  computed,
} from "../../modules/runtime.js";
import { R as pe } from "../../modules/region-picker.js";
import { _ as Z } from "../../modules/component-options.js";
import {
  shared_ke,
  shared_be,
  shared_ge,
  shared_Ve,
  shared_Ee,
  shared_xe,
  shared_Ce,
  shared_Re,
  shared_Ue,
  shared_Te,
  shared_we,
  shared_Ie,
} from "../../modules/resource-picker.js";
const ResourceFieldsDefinition = defineComponent({
  __name: "ResourceFields",
  props: mergeModels({ kind: {} }, { modelValue: { required: !0 }, modelModifiers: {} }),
  emits: ["update:modelValue"],
  setup(n) {
    const a = useModel(n, "modelValue"),
      f = computed({
        get: () => a.value.profile.industry || a.value.profile.resourceType,
        set: (T) => {
          a.value.profile.industry = T;
        },
      });
    return (T, e) => (
      openBlock(),
      createElementBlock(
        Fragment,
        null,
        [
          createElementVNode("div", shared_ke, [
            createElementVNode("label", null, [
              e[13] || (e[13] = createTextVNode("名称", -1)),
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
            n.kind === "LECTURER"
              ? (openBlock(),
                createElementBlock("fieldset", shared_be, [
                  e[14] || (e[14] = createElementVNode("legend", null, "讲师类型 *", -1)),
                  createElementVNode("div", shared_ge, [
                    (openBlock(),
                    createElementBlock(
                      Fragment,
                      null,
                      renderList(["个人", "机构"], (t) =>
                        createElementVNode("label", { key: t }, [
                          withDirectives(
                            createElementVNode(
                              "input",
                              {
                                name: "profile.resourceType",
                                "onUpdate:modelValue": e[1] || (e[1] = (w) => (a.value.profile.resourceType = w)),
                                type: "radio",
                                value: t,
                                required: "",
                              },
                              null,
                              8,
                              shared_Ve,
                            ),
                            [[vModelRadio, a.value.profile.resourceType]],
                          ),
                          createTextVNode(toDisplayString(t), 1),
                        ]),
                      ),
                      64,
                    )),
                  ]),
                ]))
              : n.kind === "ENTERPRISE"
                ? (openBlock(),
                  createElementBlock("label", shared_Ee, [
                    e[15] || (e[15] = createTextVNode("行业 / 资源类型", -1)),
                    withDirectives(
                      createElementVNode(
                        "input",
                        {
                          name: "profile.industry",
                          "onUpdate:modelValue": e[2] || (e[2] = (t) => (f.value = t)),
                          maxlength: "100",
                        },
                        null,
                        512,
                      ),
                      [[vModelText, f.value]],
                    ),
                  ]))
                : (openBlock(),
                  createElementBlock("label", shared_xe, [
                    e[16] || (e[16] = createTextVNode("资源类型", -1)),
                    withDirectives(
                      createElementVNode(
                        "input",
                        {
                          name: "profile.resourceType",
                          "onUpdate:modelValue": e[3] || (e[3] = (t) => (a.value.profile.resourceType = t)),
                          required: n.kind === "VENUE",
                          maxlength: "30",
                          placeholder: n.kind === "VENUE" ? "例如：培训教室、会议室" : "",
                        },
                        null,
                        8,
                        shared_Ce,
                      ),
                      [[vModelText, a.value.profile.resourceType]],
                    ),
                  ])),
            createElementVNode(
              "label",
              { class: normalizeClass({ "full-width": n.kind !== "VENUE" }) },
              [
                e[17] || (e[17] = createTextVNode("地区", -1)),
                createVNode(
                  pe,
                  {
                    name: "region",
                    modelValue: a.value.region,
                    "onUpdate:modelValue": e[4] || (e[4] = (t) => (a.value.region = t)),
                  },
                  null,
                  8,
                  ["modelValue"],
                ),
              ],
              2,
            ),
            n.kind === "VENUE"
              ? (openBlock(),
                createElementBlock("label", shared_Re, [
                  e[18] || (e[18] = createTextVNode("场地地址", -1)),
                  withDirectives(
                    createElementVNode(
                      "input",
                      {
                        name: "profile.address",
                        "onUpdate:modelValue": e[5] || (e[5] = (t) => (a.value.profile.address = t)),
                        required: "",
                        maxlength: "500",
                      },
                      null,
                      512,
                    ),
                    [[vModelText, a.value.profile.address]],
                  ),
                ]))
              : createCommentVNode("", !0),
            createElementVNode("label", null, [
              e[19] || (e[19] = createTextVNode("联系人", -1)),
              withDirectives(
                createElementVNode(
                  "input",
                  {
                    name: "profile.contact",
                    "onUpdate:modelValue": e[6] || (e[6] = (t) => (a.value.profile.contact = t)),
                    maxlength: "100",
                  },
                  null,
                  512,
                ),
                [[vModelText, a.value.profile.contact]],
              ),
            ]),
            createElementVNode("label", null, [
              e[20] || (e[20] = createTextVNode("联系电话", -1)),
              withDirectives(
                createElementVNode(
                  "input",
                  {
                    name: "profile.phone",
                    "onUpdate:modelValue": e[7] || (e[7] = (t) => (a.value.profile.phone = t)),
                    maxlength: "40",
                  },
                  null,
                  512,
                ),
                [[vModelText, a.value.profile.phone]],
              ),
            ]),
          ]),
          createElementVNode("div", shared_Ue, [
            ["LECTURER", "PARTNER"].includes(n.kind)
              ? (openBlock(),
                createElementBlock("label", shared_Te, [
                  e[21] || (e[21] = createTextVNode("擅长领域 / 服务能力", -1)),
                  withDirectives(
                    createElementVNode(
                      "textarea",
                      {
                        name: "profile.expertise",
                        "onUpdate:modelValue": e[8] || (e[8] = (t) => (a.value.profile.expertise = t)),
                        maxlength: "1000",
                      },
                      null,
                      512,
                    ),
                    [[vModelText, a.value.profile.expertise]],
                  ),
                ]))
              : createCommentVNode("", !0),
            n.kind === "VENUE"
              ? (openBlock(),
                createElementBlock(
                  Fragment,
                  { key: 1 },
                  [
                    createElementVNode("label", null, [
                      e[22] || (e[22] = createTextVNode("容纳人数", -1)),
                      withDirectives(
                        createElementVNode(
                          "input",
                          {
                            name: "profile.capacity",
                            "onUpdate:modelValue": e[9] || (e[9] = (t) => (a.value.profile.capacity = t)),
                            type: "number",
                            min: "0",
                            max: "100000",
                          },
                          null,
                          512,
                        ),
                        [[vModelText, a.value.profile.capacity, void 0, { number: !0 }]],
                      ),
                    ]),
                    createElementVNode("label", shared_we, [
                      e[23] || (e[23] = createTextVNode("设施及适用活动", -1)),
                      withDirectives(
                        createElementVNode(
                          "textarea",
                          {
                            name: "profile.facilities",
                            "onUpdate:modelValue": e[10] || (e[10] = (t) => (a.value.profile.facilities = t)),
                            maxlength: "1000",
                          },
                          null,
                          512,
                        ),
                        [[vModelText, a.value.profile.facilities]],
                      ),
                    ]),
                  ],
                  64,
                ))
              : createCommentVNode("", !0),
            createElementVNode("label", null, [
              e[25] || (e[25] = createTextVNode("使用状态", -1)),
              withDirectives(
                createElementVNode(
                  "select",
                  { name: "status", "onUpdate:modelValue": e[11] || (e[11] = (t) => (a.value.status = t)) },
                  [
                    ...(e[24] ||
                      (e[24] = [
                        createElementVNode("option", { value: "ACTIVE" }, "启用", -1),
                        createElementVNode("option", { value: "DISABLED" }, "停用", -1),
                      ])),
                  ],
                  512,
                ),
                [[vModelSelect, a.value.status]],
              ),
            ]),
          ]),
          n.kind === "ENTERPRISE"
            ? (openBlock(),
              createElementBlock("label", shared_Ie, [
                withDirectives(
                  createElementVNode(
                    "input",
                    {
                      name: "duplicateReviewed",
                      "onUpdate:modelValue": e[12] || (e[12] = (t) => (a.value.duplicateReviewed = t)),
                      type: "checkbox",
                    },
                    null,
                    512,
                  ),
                  [[vModelCheckbox, a.value.duplicateReviewed]],
                ),
                e[26] || (e[26] = createTextVNode("已核对相似名称和地区，确认保留此企业", -1)),
              ]))
            : createCommentVNode("", !0),
        ],
        64,
      )
    );
  },
});
const ResourceFields = Z(ResourceFieldsDefinition, [["__scopeId", "data-v-16441ea8"]]);

export default ResourceFields;
</script>
