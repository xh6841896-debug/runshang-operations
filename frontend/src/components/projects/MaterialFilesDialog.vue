<script>
/** MaterialFilesDialog 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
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
  apiRequest,
} from "../../modules/runtime.js";
import { u as Te } from "../../modules/operation-message.js";
import { O as Je } from "../../modules/resource-files-dialog.js";
import {
  shared_Le,
  shared_Po,
  shared_Ro,
  shared_Mo,
  shared_Lo,
  shared_qo,
  shared_zo,
  shared_Bo,
  shared_Fo,
  shared_Go,
  shared_Jo,
  shared_Ko,
  shared_Wo,
  shared_Xo,
  shared_Ho,
  shared_Yo,
  shared_Zo,
  shared_Qo,
  shared_ei,
  shared_ti,
  shared_li,
  shared_ai,
  shared_ni,
} from "../../modules/project-detail-view.js";
const MaterialFilesDialog = defineComponent({
  __name: "MaterialFilesDialog",
  props: { projectId: {}, item: {}, canEdit: { type: Boolean } },
  emits: ["close"],
  setup(i, { emit: h }) {
    const g = useFormFeedback(),
      f = i,
      p = h,
      a = ref(),
      n = ref(),
      v = ref(!1),
      y = ref(""),
      I = Te(),
      E = ref(),
      j = ref(""),
      d = ref([]),
      $ = ref(null),
      x = ref("项目材料"),
      m = ref(""),
      k = ref("SUBMITTED"),
      c = ref(""),
      w = ref(""),
      C = ref(""),
      S = ref(""),
      R = { SUBMITTED: "已送审", FEEDBACK: "收到反馈", VOID: "已作废" },
      r = `/projects/${f.projectId}/materials/${f.item.id}`;
    async function z() {
      const [Q, B] = await Promise.all([apiRequest(`${r}/files`), shared_Le.categories()]);
      ((n.value = Q),
        (d.value = B),
        ($.value =
          Q.material.category_id ||
          B.find((ae) => ae.status === "ACTIVE" && ae.name === "过程记录")?.id ||
          B.find((ae) => ae.status === "ACTIVE")?.id ||
          null),
        (x.value = Q.material.directory_name || "项目材料"));
    }
    async function V() {
      ((v.value = !0), (y.value = ""));
      try {
        await z();
      } catch (Q) {
        y.value = g.message(Q, "文件记录读取失败。");
      } finally {
        v.value = !1;
      }
    }
    function O(Q) {
      E.value = Q.target.files?.[0];
    }
    async function A() {
      if (!n.value) return;
      const Q = n.value.material;
      ($.value === Q.category_id && x.value === Q.directory_name) ||
        (await shared_Le.save(f.projectId, f.item.id, {
          name: Q.name,
          description: Q.description,
          required: Q.required,
          categoryId: $.value,
          workId: Q.work_id,
          activityId: Q.activity_id,
          serviceId: Q.service_id,
          ownerId: Q.owner_id,
          dueDate: Q.due_date?.slice(0, 10) || null,
          directoryName: x.value,
          revision: Q.revision,
          reason: "",
        }),
        Q.revision++,
        (Q.category_id = $.value),
        (Q.directory_name = x.value));
    }
    async function _() {
      if (!v.value) {
        ((v.value = !0), (y.value = ""));
        try {
          (await A(), (I.value = "分类已保存。"));
        } catch (Q) {
          y.value = g.message(Q, "分类保存失败。");
        } finally {
          v.value = !1;
        }
      }
    }
    async function K(Q, B) {
      if (!v.value) {
        ((v.value = !0), (y.value = ""));
        try {
          (await apiRequest(`${r}${Q}`, { method: "POST", body: B }),
            (I.value = "操作已保存。"),
            await z(),
            (j.value = ""));
        } catch (ae) {
          y.value = g.message(ae, "文件操作失败。");
        } finally {
          v.value = !1;
        }
      }
    }
    async function Z() {
      if (!(!E.value || !n.value?.canUpload || v.value)) {
        ((v.value = !0), (y.value = ""));
        try {
          f.canEdit && (await A());
          const Q = new FormData();
          (Q.append("file", E.value),
            Q.append("revision", String(n.value.material.revision)),
            await apiRequest(`${r}/files`, { method: "POST", body: Q }),
            (I.value = "文件已上传。"),
            (E.value = void 0),
            a.value && (a.value.value = ""),
            await z());
        } catch (Q) {
          y.value = g.message(Q, "上传失败。");
        } finally {
          v.value = !1;
        }
      }
    }
    async function ie(Q) {
      if (!(!n.value || v.value)) {
        ((v.value = !0), (y.value = ""));
        try {
          (Q !== null && (await A()),
            await apiRequest(`${r}/final-version`, {
              method: "POST",
              body: JSON.stringify({
                versionId: Q,
                revision: n.value.material.revision,
                reason: Q === null ? j.value : "",
              }),
            }),
            (I.value = Q === null ? "已取消定稿。" : "文件已定稿。"),
            (j.value = ""),
            await z());
        } catch (B) {
          y.value = g.message(B, "定稿操作失败。");
        } finally {
          v.value = !1;
        }
      }
    }
    async function M() {
      await K(
        "/reviews",
        JSON.stringify({
          versionId: m.value,
          action: k.value,
          recipient: c.value,
          feedback: w.value,
          resolution: C.value,
          occurredOn: S.value,
          reason: k.value === "VOID" ? j.value : "",
        }),
      );
    }
    async function oe(Q) {
      if (!v.value) {
        ((v.value = !0), (y.value = ""));
        try {
          const B = await apiRequest(`${r}/files/${Q}/download`, { method: "POST" }),
            ae = document.createElement("a");
          ((ae.href = B.url), (ae.rel = "noreferrer"), (ae.referrerPolicy = "no-referrer"), ae.click());
        } catch (B) {
          y.value = g.message(B, "下载授权失败。");
        } finally {
          v.value = !1;
        }
      }
    }
    return (
      onMounted(V),
      (Q, B) => {
        const ae = resolveComponent("el-dialog"),
          le = resolveDirective("field-errors");
        return (
          openBlock(),
          createBlock(
            ae,
            {
              "model-value": !0,
              title: `${i.item.name} · 文件`,
              width: "min(800px, calc(100vw - 32px))",
              "close-on-click-modal": !1,
              "close-on-press-escape": !v.value,
              "show-close": !v.value,
              onClose: B[11] || (B[11] = (ee) => p("close")),
            },
            {
              default: withCtx(() => [
                v.value
                  ? (openBlock(), createElementBlock("p", shared_Po, "正在处理文件…"))
                  : createCommentVNode("", !0),
                y.value
                  ? (openBlock(), createElementBlock("p", shared_Ro, toDisplayString(y.value), 1))
                  : createCommentVNode("", !0),
                n.value
                  ? (openBlock(),
                    createElementBlock(
                      Fragment,
                      { key: 2 },
                      [
                        n.value.uploadEnabled
                          ? createCommentVNode("", !0)
                          : (openBlock(), createElementBlock("p", shared_Mo, "文件服务暂不可用。")),
                        n.value.canUpload
                          ? withDirectives(
                              (openBlock(),
                              createElementBlock(
                                "form",
                                { key: 1, class: "identity-form", onSubmit: withModifiers(Z, ["prevent"]) },
                                [
                                  i.canEdit
                                    ? (openBlock(),
                                      createElementBlock(
                                        Fragment,
                                        { key: 0 },
                                        [
                                          createElementVNode("div", shared_Lo, [
                                            createElementVNode("label", null, [
                                              B[13] || (B[13] = createTextVNode("类别", -1)),
                                              withDirectives(
                                                createElementVNode(
                                                  "select",
                                                  {
                                                    name: "categoryId",
                                                    "onUpdate:modelValue": B[0] || (B[0] = (ee) => ($.value = ee)),
                                                  },
                                                  [
                                                    B[12] ||
                                                      (B[12] = createElementVNode(
                                                        "option",
                                                        { value: null },
                                                        "待分类",
                                                        -1,
                                                      )),
                                                    (openBlock(!0),
                                                    createElementBlock(
                                                      Fragment,
                                                      null,
                                                      renderList(
                                                        d.value.filter(
                                                          (ee) => ee.status === "ACTIVE" || ee.id === $.value,
                                                        ),
                                                        (ee) => (
                                                          openBlock(),
                                                          createElementBlock(
                                                            "option",
                                                            { key: ee.id, value: ee.id },
                                                            toDisplayString(ee.name),
                                                            9,
                                                            shared_qo,
                                                          )
                                                        ),
                                                      ),
                                                      128,
                                                    )),
                                                  ],
                                                  512,
                                                ),
                                                [[vModelSelect, $.value]],
                                              ),
                                            ]),
                                            createElementVNode("label", null, [
                                              B[14] || (B[14] = createTextVNode("归档目录", -1)),
                                              withDirectives(
                                                createElementVNode(
                                                  "input",
                                                  {
                                                    name: "directoryName",
                                                    "onUpdate:modelValue": B[1] || (B[1] = (ee) => (x.value = ee)),
                                                    required: "",
                                                    maxlength: "100",
                                                  },
                                                  null,
                                                  512,
                                                ),
                                                [[vModelText, x.value]],
                                              ),
                                            ]),
                                          ]),
                                          createElementVNode(
                                            "button",
                                            { type: "button", class: "identity-link", disabled: v.value, onClick: _ },
                                            "保存分类",
                                            8,
                                            shared_zo,
                                          ),
                                        ],
                                        64,
                                      ))
                                    : createCommentVNode("", !0),
                                  createElementVNode("label", null, [
                                    B[15] || (B[15] = createTextVNode("文件", -1)),
                                    createElementVNode(
                                      "input",
                                      {
                                        name: "file",
                                        ref_key: "fileInput",
                                        ref: a,
                                        type: "file",
                                        required: "",
                                        disabled: !n.value.uploadEnabled,
                                        onChange: O,
                                      },
                                      null,
                                      40,
                                      shared_Bo,
                                    ),
                                  ]),
                                  createElementVNode(
                                    "button",
                                    {
                                      class: "primary-action",
                                      disabled: v.value || !n.value.uploadEnabled || !E.value,
                                    },
                                    "上传并扫描",
                                    8,
                                    shared_Fo,
                                  ),
                                ],
                                32,
                              )),
                              [[le, unref(g)]],
                            )
                          : createCommentVNode("", !0),
                        n.value.versions.length
                          ? createCommentVNode("", !0)
                          : (openBlock(), createElementBlock("p", shared_Go, "暂无文件。")),
                        createElementVNode("ul", null, [
                          (openBlock(!0),
                          createElementBlock(
                            Fragment,
                            null,
                            renderList(
                              n.value.versions,
                              (ee) => (
                                openBlock(),
                                createElementBlock("li", { key: ee.id }, [
                                  createElementVNode(
                                    "strong",
                                    null,
                                    "V" +
                                      toDisplayString(ee.version) +
                                      " · " +
                                      toDisplayString(ee.filename) +
                                      toDisplayString(
                                        n.value.material.final_version_id === ee.id ? "（当前定稿）" : "",
                                      ),
                                    1,
                                  ),
                                  createElementVNode(
                                    "p",
                                    null,
                                    toDisplayString(ee.uploadedBy) +
                                      " · " +
                                      toDisplayString(new Date(ee.uploadedAt).toLocaleString("zh-CN")) +
                                      " · " +
                                      toDisplayString(ee.sizeBytes) +
                                      " 字节",
                                    1,
                                  ),
                                  ee.description
                                    ? (openBlock(),
                                      createElementBlock("p", shared_Jo, toDisplayString(ee.description), 1))
                                    : createCommentVNode("", !0),
                                  createElementVNode("div", shared_Ko, [
                                    createElementVNode(
                                      "button",
                                      {
                                        class: "identity-link",
                                        disabled: v.value || !n.value.uploadEnabled,
                                        onClick: (ue) => oe(ee.id),
                                      },
                                      "下载",
                                      8,
                                      shared_Wo,
                                    ),
                                    i.canEdit &&
                                    !n.value.material.supplementary &&
                                    !n.value.material.final_version_id &&
                                    n.value.material.status !== "EXEMPT"
                                      ? (openBlock(),
                                        createElementBlock(
                                          "button",
                                          {
                                            key: 0,
                                            class: "identity-link",
                                            disabled: v.value,
                                            onClick: (ue) => ie(ee.id),
                                          },
                                          "将此版定稿",
                                          8,
                                          shared_Xo,
                                        ))
                                      : createCommentVNode("", !0),
                                  ]),
                                ])
                              ),
                            ),
                            128,
                          )),
                        ]),
                        i.canEdit && !n.value.material.supplementary && n.value.material.final_version_id
                          ? (openBlock(),
                            createElementBlock("details", shared_Ho, [
                              B[16] || (B[16] = createElementVNode("summary", null, "取消定稿", -1)),
                              createVNode(
                                Je,
                                {
                                  modelValue: j.value,
                                  "onUpdate:modelValue": B[2] || (B[2] = (ee) => (j.value = ee)),
                                  options: ["更新文件", "更正定稿版本", "重新核对"],
                                },
                                null,
                                8,
                                ["modelValue"],
                              ),
                              createElementVNode(
                                "button",
                                {
                                  class: "secondary-action",
                                  disabled: v.value,
                                  onClick: B[3] || (B[3] = (ee) => ie(null)),
                                },
                                "取消当前定稿",
                                8,
                                shared_Yo,
                              ),
                            ]))
                          : createCommentVNode("", !0),
                        i.canEdit &&
                        !n.value.material.supplementary &&
                        !n.value.material.final_version_id &&
                        n.value.versions.length &&
                        n.value.material.status !== "EXEMPT"
                          ? (openBlock(),
                            createElementBlock("details", shared_Zo, [
                              B[25] || (B[25] = createElementVNode("summary", null, "线下送审与反馈", -1)),
                              withDirectives(
                                (openBlock(),
                                createElementBlock(
                                  "form",
                                  { class: "identity-form", onSubmit: withModifiers(M, ["prevent"]) },
                                  [
                                    createElementVNode("label", null, [
                                      B[18] || (B[18] = createTextVNode("版本", -1)),
                                      withDirectives(
                                        createElementVNode(
                                          "select",
                                          {
                                            name: "versionId",
                                            "onUpdate:modelValue": B[4] || (B[4] = (ee) => (m.value = ee)),
                                            required: "",
                                          },
                                          [
                                            B[17] ||
                                              (B[17] = createElementVNode(
                                                "option",
                                                { value: "", disabled: "" },
                                                "请选择版本",
                                                -1,
                                              )),
                                            (openBlock(!0),
                                            createElementBlock(
                                              Fragment,
                                              null,
                                              renderList(
                                                n.value.versions,
                                                (ee) => (
                                                  openBlock(),
                                                  createElementBlock(
                                                    "option",
                                                    { key: ee.id, value: ee.id },
                                                    "V" +
                                                      toDisplayString(ee.version) +
                                                      " · " +
                                                      toDisplayString(ee.filename),
                                                    9,
                                                    shared_Qo,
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
                                    createElementVNode("label", null, [
                                      B[20] || (B[20] = createTextVNode("操作", -1)),
                                      withDirectives(
                                        createElementVNode(
                                          "select",
                                          {
                                            name: "action",
                                            "onUpdate:modelValue": B[5] || (B[5] = (ee) => (k.value = ee)),
                                          },
                                          [
                                            ...(B[19] ||
                                              (B[19] = [
                                                createElementVNode("option", { value: "SUBMITTED" }, "登记送审", -1),
                                                createElementVNode("option", { value: "FEEDBACK" }, "登记反馈", -1),
                                                createElementVNode("option", { value: "VOID" }, "作废版本", -1),
                                              ])),
                                          ],
                                          512,
                                        ),
                                        [[vModelSelect, k.value]],
                                      ),
                                    ]),
                                    createElementVNode("label", null, [
                                      B[21] || (B[21] = createTextVNode("发生日期", -1)),
                                      withDirectives(
                                        createElementVNode(
                                          "input",
                                          {
                                            name: "occurredOn",
                                            "onUpdate:modelValue": B[6] || (B[6] = (ee) => (S.value = ee)),
                                            type: "date",
                                            required: "",
                                          },
                                          null,
                                          512,
                                        ),
                                        [[vModelText, S.value]],
                                      ),
                                    ]),
                                    createElementVNode("label", null, [
                                      B[22] || (B[22] = createTextVNode("接收单位", -1)),
                                      withDirectives(
                                        createElementVNode(
                                          "input",
                                          {
                                            name: "recipient",
                                            "onUpdate:modelValue": B[7] || (B[7] = (ee) => (c.value = ee)),
                                            required: k.value === "SUBMITTED",
                                            maxlength: "200",
                                          },
                                          null,
                                          8,
                                          shared_ei,
                                        ),
                                        [[vModelText, c.value]],
                                      ),
                                    ]),
                                    createElementVNode("label", null, [
                                      B[23] || (B[23] = createTextVNode("反馈意见", -1)),
                                      withDirectives(
                                        createElementVNode(
                                          "textarea",
                                          {
                                            name: "feedback",
                                            "onUpdate:modelValue": B[8] || (B[8] = (ee) => (w.value = ee)),
                                            required: k.value === "FEEDBACK",
                                            maxlength: "3000",
                                          },
                                          null,
                                          8,
                                          shared_ti,
                                        ),
                                        [[vModelText, w.value]],
                                      ),
                                    ]),
                                    createElementVNode("label", null, [
                                      B[24] || (B[24] = createTextVNode("处理结果", -1)),
                                      withDirectives(
                                        createElementVNode(
                                          "textarea",
                                          {
                                            name: "resolution",
                                            "onUpdate:modelValue": B[9] || (B[9] = (ee) => (C.value = ee)),
                                            required: k.value === "FEEDBACK",
                                            maxlength: "3000",
                                          },
                                          null,
                                          8,
                                          shared_li,
                                        ),
                                        [[vModelText, C.value]],
                                      ),
                                    ]),
                                    k.value === "VOID"
                                      ? (openBlock(),
                                        createBlock(
                                          Je,
                                          {
                                            key: 0,
                                            modelValue: j.value,
                                            "onUpdate:modelValue": B[10] || (B[10] = (ee) => (j.value = ee)),
                                            options: ["文件内容有误", "重复文件", "已替换版本"],
                                          },
                                          null,
                                          8,
                                          ["modelValue"],
                                        ))
                                      : createCommentVNode("", !0),
                                    createElementVNode(
                                      "button",
                                      { class: "primary-action", disabled: v.value },
                                      "保存送审记录",
                                      8,
                                      shared_ai,
                                    ),
                                  ],
                                  32,
                                )),
                                [[le, unref(g)]],
                              ),
                            ]))
                          : createCommentVNode("", !0),
                        n.value.reviews.length
                          ? (openBlock(),
                            createElementBlock("details", shared_ni, [
                              B[26] || (B[26] = createElementVNode("summary", null, "送审历史", -1)),
                              createElementVNode("ul", null, [
                                (openBlock(!0),
                                createElementBlock(
                                  Fragment,
                                  null,
                                  renderList(
                                    n.value.reviews,
                                    (ee) => (
                                      openBlock(),
                                      createElementBlock("li", { key: ee.id }, [
                                        createTextVNode(
                                          toDisplayString(ee.occurredOn) +
                                            " · " +
                                            toDisplayString(R[ee.action] || ee.action) +
                                            " · " +
                                            toDisplayString(ee.recipient) +
                                            " · " +
                                            toDisplayString(ee.actorName),
                                          1,
                                        ),
                                        createElementVNode(
                                          "p",
                                          null,
                                          toDisplayString(ee.feedback) + " " + toDisplayString(ee.resolution),
                                          1,
                                        ),
                                      ])
                                    ),
                                  ),
                                  128,
                                )),
                              ]),
                            ]))
                          : createCommentVNode("", !0),
                      ],
                      64,
                    ))
                  : createCommentVNode("", !0),
              ]),
              _: 1,
            },
            8,
            ["title", "close-on-press-escape", "show-close"],
          )
        );
      }
    );
  },
});

export default MaterialFilesDialog;
</script>
