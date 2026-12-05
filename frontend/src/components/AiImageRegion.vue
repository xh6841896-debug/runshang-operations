<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { AiRegion } from '../api/ai-images';

const props = defineProps<{ src: string }>();
const region = defineModel<AiRegion>();
const image = ref<HTMLImageElement>();
const size = ref({ width: 0, height: 0 });
const axes = [{ key: 'x', label: '左' }, { key: 'y', label: '上' }, { key: 'width', label: '宽' }, { key: 'height', label: '高' }] as const;
let start: { x: number; y: number } | undefined;
const overlay = computed(() => region.value && size.value.width ? {
  left: region.value.x / size.value.width * 100 + '%',
  top: region.value.y / size.value.height * 100 + '%',
  width: region.value.width / size.value.width * 100 + '%',
  height: region.value.height / size.value.height * 100 + '%',
} : undefined);

// 选择坐标以原图像素为准，并提供可用键盘输入的等价操作。
function loaded() {
  if (!image.value) return;
  const { naturalWidth: width, naturalHeight: height } = image.value;
  size.value = { width, height };
  if (width >= 16 && height >= 16 && !region.value) {
    const selectedWidth = Math.max(16, Math.floor(width / 2));
    const selectedHeight = Math.max(16, Math.floor(height / 2));
    region.value = { x: Math.min(Math.floor(width / 4), width - selectedWidth),
      y: Math.min(Math.floor(height / 4), height - selectedHeight), width: selectedWidth, height: selectedHeight };
  }
}

function point(event: PointerEvent) {
  if (!image.value || !size.value.width) return;
  const bounds = image.value.getBoundingClientRect();
  return {
    x: Math.round(Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)) * size.value.width),
    y: Math.round(Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height)) * size.value.height),
  };
}

function begin(event: PointerEvent) {
  if (event.button !== 0) return;
  start = point(event);
  if (start) (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
}

function move(event: PointerEvent) {
  const end = point(event);
  if (!start || !end) return;
  region.value = { x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), width: Math.abs(start.x - end.x), height: Math.abs(start.y - end.y) };
}

function input(key: keyof AiRegion, event: Event) {
  if (!region.value) return;
  const next = { ...region.value, [key]: Math.max(0, Math.round(Number((event.target as HTMLInputElement).value))) };
  next.x = Math.min(next.x, size.value.width - 16);
  next.y = Math.min(next.y, size.value.height - 16);
  next.width = Math.max(16, Math.min(next.width, size.value.width - next.x));
  next.height = Math.max(16, Math.min(next.height, size.value.height - next.y));
  region.value = next;
}

watch(() => props.src, () => { size.value = { width: 0, height: 0 }; region.value = undefined; });
</script>

<template>
  <div class="region-control">
    <p>拖动框选要修改的区域，或输入像素坐标。</p>
    <div class="region-image" @pointerdown.prevent="begin" @pointermove="move" @pointerup="move; start = undefined"
      @pointercancel="start = undefined" @lostpointercapture="start = undefined">
      <img ref="image" :src="src" alt="局部改图原图" draggable="false" referrerpolicy="no-referrer" @load="loaded">
      <span v-if="overlay" class="region-box" :style="overlay" aria-hidden="true"></span>
    </div>
    <p v-if="size.width && (size.width < 16 || size.height < 16)">原图尺寸不足以框选 16×16 像素。</p>
    <div v-if="region" class="region-fields">
      <label v-for="axis in axes" :key="axis.key">{{ axis.label }}
        <input type="number" min="0" step="1" :value="region[axis.key]" @change="input(axis.key, $event)">
      </label>
    </div>
  </div>
</template>

<style scoped>
/* 选择区域与图片盒等大，避免 object-fit 留白造成坐标偏移。 */
.region-control { display: grid; gap: 8px; width: 100%; font-size: 13px; }
.region-control p { margin: 0; }
.region-image { position: relative; width: fit-content; max-width: 100%; overflow: hidden; cursor: crosshair; touch-action: none; }
.region-image img { display: block; max-width: 100%; max-height: 310px; width: auto; height: auto; }
.region-box { position: absolute; outline: 2px solid var(--rs-primary); box-shadow: 0 0 0 100vmax rgb(0 0 0 / .36); pointer-events: none; }
.region-fields { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); gap: 6px; }
.region-fields label { display: grid; gap: 4px; }
.region-fields input { width: 100%; min-width: 0; font: inherit; }
</style>
