<script setup lang="ts">
// 统一使用 currentColor 的内联图标，颜色由父组件控制且不会触发额外网络请求。
withDefaults(defineProps<{ name: string; size?: number }>(), { size: 20 });
</script>

<template>
  <svg
    class="app-icon"
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <!-- name 与对应 SVG 路径一一映射；未知名称使用提示图标作为安全兜底。 -->
    <template v-if="name === 'grid'"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></template>
    <!-- 回收站使用独立图标，避免与项目或资源文件夹混淆。 -->
    <template v-else-if="name === 'trash'"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/></template>
    <template v-else-if="name === 'folder'"><path d="M3 7h7l2 2h9v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/><path d="M3 7V5a2 2 0 0 1 2-2h5l2 2h5"/></template>
    <template v-else-if="name === 'layers'"><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/></template>
    <template v-else-if="name === 'users'"><circle cx="9" cy="8" r="4"/><path d="M2.5 21c0-4 2.7-7 6.5-7s6.5 3 6.5 7M17 9a3 3 0 1 0 0-6M17 14c3 0 5 2 5 5"/></template>
    <template v-else-if="name === 'shield'"><path d="M12 3 20 6v6c0 5-3 8-8 10-5-2-8-5-8-10V6l8-3Z"/><path d="m8.5 12 2.2 2.2L16 9"/></template>
    <template v-else-if="name === 'logout'"><path d="M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5M15 8l4 4-4 4M8 12h11"/></template>
    <template v-else-if="name === 'menu'"><path d="M4 7h16M4 12h16M4 17h16"/></template>
    <!-- 设置卡片使用明确的关闭图标，避免落入未知图标兜底。 -->
    <template v-else-if="name === 'close'"><path d="m6 6 12 12M18 6 6 18"/></template>
    <template v-else-if="name === 'bell'"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></template>
    <template v-else-if="name === 'search'"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></template>
    <template v-else-if="name === 'arrow'"><path d="M5 12h14m-5-5 5 5-5 5"/></template>
    <template v-else-if="name === 'eye'"><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.5"/></template>
    <template v-else-if="name === 'eye-off'"><path d="m3 3 18 18M10.6 10.7a2 2 0 0 0 2.7 2.7M9.9 5.2A10.6 10.6 0 0 1 12 5c6 0 9.5 7 9.5 7a16 16 0 0 1-2.2 3.1M6.2 6.3C3.8 8 2.5 12 2.5 12s3.5 7 9.5 7c1.2 0 2.3-.3 3.3-.7"/></template>
    <template v-else-if="name === 'lock'"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></template>
    <template v-else-if="name === 'check'"><path d="m5 12 4 4L19 6"/></template>
    <template v-else-if="name === 'clock'"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></template>
    <template v-else-if="name === 'alert'"><path d="M12 3 2.8 20h18.4L12 3Z"/><path d="M12 9v4M12 17h.01"/></template>
    <template v-else-if="name === 'inbox'"><path d="M4 5h16l2 10v4H2v-4L4 5Z"/><path d="M2 15h6l2 2h4l2-2h6"/></template>
    <template v-else-if="name === 'refresh'"><path d="M20 7v5h-5M4 17v-5h5"/><path d="M18.5 9A7 7 0 0 0 6.7 6.7L4 10m16 4-2.7 3.3A7 7 0 0 1 5.5 15"/></template>
    <template v-else-if="name === 'chevron'"><path d="m9 18 6-6-6-6"/></template>
    <!-- 活动详情复用三点菜单、返回箭头和报名码图标，明确导航层级与操作用途。 -->
    <template v-else-if="name === 'chevron-left'"><path d="m15 18-6-6 6-6"/></template>
    <template v-else-if="name === 'more'"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></template>
    <template v-else-if="name === 'qr'"><rect x="3" y="3" width="6" height="6" rx=".7"/><rect x="15" y="3" width="6" height="6" rx=".7"/><rect x="3" y="15" width="6" height="6" rx=".7"/><path d="M4 12h3M12 3v3M12 9v3h3M18 12h3v3M12 15v6h3M16 16h2v2h3v3h-3"/></template>
    <!-- 工作台辅助图标使用同一线宽，保持本地资源和可继承颜色。 -->
    <template v-else-if="name === 'calendar'"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 10h18M7 14h2M13 14h2M7 18h2"/></template>
    <template v-else-if="name === 'sun'"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5"/></template>
    <!-- 设置统一使用常见齿轮，避免滑杆符号被误认为筛选或显示调整。 -->
    <template v-else-if="name === 'settings'"><path d="m9.5 3-.6 2.4-1.5.9-2.4-.7-2.5 4.3 1.8 1.7v1.8l-1.8 1.7 2.5 4.3 2.4-.7 1.5.9.6 2.4h5l.6-2.4 1.5-.9 2.4.7 2.5-4.3-1.8-1.7v-1.8l1.8-1.7-2.5-4.3-2.4.7-1.5-.9L14.5 3Z"/><circle cx="12" cy="12" r="3"/></template>
    <template v-else-if="name === 'file'"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h5"/></template>
    <!-- 业务分类、负责人和地区使用本地线形图标，所有图标只承担视觉提示。 -->
    <template v-else-if="name === 'user'"><circle cx="12" cy="8" r="4"/><path d="M4 21v-1a8 8 0 0 1 16 0v1"/></template>
    <template v-else-if="name === 'building'"><rect x="5" y="3" width="14" height="18" rx="1"/><path d="M9 7h1M14 7h1M9 11h1M14 11h1M9 15h1M14 15h1M10 21v-3h4v3"/></template>
    <template v-else-if="name === 'pin'"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/></template>
    <template v-else-if="name === 'phone'"><path d="m6 3 3 4-2 3a15 15 0 0 0 7 7l3-2 4 3-1 3C10 23 1 14 3 4Z"/></template>
    <template v-else-if="name === 'briefcase'"><rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V3h8v4M3 12a25 25 0 0 0 18 0M10 12v3h4v-3"/></template>
    <template v-else-if="name === 'plus'"><path d="M12 5v14M5 12h14"/></template>
    <template v-else-if="name === 'chart'"><path d="M3 3v18h18M7 16v-4M12 16V7M17 16v-7"/></template>
    <template v-else-if="name === 'flag'"><path d="M5 22V3c5-4 9 4 14 0v11c-5 4-9-4-14 0"/></template>
    <template v-else-if="name === 'list'"><path d="M8 5h13M8 12h13M8 19h13M3 5h.01M3 12h.01M3 19h.01"/></template>
    <template v-else-if="name === 'check-square'"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="m7 12 3 3 7-7"/></template>
    <template v-else-if="name === 'home'"><path d="m3 10 9-7 9 7v11H3V10Z"/><path d="M9 21v-8h6v8"/></template>
    <template v-else-if="name === 'message'"><path d="M21 11a8 8 0 0 1-8 8H6l-4 3V11a9 9 0 0 1 19 0Z"/><path d="M7 10h10M7 14h6"/></template>
    <template v-else-if="name === 'sparkle'"><path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z"/></template>
    <template v-else-if="name === 'graduation'"><path d="m2 9 10-6 10 6-10 6-10-6ZM6 12v6c4 3 8 3 12 0v-6M22 9v8"/></template>
    <template v-else><circle cx="12" cy="12" r="9"/><path d="M12 8v4m0 4h.01"/></template>
  </svg>
</template>
