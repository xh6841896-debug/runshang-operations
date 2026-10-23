<script>
/** RaceBackgroundPanel 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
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
  onBeforeUnmount,
  onMounted,
} from "../../modules/runtime.js";
import { r as V } from "../../modules/race-api.js";
import {
  shared_fs,
  shared_bs,
  shared_ks,
  shared_ms,
  shared_hs,
  shared_gs,
  shared__s,
  shared_$s,
  shared_Rs,
  shared_ws,
  shared_Ss,
  shared_Cs,
  shared_Ns,
  shared_Us,
} from "../../modules/race-control-view.js";
const RaceBackgroundPanel = defineComponent({
  __name: "RaceBackgroundPanel",
  props: { session: {}, backgrounds: {}, disabled: { type: Boolean } },
  emits: ["saved", "busy"],
  setup(m, { emit: U }) {
    const f = m,
      $ = U,
      _ = ref(),
      u = ref(""),
      a = ref(!1),
      r = ref({});
    function S(k, d) {
      const n = d.target.files?.[0];
      if (n) {
        if (((u.value = ""), !["image/png", "image/jpeg"].includes(n.type) || n.size > (_.value?.maxBytes || 0))) {
          u.value = "请选择容量限制内的 PNG 或 JPG 图片。";
          return;
        }
        (r.value[k] && URL.revokeObjectURL(r.value[k].url), (r.value[k] = { file: n, url: URL.createObjectURL(n) }));
      }
    }
    async function b(k, d = !1) {
      if (a.value || f.disabled) return;
      const n = r.value[k];
      if (!(!d && !n)) {
        ((a.value = !0), $("busy", !0), (u.value = ""));
        try {
          ($(
            "saved",
            d
              ? await V.clearBackground(f.session.id, k, f.session.revision)
              : await V.upload(f.session.id, k, f.session.revision, n.file),
          ),
            n && URL.revokeObjectURL(n.url),
            delete r.value[k]);
        } catch (v) {
          u.value = v instanceof Error ? v.message : "背景应用失败，请重试。";
        } finally {
          ((a.value = !1), $("busy", !1));
        }
      }
    }
    return (
      onMounted(async () => {
        try {
          _.value = await V.policy();
        } catch {
          u.value = "文件服务状态暂时无法读取。";
        }
      }),
      onBeforeUnmount(() => {
        Object.values(r.value).forEach((k) => URL.revokeObjectURL(k.url));
      }),
      (k, d) => (
        openBlock(),
        createElementBlock("section", shared_fs, [
          d[0] ||
            (d[0] = createElementVNode(
              "div",
              { class: "race-section-heading" },
              [
                createElementVNode("h2", null, "两侧主视觉"),
                createElementVNode("span", null, "分别设置背景，比赛内容同步"),
              ],
              -1,
            )),
          d[1] ||
            (d[1] = createElementVNode(
              "p",
              { class: "race-help" },
              "上传已裁剪好的图片，建议 1280 × 1152；图片按比例完整显示。更换背景保留成绩。",
              -1,
            )),
          u.value
            ? (openBlock(), createElementBlock("p", shared_bs, toDisplayString(u.value), 1))
            : createCommentVNode("", !0),
          _.value && !_.value.available
            ? (openBlock(),
              createElementBlock("p", shared_ks, "私有文件服务尚未就绪，暂不可上传主视觉；默认背景仍可播放。"))
            : createCommentVNode("", !0),
          createElementVNode("div", shared_ms, [
            (openBlock(),
            createElementBlock(
              Fragment,
              null,
              renderList(["left", "right"], (n) =>
                createElementVNode("article", { key: n }, [
                  createElementVNode(
                    "h3",
                    null,
                    toDisplayString(n === "left" ? "1 号屏 · 左侧背景" : "3 号屏 · 右侧背景"),
                    1,
                  ),
                  createElementVNode("div", shared_hs, [
                    r.value[n]?.url || m.backgrounds[n]
                      ? (openBlock(),
                        createElementBlock(
                          "img",
                          {
                            key: 0,
                            src: r.value[n]?.url || m.backgrounds[n],
                            alt: (n === "left" ? "1" : "3") + "号屏背景预览",
                          },
                          null,
                          8,
                          shared_gs,
                        ))
                      : (openBlock(), createElementBlock("span", shared__s, "默认蓝金背景")),
                  ]),
                  createElementVNode("label", shared_$s, [
                    createTextVNode("选择" + toDisplayString(n === "left" ? "1" : "3") + "号屏图片", 1),
                    createElementVNode(
                      "input",
                      {
                        type: "file",
                        accept: "image/png,image/jpeg",
                        disabled: m.disabled || a.value || !_.value?.available,
                        onChange: (v) => S(n, v),
                      },
                      null,
                      40,
                      shared_Rs,
                    ),
                  ]),
                  createElementVNode("p", shared_ws, toDisplayString(r.value[n]?.file.name || "尚未选择新图片"), 1),
                  createElementVNode("div", shared_Ss, [
                    createElementVNode(
                      "button",
                      { class: "primary-action", disabled: m.disabled || a.value || !r.value[n], onClick: (v) => b(n) },
                      "应用到 " + toDisplayString(n === "left" ? "1" : "3") + " 号屏",
                      9,
                      shared_Cs,
                    ),
                    createElementVNode(
                      "button",
                      {
                        class: "secondary-action",
                        disabled:
                          m.disabled ||
                          a.value ||
                          !(n === "left" ? m.session.state.leftBackground : m.session.state.rightBackground),
                        onClick: (v) => b(n, !0),
                      },
                      "恢复默认",
                      8,
                      shared_Ns,
                    ),
                  ]),
                ]),
              ),
              64,
            )),
          ]),
          _.value?.available
            ? (openBlock(),
              createElementBlock(
                "p",
                shared_Us,
                "单张不超过 " +
                  toDisplayString(Math.floor(_.value.maxBytes / 1024 / 1024)) +
                  " MB，像素不超过 " +
                  toDisplayString(Math.floor(_.value.maxImagePixels / 1e4)) +
                  " 万。图片经扫描后进入私有存储。",
                1,
              ))
            : createCommentVNode("", !0),
        ])
      )
    );
  },
});

export default RaceBackgroundPanel;
</script>
