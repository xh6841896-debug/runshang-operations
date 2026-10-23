<script>
/** WeatherWidget 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/DashboardView.css";
import { _ as w } from "../../modules/app-icon.js";
import {
  defineComponent,
  ref,
  createElementBlock,
  createElementVNode,
  createVNode,
  toDisplayString,
  createCommentVNode,
  computed,
  openBlock,
  onMounted,
  onUnmounted,
} from "../../modules/runtime.js";
import { _ as I } from "../../modules/component-options.js";
import {
  shared_Ce,
  shared_je,
  shared_De,
  shared_Pe,
  shared_ze,
  shared_Ne,
  shared_Fe,
  shared_Le,
} from "../../modules/dashboard-view.js";
const WeatherWidgetDefinition = defineComponent({
  __name: "WeatherWidget",
  setup(C) {
    const h = ref(),
      c = ref(),
      y = ref(""),
      l = ref("idle"),
      n = ref("locating");
    let p,
      m = 0;
    const S = {
        0: "晴",
        1: "少云",
        2: "多云",
        3: "阴",
        45: "雾",
        48: "雾",
        51: "毛毛雨",
        53: "毛毛雨",
        55: "毛毛雨",
        56: "冻毛毛雨",
        57: "冻毛毛雨",
        61: "小雨",
        63: "中雨",
        65: "大雨",
        66: "冻雨",
        67: "冻雨",
        71: "小雪",
        73: "中雪",
        75: "大雪",
        77: "雪粒",
        80: "阵雨",
        81: "阵雨",
        82: "强阵雨",
        85: "阵雪",
        86: "强阵雪",
        95: "雷雨",
        96: "雷雨伴冰雹",
        99: "雷雨伴冰雹",
      },
      j = computed(() =>
        n.value === "ready"
          ? S[c.value] || "当前天气"
          : {
              locating: "正在定位…",
              loading: "读取天气…",
              denied: "定位未获授权",
              unavailable: "暂时无法定位",
              timeout: "定位超时",
              unsupported: "浏览器不支持定位",
              failed: "天气暂不可用",
            }[n.value],
      ),
      P = computed(() => n.value === "locating" || n.value === "loading" || l.value === "loading");
    async function z(u, t) {
      if (t !== m) return;
      const _ = new AbortController();
      ((p = _), (n.value = "loading"), (l.value = "loading"));
      const s = window.setTimeout(() => _.abort(), 7e3),
        N = { latitude: u.coords.latitude.toFixed(2), longitude: u.coords.longitude.toFixed(2) },
        Y = { signal: _.signal, credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store" };
      (await Promise.all([
        (async () => {
          try {
            const x =
                "https://api.open-meteo.com/v1/forecast?" +
                new URLSearchParams({
                  ...N,
                  current: "temperature_2m,weather_code",
                  timezone: "auto",
                  forecast_days: "1",
                }),
              A = await fetch(x, Y);
            if (!A.ok) throw new Error("weather");
            const F = await A.json();
            if (!Number.isFinite(F.current?.temperature_2m) || !Number.isInteger(F.current?.weather_code))
              throw new Error("weather");
            t === m &&
              ((h.value = Math.round(F.current.temperature_2m)),
              (c.value = F.current.weather_code),
              (n.value = "ready"));
          } catch {
            t === m && (n.value = "failed");
          }
        })(),
        (async () => {
          try {
            const x =
                "https://api.bigdatacloud.net/data/reverse-geocode-client?" +
                new URLSearchParams({ ...N, localityLanguage: "zh" }),
              A = await fetch(x, Y);
            if (!A.ok) throw new Error("city");
            const F = await A.json(),
              R = [F.city, F.locality].find((E) => typeof E == "string" && E.trim());
            if (!R) throw new Error("city");
            t === m && ((y.value = R.trim().replace(/市$/, "")), (l.value = "ready"));
          } catch {
            t === m && (l.value = "failed");
          }
        })(),
      ]),
        window.clearTimeout(s));
    }
    function k() {
      const u = ++m;
      if (
        (p?.abort(), (h.value = void 0), (c.value = void 0), (y.value = ""), (l.value = "idle"), !navigator.geolocation)
      ) {
        n.value = "unsupported";
        return;
      }
      n.value = "locating";
      try {
        navigator.geolocation.getCurrentPosition(
          (t) => {
            z(t, u);
          },
          (t) => {
            u === m && (n.value = t.code === 1 ? "denied" : t.code === 3 ? "timeout" : "unavailable");
          },
          { enableHighAccuracy: !1, timeout: 1e4, maximumAge: 3e5 },
        );
      } catch {
        u === m && (n.value = "unavailable");
      }
    }
    return (
      onMounted(k),
      onUnmounted(() => {
        (m++, p?.abort());
      }),
      (u, t) => (
        openBlock(),
        createElementBlock("div", shared_Ce, [
          createVNode(w, { name: "sun", class: "weather-sun", size: 22 }),
          createElementVNode("div", null, [
            createElementVNode("div", shared_je, [
              h.value !== void 0
                ? (openBlock(), createElementBlock("strong", shared_De, toDisplayString(h.value) + "°", 1))
                : createCommentVNode("", !0),
              createElementVNode("span", null, toDisplayString(j.value), 1),
              !P.value && (n.value !== "ready" || l.value === "failed") && n.value !== "unsupported"
                ? (openBlock(),
                  createElementBlock(
                    "button",
                    {
                      key: 1,
                      type: "button",
                      class: "identity-link",
                      "aria-label": n.value === "failed" ? "重试天气" : "重新定位",
                      onClick: k,
                    },
                    [createVNode(w, { name: "refresh", size: 13 })],
                    8,
                    shared_Pe,
                  ))
                : createCommentVNode("", !0),
            ]),
            createElementVNode("div", shared_ze, [
              y.value
                ? (openBlock(), createElementBlock("span", shared_Ne, toDisplayString(y.value), 1))
                : l.value === "failed"
                  ? (openBlock(), createElementBlock("span", shared_Fe, "城市暂不可用"))
                  : createCommentVNode("", !0),
              h.value !== void 0
                ? (openBlock(), createElementBlock("a", shared_Le, "天气数据"))
                : createCommentVNode("", !0),
            ]),
          ]),
        ])
      )
    );
  },
});
const WeatherWidget = I(WeatherWidgetDefinition, [["__scopeId", "data-v-077a0cc7"]]);

export default WeatherWidget;
</script>
