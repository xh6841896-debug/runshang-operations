<script setup lang="ts">
import worldMap from "../../assets/world-map-pixels.svg";

// 点阵地图仅作装饰：两层共用同一图形，不展示地名、说明或业务数据，也不参与认证与键盘导航。
</script>

<template>
  <div class="world-canvas" aria-hidden="true">
    <img class="world-pixels" :src="worldMap" width="960" height="420" alt="" draggable="false" />
    <!-- 遮罩只提亮地图像素，海洋留白中不会出现矩形光带；装饰不响应鼠标。 -->
    <img class="world-pixels world-sweep-light" :src="worldMap" width="960" height="420" alt="" draggable="false" />
  </div>
</template>

<style scoped>
.world-canvas { position: relative; width: 100%; max-height: calc(100dvh - 112px); aspect-ratio: 16/7; margin: 0; pointer-events: none; }
.world-pixels { position: absolute; inset: 0; display: block; width: 100%; height: 100%; object-fit: contain; opacity: .46; }
/* 登录地图默认持续扫光，仅此装饰覆盖系统动效缩减；不更改全局交互或电脑设置。底图保持静止。 */
.world-sweep-light {
  opacity: .8;
  filter: saturate(1.15) contrast(1.12);
  mask-image: linear-gradient(90deg, transparent 47%, #0008 49%, #000 50%, #0008 51%, transparent 53%);
  mask-size: 300% 100%;
  mask-repeat: no-repeat;
  mask-position: 100% 0;
  animation: world-map-sweep 14s linear infinite !important;
  animation-delay: -5s !important;
}
@keyframes world-map-sweep { from { mask-position: 100% 0; } to { mask-position: 0% 0; } }
/* 窄窗口只降低底图对比，提亮层仍默认扫光，内置浏览器和手机不会因为布局宽度被关闭。 */
@media (max-width: 1024px) {
  .world-pixels:not(.world-sweep-light) { opacity: .38; }
}
</style>
