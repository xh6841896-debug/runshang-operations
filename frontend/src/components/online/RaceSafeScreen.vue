<script>
/** RaceSafeScreen 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/RaceDisplayView.css";
import {
  defineComponent,
  openBlock,
  createElementBlock,
  normalizeClass,
  Fragment,
  renderList,
  createElementVNode,
  toDisplayString,
  unref,
  createCommentVNode,
  computed,
} from "../../modules/runtime.js";
import { a as oe, b as re } from "../../modules/race-api.js";
import { _ as j } from "../../modules/component-options.js";
import { shared_fe, shared_ye } from "../../modules/race-display-view.js";
const RaceSafeScreenDefinition = defineComponent({
  __name: "RaceSafeScreen",
  props: { state: {}, name: {}, mode: {}, screen: {} },
  setup(v) {
    const u = v,
      C = computed(() => (u.screen === "both" ? ["left", "right"] : [u.screen])),
      b = computed(() => re(u.state));
    return (A, i) => (
      openBlock(),
      createElementBlock(
        "div",
        {
          class: normalizeClass(["race-safe-screen", { calibration: v.mode === "calibration" }]),
          "data-screen": v.screen,
          "aria-label": v.mode === "calibration" ? "屏幕校准画面" : "静态成绩备用画面",
        },
        [
          (openBlock(!0),
          createElementBlock(
            Fragment,
            null,
            renderList(
              C.value,
              (t) => (
                openBlock(),
                createElementBlock("section", { key: t, class: "safe-side" }, [
                  v.mode === "calibration"
                    ? (openBlock(),
                      createElementBlock(
                        Fragment,
                        { key: 0 },
                        [
                          createElementVNode(
                            "strong",
                            null,
                            toDisplayString(t === "left" ? "1 号屏 · 左侧" : "3 号屏 · 右侧"),
                            1,
                          ),
                          i[0] || (i[0] = createElementVNode("span", null, "1280 × 1152", -1)),
                          i[1] || (i[1] = createElementVNode("div", { class: "calibration-center" }, "＋", -1)),
                          i[2] || (i[2] = createElementVNode("p", null, "检查四边完整、圆形比例、文字清晰度", -1)),
                          i[3] || (i[3] = createElementVNode("small", null, "上 ↑　　下 ↓　　左 ←　　右 →", -1)),
                        ],
                        64,
                      ))
                    : (openBlock(),
                      createElementBlock(
                        Fragment,
                        { key: 1 },
                        [
                          createElementVNode("h1", null, toDisplayString(v.name), 1),
                          createElementVNode("p", null, toDisplayString(unref(oe)[v.state.phase]) + " · 静态备用", 1),
                          createElementVNode("ol", null, [
                            (openBlock(!0),
                            createElementBlock(
                              Fragment,
                              null,
                              renderList(
                                b.value,
                                (d) => (
                                  openBlock(),
                                  createElementBlock("li", { key: d.no }, [
                                    createElementVNode(
                                      "span",
                                      null,
                                      toDisplayString(d.no) + " · " + toDisplayString(d.name),
                                      1,
                                    ),
                                    createElementVNode(
                                      "strong",
                                      null,
                                      toDisplayString(
                                        ["ROUND3", "AWARDS"].includes(v.state.phase) ? d.round3Score : d.round2Score,
                                      ),
                                      1,
                                    ),
                                  ])
                                ),
                              ),
                              128,
                            )),
                          ]),
                          b.value.length
                            ? createCommentVNode("", !0)
                            : (openBlock(), createElementBlock("p", shared_ye, "等待设置参赛队伍")),
                        ],
                        64,
                      )),
                ])
              ),
            ),
            128,
          )),
        ],
        10,
        shared_fe,
      )
    );
  },
});
const RaceSafeScreen = j(RaceSafeScreenDefinition, [["__scopeId", "data-v-036f311e"]]);

export default RaceSafeScreen;
</script>
