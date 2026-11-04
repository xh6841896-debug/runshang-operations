<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
// 场地布局沿用原型示意，非真实照片；选择结果写入现有设施说明。
import { useId } from "vue";
defineProps<{ layout: string }>();
const gridId = useId();
</script>
<template>
  <div class="venue-sketch">
    <svg
      viewBox="0 0 400 176"
      role="img"
      :aria-label="layout + $t('场地布局示意，非实际照片')"
    >
      <defs>
        <pattern
          :id="gridId"
          width="20"
          height="20"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M20 0H0V20"
            fill="none"
            stroke="currentColor"
            opacity="0.06"
          />
        </pattern>
      </defs>
      <rect width="400" height="176" :fill="`url(#${gridId})`" />
      <rect
        x="97"
        y="18"
        width="208"
        height="144"
        rx="4"
        fill="white"
        stroke="#b7c6d9"
        stroke-width="1.5"
      />
      <rect x="149" y="22" width="104" height="7" rx="2" fill="#6e90be" />
      <rect x="182" y="39" width="39" height="13" rx="2" fill="#d8e4f3" />
      <g v-if="layout === '围桌式'">
        <rect
          x="154"
          y="64"
          width="94"
          height="58"
          rx="17"
          fill="#d8e4f3"
          stroke="#aebfd6"
        />
        <rect
          v-for="i in 4"
          :key="i"
          :x="144 + i * 22"
          y="56"
          width="14"
          height="7"
          rx="2"
          fill="#97b0cf"
        />
        <rect
          v-for="i in 4"
          :key="'b' + i"
          :x="144 + i * 22"
          y="125"
          width="14"
          height="7"
          rx="2"
          fill="#97b0cf"
        />
      </g>
      <g v-else>
        <g v-for="r in 3" :key="r">
          <g v-for="c in 4" :key="c">
            <rect
              :x="83 + c * 41"
              :y="43 + r * 28"
              width="29"
              :height="layout === '课桌式' ? 11 : 5"
              rx="2"
              fill="#dae4f1"
              stroke="#a7bedb"
            />
            <rect
              :x="92 + c * 41"
              :y="56 + r * 28"
              width="11"
              height="5"
              rx="2"
              fill="#779bc7"
            />
          </g>
        </g>
      </g>
      <path d="M270 163v-14h20v14" fill="#edf2f7" stroke="#b7c6d9" />
      <path d="M310 68h14m-14 4h14m-14 4h14" stroke="#aec0d7" />
      <text x="200" y="173" text-anchor="middle" fill="#586f8d" font-size="9">
        ENTRANCE
      </text>
      <circle cx="82" cy="37" r="10" fill="#cadae3" />
      <circle cx="320" cy="142" r="9" fill="#cadae3" /></svg
    ><span class="sketch-label">{{ layout }}{{ $t(" · 布局示意") }}</span>
  </div>
</template>

<style scoped>
/* 示意图跟随卡片宽度缩放，避免原型全局样式缺失时出现默认 SVG 尺寸。 */
.venue-sketch{background:#f4f7fa;border-radius:10px;overflow:hidden}.venue-sketch svg{display:block;width:100%;height:auto}.sketch-label{display:block;padding:6px 12px;font-size:var(--rs-font-size-body);color:#5b6980;text-align:center}
</style>
