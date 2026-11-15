<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { VenueDocument } from "../../venue/layout";
import { insideFloor, type VenueCamera } from "../../venue/camera";

/** 点选机位和朝向直接产生渲染契约坐标；不触发提交或产生云端用量。 */
const props=defineProps<{document:VenueDocument;modelValue:VenueCamera;disabled?:boolean}>();
const emit=defineEmits<{"update:modelValue":[value:VenueCamera]}>();
const svg=ref<SVGSVGElement>(),mode=ref<"position"|"target">("position");
const ground=computed(()=>props.document.room.geometry?.outline??[{x:0,y:0},{x:props.document.room.width,y:0},{x:props.document.room.width,y:props.document.room.length},{x:0,y:props.document.room.length}]);
// 机位小地图只画实际布置和固定结构，饰面网格的大外接框不能盖住门窗与通道。
const planObjects=computed(()=>props.document.objects.filter(o=>!o.model?.decorative&&!o.model?.overhead));
const span=computed(()=>Math.max(props.document.room.width,props.document.room.length));
const outline=computed(()=>ground.value.map(p=>`${p.x},${p.y}`).join(" "));
const cone=computed(()=>{const c=props.modelValue,angle=Math.atan2(c.targetY-c.y,c.targetX-c.x),d=span.value*.18;return `${c.x},${c.y} ${c.x+Math.cos(angle-.6)*d},${c.y+Math.sin(angle-.6)*d} ${c.x+Math.cos(angle+.6)*d},${c.y+Math.sin(angle+.6)*d}`;});
function pick(event:PointerEvent) {
  if(props.disabled||!svg.value)return;
  const p=svg.value.createSVGPoint();p.x=event.clientX;p.y=event.clientY;
  const q=p.matrixTransform(svg.value.getScreenCTM()!.inverse());
  if(!insideFloor({x:q.x,y:q.y},props.document))return;
  const x=Math.round(q.x*100)/100,y=Math.round(q.y*100)/100;
  emit("update:modelValue",{...props.modelValue,...(mode.value==="position"?{x,y}:{targetX:x,targetY:y})});
}
// 换场地后只重置选择模式，不把旧机位偷偷换算到新场地。
watch(()=>props.document.room,()=>{mode.value="position";});
</script>
<template>
  <div class="camera-picker">
    <div class="camera-actions"><button type="button" class="secondary-action" :aria-pressed="mode==='position'" :disabled="disabled" @click="mode='position'">{{ $t('放置机位') }}</button><button type="button" class="secondary-action" :aria-pressed="mode==='target'" :disabled="disabled" @click="mode='target'">{{ $t('设置朝向') }}</button></div>
    <p>{{ $t(mode==='position'?'在平面图内点击拍摄位置':'在平面图内点击镜头看向的位置') }}</p>
    <svg ref="svg" :viewBox="`${-span*.04} ${-span*.04} ${document.room.width+span*.08} ${document.room.length+span*.08}`" role="img" :aria-label="$t('拍摄机位平面图')" @pointerdown="pick">
      <polygon :points="outline" fill="var(--rs-surface,#fff)" stroke="#77828e" :stroke-width="span*.004" />
      <line v-for="(wall,i) in document.room.geometry?.walls" :key="i" :x1="wall.start.x" :y1="wall.start.y" :x2="wall.end.x" :y2="wall.end.y" stroke="#5c6670" :stroke-width="wall.thickness" />
      <g v-for="o in planObjects" :key="o.id" :transform="`translate(${o.x} ${o.y}) rotate(${o.rotation})`"><rect :x="-o.width/2" :y="-o.length/2" :width="o.width" :height="o.length" :fill="o.type==='DOOR'?'#70ad97':o.color" opacity=".8" /></g>
      <polygon :points="cone" fill="#507eff" opacity=".16" />
      <line :x1="modelValue.x" :y1="modelValue.y" :x2="modelValue.targetX" :y2="modelValue.targetY" stroke="#426ce2" :stroke-width="span*.004" stroke-dasharray=".5 .3" />
      <circle :cx="modelValue.targetX" :cy="modelValue.targetY" :r="span*.012" fill="white" stroke="#426ce2" :stroke-width="span*.005"><title>{{ $t('镜头朝向') }}</title></circle>
      <circle :cx="modelValue.x" :cy="modelValue.y" :r="span*.018" fill="#426ce2" stroke="white" :stroke-width="span*.006"><title>{{ $t('拍摄位置') }}</title></circle>
    </svg>
  </div>
</template>
<style scoped>
/* 地图与机位参数同栏，蓝点为相机、空心点为目标，视锥显示大致取景范围。 */
.camera-actions{display:flex;gap:8px}.camera-actions button{flex:1;padding:8px;font-size:13px}.camera-actions [aria-pressed=true]{color:var(--rs-primary);border-color:var(--rs-primary);background:var(--rs-primary-soft)}.camera-picker p{font-size:12px;color:var(--rs-text-secondary);line-height:1.7}.camera-picker svg{display:block;width:100%;height:210px;background:var(--rs-surface-soft,#f3f5f8);border-radius:6px;cursor:crosshair;touch-action:none}
</style>
