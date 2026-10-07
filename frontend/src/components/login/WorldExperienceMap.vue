<script setup lang="ts">
import worldMap from "../../assets/world-map-pixels.svg";

// 地图仅作视觉装饰，不展示地名、宣传说明或真实业务数据，也不参与认证与键盘导航。
function project(lng: number, lat: number) {
  return { x: 24 + (lng + 180) * 912 / 360, y: 24 + (85 - lat) * 912 / 360 };
}
const origin = project(119.3, 26.1);
const connections = ([
  [116.4, 39.9], [87.6, 43.8], [-.1, 51.5],
  [103.8, 1.4], [-74, 40.7], [151.2, -33.9],
] as const).map(([lng, lat], index) => {
  // 固定节点与像素地图共用投影；连线只在首次进入描绘，不通过计时器重建悬停目标。
  const point = project(lng, lat);
  const lift = Math.min(100, Math.hypot(point.x - origin.x, point.y - origin.y) * .22);
  const controlY = Math.max(16, (origin.y + point.y) / 2 - lift);
  return {
    path: `M${origin.x} ${origin.y}Q${(origin.x + point.x) / 2} ${controlY} ${point.x} ${point.y}`,
    style: { "--node-x": `${point.x / 960 * 100}%`, "--node-y": `${point.y / 420 * 100}%`, "--route-delay": `${index < 2 ? .12 + index * .25 : .8 + (index - 2) * .2}s` },
  };
});
const originStyle = { left: `${origin.x / 960 * 100}%`, top: `${origin.y / 420 * 100}%` };
</script>

<template>
  <div class="world-canvas" aria-hidden="true">
    <img class="world-pixels" :src="worldMap" width="960" height="420" alt="" draggable="false" />
    <!-- 圆点仅提供悬停视觉反馈，不伪装成按钮，也不增加登录前的焦点步骤。 -->
    <div v-for="(connection, index) in connections" :key="index" class="world-connection" :style="connection.style">
      <svg class="world-route-layer" viewBox="0 0 960 420" fill="none">
        <path class="world-route" :d="connection.path" pathLength="1" />
      </svg>
      <span class="world-node"><span class="world-node-ring"><span></span></span></span>
    </div>
    <div class="world-origin" :style="originStyle"><span></span></div>
  </div>
</template>

<style scoped>
/* 图形保持稳定；命中区域大于视觉圆点，悬停不需要精确命中细小的装饰。 */
.world-canvas { position: relative; width: 100%; max-height: calc(100dvh - 112px); aspect-ratio: 16/7; margin: 0; pointer-events: none; }
.world-pixels, .world-route-layer { position: absolute; inset: 0; display: block; width: 100%; height: 100%; object-fit: contain; }
.world-pixels { opacity: .66; }
.world-connection { position: absolute; inset: 0; }
.world-route-layer { overflow: visible; }
.world-route { stroke: var(--rs-brand-blue); stroke-width: 1.25; stroke-linecap: round; opacity: .28; stroke-dasharray: 1; animation: world-route-draw 900ms var(--login-ease) both !important; animation-delay: var(--route-delay) !important; transition: opacity 160ms ease, stroke-width 160ms ease !important; }
.world-node { position: absolute; left: var(--node-x); top: var(--node-y); display: grid; place-items: center; width: 44px; height: 44px; transform: translate(-50%, -50%); pointer-events: auto; }
.world-node-ring { display: grid; place-items: center; width: 17px; height: 17px; border: 1px solid color-mix(in srgb, var(--rs-brand-blue) 42%, transparent); border-radius: 50%; background: #ffffffe6; transition: background-color 160ms ease, box-shadow 160ms ease !important; }
.world-node-ring > span { width: 6px; height: 6px; border-radius: 50%; background: var(--rs-brand-blue); }
.world-origin { position: absolute; display: grid; place-items: center; width: 30px; height: 30px; border: 1px solid color-mix(in srgb, var(--rs-brand-orange) 30%, transparent); border-radius: 50%; background: color-mix(in srgb, var(--rs-brand-orange) 8%, transparent); transform: translate(-50%, -50%); }
.world-origin > span { width: 10px; height: 10px; border: 2px solid white; border-radius: 50%; background: var(--rs-brand-orange); box-shadow: 0 1px 4px #8c631b26; }
/* 只有精确指针触发高亮，触屏不产生残留悬停状态；文字、弹窗与点击动作均不属于地图。 */
@media (hover: hover) and (pointer: fine) {
  .world-connection:has(.world-node:hover) .world-route { opacity: .85; stroke-width: 1.8; }
  .world-node:hover .world-node-ring { background: var(--rs-brand-blue-soft); box-shadow: 0 0 0 5px color-mix(in srgb, var(--rs-brand-blue) 9%, transparent); }
}
@keyframes world-route-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
/* 小屏幕仅保留背景图形；减少动态效果时连线直接静态呈现。 */
@media (max-width: 1024px) { .world-node { pointer-events: none; } }
@media (prefers-reduced-motion: reduce) { .world-route { animation: none !important; stroke-dashoffset: 0; } .world-node-ring, .world-route { transition: none !important; } }
</style>
