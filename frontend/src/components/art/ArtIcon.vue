<script setup lang="ts">
import { Icon } from '@iconify/vue';
import menu from '@iconify-icons/ri/menu-2-fill';
import refresh from '@iconify-icons/ri/refresh-line';
import apps from '@iconify-icons/ri/function-line';
import search from '@iconify-icons/ri/search-line';
import fullscreen from '@iconify-icons/ri/fullscreen-fill';
import translate from '@iconify-icons/ri/translate-2';
import bell from '@iconify-icons/ri/notification-2-line';
import message from '@iconify-icons/ri/message-3-line';
import settings from '@iconify-icons/ri/settings-line';
import moon from '@iconify-icons/ri/moon-line';
import sun from '@iconify-icons/ri/sun-fill';
import home from '@iconify-icons/ri/home-5-line';
import folder from '@iconify-icons/ri/folder-3-line';
import calendar from '@iconify-icons/ri/calendar-line';
import task from '@iconify-icons/ri/task-line';
import file from '@iconify-icons/ri/file-list-3-line';
import users from '@iconify-icons/ri/team-line';
import flag from '@iconify-icons/ri/flag-line';
import sparkle from '@iconify-icons/ri/sparkling-line';
import close from '@iconify-icons/ri/close-line';
import down from '@iconify-icons/ri/arrow-down-s-line';
import user from '@iconify-icons/ri/user-3-line';
import lock from '@iconify-icons/ri/lock-line';
import logout from '@iconify-icons/ri/logout-box-r-line';
import check from '@iconify-icons/ri/check-line';
import more from '@iconify-icons/ri/more-2-fill';
import book from '@iconify-icons/ri/book-2-line';
import building from '@iconify-icons/ri/building-line';
import edit from '@iconify-icons/ri/edit-line';
import download from '@iconify-icons/ri/download-line';
import play from '@iconify-icons/ri/play-circle-line';
import shield from '@iconify-icons/ri/shield-check-line';
// 编辑工作台沿用同一套本地图标，避免使用含义不一致的文字符号。
import back from '@iconify-icons/ri/arrow-left-line';
import save from '@iconify-icons/ri/save-3-line';
import undo from '@iconify-icons/ri/arrow-go-back-line';
import redo from '@iconify-icons/ri/arrow-go-forward-line';
import add from '@iconify-icons/ri/add-line';
import cursor from '@iconify-icons/ri/cursor-line';
import pan from '@iconify-icons/ri/hand';
import ruler from '@iconify-icons/ri/ruler-line';
import move from '@iconify-icons/ri/drag-move-2-line';
import rotate from '@iconify-icons/ri/anticlockwise-line';
import copy from '@iconify-icons/ri/file-copy-line';
import trash from '@iconify-icons/ri/delete-bin-line';
// 隐藏和隔离属于临时视图状态，用眼睛图标与删除动作区分。
import eye from '@iconify-icons/ri/eye-line';
import eyeOff from '@iconify-icons/ri/eye-off-line';
// 与参考系统相同的 Remix 图标在构建时打包，内网运行不向图标服务发起请求。
defineProps<{name:string; size?:number}>();
const icons={menu,refresh,apps,search,fullscreen,translate,bell,message,settings,moon,sun,home,folder,calendar,task,file,users,flag,sparkle,close,down,user,lock,logout,check,more,book,shield,building,edit,download,play,back,save,undo,redo,add,cursor,pan,ruler,move,rotate,copy,delete:trash,eye,eyeOff} as const;
function resolve(name:string){return icons[name as keyof typeof icons]||icons.folder;}
</script>
<template><Icon :icon="resolve(name)" :width="size||20" :height="size||20" aria-hidden="true" class="art-icon" /></template>
