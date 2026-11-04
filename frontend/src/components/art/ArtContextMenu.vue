<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref } from 'vue';
import ArtIcon from './ArtIcon.vue';
export interface ArtMenuItem {key:string;label:string;icon?:string;disabled?:boolean;separator?:boolean}
// 将 Art 的定位式右键菜单接到业务动作；外部数据不能声明脚本或导航地址。
withDefaults(defineProps<{items:ArtMenuItem[];label?:string}>(),{label:'快捷操作'});
const emit=defineEmits<{select:[key:string]}>();
const visible=ref(false),x=ref(0),y=ref(0),menu=ref<HTMLElement>();
let trigger:HTMLElement|undefined;
function hide(focus=false){visible.value=false;if(focus&&trigger?.isConnected)trigger.focus();}
async function show(event:MouseEvent){
 event.preventDefault();trigger=event.currentTarget instanceof HTMLElement?event.currentTarget:undefined;
 x.value=event.clientX||trigger?.getBoundingClientRect().left||8;y.value=event.clientY||trigger?.getBoundingClientRect().bottom||8;visible.value=true;
 await nextTick();const rect=menu.value?.getBoundingClientRect();x.value=Math.max(8,Math.min(x.value,innerWidth-(rect?.width||180)-8));y.value=Math.max(8,Math.min(y.value,innerHeight-(rect?.height||200)-8));menu.value?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
}
function choose(key:string){hide();emit('select',key);}
function keydown(event:KeyboardEvent){
 if(event.key==='Escape'){event.preventDefault();hide(true);return;}
 const items=Array.from(menu.value?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')||[]);if(!items.length)return;
 const index=items.indexOf(document.activeElement as HTMLButtonElement);
 if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){event.preventDefault();items[event.key==='Home'?0:event.key==='End'?items.length-1:(index+(event.key==='ArrowDown'?1:-1)+items.length)%items.length]?.focus();}
 if(event.key==='Tab')hide();
}
function outside(event:PointerEvent){if(visible.value&&!menu.value?.contains(event.target as Node))hide();}
function close(){hide();}
onMounted(()=>{document.addEventListener('pointerdown',outside);window.addEventListener('resize',close);window.addEventListener('scroll',close,true);});
onUnmounted(()=>{document.removeEventListener('pointerdown',outside);window.removeEventListener('resize',close);window.removeEventListener('scroll',close,true);});
defineExpose({show,hide});
</script>
<template><Teleport to="body"><Transition name="art-fade"><div v-if="visible" ref="menu" class="art-context-menu" role="menu" :aria-label="label" :style="{left:x+'px',top:y+'px'}" @keydown="keydown" @contextmenu.prevent><template v-for="item in items" :key="item.key"><hr v-if="item.separator" /><button type="button" role="menuitem" :disabled="item.disabled" @click="choose(item.key)"><ArtIcon v-if="item.icon" :name="item.icon" :size="16" />{{ $t(item.label) }}</button></template></div></Transition></Teleport></template>
<style scoped>
/* 与 Art 右键菜单一致的浮层尺度，定位限制在视口；点击外部、滚动及 Esc 均释放浮层。 */
.art-context-menu{position:fixed;z-index:4000;min-width:180px;max-width:calc(100vw - 16px);padding:6px;border:1px solid var(--rs-border);border-radius:10px;background:var(--rs-surface);box-shadow:0 4px 24px #0002;color:var(--rs-text)}.art-context-menu button{display:flex;align-items:center;gap:10px;width:100%;min-height:36px;border:0;border-radius:5px;padding:8px 12px;background:none;color:inherit;font:inherit;font-size:var(--rs-font-size-body);text-align:left;cursor:pointer}.art-context-menu button:is(:hover,:focus-visible){background:var(--rs-primary-soft);color:var(--rs-primary)}.art-context-menu button:disabled{opacity:.45;cursor:default}.art-context-menu hr{margin:5px 0;border:0;border-top:1px solid var(--rs-border)}
</style>
