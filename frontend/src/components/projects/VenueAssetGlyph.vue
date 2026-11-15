<script setup lang="ts">
import type { ObjectType } from '../../venue/layout';
/** 资源缩略图用俯视建筑符号区分构件与家具，不依赖外部图片或图标服务。 */
defineProps<{type:ObjectType|'FLOORPLAN'|'IMPORT'|'WALL'|'ROOM'}>();
</script>
<template>
  <svg viewBox="0 0 72 58" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true" class="venue-asset-glyph">
    <g v-if="type==='FLOORPLAN'"><path d="M12 48V13h21V7h25v41H12Z" fill="#f3f3f3"/><path d="M33 13v20H12m21 0h25M44 33v15"/><path d="M22 48v-8h8m14-17h14"/></g>
    <g v-else-if="type==='IMPORT'"><path d="m8 39 37-26 20 14-37 26L8 39Z" fill="#eee"/><path d="m16 36 16 11 23-17-10-7-11 8v6m6-21V4m-7 7 7-7 7 7"/></g>
    <g v-else-if="type==='WALL'"><path d="M13 9h45v7H21v34h-8V9Z" fill="#555"/></g>
    <g v-else-if="type==='ROOM'"><path d="M14 9h44v41H14z" fill="#ddd" stroke-width="4"/></g>
    <g v-else-if="type==='DOOR'||type==='EXIT'"><path d="M9 47h15m25 0h15M24 47V16h3v31m0-31a31 31 0 0 1 31 31M49 47h9"/><path d="M9 43h15v8H9zM58 43h7v8h-7z" fill="#ddd"/></g>
    <g v-else-if="type==='WINDOW'"><path d="M7 25h58v9H7z" fill="#ddd"/><path d="M17 25v9m38-9v9M17 29.5h38"/></g>
    <g v-else-if="type==='OBSTACLE'"><path d="M19 14h34v34H19z" fill="#d7d7d7"/><path d="m19 14 8-6h34v33l-8 7M53 14l8-6"/></g>
    <g v-else-if="type==='TABLE'||type==='COFFEE_TABLE'"><rect x="9" y="16" width="54" height="28" rx="1" fill="#e4e4e4"/><path d="M14 44v6m44-6v6M9 22h54"/></g>
    <g v-else-if="type==='ROUND_TABLE'"><ellipse cx="36" cy="28" rx="25" ry="20" fill="#e3e3e3"/><ellipse cx="36" cy="28" rx="20" ry="15" stroke="#aaa"/></g>
    <g v-else-if="type==='CHAIR'"><rect x="20" y="10" width="32" height="12" rx="3" fill="#ccc"/><rect x="17" y="22" width="38" height="23" rx="3" fill="#eee"/><path d="M17 25h6v15h-6m38-15h-6v15h6M22 45v6m28-6v6"/></g>
    <g v-else-if="type==='SOFA'"><rect x="7" y="16" width="58" height="32" rx="5" fill="#ddd"/><path d="M14 16v24h44V16M36 20v20M7 24h7m44 0h7M14 48v4m44-4v4"/></g>
    <g v-else-if="type==='STAGE'"><path d="M7 16h58v28H7z" fill="#ddd"/><path d="m7 44 5 6h48l5-6M28 50v4h16v-4M7 20h58"/></g>
    <g v-else-if="type==='LECTERN'||type==='CHECKIN'"><path d="M15 16h42v30H15z" fill="#ddd"/><path d="m12 12 6-5h39l5 5v5H12v-5Zm13 34v5h22v-5"/></g>
    <g v-else-if="type==='SCREEN'||type==='BACKDROP'"><path d="M8 9h56v35H8z" fill="#e4e4e4"/><path d="M12 13h48v27H12zM29 44v7m14-7v7m-20 0h26"/></g>
    <g v-else-if="type==='TRUSS'"><path d="M10 50V9h52v41M16 50V15h40v35M10 9l6 6m0 0 10-6 10 6L46 9l10 6 6-6M10 19l6 10-6 10 6 11m46-31-6 10 6 10-6 11"/></g>
    <g v-else-if="type==='SPEAKER'"><rect x="22" y="7" width="28" height="44" rx="2" fill="#ddd"/><circle cx="36" cy="34" r="9"/><circle cx="36" cy="16" r="4"/></g>
    <g v-else-if="type==='NAMEPLATE'"><path d="m12 44 10-30h37L49 44H12Zm37 0h13l-3-30" fill="#eee"/><path d="M26 25h22m-25 8h22"/></g>
    <g v-else><path d="m12 19 24-12 24 12v26L36 55 12 43V19Z" fill="#e5e5e5"/><path d="m12 19 24 12 24-12M36 31v24"/></g>
  </svg>
</template>
