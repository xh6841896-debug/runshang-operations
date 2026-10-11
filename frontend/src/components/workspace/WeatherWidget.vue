<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import AppIcon from "../AppIcon.vue";

/** 浏览器授权定位后按约1公里网格查询天气和中文城市，不保存坐标或发送账号资料；失败不回退任意城市。
 * 天气及 WMO 代码：https://open-meteo.com/en/docs；城市使用 https://www.bigdatacloud.com/docs/api-domains 的浏览器客户端接口。
 * 城市服务仅接收本次授权定位的网格坐标，不使用 IP 回退或后台调用，也不请求街道、门牌等精确地址。
 */
const temperature = ref<number>(), code = ref<number>();
const city = ref("");
const cityPhase = ref<"idle" | "loading" | "ready" | "failed">("idle");
const phase = ref<"locating" | "loading" | "ready" | "denied" | "unavailable" | "timeout" | "unsupported" | "failed">("locating");
let controller: AbortController | undefined, requestNumber = 0;
const weatherNames: Record<number, string> = { 0:"晴",1:"少云",2:"多云",3:"阴",45:"雾",48:"雾",51:"毛毛雨",53:"毛毛雨",55:"毛毛雨",56:"冻毛毛雨",57:"冻毛毛雨",61:"小雨",63:"中雨",65:"大雨",66:"冻雨",67:"冻雨",71:"小雪",73:"中雪",75:"大雪",77:"雪粒",80:"阵雨",81:"阵雨",82:"强阵雨",85:"阵雪",86:"强阵雪",95:"雷雨",96:"雷雨伴冰雹",99:"雷雨伴冰雹" };
const label = computed(() => phase.value === "ready" ? weatherNames[code.value!] || "当前天气" : ({ locating:"正在定位…",loading:"读取天气…",denied:"定位未获授权",unavailable:"暂时无法定位",timeout:"定位超时",unsupported:"浏览器不支持定位",failed:"天气暂不可用" })[phase.value]);
const busy = computed(() => phase.value === "locating" || phase.value === "loading" || cityPhase.value === "loading");
async function readWeather(position: GeolocationPosition, current: number) {
  if (current !== requestNumber) return;
  const active = new AbortController(); controller = active; phase.value = "loading"; cityPhase.value = "loading";
  const timer = window.setTimeout(() => active.abort(), 7000);
  // 两个服务共享最小化后的临时坐标，并独立处理失败，城市服务异常不遮挡已取得的天气。
  const coordinates = { latitude: position.coords.latitude.toFixed(2), longitude: position.coords.longitude.toFixed(2) };
  const options: RequestInit = { signal: active.signal, credentials:"omit", referrerPolicy:"no-referrer", cache:"no-store" };
  await Promise.all([
    (async () => {
      try {
        const url = "https://api.open-meteo.com/v1/forecast?" + new URLSearchParams({ ...coordinates, current:"temperature_2m,weather_code", timezone:"auto", forecast_days:"1" });
        const response = await fetch(url, options);
        if (!response.ok) throw new Error("weather");
        const data = await response.json();
        if (!Number.isFinite(data.current?.temperature_2m) || !Number.isInteger(data.current?.weather_code)) throw new Error("weather");
        if (current === requestNumber) { temperature.value = Math.round(data.current.temperature_2m); code.value = data.current.weather_code; phase.value = "ready"; }
      } catch { if (current === requestNumber) phase.value = "failed"; }
    })(),
    (async () => {
      try {
        const url = "https://api.bigdatacloud.net/data/reverse-geocode-client?" + new URLSearchParams({ ...coordinates, localityLanguage:"zh" });
        const response = await fetch(url, options);
        if (!response.ok) throw new Error("city");
        const data = await response.json();
        const name = [data.city, data.locality].find(value => typeof value === "string" && value.trim());
        if (!name) throw new Error("city");
        if (current === requestNumber) { city.value = name.trim().replace(/市$/, ""); cityPhase.value = "ready"; }
      } catch { if (current === requestNumber) cityPhase.value = "failed"; }
    })(),
  ]);
  window.clearTimeout(timer);
}
function load() {
  const current = ++requestNumber; controller?.abort(); temperature.value = undefined; code.value = undefined; city.value = ""; cityPhase.value = "idle";
  if (!navigator.geolocation) { phase.value = "unsupported"; return; }
  phase.value = "locating";
  try {
    navigator.geolocation.getCurrentPosition(position => { void readWeather(position, current); }, error => {
      if (current === requestNumber) phase.value = error.code === 1 ? "denied" : error.code === 3 ? "timeout" : "unavailable";
    }, { enableHighAccuracy:false, timeout:10000, maximumAge:300000 });
  } catch { if (current === requestNumber) phase.value = "unavailable"; }
}
onMounted(load);
// 浏览器定位回调无法取消，离开页面后用序号拒绝迟到结果，并终止已经发出的天气请求。
onUnmounted(() => { requestNumber++; controller?.abort(); });
</script>
<template>
  <div class="weather-widget"><AppIcon name="sun" class="weather-sun" :size="22" /><div><div class="weather-value" aria-live="polite"><strong v-if="temperature !== undefined">{{ temperature }}°</strong><span>{{ label }}</span><button v-if="!busy && (phase !== 'ready' || cityPhase === 'failed') && phase !== 'unsupported'" type="button" class="identity-link" :aria-label="phase === 'failed' ? '重试天气' : '重新定位'" @click="load"><AppIcon name="refresh" :size="13" /></button></div><div class="weather-location"><span v-if="city">{{ city }}</span><span v-else-if="cityPhase === 'failed'">城市暂不可用</span><a v-if="temperature !== undefined" href="https://open-meteo.com/" target="_blank" rel="noreferrer" title="查看天气数据来源" aria-label="天气数据来源">天气数据</a></div></div></div>
</template>
<style scoped>
/* 定位和服务失败显示真实状态；天气以小体量显示，不插入默认城市或模拟温度。 */
.weather-widget{display:flex;align-items:center;gap:10px}.weather-sun{color:var(--rs-warning)}.weather-value{display:flex;align-items:center;gap:5px;font-size:12px;min-height:22px}.weather-value strong{font-size:17px;font-weight:500}.weather-location{display:flex;gap:8px;align-items:center;font-size:10px;color:var(--rs-text-secondary)}.weather-location a{color:var(--rs-text-secondary);font-size:9px;text-decoration:none}.weather-value button{padding:2px;min-height:28px;min-width:28px}
</style>
