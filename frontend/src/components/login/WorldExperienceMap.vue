<script setup lang="ts">
import { ref, onMounted, onUnmounted } from "vue";
import worldMap from "../../assets/world-map-pixels.svg";

// 以福建的近似坐标作为固定起点，先扩展国内再连接国际；所有坐标仅作装饰，不对应客户或活动记录。
const domesticDestinations = [
  [116.4, 39.9], [126.6, 45.8], [108.9, 34.3], [104.1, 30.7],
  [102.7, 25], [108.3, 22.8], [87.6, 43.8], [91.1, 29.7]
] as const;
const internationalDestinations = [
  [-74, 40.7], [-118.2, 34.1], [-123.1, 49.3], [-99.1, 19.4],
  [-46.6, -23.6], [-58.4, -34.6], [-70.7, -33.4], [-.1, 51.5],
  [2.4, 48.9], [13.4, 52.5], [12.5, 41.9], [28, -26.2],
  [18.4, -33.9], [31.2, 30], [55.3, 25.2], [28.9, 41],
  [77.2, 28.6], [72.9, 19.1], [103.8, 1.4], [100.5, 13.8],
  [139.7, 35.7], [126.9, 37.6],
  [151.2, -33.9], [144.9, -37.8], [174.8, -36.8]
] as const;
interface MapPoint { x: number; y: number }
let sequence = 0, rotationTimer = 0;

// 与静态地图共用等距圆柱投影，避免更换像素密度后起点或图标偏离陆地。
function project(lng: number, lat: number): MapPoint {
  return { x: 24 + (lng + 180) * 912 / 360, y: 24 + (85 - lat) * 912 / 360 };
}
const origin = project(119.3, 26.1);

function pickDestinations(coordinates: readonly (readonly [number, number])[], occupied: MapPoint[], minimumDistance: number) {
  // 国内使用较小间距保留近距离扩展，国际使用较大间距；仅随机排列候选点，不改变福建起点。
  const candidates = coordinates.map(([lng, lat]) => ({ ...project(lng, lat), order: Math.random() })).sort((a, b) => a.order - b.order);
  const points: MapPoint[] = [];
  for (const point of candidates) {
    if ([...occupied, ...points].every(other => Math.hypot(point.x - other.x, point.y - other.y) >= minimumDistance)) points.push(point);
    if (points.length === 3) break;
  }
  return points;
}

function createRoute() {
  const domestic = pickDestinations(domesticDestinations, [origin], 28);
  const international = pickDestinations(internationalDestinations, [origin, ...domestic], 140);
  // 国内弧线全部到达后才进入国际阶段；目的地图标在连线到达时弹出，每条线都从福建放射。
  const destinations = [
    ...domestic.map((point, index) => ({ ...point, delay: .45 + index * 1.4, duration: 1.2, domestic: true })),
    ...international.map((point, index) => ({ ...point, delay: 5.05 + index * 2, duration: 1.8, domestic: false }))
  ];
  const links = destinations.map(target => {
    const lift = Math.min(100, Math.hypot(target.x - origin.x, target.y - origin.y) * .22);
    const controlY = Math.max(16, (origin.y + target.y) / 2 - lift);
    return { ...target, path: `M${origin.x} ${origin.y}Q${(origin.x + target.x) / 2} ${controlY} ${target.x} ${target.y}` };
  });
  const points = [{ ...origin, delay: 0, domestic: false }, ...destinations.map(point => ({ ...point, delay: point.delay + point.duration }))];
  return { id: sequence++, points, links };
}
const route = ref(createRoute());
onMounted(() => { rotationTimer = window.setInterval(() => { route.value = createRoute(); }, 16_000); });
// 离开登录页时停止轮换；SVG 的局部动画与节点一起释放，不向认证流程添加等待。
onUnmounted(() => window.clearInterval(rotationTimer));
</script>

<template>
  <div class="world-canvas" aria-hidden="true">
    <img class="world-pixels" :src="worldMap" width="960" height="420" alt="" draggable="false" />
    <!-- 固定福建起点，先国内后国际；只轮换目的地和连线，地图不重绘、不变形，也不显示地点文字。 -->
    <svg :key="route.id" class="world-route-layer" viewBox="0 0 960 420" fill="none">
      <path v-for="(link, index) in route.links" :key="index" class="world-route" :d="link.path" pathLength="1" :style="{ '--route-delay': `${link.delay}s`, '--route-duration': `${link.duration}s` }" />
      <g v-for="(point, index) in route.points" :key="index" :transform="`translate(${point.x} ${point.y})`">
        <!-- 坐标变换在外层，弹出动画在内层，避免 CSS transform 覆盖 SVG 的定位。 -->
        <g class="world-pin" :style="{ '--pin-delay': `${point.delay}s` }">
          <circle r="9" fill="var(--rs-brand-orange)" fill-opacity=".14" />
          <circle r="3" fill="var(--rs-brand-orange)" />
          <!-- 国内图标略小，避免邻近地点互相遮挡；图标尖端仍与弧线终点重合。 -->
          <g :transform="point.domestic ? 'scale(.6)' : 'scale(.8)'">
            <path d="M0 0C-3-4-10-10-10-17a10 10 0 1 1 20 0C10-10 3-4 0 0Z" fill="var(--rs-brand-orange)" stroke="white" stroke-width="2" />
            <circle cy="-17" r="3.5" fill="white" />
          </g>
        </g>
      </g>
    </svg>
  </div>
</template>

<style scoped>
/* 图像与地点共用 960×420 画布，按相同比例尽量填满左栏；只保留品牌与底部所需的高度余量。 */
.world-canvas { position: relative; width: 100%; max-height: calc(100dvh - 112px); aspect-ratio: 16/7; pointer-events: none; transform: translate3d(var(--pointer-x, 0px), var(--pointer-y, 0px), 0); transition: transform 220ms var(--login-ease) !important; }
.world-pixels, .world-route-layer { position: absolute; inset: 0; display: block; width: 100%; height: 100%; object-fit: contain; }
/* 路线仅在尾声淡出，然后轮换少量地点；地图本身保持静止，不显示业务统计或地点文字。 */
.world-route-layer { overflow: visible; animation: world-route-cycle 16s linear both !important; }
.world-route { stroke: var(--rs-brand-blue); stroke-width: 1.7; stroke-linecap: round; stroke-dasharray: 1; stroke-dashoffset: 1; animation: world-route-draw var(--route-duration) ease-in-out both !important; animation-delay: var(--route-delay) !important; }
.world-pin { transform-box: fill-box; transform-origin: center; animation: world-pin-in 240ms ease-out both !important; animation-delay: var(--pin-delay) !important; }
@keyframes world-route-draw { from { opacity: 0; stroke-dashoffset: 1; } to { opacity: .7; stroke-dashoffset: 0; } }
@keyframes world-pin-in { from { opacity: 0; transform: translateY(5px) scale(.85); } to { opacity: 1; transform: none; } }
@keyframes world-route-cycle { 0%, 90% { opacity: 1; } 100% { opacity: 0; } }
</style>
