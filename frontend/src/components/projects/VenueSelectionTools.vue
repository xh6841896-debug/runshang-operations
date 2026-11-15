<script setup lang="ts">
/** 选中物品的就近操作条：二维/三维共用动作，由父页写入同一撤销事务。 */
import { ref } from 'vue';
import ArtIcon from '../art/ArtIcon.vue';
defineProps<{locked:boolean}>();
const emit=defineEmits<{action:[value:'move'|'rotate'|'elevate'|'copy'|'delete'|'lock'|'focus'|'arrange'|'replace'|'material'|'assembly'|'hide'|'isolate']}>();
const menu=ref<HTMLDetailsElement>(),menuUp=ref(false);
// 菜单在画布边缘向上展开；焦点离开后关闭，不遮住底部缩放与视图控件。
function positionMenu(){if(!menu.value?.open)return;const rect=menu.value.getBoundingClientRect(),frame=menu.value.closest('.venue-view')?.getBoundingClientRect();menuUp.value=(frame?.bottom||innerHeight)-rect.bottom<260;}
function menuBlur(event:FocusEvent){if(menu.value&&!menu.value.contains(event.relatedTarget as Node|null))menu.value.open=false;}
function more(value:'arrange'|'replace'|'material'|'assembly'|'hide'|'isolate'){if(menu.value)menu.value.open=false;emit('action',value);}
function close(){if(menu.value){menu.value.open=false;menu.value.querySelector('summary')?.focus();}}
</script>
<template><div class="venue-selection-tools" role="toolbar" aria-label="选中物品快捷操作" @pointerdown.stop>
  <button title="移动" aria-label="移动选中物品" :disabled="locked" @click="emit('action','move')"><ArtIcon name="move" :size="16" /></button>
  <button title="旋转 · R" aria-label="旋转选中物品" :disabled="locked" @click="emit('action','rotate')"><ArtIcon name="rotate" :size="16" /></button>
  <button title="升降" aria-label="升降选中物品" :disabled="locked" @click="emit('action','elevate')">↥</button><i />
  <button title="聚焦 · F" aria-label="聚焦选中物品" @click="emit('action','focus')"><ArtIcon name="fullscreen" :size="15" /></button>
  <button title="复制" aria-label="复制选中物品" :disabled="locked" @click="emit('action','copy')"><ArtIcon name="copy" :size="15" /></button>
  <button :title="locked?'解锁':'锁定'" :aria-label="locked?'解锁选中物品':'锁定选中物品'" @click="emit('action','lock')"><ArtIcon name="lock" :size="15" /></button>
  <button title="删除 · Delete" aria-label="删除选中物品" :disabled="locked" @click="emit('action','delete')"><ArtIcon name="delete" :size="15" /></button>
<details ref="menu" class="venue-action-menu" :class="{'opens-up':menuUp}" @toggle="positionMenu" @focusout="menuBlur" @keydown.esc.stop.prevent="close"><summary aria-label="更多物品操作" title="更多操作"><ArtIcon name="more" :size="17" /></summary><div><button :disabled="locked" @click="more('arrange')">对齐与阵列</button><button :disabled="locked" @click="more('replace')">替换同类物品</button><button :disabled="locked" @click="more('material')">同步材质</button><button :disabled="locked" @click="more('assembly')">保存组合素材</button><hr /><button @click="more('hide')">隐藏选中物品</button><button @click="more('isolate')">仅显示选中物品</button></div></details></div></template>
<style scoped>
/* 更多操作按需展开，离开画布选择后随工具条一起关闭；Esc 返回触发按钮。 */
.venue-action-menu{position:relative}.venue-action-menu summary{display:grid;place-items:center;width:32px;height:32px;cursor:pointer;list-style:none;border-radius:5px}.venue-action-menu summary::-webkit-details-marker{display:none}.venue-action-menu[open] summary{background:#eee}.venue-action-menu>div{position:absolute;right:0;top:calc(100% + 7px);display:grid;padding:6px;background:#fff;border:1px solid #eee;border-radius:8px;box-shadow:0 5px 22px #0002;min-width:150px}.venue-action-menu.opens-up>div{top:auto;bottom:calc(100% + 7px)}.venue-action-menu>div button{display:block;width:100%;text-align:left;font-size:12px;padding:7px 10px;height:auto}.venue-action-menu hr{width:100%;border:0;border-top:1px solid #eee;margin:4px 0}
/* 固定触控尺寸与单层浅色浮条，不随画布缩放改变按钮大小。 */
.venue-selection-tools{display:flex;align-items:center;gap:2px;padding:5px;background:#fff;border:1px solid #ececec;border-radius:9px;box-shadow:0 4px 20px #0002;white-space:nowrap}.venue-selection-tools button{display:grid;place-items:center;width:32px;height:32px;padding:5px;border:0;border-radius:5px;background:transparent;color:#444;font-size:21px;cursor:pointer}.venue-selection-tools button:hover{background:#f0f0ee}.venue-selection-tools button:disabled{opacity:.35;cursor:default}.venue-selection-tools i{height:16px;border-left:1px solid #ddd;margin:0 3px}
</style>
