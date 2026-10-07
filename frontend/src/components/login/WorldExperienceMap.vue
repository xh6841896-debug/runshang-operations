<script setup lang="ts">
import { ref, onMounted, onUnmounted } from "vue";
import worldMap from "../../assets/world-map-pixels.svg";

// 福州是官网确认的总部所在地；其余城市仅作地理连接示意，不表示公司网点或真实业务数据。
const dismissed = ref(false);
// 鼠标悬停不一定取得焦点；全页 Escape 也能收起提示，且不拦截拼图弹窗原生的关闭行为。
function dismissTooltip(event: KeyboardEvent) { if (event.key === "Escape") dismissed.value = true; }
onMounted(() => window.addEventListener("keydown", dismissTooltip));
onUnmounted(() => window.removeEventListener("keydown", dismissTooltip));
// 与静态地图共用等距圆柱投影，保证圆点与陆地轮廓按同一比例缩放。
function project(lng: number, lat: number) {
  return { x: 24 + (lng + 180) * 912 / 360, y: 24 + (85 - lat) * 912 / 360 };
}
const origin = project(119.3, 26.1);
const cities = [
  { id: "beijing", name: "北京", country: "中国", lng: 116.4, lat: 39.9 },
  { id: "urumqi", name: "乌鲁木齐", country: "中国", lng: 87.6, lat: 43.8 },
  { id: "london", name: "伦敦", country: "英国", lng: -.1, lat: 51.5 },
  { id: "singapore", name: "新加坡", country: "新加坡", lng: 103.8, lat: 1.4 },
  { id: "new-york", name: "纽约", country: "美国", lng: -74, lat: 40.7 },
  { id: "sydney", name: "悉尼", country: "澳大利亚", lng: 151.2, lat: -33.9 },
].map((city, index) => {
  // 固定节点只在首次进入描绘连线，避免轮换时丢失正在查看的地点。
  const point = project(city.lng, city.lat);
  const lift = Math.min(100, Math.hypot(point.x - origin.x, point.y - origin.y) * .22);
  const controlY = Math.max(16, (origin.y + point.y) / 2 - lift);
  return {
    ...city,
    path: `M${origin.x} ${origin.y}Q${(origin.x + point.x) / 2} ${controlY} ${point.x} ${point.y}`,
    style: { "--node-x": `${point.x / 960 * 100}%`, "--node-y": `${point.y / 420 * 100}%`, "--route-delay": `${index < 2 ? .12 + index * .25 : .8 + (index - 2) * .2}s` },
  };
});
const originStyle = { left: `${origin.x / 960 * 100}%`, top: `${origin.y / 420 * 100}%` };
</script>

<template>
  <figure class="world-canvas" aria-label="润商网络协作连接示意">
    <img class="world-pixels" :src="worldMap" width="960" height="420" alt="" aria-hidden="true" draggable="false" />
    <!-- 连线与按钮同组；原生焦点支持点选，Escape 只收起地点提示，不改变认证或输入状态。 -->
    <div v-for="city in cities" :key="city.id" class="world-connection" :class="{ 'is-dismissed': dismissed }" :style="city.style">
      <svg class="world-route-layer" viewBox="0 0 960 420" fill="none" aria-hidden="true">
        <path class="world-route" :d="city.path" pathLength="1" />
      </svg>
      <button type="button" class="world-node" :aria-label="`${city.name}地理标记`" :aria-describedby="`map-city-${city.id}`" @pointerenter="dismissed = false" @focus="dismissed = false" @click="dismissed = false">
        <span class="world-node-ring" aria-hidden="true"><span></span></span>
      </button>
      <span :id="`map-city-${city.id}`" class="world-city-label" :class="{ 'is-below': city.id === 'singapore' }" role="tooltip"><strong>{{ city.name }}</strong><small v-if="city.country !== city.name">{{ city.country }}</small></span>
    </div>
    <!-- 起点不充当可点击入口，橙色仅强调品牌所在地；常驻文字只保留地点与公司名。 -->
    <div class="world-origin" :style="originStyle" aria-hidden="true"><span></span></div>
    <span class="world-origin-label" :style="originStyle">福州<span>·</span>润商网络</span>
    <figcaption class="world-caption">协作连接示意</figcaption>
  </figure>
</template>

<style scoped>
/* 地图保持稳定；44px 命中区域与小圆点分别控制，让细标记仍便于查看。 */
.world-canvas { position: relative; width: 100%; max-height: calc(100dvh - 112px); aspect-ratio: 16/7; margin: 0; pointer-events: none; }
.world-pixels, .world-route-layer { position: absolute; inset: 0; display: block; width: 100%; height: 100%; object-fit: contain; }
.world-pixels { opacity: .66; }
.world-connection { position: absolute; inset: 0; }
.world-route-layer { overflow: visible; }
.world-route { stroke: var(--rs-brand-blue); stroke-width: 1.25; stroke-linecap: round; opacity: .28; stroke-dasharray: 1; animation: world-route-draw 900ms var(--login-ease) both !important; animation-delay: var(--route-delay) !important; transition: opacity 160ms ease, stroke-width 160ms ease !important; }
.world-node { position: absolute; left: var(--node-x); top: var(--node-y); display: grid; place-items: center; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 50%; background: transparent; transform: translate(-50%, -50%); pointer-events: auto; cursor: pointer; }
.world-node-ring { display: grid; place-items: center; width: 17px; height: 17px; border: 1px solid color-mix(in srgb, var(--rs-brand-blue) 42%, transparent); border-radius: 50%; background: #ffffffe6; transition: background-color 160ms ease, box-shadow 160ms ease !important; }
.world-node-ring > span { width: 6px; height: 6px; border-radius: 50%; background: var(--rs-brand-blue); }
.world-node:focus-visible { outline: 2px solid var(--rs-brand-blue); outline-offset: -6px; }
.world-city-label { position: absolute; z-index: 2; left: var(--node-x); top: var(--node-y); display: grid; gap: 4px; width: max-content; min-width: 76px; padding: 10px 14px; border: 1px solid #ffffff; border-radius: 10px; color: var(--rs-text); background: #ffffffed; box-shadow: 0 8px 24px #24495814; text-align: center; opacity: 0; visibility: hidden; transform: translate(-50%, calc(-100% - 18px)); pointer-events: auto; transition: opacity 160ms ease, visibility 160ms ease !important; }
.world-city-label strong { font-size: 13px; line-height: 1.4; font-weight: 600; }
.world-city-label small { color: var(--rs-text-secondary); font-size: 11px; line-height: 1.3; }
/* 新加坡位于起点下方，提示向下展开，避开常驻的总部标签。 */
.world-city-label.is-below { transform: translate(-50%, 18px); }
.world-origin { position: absolute; display: grid; place-items: center; width: 30px; height: 30px; border: 1px solid color-mix(in srgb, var(--rs-brand-orange) 30%, transparent); border-radius: 50%; background: color-mix(in srgb, var(--rs-brand-orange) 8%, transparent); transform: translate(-50%, -50%); }
.world-origin > span { width: 10px; height: 10px; border: 2px solid white; border-radius: 50%; background: var(--rs-brand-orange); box-shadow: 0 1px 4px #8c631b26; }
.world-origin-label { position: absolute; display: flex; gap: 8px; align-items: center; padding: 7px 11px; border: 1px solid #fff; border-radius: 8px; color: var(--rs-text); background: #ffffffd9; font-size: 12px; font-weight: 500; white-space: nowrap; transform: translate(calc(-100% - 12px), 17px); }
.world-origin-label > span { color: var(--rs-brand-orange); }
.world-caption { position: absolute; left: 50%; bottom: -20px; color: var(--rs-text-secondary); font-size: 11px; letter-spacing: 2px; transform: translateX(-50%); }
/* 焦点让点选提示保持；点击表单自然收回。键盘操作不等待过渡，提示也支持 Escape 收起。 */
.world-connection:not(.is-dismissed):has(.world-node:focus) .world-route { opacity: .85; stroke-width: 1.8; }
.world-connection:not(.is-dismissed) .world-node:focus .world-node-ring { background: var(--rs-brand-blue-soft); box-shadow: 0 0 0 5px color-mix(in srgb, var(--rs-brand-blue) 9%, transparent); }
.world-connection:not(.is-dismissed):has(.world-node:focus) .world-city-label { opacity: 1; visibility: visible; }
.world-node:focus-visible .world-node-ring, .world-connection:has(.world-node:focus-visible) :is(.world-route, .world-city-label) { transition: none !important; }
@media (hover: hover) and (pointer: fine) {
  .world-connection:not(.is-dismissed):has(:is(.world-node, .world-city-label):hover) .world-route { opacity: .85; stroke-width: 1.8; }
  .world-connection:not(.is-dismissed):has(:is(.world-node, .world-city-label):hover) .world-node-ring { background: var(--rs-brand-blue-soft); box-shadow: 0 0 0 5px color-mix(in srgb, var(--rs-brand-blue) 9%, transparent); }
  .world-connection:not(.is-dismissed):has(:is(.world-node, .world-city-label):hover) .world-city-label { opacity: 1; visibility: visible; }
}
@keyframes world-route-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
/* 小屏幕关闭装饰节点操作；减少动态效果时线路直接静态呈现，不保留循环计时器。 */
@media (max-width: 1024px) { .world-node, .world-city-label, .world-origin-label, .world-caption { display: none; } }
@media (prefers-reduced-motion: reduce) { .world-route { animation: none !important; stroke-dashoffset: 0; } .world-node-ring, .world-route, .world-city-label { transition: none !important; } }
</style>
