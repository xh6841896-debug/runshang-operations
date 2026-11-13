<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { VenueDocument, VenueObject } from "../../venue/layout";
import { round, selectWithin } from "../../venue/layout";
import { distanceGuides, snapMovement, type DistanceGuide } from "../../venue/measurement";
/** SVG 的 viewBox 直接用米，缩放只改变视图，不改物品尺寸；拖动整组时保持相对坐标。 */
const props = defineProps<{ document: VenueDocument; selected: string[]; editable: boolean; snap: boolean; labels: boolean; selectionMode?: boolean; preview?: VenueObject[]; placing?:VenueObject; measuring?:boolean }>();
const emit = defineEmits<{ select: [ids: string[]]; begin: []; move: [positions: { id: string; x: number; y: number }[]]; end: []; place:[x:number,y:number]; distance:[guide:DistanceGuide]; fullscreen:[] }>();
const svg = ref<SVGSVGElement>(), scale = ref(1), pan = ref({x:0,y:0});
const view = computed(() => { const w=(props.document.room.width+2)/scale.value,h=(props.document.room.length+2)/scale.value; return {x:-1+pan.value.x,y:-1+pan.value.y,w,h}; });
const viewBox = computed(()=>`${view.value.x} ${view.value.y} ${view.value.w} ${view.value.h}`);
const marquee=ref<{x:number;y:number;width:number;height:number}>();
const objects=computed(()=>[...props.document.objects,...(props.preview || [])]);
const geometry=computed(()=>props.document.room.geometry);
const outline=computed(()=>geometry.value?.outline.map(p=>`${p.x},${p.y}`).join(" "));
const cursor=ref<[number,number]>([0,0]),measureStart=ref<[number,number]>(),measureEnd=ref<[number,number]>();
const chosen=computed(()=>props.document.objects.find(o=>o.id===props.selected[0]));
const guides=computed(()=>chosen.value?distanceGuides(props.document,chosen.value):[]);
const measureLength=computed(()=>measureStart.value&&measureEnd.value?Math.hypot(measureEnd.value[0]-measureStart.value[0],measureEnd.value[1]-measureStart.value[1]).toFixed(2):'');
let dragging: { pointer:number; start:[number,number]; positions: {id:string;x:number;y:number}[]; pan?:{x:number;y:number};marquee?:boolean;previous?:string[] } | undefined;
function point(event: PointerEvent | WheelEvent): [number,number] { const p=svg.value!.createSVGPoint(); p.x=event.clientX; p.y=event.clientY; const ctm=svg.value!.getScreenCTM(); const q=ctm?p.matrixTransform(ctm.inverse()):p; return [q.x,q.y]; }
function begin(event: PointerEvent, object?: VenueObject) {
  if(event.button>2) return; event.preventDefault(); const start=point(event);
  if(event.button===0&&props.placing&&props.editable){emit('place',round(start[0]),round(start[1]));return;}
  if(event.button===0&&props.measuring){if(!measureStart.value||measureEnd.value){measureStart.value=start;measureEnd.value=undefined;}else measureEnd.value=start;return;}
  if(!object && event.button===0 && (props.selectionMode || event.shiftKey)) {
    // 空白拖动框选不写入文档；Shift 框选叠加到现有选择。
    marquee.value={x:start[0],y:start[1],width:0,height:0};dragging={pointer:event.pointerId,start,positions:[],marquee:true,previous:event.shiftKey?[...props.selected]:[]};
  } else if(event.button !== 0 || !object) { if(event.button===0) emit("select",[]); dragging={pointer:event.pointerId,start,positions:[],pan:{...pan.value}}; }
  else { let ids=props.selected; if(event.shiftKey) { ids=ids.includes(object.id)?ids.filter(id=>id!==object.id):[...ids,object.id]; emit("select",ids); return; } if(!ids.includes(object.id)) { ids=object.groupId && !event.altKey?[object.id,...props.document.objects.filter(o=>o.groupId===object.groupId && o.id!==object.id).map(o=>o.id)]:[object.id]; emit("select",ids); } if(!props.editable || object.locked) return; const positions=props.document.objects.filter(o=>ids.includes(o.id) && !o.locked).map(o=>({id:o.id,x:o.x,y:o.y})); emit("begin"); dragging={pointer:event.pointerId,start,positions}; }
  svg.value?.setPointerCapture(event.pointerId);
}
function move(event: PointerEvent) {
  const [x,y]=point(event);cursor.value=[x,y];
  if(!dragging || event.pointerId!==dragging.pointer) return;
  const dx=x-dragging.start[0],dy=y-dragging.start[1];
  if(dragging.marquee) {marquee.value={x:Math.min(x,dragging.start[0]),y:Math.min(y,dragging.start[1]),width:Math.abs(dx),height:Math.abs(dy)};return;}
  if(dragging.pan) { pan.value={x:pan.value.x-dx,y:pan.value.y-dy}; return; }
  const moving=dragging.positions.map(p=>({...props.document.objects.find(o=>o.id===p.id)!,...p}));
  const ids=new Set(dragging.positions.map(p=>p.id));
  const tolerance=Math.min(.25,8/(svg.value?.getScreenCTM()?.a||40));
  const delta=props.snap&&!event.altKey?snapMovement(moving,props.document.objects.filter(o=>!ids.has(o.id)),dx,dy,props.document.room.grid,tolerance):{x:dx,y:dy};
  emit('move',dragging.positions.map(o=>({id:o.id,x:round(o.x+delta.x),y:round(o.y+delta.y)})));
}
function end(event: PointerEvent) { if(dragging?.pointer!==event.pointerId) return; if(dragging.marquee && marquee.value && event.type!=="pointercancel") emit("select",[...new Set([...(dragging.previous || []),...selectWithin(props.document.objects,marquee.value)])]); else if(!dragging.pan && !dragging.marquee) emit("end"); marquee.value=undefined;dragging=undefined; if(svg.value?.hasPointerCapture(event.pointerId)) svg.value.releasePointerCapture(event.pointerId); }
function zoom(factor:number) { scale.value=Math.min(8,Math.max(.3,scale.value*factor)); }
function fit() { scale.value=1; pan.value={x:0,y:0}; }
watch(()=>`${props.document.room.width}:${props.document.room.length}`,fit);
</script>
<template>
  <div class="venue-plan"><div class="plan-tools"><strong>{{ $t("二维编辑 ") }}<small>{{ $t("单位：米") }}</small></strong><div><button type="button" :aria-label="$t('缩小画布')" @click="zoom(.8)">−</button><span>{{ Math.round(scale*100) }}%</span><button type="button" :aria-label="$t('放大画布')" @click="zoom(1.25)">＋</button><button type="button" @click="fit">{{ $t("适合画布") }}</button><button type="button" @click="emit('fullscreen')">{{ $t('全屏二维') }}</button></div></div>
    <svg ref="svg" class="plan-svg" :viewBox="viewBox" role="img" :aria-label="$t('场地二维编辑画布，点击选择，拖动摆放；可在右侧输入精确尺寸和坐标')" @pointerdown="begin($event)" @pointermove="move" @pointerup="end" @pointercancel="end" @contextmenu.prevent @wheel.prevent="zoom($event.deltaY>0?.9:1.1)">
      <defs><pattern id="venue-meter-grid" width="1" height="1" patternUnits="userSpaceOnUse"><path d="M 1 0 L 0 0 0 1" fill="none" stroke="#e4eaf0" stroke-width=".015" /></pattern></defs>
      <!-- 已描绘的凹形轮廓同时限定地板和网格，矩形尺寸仍用作编辑坐标范围。 -->
      <template v-if="geometry">
        <polygon :points="outline" fill="white" stroke="#8e9caa" stroke-width=".04" />
        <polygon :points="outline" fill="url(#venue-meter-grid)" />
        <line v-for="(wall,index) in geometry.walls" :key="index" :x1="wall.start.x" :y1="wall.start.y" :x2="wall.end.x" :y2="wall.end.y" stroke="#48637a" :stroke-width="wall.thickness" />
      </template>
      <template v-else>
        <rect x="0" y="0" :width="document.room.width" :height="document.room.length" fill="white" stroke="#8e9caa" stroke-width=".04" />
        <rect x="0" y="0" :width="document.room.width" :height="document.room.length" fill="url(#venue-meter-grid)" />
      </template>
      <text :x="document.room.width/2" y="-.35" text-anchor="middle" class="plan-dimension">{{ document.room.width }}m</text><text x="-.35" :y="document.room.length/2" :transform="`rotate(-90 -.35 ${document.room.length/2})`" text-anchor="middle" class="plan-dimension">{{ document.room.length }}m</text>
      <g v-for="o in objects" :key="o.id" :transform="`translate(${o.x} ${o.y}) rotate(${o.rotation})`" class="plan-object" :style="preview?.some(item=>item.id===o.id)?{opacity:.45,pointerEvents:'none'}:{}" :class="{ selected:selected.includes(o.id), locked:o.locked }" @pointerdown.stop="begin($event,o)"><title>{{ o.label }} · {{ o.width }} × {{ o.length }} × {{ o.height }}m{{ o.locked?$t(" · 已锁定"):'' }}</title>
        <ellipse v-if="o.type==='ROUND_TABLE' || o.shape==='cylinder' || o.shape==='ellipsoid'" :rx="o.width/2" :ry="o.length/2" :fill="o.color" />
        <rect v-else :x="-o.width/2" :y="-o.length/2" :width="o.width" :height="o.length" :rx="o.type==='CHAIR'?.04:0" :fill="o.color" />
        <path v-if="o.type==='CHAIR'" :d="`M ${-o.width/2} ${o.length/2-.04} h ${o.width}`" stroke="#34485c" stroke-width=".07" />
        <rect v-if="selected.includes(o.id)" :x="-o.width/2-.04" :y="-o.length/2-.04" :width="o.width+.08" :height="o.length+.08" fill="none" stroke="#1267a7" stroke-width=".035" stroke-dasharray=".09 .05" />
        <text v-if="labels || o.type==='NAMEPLATE'" text-anchor="middle" dy=".04" :font-size="Math.max(.06,Math.min(.18,o.width/Math.max(2,o.label.length)))" fill="#172638">{{ o.label }}</text>
      </g>
      <rect v-if="marquee" :x="marquee.x" :y="marquee.y" :width="marquee.width" :height="marquee.height" fill="#1267a722" stroke="#1267a7" stroke-width=".035" pointer-events="none" />
      <!-- 标注不参与物品框选；点击数值由父组件以同一撤销事务修改实际净距。 -->
      <g v-for="guide in guides" :key="`${guide.axis}-${guide.direction}`" class="distance-guide">
        <line :x1="guide.from[0]" :y1="guide.from[1]" :x2="guide.to[0]" :y2="guide.to[1]" stroke="#a35313" stroke-width=".025" stroke-dasharray=".08 .04" pointer-events="none" />
        <g :transform="`translate(${(guide.from[0]+guide.to[0])/2} ${(guide.from[1]+guide.to[1])/2})`" role="button" tabindex="0" :aria-label="`${guide.label} ${guide.distance.toFixed(2)}米，修改距离`" @pointerdown.stop @click="emit('distance',guide)" @keydown.enter.prevent="emit('distance',guide)" @keydown.space.prevent="emit('distance',guide)">
          <rect x="-.48" y="-.19" width=".96" height=".38" rx=".06" fill="#fff3df" stroke="#a35313" stroke-width=".015" /><text text-anchor="middle" dy=".065" font-size=".19" fill="#783b0b">{{ guide.distance.toFixed(2) }} m</text>
        </g>
      </g>
      <g v-if="placing" :transform="`translate(${cursor[0]} ${cursor[1]}) rotate(${placing.rotation})`" opacity=".65" pointer-events="none"><rect :x="-placing.width/2" :y="-placing.length/2" :width="placing.width" :height="placing.length" :fill="placing.color" stroke="#efaa63" stroke-width=".05" /></g>
      <g v-if="measuring&&measureStart" pointer-events="none"><line :x1="measureStart[0]" :y1="measureStart[1]" :x2="(measureEnd||cursor)[0]" :y2="(measureEnd||cursor)[1]" stroke="#b44d08" stroke-width=".04" /><text :x="((measureEnd||cursor)[0]+measureStart[0])/2" :y="((measureEnd||cursor)[1]+measureStart[1])/2-.2" text-anchor="middle" font-size=".25" fill="#8d3702">{{ measureLength || Math.hypot(cursor[0]-measureStart[0],cursor[1]-measureStart[1]).toFixed(2) }} m</text></g>
    </svg><p class="plan-help">{{ $t("拖动物品摆放 · 同组一起移动 · Shift 多选 · 框选模式拖动空白选择（Shift叠加） · 平移模式拖动空白平移 · 滚轮缩放 · 右侧可精确输入") }}</p>
  </div>
</template>
<style scoped>
/* SVG 支持指针捕获，拖出物品仍完成同一次移动；锁定的建筑物不随误触移动。 */
.venue-plan { min-width:0; background:#f3f5f7; }.plan-tools { display:flex; justify-content:space-between; align-items:center; gap:12px; padding:12px 16px; font-size:var(--rs-font-size-body); flex-wrap:wrap; }.plan-tools small { color:var(--rs-text-secondary); margin-left:8px; font-weight:400; }.plan-tools>div { display:flex; gap:8px; align-items:center; }.plan-tools button { border:1px solid var(--rs-border); border-radius:5px; background:white; color:inherit; padding:5px 9px; min-width:30px; cursor:pointer; font:inherit; }.plan-svg { display:block; width:100%; height:max(560px,calc(100dvh - 280px)); touch-action:none; user-select:none; }.plan-dimension { font: .23px sans-serif; fill:#647589; }.plan-object { cursor:grab; }.plan-object:active { cursor:grabbing; }.plan-object.locked { cursor:pointer; }.plan-object>rect:not([fill=none]),.plan-object>ellipse { stroke:#596b7c; stroke-width:.018; }.plan-object.selected>rect:not([fill=none]),.plan-object.selected>ellipse { stroke:#1267a7; stroke-width:.04; }.plan-object text { pointer-events:none; font-family:sans-serif; }.plan-help { margin:0; padding:10px 16px; color:var(--rs-text-secondary); font-size:var(--rs-font-size-body); line-height:1.7; }
@media(max-width:650px) { .plan-svg { height:430px; } }
</style>
