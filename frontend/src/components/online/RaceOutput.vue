<script>
/** RaceOutput 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/RaceOutput.css";
import {
  defineComponent,
  openBlock,
  createElementBlock,
  createElementVNode,
  computed,
  normalizeStyle,
  renderSlot,
} from "../../modules/runtime.js";
import { d as N } from "../../modules/race-api.js";
import { _ as D } from "../../modules/component-options.js";
import { shared_Y } from "../../modules/race-output.js";
const RaceOutputDefinition = defineComponent({
  __name: "RaceOutput",
  props: { layout: {}, screen: {} },
  setup(o) {
    const r = o,
      l = computed(() => (r.screen === "both" ? { ...N(), width: 2560 } : r.layout || N())),
      e = computed(() => {
        const a = l.value,
          t = a.width / a.height,
          n = r.screen === "both" ? 20 / 9 : 10 / 9;
        let u = 100,
          s = 100;
        return (
          a.fit === "CONTAIN" && (t > n ? (u = (n / t) * 100) : (s = (t / n) * 100)),
          a.fit === "COVER" && (t > n ? (s = (t / n) * 100) : (u = (n / t) * 100)),
          {
            width: `${(u * a.zoom) / 100}%`,
            height: `${(s * a.zoom) / 100}%`,
            left: `${50 + a.offsetX}%`,
            top: `${50 + a.offsetY}%`,
          }
        );
      });
    return (a, t) => (
      openBlock(),
      createElementBlock(
        "div",
        {
          class: "race-output",
          style: normalizeStyle({
            aspectRatio: `${l.value.width}/${l.value.height}`,
            "--output-ratio": l.value.width / l.value.height,
          }),
          "data-output": o.screen,
        },
        [
          createElementVNode(
            "div",
            { class: "race-output-canvas", style: normalizeStyle(e.value) },
            [renderSlot(a.$slots, "default", {}, void 0, !0)],
            4,
          ),
        ],
        12,
        shared_Y,
      )
    );
  },
});
const RaceOutput = D(RaceOutputDefinition, [["__scopeId", "data-v-0d46e7df"]]);

export default RaceOutput;
</script>
