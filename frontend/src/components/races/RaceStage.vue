<script setup lang="ts">
import { computed, ref } from 'vue';
import type { RaceElementPosition, RaceScreenLayout, RaceState } from '../../api/races';
import { moveRaceElement, raceElementDefinitions, raceElementPosition, type RaceElementDefinition } from '../../utils/raceLayout';
import RaceWall from './RaceWall.vue';

/** 校准复用原版播放组件，只叠加编辑手柄；正式展示不再根据赛制切换视觉设计。 */
const props=defineProps<{state:RaceState;name:string;screen:'left'|'right';layout:RaceScreenLayout;background?:string;revision?:number;editable?:boolean;selected?:string;still?:boolean}>();
type Bounds=Record<string,RaceElementPosition & {width:number;height:number}>;
const emit=defineEmits<{move:[layout:RaceScreenLayout];select:[id:string];bounds:[elements:Bounds];applied:[revision:number];mediaError:[]}>();
const host=ref<HTMLElement>(),bounds=ref<Bounds>({}),drag=ref<{id:string;pointer:number;startX:number;startY:number;x:number;y:number;width:number;height:number}>();
const state=computed(()=>({...props.state,[props.screen==='left'?'leftLayout':'rightLayout']:props.layout}));
const backgrounds=computed(()=>({left:props.screen==='left'?props.background||'':'',right:props.screen==='right'?props.background||'':''}));
const elements=computed(()=>raceElementDefinitions(['ROUND3','ROUND3_TIEBREAK','FINAL_REVIEW','AWARDS'].includes(props.state.phase),props.state.teams.length).filter(element=>bounds.value[element.id]).map(element=>({...element,...bounds.value[element.id]})));
function measure(value:Bounds,screen:'left'|'right'){if(screen===props.screen){bounds.value=value;emit('bounds',value);}}
function style(element:RaceElementDefinition){const p=raceElementPosition(element,props.layout);return {left:`${p.x}%`,top:`${p.y}%`,width:`${element.width}%`,height:`${element.height}%`};}
function start(event:PointerEvent,element:RaceElementDefinition){
  if(!props.editable || event.button!==0)return;
  const rect=host.value!.getBoundingClientRect();if(!rect.width||!rect.height)return;
  event.preventDefault();emit('select',element.id);(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  drag.value={id:element.id,pointer:event.pointerId,startX:event.clientX,startY:event.clientY,...raceElementPosition(element,props.layout),width:rect.width,height:rect.height};
}
function move(event:PointerEvent,element:RaceElementDefinition){
  const current=drag.value;if(!props.editable||!current||current.id!==element.id||current.pointer!==event.pointerId)return;
  emit('move',moveRaceElement(props.layout,element,{x:current.x+(event.clientX-current.startX)/current.width*100,y:current.y+(event.clientY-current.startY)/current.height*100}));
}
function end(event:PointerEvent){if(drag.value?.pointer===event.pointerId)drag.value=undefined;}
function keyboard(event:KeyboardEvent,element:RaceElementDefinition){
  if(!props.editable)return;
  const direction:Record<string,[number,number]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]},step=direction[event.key];
  if(!step)return;event.preventDefault();emit('select',element.id);
  const p=raceElementPosition(element,props.layout),distance=event.shiftKey?10:1;
  emit('move',moveRaceElement(props.layout,element,{x:p.x+step[0]*distance/1280*100,y:p.y+step[1]*distance/1152*100}));
}
</script>
<template>
  <section ref="host" class="race-original-stage">
    <RaceWall :state="state" :name="name" :screen="screen" :backgrounds="backgrounds" :revision="revision" :still="still" :editing="editable" @bounds="measure" @applied="emit('applied',$event)" @status="$event==='ERROR' && emit('mediaError')" />
    <template v-if="editable"><button v-for="element in elements" :key="element.id" type="button" class="race-calibration-handle" :class="{'is-selected':selected===element.id}" :style="style(element)" :data-element="element.id" :aria-label="$t(element.label)" @pointerdown="start($event,element)" @pointermove="move($event,element)" @pointerup="end" @pointercancel="end" @lostpointercapture="end" @keydown="keyboard($event,element)" @focus="emit('select',element.id)"><span>{{ $t(element.label) }}</span></button></template>
  </section>
</template>
<style scoped>
/* 手柄只存在于校准预览，背景、卡片和进度条全部由原版渲染器绘制。 */
.race-original-stage{position:relative;width:100%;height:100%;overflow:hidden}.race-original-stage>.race-wall{height:100%;aspect-ratio:auto}.race-calibration-handle{position:absolute;z-index:5;min-height:0;padding:0;border:1px dashed transparent;background:transparent;color:#fff;touch-action:none;cursor:move}.race-calibration-handle:hover,.race-calibration-handle:focus-visible,.race-calibration-handle.is-selected{border-color:#7bc9ff;outline:1px solid #112e49}.race-calibration-handle>span{position:absolute;left:0;top:0;padding:2px 5px;background:#163f69;color:#fff;font-size:10px;white-space:nowrap;pointer-events:none;opacity:0}.race-calibration-handle:hover>span,.race-calibration-handle.is-selected>span{opacity:1}
</style>
