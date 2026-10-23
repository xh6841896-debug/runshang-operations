<script>
/** RacePreflightPanel 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/RaceControlView.css";
import {
  defineComponent,
  createElementBlock,
  createElementVNode,
  createCommentVNode,
  Fragment,
  renderList,
  openBlock,
  toDisplayString,
  createTextVNode,
  ref,
  watch,
  withModifiers,
  createVNode,
  withCtx,
  withDirectives,
  vModelText,
  vModelSelect,
  appPath,
} from "../../modules/runtime.js";
import { d as j, r as V } from "../../modules/race-api.js";
import { _ as $e, R as Re } from "../../modules/race-output.js";
import { _ as Z } from "../../modules/component-options.js";
import {
  shared_Pe,
  shared_Fe,
  shared_qe,
  shared_je,
  shared_ze,
  shared_We,
  shared_Ye,
  shared_Qe,
  shared_Ge,
  shared_Xe,
  shared_He,
  shared_Je,
  shared_Ke,
  shared_Ze,
  shared_es,
  shared_ss,
  shared_as,
  shared_ts,
  shared_ns,
  shared_ls,
  shared_os,
} from "../../modules/race-control-view.js";
const RacePreflightPanelDefinition = defineComponent({
  __name: "RacePreflightPanel",
  props: { session: {}, backgrounds: {}, disabled: { type: Boolean } },
  emits: ["busy", "saved"],
  setup(m, { emit: U }) {
    const f = m,
      $ = U,
      _ = [
        { key: "left", name: "1号屏" },
        { key: "right", name: "3号屏" },
      ],
      u = ref({ left: { ...(f.session.state.leftLayout || j()) }, right: { ...(f.session.state.rightLayout || j()) } }),
      a = ref(f.session.revision),
      r = ref(!1),
      S = ref(!1),
      b = ref(""),
      k = ref("");
    watch(
      () => f.session.revision,
      () => {
        r.value ||
          ((u.value = {
            left: { ...(f.session.state.leftLayout || j()) },
            right: { ...(f.session.state.rightLayout || j()) },
          }),
          (a.value = f.session.revision));
      },
    );
    function d(R, h = !1) {
      const c = new URL(appPath(`race-display/${f.session.id}`), location.origin);
      return (c.searchParams.set("screen", R), h && c.searchParams.set("calibrate", "1"), c.href);
    }
    async function n(R) {
      try {
        (await navigator.clipboard.writeText(d(R)), (b.value = "地址已复制，请在播放电脑新窗口打开。"));
      } catch {
        b.value = "自动复制不可用，请选中地址手动复制。";
      }
    }
    async function v() {
      if (!(f.disabled || S.value)) {
        ((S.value = !0), $("busy", !0), (b.value = ""), (k.value = ""));
        try {
          const R = await V.layouts(f.session.id, a.value, u.value.left, u.value.right);
          ((r.value = !1),
            (a.value = R.revision),
            $("saved", R),
            (b.value = "屏幕布局已保存，两个播放窗口会自动读取。"));
        } catch (R) {
          k.value = R instanceof Error ? R.message : "保存失败";
        } finally {
          ((S.value = !1), $("busy", !1));
        }
      }
    }
    function L() {
      ((k.value = ""),
        (u.value = {
          left: { ...(f.session.state.leftLayout || j()) },
          right: { ...(f.session.state.rightLayout || j()) },
        }),
        (a.value = f.session.revision),
        (r.value = !1),
        (b.value = "已读取当前布局。"));
    }
    return (R, h) => (
      openBlock(),
      createElementBlock("section", shared_Pe, [
        h[11] ||
          (h[11] = createElementVNode(
            "div",
            { class: "race-section-heading" },
            [
              createElementVNode("div", null, [
                createElementVNode("h2", null, "屏幕管理"),
                createElementVNode(
                  "p",
                  { class: "race-help" },
                  "同一播放电脑分别用两个窗口打开，拖到对应屏幕后全屏。两屏共用成绩，布局各自保存。",
                ),
              ]),
            ],
            -1,
          )),
        k.value
          ? (openBlock(), createElementBlock("p", shared_Fe, toDisplayString(k.value), 1))
          : createCommentVNode("", !0),
        b.value
          ? (openBlock(), createElementBlock("p", shared_qe, toDisplayString(b.value), 1))
          : createCommentVNode("", !0),
        createElementVNode(
          "form",
          {
            onSubmit: withModifiers(v, ["prevent"]),
            onInput: h[1] || (h[1] = (c) => (r.value = !0)),
            onChange: h[2] || (h[2] = (c) => (r.value = !0)),
          },
          [
            createElementVNode("div", shared_je, [
              (openBlock(),
              createElementBlock(
                Fragment,
                null,
                renderList(_, (c) =>
                  createElementVNode("article", { key: c.key, class: "race-output-card" }, [
                    createElementVNode("header", null, [
                      createElementVNode("h3", null, toDisplayString(c.name), 1),
                      createElementVNode(
                        "span",
                        null,
                        toDisplayString(u.value[c.key].width) + " × " + toDisplayString(u.value[c.key].height),
                        1,
                      ),
                    ]),
                    createVNode(
                      Re,
                      { screen: c.key, layout: u.value[c.key] },
                      {
                        default: withCtx(() => [
                          createVNode(
                            $e,
                            {
                              screen: c.key,
                              state: m.session.state,
                              name: m.session.name,
                              backgrounds: m.backgrounds,
                              revision: m.session.revision,
                            },
                            null,
                            8,
                            ["screen", "state", "name", "backgrounds", "revision"],
                          ),
                        ]),
                        _: 2,
                      },
                      1032,
                      ["screen", "layout"],
                    ),
                    createElementVNode("label", shared_ze, [
                      h[3] || (h[3] = createTextVNode("独立播放地址", -1)),
                      createElementVNode(
                        "input",
                        { readonly: "", value: d(c.key), onFocus: h[0] || (h[0] = (C) => C.target.select()) },
                        null,
                        40,
                        shared_We,
                      ),
                    ]),
                    createElementVNode("div", shared_Ye, [
                      createElementVNode(
                        "button",
                        { type: "button", class: "secondary-action", onClick: (C) => n(c.key) },
                        "复制地址",
                        8,
                        shared_Qe,
                      ),
                      createElementVNode(
                        "a",
                        { class: "primary-action", href: d(c.key), target: "_blank", rel: "noopener" },
                        "打开" + toDisplayString(c.name),
                        9,
                        shared_Ge,
                      ),
                      createElementVNode(
                        "a",
                        { class: "identity-link", href: d(c.key, !0), target: "_blank", rel: "noopener" },
                        "校准",
                        8,
                        shared_Xe,
                      ),
                    ]),
                    createElementVNode(
                      "fieldset",
                      { disabled: m.disabled || S.value },
                      [
                        createElementVNode("legend", null, toDisplayString(c.name) + "布局", 1),
                        createElementVNode("label", null, [
                          h[4] || (h[4] = createTextVNode("宽度（像素）", -1)),
                          withDirectives(
                            createElementVNode(
                              "input",
                              {
                                "onUpdate:modelValue": (C) => (u.value[c.key].width = C),
                                type: "number",
                                min: "320",
                                max: "16384",
                                required: "",
                              },
                              null,
                              8,
                              shared_Je,
                            ),
                            [[vModelText, u.value[c.key].width, void 0, { number: !0 }]],
                          ),
                        ]),
                        createElementVNode("label", null, [
                          h[5] || (h[5] = createTextVNode("高度（像素）", -1)),
                          withDirectives(
                            createElementVNode(
                              "input",
                              {
                                "onUpdate:modelValue": (C) => (u.value[c.key].height = C),
                                type: "number",
                                min: "240",
                                max: "16384",
                                required: "",
                              },
                              null,
                              8,
                              shared_Ke,
                            ),
                            [[vModelText, u.value[c.key].height, void 0, { number: !0 }]],
                          ),
                        ]),
                        createElementVNode("label", null, [
                          h[7] || (h[7] = createTextVNode("画面适配", -1)),
                          withDirectives(
                            createElementVNode(
                              "select",
                              { "onUpdate:modelValue": (C) => (u.value[c.key].fit = C) },
                              [
                                ...(h[6] ||
                                  (h[6] = [
                                    createElementVNode("option", { value: "CONTAIN" }, "完整显示", -1),
                                    createElementVNode("option", { value: "COVER" }, "铺满裁切", -1),
                                    createElementVNode("option", { value: "STRETCH" }, "拉伸铺满", -1),
                                  ])),
                              ],
                              8,
                              shared_Ze,
                            ),
                            [[vModelSelect, u.value[c.key].fit]],
                          ),
                        ]),
                        createElementVNode("label", null, [
                          h[8] || (h[8] = createTextVNode("缩放（%）", -1)),
                          withDirectives(
                            createElementVNode(
                              "input",
                              {
                                "onUpdate:modelValue": (C) => (u.value[c.key].zoom = C),
                                type: "number",
                                min: "50",
                                max: "200",
                                required: "",
                              },
                              null,
                              8,
                              shared_es,
                            ),
                            [[vModelText, u.value[c.key].zoom, void 0, { number: !0 }]],
                          ),
                        ]),
                        createElementVNode("label", null, [
                          h[9] || (h[9] = createTextVNode("水平偏移（%）", -1)),
                          withDirectives(
                            createElementVNode(
                              "input",
                              {
                                "onUpdate:modelValue": (C) => (u.value[c.key].offsetX = C),
                                type: "number",
                                min: "-50",
                                max: "50",
                                required: "",
                              },
                              null,
                              8,
                              shared_ss,
                            ),
                            [[vModelText, u.value[c.key].offsetX, void 0, { number: !0 }]],
                          ),
                        ]),
                        createElementVNode("label", null, [
                          h[10] || (h[10] = createTextVNode("垂直偏移（%）", -1)),
                          withDirectives(
                            createElementVNode(
                              "input",
                              {
                                "onUpdate:modelValue": (C) => (u.value[c.key].offsetY = C),
                                type: "number",
                                min: "-50",
                                max: "50",
                                required: "",
                              },
                              null,
                              8,
                              shared_as,
                            ),
                            [[vModelText, u.value[c.key].offsetY, void 0, { number: !0 }]],
                          ),
                        ]),
                      ],
                      8,
                      shared_He,
                    ),
                  ]),
                ),
                64,
              )),
            ]),
            m.session.canManage
              ? (openBlock(),
                createElementBlock("footer", shared_ts, [
                  r.value && a.value !== m.session.revision
                    ? (openBlock(), createElementBlock("span", shared_ns, "比赛已更新，请读取当前布局后重新调整。"))
                    : createCommentVNode("", !0),
                  createElementVNode(
                    "button",
                    { type: "button", class: "secondary-action", disabled: S.value, onClick: L },
                    "读取当前布局",
                    8,
                    shared_ls,
                  ),
                  createElementVNode(
                    "button",
                    { class: "primary-action", disabled: m.disabled || S.value || !r.value },
                    "保存两屏布局",
                    8,
                    shared_os,
                  ),
                ]))
              : createCommentVNode("", !0),
          ],
          32,
        ),
      ])
    );
  },
});
const RacePreflightPanel = Z(RacePreflightPanelDefinition, [["__scopeId", "data-v-50756c27"]]);

export default RacePreflightPanel;
</script>
