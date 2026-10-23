<script>
/** RaceDisplayView 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../styles/online/RaceDisplayView.css";
import {
  defineComponent,
  openBlock,
  createElementBlock,
  createElementVNode,
  toDisplayString,
  unref,
  createCommentVNode,
  computed,
  watch,
  onMounted,
  onBeforeUnmount,
  createVNode,
  withCtx,
  createBlock,
  ref,
  resolveComponent,
  createTextVNode,
  useRoute,
  useRouter,
} from "../modules/runtime.js";
import { r as ie } from "../modules/race-api.js";
import { u as ue, a as ce, R as ve, _ as de } from "../modules/race-output.js";
import { _ as j } from "../modules/component-options.js";
import { _ as me } from "../modules/page-state.js";
import RaceSafeScreen from "../components/online/RaceSafeScreen.vue";
import { shared_ke, shared_ge, shared_Re, shared_he, shared_Se, shared_Te } from "../modules/race-display-view.js";
const RaceDisplayViewDefinition = defineComponent({
  __name: "RaceDisplayView",
  setup(v) {
    const u = useRoute(),
      C = useRouter(),
      b = computed(() => String(u.params.id)),
      A = ref(),
      i = ref(),
      { session: t, connected: d, loading: _, error: K, lastSyncedAt: q, refresh: E } = ue(b),
      { backgrounds: W, backgroundError: L } = ce(t),
      N = ref(""),
      h = ref(""),
      I = ref("STARTING"),
      k = ref(-1),
      w = ref(0),
      x = ref(!document.hidden),
      V = ref(!1),
      y = computed(() => (u.query.screen === "left" ? "left" : u.query.screen === "right" ? "right" : "both")),
      r = computed({
        get: () => (u.query.calibrate === "1" ? "calibration" : u.query.mode === "static" ? "static" : "live"),
        set: (c) => {
          const a = { ...u.query };
          (delete a.calibrate,
            delete a.mode,
            c === "calibration" && (a.calibrate = "1"),
            c === "static" && (a.mode = "static"),
            C.replace({ query: a }));
        },
      });
    let F = !1,
      O,
      $ = !1;
    (watch(d, (c, a) => {
      (!c && a && ($ = !0), c && $ && (w.value++, ($ = !1)));
    }),
      watch(b, () => {
        ((k.value = -1), (I.value = "STARTING"));
      }),
      watch(
        () => [r.value, t.value?.revision],
        () => {
          r.value !== "live" && t.value && (k.value = t.value.revision);
        },
      ));
    const g = computed(() =>
      t.value?.state.teams.length
        ? !d.value || L.value
          ? "ERROR"
          : r.value === "static"
            ? "STATIC"
            : r.value === "calibration"
              ? "CALIBRATION"
              : I.value
        : "EMPTY",
    );
    async function H() {
      try {
        await A.value?.requestFullscreen();
      } catch {
        N.value = "浏览器未允许网页全屏，请点击重试或使用 F11，并由现场确认输出。";
      }
    }
    function M() {
      V.value = !!document.fullscreenElement;
    }
    function P() {
      x.value = !document.hidden;
    }
    function J() {
      (w.value++, E());
    }
    async function G() {
      const c = t.value;
      if (c)
        try {
          (await ie.reportPlayback(c.id, {
            receivedRevision: c.revision,
            appliedRevision: k.value,
            state: g.value,
            visible: x.value,
            fullscreen: V.value,
            screen: y.value,
          }),
            (h.value = ""));
        } catch {
          h.value = "状态报告失败，控制台暂时无法确认本机播放状态。";
        }
      F || (O = setTimeout(G, 2e3));
    }
    (onMounted(() => {
      (document.addEventListener("visibilitychange", P), document.addEventListener("fullscreenchange", M), G());
    }),
      onBeforeUnmount(() => {
        ((F = !0),
          clearTimeout(O),
          document.removeEventListener("visibilitychange", P),
          document.removeEventListener("fullscreenchange", M));
      }));
    const Y = computed(() => (q.value ? new Date(q.value).toLocaleTimeString("zh-CN", { hour12: !1 }) : "尚未同步"));
    return (c, a) => {
      const Q = resolveComponent("RouterLink");
      return (
        openBlock(),
        createElementBlock(
          "main",
          { ref_key: "host", ref: A, class: "race-display-page" },
          [
            createElementVNode("header", shared_ke, [
              createElementVNode("strong", null, toDisplayString(unref(t)?.name || "赛事大屏"), 1),
              createElementVNode("div", null, [
                createVNode(
                  Q,
                  { to: `/races/${b.value}?section=display` },
                  { default: withCtx(() => [...(a[6] || (a[6] = [createTextVNode("返回屏幕管理", -1)]))]), _: 1 },
                  8,
                  ["to"],
                ),
                createElementVNode("button", { type: "button", onClick: H }, "全屏播放"),
              ]),
            ]),
            unref(t)
              ? (openBlock(),
                createElementBlock("section", shared_ge, [
                  createElementVNode("div", shared_Re, [
                    createElementVNode(
                      "strong",
                      null,
                      toDisplayString(
                        y.value === "left" ? "1号屏" : y.value === "right" ? "3号屏" : "组合输出（兼容模式）",
                      ),
                      1,
                    ),
                    createElementVNode(
                      "button",
                      {
                        class: "secondary-action",
                        onClick: a[0] || (a[0] = (f) => (r.value = r.value === "calibration" ? "live" : "calibration")),
                      },
                      toDisplayString(r.value === "calibration" ? "结束校准" : "屏幕校准"),
                      1,
                    ),
                    createElementVNode(
                      "button",
                      {
                        class: "secondary-action",
                        onClick: a[1] || (a[1] = (f) => (r.value = r.value === "static" ? "live" : "static")),
                      },
                      toDisplayString(r.value === "static" ? "返回动效画面" : "静态成绩备用"),
                      1,
                    ),
                    createElementVNode("button", { class: "secondary-action", onClick: J }, "恢复最新成绩"),
                    r.value === "live"
                      ? (openBlock(),
                        createElementBlock(
                          "button",
                          { key: 0, class: "secondary-action", onClick: a[2] || (a[2] = (f) => i.value?.checkMedia()) },
                          "重新检查影片",
                        ))
                      : createCommentVNode("", !0),
                  ]),
                  createElementVNode(
                    "p",
                    null,
                    "服务端 v" +
                      toDisplayString(unref(t).revision) +
                      " · 已应用 " +
                      toDisplayString(k.value < 0 ? "等待画面" : `v${k.value}`) +
                      " · " +
                      toDisplayString(
                        g.value === "READY"
                          ? "素材与渲染器就绪"
                          : g.value === "STARTING"
                            ? "正在准备素材"
                            : g.value === "STATIC"
                              ? "静态备用"
                              : g.value === "CALIBRATION"
                                ? "校准中"
                                : g.value === "EMPTY"
                                  ? "等待队伍"
                                  : "需要检查",
                      ) +
                      " · 最后同步 " +
                      toDisplayString(Y.value),
                    1,
                  ),
                  N.value || h.value || unref(L)
                    ? (openBlock(),
                      createElementBlock("p", shared_he, toDisplayString(N.value || h.value || unref(L)), 1))
                    : createCommentVNode("", !0),
                ]))
              : createCommentVNode("", !0),
            createElementVNode("div", shared_Se, [
              unref(t)
                ? (openBlock(),
                  createBlock(
                    ve,
                    {
                      key: 0,
                      screen: y.value,
                      layout: y.value === "left" ? unref(t).state.leftLayout : unref(t).state.rightLayout,
                    },
                    {
                      default: withCtx(() => [
                        r.value === "live"
                          ? (openBlock(),
                            createBlock(
                              de,
                              {
                                key: 0,
                                ref_key: "wall",
                                ref: i,
                                state: unref(t).state,
                                name: unref(t).name,
                                backgrounds: unref(W),
                                revision: unref(t).revision,
                                resume: w.value,
                                screen: y.value,
                                preflight: "",
                                onStatus: a[3] || (a[3] = (f) => (I.value = f)),
                                onApplied: a[4] || (a[4] = (f) => (k.value = f)),
                              },
                              null,
                              8,
                              ["state", "name", "backgrounds", "revision", "resume", "screen"],
                            ))
                          : (openBlock(),
                            createBlock(
                              RaceSafeScreen,
                              { key: 1, state: unref(t).state, name: unref(t).name, mode: r.value, screen: y.value },
                              null,
                              8,
                              ["state", "name", "mode", "screen"],
                            )),
                      ]),
                      _: 1,
                    },
                    8,
                    ["screen", "layout"],
                  ))
                : (openBlock(),
                  createBlock(
                    me,
                    {
                      key: 1,
                      kind: unref(_) ? "loading" : "error",
                      title: unref(_) ? "正在连接比赛" : "比赛暂不可访问",
                      description: unref(K),
                    },
                    {
                      default: withCtx(() => [
                        unref(_)
                          ? createCommentVNode("", !0)
                          : (openBlock(),
                            createElementBlock(
                              "button",
                              { key: 0, onClick: a[5] || (a[5] = (...f) => unref(E) && unref(E)(...f)) },
                              "重试连接",
                            )),
                      ]),
                      _: 1,
                    },
                    8,
                    ["kind", "title", "description"],
                  )),
            ]),
            !unref(d) && unref(t)
              ? (openBlock(),
                createElementBlock(
                  "p",
                  shared_Te,
                  "连接中断，当前为最后确认画面（" + toDisplayString(Y.value) + "），正在重连…",
                  1,
                ))
              : createCommentVNode("", !0),
          ],
          512,
        )
      );
    };
  },
});
const RaceDisplayView = j(RaceDisplayViewDefinition, [["__scopeId", "data-v-dd2b7ba5"]]);

export default RaceDisplayView;
</script>
