<script setup lang="ts">
import { Icon } from '@iconify/vue';
import icon0 from '@iconify-icons/ri/layout-grid-line';
import icon1 from '@iconify-icons/ri/delete-bin-line';
import icon2 from '@iconify-icons/ri/folder-3-line';
import icon3 from '@iconify-icons/ri/stack-line';
import icon4 from '@iconify-icons/ri/team-line';
import icon5 from '@iconify-icons/ri/shield-check-line';
import icon6 from '@iconify-icons/ri/logout-box-r-line';
import icon7 from '@iconify-icons/ri/menu-2-fill';
import icon8 from '@iconify-icons/ri/close-line';
import icon9 from '@iconify-icons/ri/notification-2-line';
import icon10 from '@iconify-icons/ri/search-line';
import icon11 from '@iconify-icons/ri/arrow-right-line';
import icon12 from '@iconify-icons/ri/eye-line';
import icon13 from '@iconify-icons/ri/eye-off-line';
import icon14 from '@iconify-icons/ri/lock-line';
import icon15 from '@iconify-icons/ri/check-line';
import icon16 from '@iconify-icons/ri/time-line';
import icon17 from '@iconify-icons/ri/alert-line';
import icon18 from '@iconify-icons/ri/inbox-line';
import icon19 from '@iconify-icons/ri/refresh-line';
import icon20 from '@iconify-icons/ri/arrow-right-s-line';
import icon21 from '@iconify-icons/ri/arrow-left-s-line';
import icon22 from '@iconify-icons/ri/more-2-fill';
import icon23 from '@iconify-icons/ri/qr-code-line';
import icon24 from '@iconify-icons/ri/calendar-line';
import icon25 from '@iconify-icons/ri/sun-line';
import icon26 from '@iconify-icons/ri/settings-line';
import icon27 from '@iconify-icons/ri/file-list-3-line';
import icon28 from '@iconify-icons/ri/user-3-line';
import icon29 from '@iconify-icons/ri/building-line';
import icon30 from '@iconify-icons/ri/map-pin-line';
import icon31 from '@iconify-icons/ri/phone-line';
import icon32 from '@iconify-icons/ri/briefcase-line';
import icon33 from '@iconify-icons/ri/add-line';
import icon34 from '@iconify-icons/ri/bar-chart-line';
import icon35 from '@iconify-icons/ri/flag-line';
import icon36 from '@iconify-icons/ri/list-check';
import icon37 from '@iconify-icons/ri/checkbox-line';
import icon38 from '@iconify-icons/ri/home-5-line';
import icon39 from '@iconify-icons/ri/message-3-line';
import icon40 from '@iconify-icons/ri/sparkling-line';
import icon41 from '@iconify-icons/ri/graduation-cap-line';
import downloadIcon from '@iconify-icons/ri/download-line';
// 业务页面直接统一为 Art 的 Remix 图标；沿用原名称契约，静态打包不调用远端服务。
withDefaults(defineProps<{name:string;size?:number}>(),{size:20});
// 下载入口必须显式映射，避免未知名称回退成告警图标。
const icons={
 'download':downloadIcon,
 'grid':icon0,
 'trash':icon1,
 'folder':icon2,
 'layers':icon3,
 'users':icon4,
 'shield':icon5,
 'logout':icon6,
 'menu':icon7,
 'close':icon8,
 'bell':icon9,
 'search':icon10,
 'arrow':icon11,
 'eye':icon12,
 'eye-off':icon13,
 'lock':icon14,
 'check':icon15,
 'clock':icon16,
 'alert':icon17,
 'inbox':icon18,
 'refresh':icon19,
 'chevron':icon20,
 'chevron-left':icon21,
 'more':icon22,
 'qr':icon23,
 'calendar':icon24,
 'sun':icon25,
 'settings':icon26,
 'file':icon27,
 'user':icon28,
 'building':icon29,
 'pin':icon30,
 'phone':icon31,
 'briefcase':icon32,
 'plus':icon33,
 'chart':icon34,
 'flag':icon35,
 'list':icon36,
 'check-square':icon37,
 'home':icon38,
 'message':icon39,
 'sparkle':icon40,
 'graduation':icon41
};
function resolve(name:string){return icons[name as keyof typeof icons]||icons.alert;}
</script>
<template><Icon :icon="resolve(name)" :width="size" :height="size" class="app-icon art-icon" :style="{fill:'currentColor',stroke:'none'}" aria-hidden="true" /></template>
