<script>
/** RacePlaybackStatus 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/RaceControlView.css";
import {
  defineComponent,
  createElementBlock,
  createElementVNode,
  Fragment,
  renderList,
  computed,
  openBlock,
  toDisplayString,
  ref,
  watch,
  onBeforeUnmount,
} from "../../modules/runtime.js";
import { r as V } from "../../modules/race-api.js";
import { _ as Z } from "../../modules/component-options.js";
import { shared_rs, shared_ds, shared_cs, shared_vs, shared_ps } from "../../modules/race-control-view.js";
const RacePlaybackStatusDefinition = defineComponent({
  __name: "RacePlaybackStatus",
  props: { id: {}, revision: {} },
  setup(m) {
    const U = m,
      f = ref(),
      $ = ref("");
    let _,
      u = 0,
      a = !1;
    (watch(
      () => U.id,
      () => {
        const b = ++u;
        (clearTimeout(_), (f.value = void 0));
        async function k() {
          try {
            const d = await V.playbackStatus(U.id);
            !a && u === b && ((f.value = d), ($.value = ""));
          } catch {
            !a && u === b && ((f.value = void 0), ($.value = "播放端状态暂不可查询，不能确认现场画面已更新。"));
          } finally {
            !a && u === b && (_ = setTimeout(k, 2e3));
          }
        }
        k();
      },
      { immediate: !0 },
    ),
      onBeforeUnmount(() => {
        ((a = !0), u++, clearTimeout(_));
      }));
    const r = computed(() => f.value?.players || []);
    function S(b) {
      return b.online
        ? b.playback.visible
          ? b.playback.state === "ERROR"
            ? "播放异常，需要检查"
            : b.playback.state === "CALIBRATION"
              ? "正在校准屏幕"
              : b.playback.state === "STATIC"
                ? "静态备用画面"
                : b.playback.state === "EMPTY"
                  ? "等待设置参赛队伍"
                  : b.playback.state !== "READY"
                    ? "正在准备影片和画面"
                    : b.playback.appliedRevision < U.revision
                      ? `等待应用最新成绩（已应用 v${b.playback.appliedRevision}）`
                      : "已应用最新快照"
          : "页面在后台，请切回前台"
        : "已离线";
    }
    return (b, k) => (
      openBlock(),
      createElementBlock("section", shared_rs, [
        createElementVNode("div", shared_ds, [
          k[0] || (k[0] = createElementVNode("h2", null, "播放电脑状态", -1)),
          createElementVNode("span", null, "服务端 v" + toDisplayString(m.revision), 1),
        ]),
        $.value
          ? (openBlock(), createElementBlock("p", shared_cs, toDisplayString($.value), 1))
          : r.value.length
            ? (openBlock(),
              createElementBlock("ul", shared_ps, [
                (openBlock(!0),
                createElementBlock(
                  Fragment,
                  null,
                  renderList(
                    r.value,
                    (d, n) => (
                      openBlock(),
                      createElementBlock("li", { key: n }, [
                        createElementVNode("strong", null, toDisplayString(d.employeeName), 1),
                        createElementVNode("span", null, toDisplayString(S(d)), 1),
                        createElementVNode(
                          "small",
                          null,
                          toDisplayString(
                            d.playback.screen === "both"
                              ? "左右组合"
                              : d.playback.screen === "left"
                                ? "1号屏"
                                : "3号屏",
                          ) +
                            " · " +
                            toDisplayString(d.playback.fullscreen ? "已全屏" : "未全屏") +
                            " · 最近报告 " +
                            toDisplayString(new Date(d.reportedAt).toLocaleTimeString("zh-CN", { hour12: !1 })),
                          1,
                        ),
                      ])
                    ),
                  ),
                  128,
                )),
              ]))
            : (openBlock(),
              createElementBlock("p", shared_vs, "尚未收到播放电脑报告，请在播放电脑登录并打开本场播放地址。")),
        k[1] ||
          (k[1] = createElementVNode(
            "p",
            { class: "race-help" },
            "仅统计独立播放页，控制台预览不算播放电脑。15 秒无报告标为离线；网页状态仍需配合现场实屏检查。",
            -1,
          )),
      ])
    );
  },
});
const RacePlaybackStatus = Z(RacePlaybackStatusDefinition, [["__scopeId", "data-v-06599313"]]);

export default RacePlaybackStatus;
</script>
