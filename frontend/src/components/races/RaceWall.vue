<script>
/** RaceWall 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/RaceOutput.css";
import {
  watch,
  onBeforeUnmount,
  ref,
  defineComponent,
  onMounted,
  openBlock,
  createElementBlock,
  unref,
  appPath,
  createElementVNode,
  toDisplayString,
  createCommentVNode,
  computed,
} from "../../modules/runtime.js";
import { shared_V, shared_W, shared_L, shared_z } from "../../modules/race-output.js";
const RaceWall = defineComponent({
  __name: "RaceWall",
  props: {
    state: {},
    name: {},
    backgrounds: {},
    revision: { default: 0 },
    preflight: { type: Boolean, default: !1 },
    resume: { default: 0 },
    screen: { default: "both" },
  },
  emits: ["applied", "status"],
  setup(o, { expose: r, emit: l }) {
    const e = o,
      a = l,
      t = ref(),
      n = ref(""),
      u = ref(!1),
      s = ref(!1),
      v = computed(() => e.state.teams.map((i) => i.no).join(","));
    function f() {
      if (!t.value?.contentWindow) return;
      const i = JSON.parse(
        JSON.stringify({ state: e.state, backgrounds: e.backgrounds, revision: e.revision, resume: e.resume }),
      );
      t.value.contentWindow.postMessage({ type: "race:snapshot", snapshot: i }, window.location.origin);
    }
    function m(i) {
      i.origin !== window.location.origin ||
        i.source !== t.value?.contentWindow ||
        (i.data?.type === "race:engine-ready" &&
          ((n.value = ""), (s.value = !1), (u.value = !e.preflight), a("status", "STARTING"), f(), e.preflight && p()),
        i.data?.type === "race:engine-applied" &&
          Number.isInteger(i.data.revision) &&
          i.data.revision >= 0 &&
          i.data.revision <= e.revision &&
          ((s.value = !0), a("applied", i.data.revision), u.value && !n.value && a("status", "READY")),
        i.data?.type === "race:media-ready" && ((u.value = !0), s.value && !n.value && a("status", "READY")),
        ["race:engine-error", "race:media-error"].includes(i.data?.type) &&
          ((n.value = "影片或动效检查失败，请重试检查，必要时切换静态成绩。"), a("status", "ERROR")));
    }
    function p() {
      ((n.value = ""),
        (u.value = !1),
        a("status", "STARTING"),
        t.value?.contentWindow?.postMessage({ type: "race:preflight" }, window.location.origin));
    }
    return (
      r({ checkMedia: p }),
      watch(() => [e.state, e.backgrounds, e.revision, e.resume], f, { deep: !0, flush: "post" }),
      onMounted(() => window.addEventListener("message", m)),
      onBeforeUnmount(() => window.removeEventListener("message", m)),
      (i, y) => (
        openBlock(),
        createElementBlock(
          "div",
          {
            class: "race-wall",
            "data-screen": o.screen,
            "aria-label": o.screen === "both" ? "1、3号屏组合画面" : o.screen === "left" ? "1号屏画面" : "3号屏画面",
          },
          [
            o.state.teams.length
              ? (openBlock(),
                createElementBlock(
                  "iframe",
                  {
                    key: v.value,
                    ref_key: "frame",
                    ref: t,
                    class: "race-engine",
                    src: unref(appPath)("race-engine/index.html"),
                    title: "原版赛事动效 · 1号屏与3号屏",
                    tabindex: "-1",
                    onLoad: f,
                  },
                  null,
                  40,
                  shared_W,
                ))
              : (openBlock(),
                createElementBlock("div", shared_L, [
                  createElementVNode("strong", null, toDisplayString(o.name), 1),
                  y[0] || (y[0] = createElementVNode("span", null, "等待设置参赛队伍", -1)),
                ])),
            n.value
              ? (openBlock(), createElementBlock("p", shared_z, toDisplayString(n.value), 1))
              : createCommentVNode("", !0),
          ],
          8,
          shared_V,
        )
      )
    );
  },
});

export default RaceWall;
</script>
