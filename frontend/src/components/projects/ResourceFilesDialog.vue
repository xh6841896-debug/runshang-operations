<script>
/** ResourceFilesDialog 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/ResourceFilesDialog.css";
import {
  defineComponent,
  ref,
  openBlock,
  createElementBlock,
  createElementVNode,
  createTextVNode,
  withDirectives,
  Fragment,
  renderList,
  toDisplayString,
  vModelText,
  createCommentVNode,
  createVNode,
  withCtx,
  withModifiers,
  apiRequest,
  resolveComponent,
  createBlock,
  unref,
  useFormFeedback,
  resolveDirective,
  computed,
  ApiError,
  onMounted,
  onBeforeUnmount,
  normalizeClass,
  vModelRadio,
  useId,
} from "../../modules/runtime.js";
import { _ as z } from "../../modules/component-options.js";
import { u as ye } from "../../modules/operation-message.js";
import PrivateResourceImage from "./PrivateResourceImage.vue";
import {
  shared_Ye,
  shared_Qe,
  shared_Ze,
  shared_el,
  shared_ll,
  shared_tl,
  shared_al,
  shared_sl,
  shared_ol,
  shared_nl,
  shared_ul,
  shared_il,
  shared_rl,
  shared_dl,
  shared_cl,
  shared_vl,
  shared_pl,
} from "../../modules/resource-files-dialog.js";
const ResourceFilesDialogDefinition = defineComponent({
  __name: "ResourceFilesDialog",
  props: { resourceId: {}, projectId: {}, usageId: {}, canEdit: { type: Boolean }, resourceKind: {} },
  emits: ["close", "updated"],
  setup(I, { emit: $ }) {
    const b = I,
      o = $,
      y = ref([]),
      r = ref(!1),
      f = ref(!1),
      n = ref(""),
      d = ref(""),
      s = ye(),
      u = useId(),
      g = useFormFeedback(),
      a = ref(),
      w = ref(""),
      E = ref(b.resourceKind === "LECTURER" ? "讲师照片" : "资源照片"),
      q = ref(""),
      V = ref(""),
      A = ref(0),
      m = ref(),
      c = b.resourceId
        ? `/resources/${b.resourceId}/files`
        : `/projects/${b.projectId}/resource-usages/${b.usageId}/files`,
      L = computed(() => y.value.filter((_) => ["image/png", "image/jpeg"].includes(_.content_type))),
      B = computed(() => y.value.filter((_) => !["image/png", "image/jpeg"].includes(_.content_type))),
      k = computed(() =>
        m.value?.extensions.length
          ? m.value.extensions.map((_) => `.${_}`).join(",")
          : ".png,.jpg,.jpeg,.pdf,.docx,.xlsx",
      ),
      P = computed(() =>
        m.value?.available
          ? `单文件不超过 ${Number((m.value.maxBytes / 1024 / 1024).toFixed(2))} MB${m.value.maxImagePixels ? `，图片不超过 ${m.value.maxImagePixels / 1e4} 万像素` : ""}`
          : "",
      );
    function G() {
      (V.value && URL.revokeObjectURL(V.value), (V.value = ""));
    }
    async function H() {
      ((r.value = !0), (n.value = ""));
      try {
        const [_, i] = await Promise.all([apiRequest(c), apiRequest("/resource-files/policy")]);
        ((y.value = _), (m.value = i));
      } catch (_) {
        n.value = _ instanceof ApiError ? _.message : "资源文件读取失败。";
      } finally {
        r.value = !1;
      }
    }
    function se(_) {
      if ((G(), (s.value = ""), (d.value = ""), (g.errors.value = {}), (a.value = _.target.files?.[0]), !a.value))
        return;
      const i = m.value?.maxBytes || 50 * 1024 * 1024;
      if (a.value.size > i) {
        ((d.value = `文件超过 ${Number((i / 1024 / 1024).toFixed(2))} MB 限制，请缩小文件后重试。`),
          (a.value = void 0));
        return;
      }
      ((w.value = a.value.name),
        ["image/png", "image/jpeg"].includes(a.value.type)
          ? ((V.value = URL.createObjectURL(a.value)),
            (E.value = b.resourceKind === "LECTURER" ? "讲师照片" : "资源照片"))
          : (E.value = b.resourceKind === "LECTURER" ? "课件" : "文字资料"));
    }
    async function oe() {
      if (!a.value || f.value || !m.value?.available) return;
      ((f.value = !0), (d.value = ""), (n.value = ""), (s.value = ""));
      const _ = new FormData();
      (_.append("file", a.value),
        _.append("name", w.value),
        _.append("category", E.value),
        _.append("reason", q.value.trim()));
      try {
        (await apiRequest(c, { method: "POST", body: _ }),
          G(),
          (a.value = void 0),
          (w.value = ""),
          (q.value = ""),
          A.value++,
          await H(),
          (s.value = "资料已保存。"),
          o("updated"));
      } catch (i) {
        i instanceof ApiError &&
        [
          "FILE_REJECTED",
          "FILE_PROCESSING_FAILED",
          "FILE_TOO_LARGE",
          "INVALID_UPLOAD",
          "SCAN_UNAVAILABLE",
          "FILES_UNAVAILABLE",
        ].includes(i.code)
          ? (d.value = i.message)
          : (n.value = g.message(i, "上传失败，文件尚未保存。"));
      } finally {
        f.value = !1;
      }
    }
    async function Z(_) {
      n.value = "";
      try {
        const i = await apiRequest(`${c}/${_}/download`, { method: "POST" }),
          T = document.createElement("a");
        ((T.href = i.url), (T.rel = "noreferrer"), (T.referrerPolicy = "no-referrer"), T.click());
      } catch (i) {
        n.value = i instanceof ApiError ? i.message : "下载失败，请重试。";
      }
    }
    return (
      onMounted(H),
      onBeforeUnmount(G),
      (_, i) => {
        const T = resolveComponent("el-dialog"),
          ne = resolveDirective("field-errors");
        return (
          openBlock(),
          createBlock(
            T,
            {
              "model-value": !0,
              title: I.resourceKind === "LECTURER" ? "讲师照片与课件" : "资源图片与资料",
              width: "min(800px, calc(100vw - 32px))",
              "close-on-click-modal": !1,
              "close-on-press-escape": !f.value,
              "show-close": !f.value,
              onClose: i[2] || (i[2] = (h) => o("close")),
            },
            {
              default: withCtx(() => [
                n.value
                  ? (openBlock(),
                    createElementBlock("p", shared_Ye, [
                      createTextVNode(toDisplayString(n.value) + " ", 1),
                      m.value
                        ? createCommentVNode("", !0)
                        : (openBlock(),
                          createElementBlock("button", { key: 0, class: "identity-link", onClick: H }, "重试")),
                    ]))
                  : createCommentVNode("", !0),
                r.value
                  ? (openBlock(), createElementBlock("p", shared_Qe, "正在加载资料…"))
                  : (openBlock(),
                    createElementBlock(
                      Fragment,
                      { key: 2 },
                      [
                        L.value.length
                          ? (openBlock(),
                            createElementBlock("section", shared_Ze, [
                              i[3] || (i[3] = createElementVNode("h3", null, "图片", -1)),
                              createElementVNode("div", shared_el, [
                                (openBlock(!0),
                                createElementBlock(
                                  Fragment,
                                  null,
                                  renderList(
                                    L.value,
                                    (h) => (
                                      openBlock(),
                                      createElementBlock("figure", { key: h.id }, [
                                        createVNode(
                                          PrivateResourceImage,
                                          { root: unref(c), "file-id": h.id, alt: h.name },
                                          null,
                                          8,
                                          ["root", "file-id", "alt"],
                                        ),
                                        createElementVNode("figcaption", null, [
                                          createTextVNode(toDisplayString(h.name), 1),
                                          createElementVNode(
                                            "button",
                                            { class: "identity-link", onClick: (J) => Z(h.id) },
                                            "下载",
                                            8,
                                            shared_ll,
                                          ),
                                        ]),
                                      ])
                                    ),
                                  ),
                                  128,
                                )),
                              ]),
                            ]))
                          : createCommentVNode("", !0),
                        B.value.length
                          ? (openBlock(),
                            createElementBlock("section", shared_tl, [
                              createElementVNode(
                                "h3",
                                null,
                                toDisplayString(I.resourceKind === "LECTURER" ? "课件与文字资料" : "文字资料与资质"),
                                1,
                              ),
                              createElementVNode("ul", shared_al, [
                                (openBlock(!0),
                                createElementBlock(
                                  Fragment,
                                  null,
                                  renderList(
                                    B.value,
                                    (h) => (
                                      openBlock(),
                                      createElementBlock("li", { key: h.id }, [
                                        createElementVNode("div", null, [
                                          createElementVNode("strong", null, toDisplayString(h.name), 1),
                                          createElementVNode(
                                            "small",
                                            null,
                                            toDisplayString(h.category) +
                                              " · " +
                                              toDisplayString((h.size_bytes / 1024).toFixed(0)) +
                                              " KB · " +
                                              toDisplayString(new Date(h.uploaded_at).toLocaleDateString("zh-CN")),
                                            1,
                                          ),
                                        ]),
                                        createElementVNode(
                                          "button",
                                          { class: "secondary-action", onClick: (J) => Z(h.id) },
                                          "下载",
                                          8,
                                          shared_sl,
                                        ),
                                      ])
                                    ),
                                  ),
                                  128,
                                )),
                              ]),
                            ]))
                          : createCommentVNode("", !0),
                        y.value.length
                          ? createCommentVNode("", !0)
                          : (openBlock(), createElementBlock("p", shared_ol, "暂未上传图片或资料。")),
                      ],
                      64,
                    )),
                I.canEdit
                  ? withDirectives(
                      (openBlock(),
                      createElementBlock(
                        "form",
                        { key: 3, class: "identity-form resource-upload", onSubmit: withModifiers(oe, ["prevent"]) },
                        [
                          i[8] || (i[8] = createElementVNode("h3", null, "添加图片或资料", -1)),
                          m.value && !m.value.available
                            ? (openBlock(), createElementBlock("p", shared_nl, "上传未启用，预览文件不会保存。"))
                            : createCommentVNode("", !0),
                          createElementVNode(
                            "label",
                            { class: normalizeClass(["file-drop", { "file-drop-invalid": d.value }]) },
                            [
                              i[4] || (i[4] = createTextVNode("选择文件", -1)),
                              (openBlock(),
                              createElementBlock(
                                "input",
                                {
                                  key: A.value,
                                  name: "file",
                                  type: "file",
                                  accept: k.value,
                                  disabled: f.value,
                                  "aria-invalid": !!d.value,
                                  "aria-describedby": d.value ? unref(u) : void 0,
                                  required: "",
                                  onChange: se,
                                },
                                null,
                                40,
                                shared_ul,
                              )),
                              createElementVNode("small", null, [
                                createTextVNode(
                                  toDisplayString(
                                    m.value?.extensions.length
                                      ? `支持 ${m.value.extensions.join("、")}`
                                      : "图片支持 PNG / JPG，文字资料支持 PDF / Word / Excel",
                                  ),
                                  1,
                                ),
                                P.value
                                  ? (openBlock(),
                                    createElementBlock(
                                      Fragment,
                                      { key: 0 },
                                      [createTextVNode(" · " + toDisplayString(P.value), 1)],
                                      64,
                                    ))
                                  : createCommentVNode("", !0),
                              ]),
                              d.value
                                ? (openBlock(),
                                  createElementBlock(
                                    "small",
                                    { key: 0, id: unref(u), role: "alert", class: "file-upload-error" },
                                    toDisplayString(d.value),
                                    9,
                                    shared_il,
                                  ))
                                : createCommentVNode("", !0),
                            ],
                            2,
                          ),
                          V.value
                            ? (openBlock(),
                              createElementBlock("div", shared_rl, [
                                createElementVNode(
                                  "img",
                                  { src: V.value, alt: "所选图片的本地预览" },
                                  null,
                                  8,
                                  shared_dl,
                                ),
                                i[5] || (i[5] = createElementVNode("span", null, "本地预览 · 尚未上传", -1)),
                              ]))
                            : createCommentVNode("", !0),
                          a.value
                            ? (openBlock(),
                              createElementBlock(
                                Fragment,
                                { key: 2 },
                                [
                                  createElementVNode("label", null, [
                                    i[6] || (i[6] = createTextVNode("资料名称", -1)),
                                    withDirectives(
                                      createElementVNode(
                                        "input",
                                        {
                                          "onUpdate:modelValue": i[0] || (i[0] = (h) => (w.value = h)),
                                          name: "name",
                                          required: "",
                                          maxlength: "160",
                                        },
                                        null,
                                        512,
                                      ),
                                      [[vModelText, w.value]],
                                    ),
                                  ]),
                                  createElementVNode("fieldset", null, [
                                    i[7] || (i[7] = createElementVNode("legend", null, "分类", -1)),
                                    createElementVNode("div", shared_cl, [
                                      (openBlock(!0),
                                      createElementBlock(
                                        Fragment,
                                        null,
                                        renderList(
                                          I.resourceKind === "LECTURER"
                                            ? ["讲师照片", "课件", "资质证书"]
                                            : ["资源照片", "资质证书", "文字资料"],
                                          (h) => (
                                            openBlock(),
                                            createElementBlock("label", { key: h }, [
                                              withDirectives(
                                                createElementVNode(
                                                  "input",
                                                  {
                                                    "onUpdate:modelValue": i[1] || (i[1] = (J) => (E.value = J)),
                                                    name: "category",
                                                    type: "radio",
                                                    value: h,
                                                    required: "",
                                                  },
                                                  null,
                                                  8,
                                                  shared_vl,
                                                ),
                                                [[vModelRadio, E.value]],
                                              ),
                                              createTextVNode(toDisplayString(h), 1),
                                            ])
                                          ),
                                        ),
                                        128,
                                      )),
                                    ]),
                                  ]),
                                ],
                                64,
                              ))
                            : createCommentVNode("", !0),
                          createElementVNode(
                            "button",
                            { class: "primary-action", disabled: !a.value || f.value || !m.value?.available },
                            toDisplayString(f.value ? "正在扫描并保存…" : "上传资料"),
                            9,
                            shared_pl,
                          ),
                        ],
                        32,
                      )),
                      [[ne, unref(g)]],
                    )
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
const ResourceFilesDialog = z(ResourceFilesDialogDefinition, [["__scopeId", "data-v-9c2bbe8e"]]);

export default ResourceFilesDialog;
</script>
