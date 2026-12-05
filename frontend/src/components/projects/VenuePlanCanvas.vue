<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { MAX_VIEW_SCALE, nextZoomScale, wheelZoomFactor } from "../../venue/navigation";
import { computed, onBeforeUnmount, ref, watch } from "vue";
import type { VenueDocument, VenueDragPose, VenueObject } from "../../venue/layout";
import { round, corners, selectWithin } from "../../venue/layout";
import { expandGroups } from "../../venue/editing";
import { footprintDepth, screenPoints } from "../../venue/screen-curve";
import { mountOpening } from "../../venue/structure";
import { createDragSnap, distanceGuides, supportHeight, snapDrag, type SnapGuide, type DistanceGuide } from "../../venue/measurement";
/** SVG 的 viewBox 直接用米，缩放只改变视图，不改物品尺寸；拖动整组时保持相对坐标。 */
const props = defineProps<{ document: VenueDocument; selected: string[]; editable: boolean; snap: boolean; labels: boolean; selectionMode?: boolean; preview?: VenueObject[]; placing?:VenueObject; measuring?:boolean; embedded?:boolean;hiddenIds?:string[];referenceId?:string;placingItems?:VenueObject[];dragPoses?:ReadonlyMap<string,VenueDragPose> }>();
const emit = defineEmits<{ select: [ids: string[]]; begin: []; move: [positions: VenueDragPose[]]; end: []; place:[x:number,y:number,bottom?:number,repeat?:boolean]; distance:[guide:DistanceGuide]; fullscreen:[];previewPlace:[pose:{x:number;y:number;bottom:number}] }>();
const svg = ref<SVGSVGElement>(), scale = ref(1), pan = ref({x:0,y:0});
const view = computed(() => { const w=(props.document.room.width+2)/scale.value,h=(props.document.room.length+2)/scale.value; return {x:-1+pan.value.x,y:-1+pan.value.y,w,h}; });
const viewBox = computed(()=>`${view.value.x} ${view.value.y} ${view.value.w} ${view.value.h}`);
const snapGuides=ref<SnapGuide[]>([]);
let zoomFrame=0,targetScale=1;
let dragFrame=0,pendingMove:PointerEvent|undefined;
const marquee=ref<{x:number;y:number;width:number;height:number}>();
const visibleObjects=computed(()=>props.document.objects.filter(o=>!props.hiddenIds?.includes(o.id)&&!o.model?.decorative&&!o.model?.overhead));
const objects=computed(()=>[...visibleObjects.value,...(props.preview || [])]);
const selectedSet=computed(()=>new Set(props.selected));
const previewSet=computed(()=>new Set(props.preview?.map(item=>item.id)));
function objectTransform(item:VenueObject){
  const pose=props.dragPoses?.get(item.id);
  return `translate(${pose?.x??item.x} ${pose?.y??item.y}) rotate(${pose?.rotation??item.rotation})`;
}
const geometry=computed(()=>props.document.room.geometry);
const outline=computed(()=>geometry.value?.outline.map(p=>`${p.x},${p.y}`).join(" "));
const cursor=ref<[number,number]>([0,0]),measureStart=ref<[number,number]>(),measureEnd=ref<[number,number]>();
const chosen=computed(()=>props.document.objects.find(o=>o.id===props.selected[0]));
// 待放置时保留旧选择供取消恢复，但暂时隐藏旧标注和选框，避免与当前吸附预览混淆。
// 尺寸文字保留屏幕可读大小，极近距离编辑时不让标注挡住物品。
const guideScale=computed(()=>Math.min(1,view.value.w/(svg.value?.clientWidth||800)*60));
const guides=computed(()=>!props.placing&&!props.dragPoses?.size&&chosen.value?distanceGuides({...props.document,objects:visibleObjects.value},chosen.value):[]);
const measureLength=computed(()=>measureStart.value&&measureEnd.value?Math.hypot(measureEnd.value[0]-measureStart.value[0],measureEnd.value[1]-measureStart.value[1]).toFixed(2):'');
let dragging: { pointer:number; start:[number,number]; items?:VenueObject[]; snap?:ReturnType<typeof createDragSnap>; pan?:{x:number;y:number};marquee?:boolean;previous?:string[];hit?:string } | undefined;
function point(event: PointerEvent | WheelEvent): [number,number] { const p=svg.value!.createSVGPoint(); p.x=event.clientX; p.y=event.clientY; const ctm=svg.value!.getScreenCTM(); const q=ctm?p.matrixTransform(ctm.inverse()):p; return [q.x,q.y]; }
function begin(event: PointerEvent, object?: VenueObject) {
  if(dragging||event.button>2) return; cancelAnimationFrame(zoomFrame);targetScale=scale.value;event.preventDefault();svg.value?.focus({preventScroll:true});const start=point(event);
  if(event.button===0&&props.placing&&props.editable){const result=props.snap&&!event.altKey?snapDrag([props.placing],visibleObjects.value,start[0],start[1],props.document.room.grid,Math.min(.25,8/(svg.value?.getScreenCTM()?.a||40)),props.document.room):{x:start[0],y:start[1]};emit('place',round(result.x),round(result.y),undefined,event.shiftKey);return;}
  if(event.button===0&&props.measuring){if(!measureStart.value||measureEnd.value){measureStart.value=start;measureEnd.value=undefined;}else measureEnd.value=start;return;}
  // 手形模式在物品上也平移视图，不能误改家具位置；Shift仍可临时框选。
  if(event.button!==0||!props.selectionMode&&!event.shiftKey){dragging={pointer:event.pointerId,start,pan:{...pan.value}};svg.value?.setPointerCapture(event.pointerId);return;}
  if(!object||event.shiftKey) {
    // Shift 从物品上拖动也能框选；小幅移动仍按单击切换当前物品。
    dragging={pointer:event.pointerId,start,marquee:true,hit:object?.id,previous:event.shiftKey?[...props.selected]:[]};
  } else {
    let ids=props.selected;
    if(props.editable&&!object.locked)emit("begin");
    if(!ids.includes(object.id)) {
      ids=object.groupId && !event.altKey?[object.id,...props.document.objects.filter(o=>o.groupId===object.groupId && o.id!==object.id).map(o=>o.id)]:[object.id];
      emit("select",ids);
    } else if(object.locked) { /* 固定构件重复点选也要打开属性，允许从布置返回建筑编辑。 */ emit("select",ids); }
    if(!props.editable || object.locked) return;
    const selection=new Set(ids),items=props.document.objects.filter(o=>selection.has(o.id)&&!o.locked).map(o=>({...o}));
    const fixed=visibleObjects.value.filter(o=>!selection.has(o.id)||o.locked);
    dragging={pointer:event.pointerId,start,items,snap:createDragSnap(items,fixed,props.document.room.grid,props.document.room)};
  }
  svg.value?.setPointerCapture(event.pointerId);
}
function move(event: PointerEvent) {
  // 鼠标比屏幕刷新更频繁时，同一帧只处理最新位置。释放前再取出尚未绘制的最后一次移动。
  if(dragging?.items&&event.pointerId===dragging.pointer){
    pendingMove=event;
    if(!dragFrame)dragFrame=requestAnimationFrame(flushMove);
    return;
  }
  if(!props.placing&&!props.measuring&&(!dragging||event.pointerId!==dragging.pointer))return;
  const [x,y]=point(event);if(props.placing||props.measuring)cursor.value=[x,y];
  if(props.placing){const item=props.placing,result=props.snap&&!event.altKey?snapDrag([item],visibleObjects.value,x-item.x,y-item.y,props.document.room.grid,Math.min(.25,8/(svg.value?.getScreenCTM()?.a||40)),props.document.room):{x:x-item.x,y:y-item.y,guides:[]};cursor.value=[item.x+result.x,item.y+result.y];snapGuides.value=result.guides;const moved={...item,x:cursor.value[0],y:cursor.value[1]};emit('previewPlace',{x:moved.x,y:moved.y,bottom:item.bottom??(props.snap&&!event.altKey?supportHeight(moved,visibleObjects.value):0)});}
  if(!dragging || event.pointerId!==dragging.pointer) return;
  const dx=x-dragging.start[0],dy=y-dragging.start[1];
  if(dragging.marquee) {
    if(!marquee.value&&Math.hypot(dx,dy)*(svg.value?.getScreenCTM()?.a||40)<4)return;
    marquee.value={x:Math.min(x,dragging.start[0]),y:Math.min(y,dragging.start[1]),width:Math.abs(dx),height:Math.abs(dy)};return;
  }
  if(dragging.pan) { pan.value={x:pan.value.x-dx,y:pan.value.y-dy}; return; }
}
function flushMove() {
  dragFrame=0;const event=pendingMove;pendingMove=undefined;
  if(!event||!dragging?.items||!svg.value)return;
  const [x,y]=point(event),dx=x-dragging.start[0],dy=y-dragging.start[1];
  const tolerance=Math.min(.25,8/(svg.value?.getScreenCTM()?.a||40));
  const snapping=props.snap&&!event.altKey;
  const delta=snapping&&dragging.snap?dragging.snap(dx,dy,tolerance):{x:dx,y:dy,guides:[]};
  snapGuides.value=delta.guides;
  const items=dragging.items;
  emit('move',items.map(item=>{
    const next={id:item.id,x:round(item.x+delta.x),y:round(item.y+delta.y)};
    const mounted=snapping&&items.length===1&&item.opening?mountOpening({...item,...next},props.document):null;
    return mounted?{...next,x:mounted.x,y:mounted.y,rotation:mounted.rotation}:next;
  }));
}
function end(event: PointerEvent) {
  if(dragging?.pointer!==event.pointerId)return;
  cancelAnimationFrame(dragFrame);
  if(event.type==="pointerup")flushMove();
  dragFrame=0;pendingMove=undefined;
  if(dragging.marquee&&event.type==="pointerup"){
    const previous=dragging.previous??[],hit=dragging.hit;
    if(marquee.value){
      // 框选命中可见物品，已经编组的桌椅作为完整单元加入，避免重新编组时丢掉同组成员。
      const hits=selectWithin(visibleObjects.value,marquee.value);
      const members=expandGroups(props.document.objects,hits).map(item=>item.id);
      emit("select",[...new Set([...previous,...members])]);
    }else if(hit)emit("select",previous.includes(hit)?previous.filter(id=>id!==hit):[...previous,hit]);
    else if(!previous.length)emit("select",[]);
  }else if(!dragging.pan&&!dragging.marquee)emit("end");
  snapGuides.value=[];marquee.value=undefined;dragging=undefined;
  if(svg.value?.hasPointerCapture(event.pointerId))svg.value.releasePointerCapture(event.pointerId);
}
/** 缩放围绕鼠标或视图中心，保留注视位置；统一限制可用倍率，并尊重减少动态效果设置。 */
function zoom(factor:number,event?:WheelEvent,center?:[number,number]) {
  cancelAnimationFrame(zoomFrame);targetScale=nextZoomScale(scale.value,targetScale,factor);
  const origin=event?point(event):[view.value.x+view.value.w/2,view.value.y+view.value.h/2];
  const start=scale.value,offset={...pan.value},end=targetScale,started=performance.now();
  const apply=(t:number)=>{const eased=1-(1-t)**3,next=start+(end-start)*eased;pan.value={x:origin[0]!+1-(origin[0]!+1-offset.x)*start/next,y:origin[1]!+1-(origin[1]!+1-offset.y)*start/next};if(center)pan.value={x:offset.x+(center[0]+1-(props.document.room.width+2)/(2*end)-offset.x)*eased,y:offset.y+(center[1]+1-(props.document.room.length+2)/(2*end)-offset.y)*eased};scale.value=next;};
  const tick=(now:number)=>{const t=Math.min(1,(now-started)/140);apply(t);if(t<1)zoomFrame=requestAnimationFrame(tick);};
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)apply(1);else zoomFrame=requestAnimationFrame(tick);
}
/** 聚焦只改变视图；双击单件或 F 查看整组选中物品，不改变其坐标。 */
function focus(item?:VenueObject){
  const points=(item?[item]:props.document.objects.filter(o=>props.selected.includes(o.id))).flatMap(corners);if(!points.length)return;
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
  const next=Math.min(MAX_VIEW_SCALE,Math.max(1,Math.min((props.document.room.width+2)/Math.max(1,(right-left)*4),(props.document.room.length+2)/Math.max(1,(bottom-top)*4))));
  targetScale=scale.value;zoom(next/scale.value,undefined,[(left+right)/2,(top+bottom)/2]);
}
const toolPosition=computed(()=>{
  const item=chosen.value,element=svg.value;if(!item||!element)return {};
  const pose=props.dragPoses?.get(item.id)??item;
  const w=element.clientWidth,h=element.clientHeight,factor=Math.min(w/view.value.w,h/view.value.h);
  return {left:Math.max(152,Math.min(w-152,(w-view.value.w*factor)/2+(pose.x-view.value.x)*factor))+'px',top:Math.max(44,Math.min(h-12,(h-view.value.h*factor)/2+(pose.y-view.value.y)*factor-28))+'px'};
});
function dragPreview(event:DragEvent){move(event as unknown as PointerEvent);}
function dropAt(event:DragEvent){begin(new PointerEvent('pointerdown',{button:0,clientX:event.clientX,clientY:event.clientY,shiftKey:event.shiftKey,altKey:event.altKey}));}
function fit() { cancelAnimationFrame(zoomFrame);targetScale=1;scale.value=1; pan.value={x:0,y:0}; }
// 滑杆连续输入的是绝对倍率，立即取代旧动画目标，避免快速拖动时累乘过冲。
function setScale(value:number){targetScale=scale.value;zoom(value/scale.value);}
// 独立工作页把缩放集中到底部悬浮控件，仍操作当前画布视图而不复制方案或选择状态。
defineExpose({zoom,setScale,fit,focus,dragPreview,dropAt,scale});
onBeforeUnmount(()=>{cancelAnimationFrame(zoomFrame);cancelAnimationFrame(dragFrame);});
watch(()=>props.placing,()=>{if(!props.placing)snapGuides.value=[];});
watch(()=>props.measuring,()=>{measureStart.value=undefined;measureEnd.value=undefined;});
watch(()=>`${props.document.room.width}:${props.document.room.length}`,fit);
</script>
<template>
  <div class="venue-plan"><div v-if="!embedded" class="plan-tools"><strong>{{ $t("二维编辑 ") }}<small>{{ $t("单位：米") }}</small></strong><div><button type="button" :aria-label="$t('缩小画布')" @click="zoom(.8)">−</button><span>{{ Math.round(scale*100) }}%</span><button type="button" :aria-label="$t('放大画布')" @click="zoom(1.25)">＋</button><button type="button" @click="fit">{{ $t("适合画布") }}</button><button type="button" @click="emit('fullscreen')">{{ $t('全屏二维') }}</button></div></div>
    <svg ref="svg" class="plan-svg" tabindex="0" :viewBox="viewBox" role="img" :aria-label="$t('场地二维编辑画布，点击选择，拖动摆放；可在右侧输入精确尺寸和坐标')" @pointerdown="begin($event)" @pointermove="move" @pointerup="end" @pointercancel="end" @lostpointercapture="end" @contextmenu.prevent @wheel.prevent="zoom(wheelZoomFactor($event),$event)">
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
      <g v-for="o in objects" :key="o.id" :transform="objectTransform(o)" class="plan-object" :style="previewSet.has(o.id)?{opacity:.45,pointerEvents:'none'}:{}" :class="{ selected:!placing&&selectedSet.has(o.id), locked:o.locked }" @pointerdown.stop="begin($event,o)" @dblclick.stop="focus(o)"><title>{{ o.label }} · {{ o.width }} × {{ o.length }} × {{ o.height }}m{{ o.locked?$t(" · 已锁定"):'' }}</title>
        <polygon v-if="o.type==='SCREEN'&&o.screenCurve" :points="screenPoints(o)" :fill="o.color" />
        <ellipse v-else-if="o.type==='ROUND_TABLE' || o.shape==='cylinder' || o.shape==='ellipsoid'" :rx="o.width/2" :ry="o.length/2" :fill="o.color" />
        <rect v-else :x="-o.width/2" :y="-o.length/2" :width="o.width" :height="o.length" :rx="o.type==='CHAIR'?.04:0" :fill="o.color" />
        <path v-if="o.type==='CHAIR'" :d="`M ${-o.width/2} ${o.length/2-.04} h ${o.width}`" stroke="#34485c" stroke-width=".07" />
        <rect v-if="!placing&&selectedSet.has(o.id)" :x="-o.width/2-.04" :y="-footprintDepth(o)/2-.04" :width="o.width+.08" :height="footprintDepth(o)+.08" fill="none" :stroke="o.id===referenceId?'#333':'#1267a7'" stroke-width=".035" stroke-dasharray=".09 .05" />
        <text v-if="o.id===referenceId" text-anchor="middle" :y="-o.length/2-.2" font-size=".16" fill="#333">基准</text><text v-if="labels || o.type==='NAMEPLATE'" text-anchor="middle" dy=".04" :font-size="Math.max(.06,Math.min(.18,o.width/Math.max(2,o.label.length)))" fill="#172638">{{ o.label }}</text>
      </g>
      <rect v-if="marquee" :x="marquee.x" :y="marquee.y" :width="marquee.width" :height="marquee.height" fill="#1267a722" stroke="#1267a7" stroke-width=".035" pointer-events="none" />
      <!-- 标注不参与物品框选；点击数值由父组件以同一撤销事务修改实际净距。 -->
      <g v-for="guide in guides" :key="`${guide.axis}-${guide.direction}`" class="distance-guide">
        <line :x1="guide.from[0]" :y1="guide.from[1]" :x2="guide.to[0]" :y2="guide.to[1]" stroke="#a35313" stroke-width=".025" stroke-dasharray=".08 .04" pointer-events="none" />
        <g :transform="`translate(${(guide.from[0]+guide.to[0])/2} ${(guide.from[1]+guide.to[1])/2}) scale(${guideScale})`" role="button" tabindex="0" :aria-label="`${guide.label} ${guide.distance.toFixed(2)}米，修改距离`" @pointerdown.stop @click="emit('distance',guide)" @keydown.enter.prevent="emit('distance',guide)" @keydown.space.prevent="emit('distance',guide)">
          <rect x="-.48" y="-.19" width=".96" height=".38" rx=".06" fill="#fff3df" stroke="#a35313" stroke-width=".015" /><text text-anchor="middle" dy=".065" font-size=".19" fill="#783b0b">{{ guide.distance.toFixed(2) }} m</text>
        </g>
      </g>
      <!-- 吸附线使用屏幕固定笔画，放大后仍保持细线；净距标签与物品实际约束一致。 -->
      <g v-for="(guide,index) in snapGuides" :key="'snap-'+index" class="snap-guide" pointer-events="none"><line :x1="guide.from[0]" :y1="guide.from[1]" :x2="guide.to[0]" :y2="guide.to[1]" stroke="#a94e39" stroke-width="1.5" vector-effect="non-scaling-stroke" stroke-dasharray="5 3" /><text :x="(guide.from[0]+guide.to[0])/2" :y="(guide.from[1]+guide.to[1])/2-.12" text-anchor="middle" :font-size=".18*guideScale" fill="#923c2a">{{ guide.label }}</text></g>
      <!-- 组合预览绘制所有成员，鼠标仍以整个组合中心为锚点进行墙面吸附。 -->
      <g v-if="placing" :transform="`translate(${cursor[0]} ${cursor[1]}) rotate(${placing.rotation})`" opacity=".65" pointer-events="none"><template v-if="placingItems?.length"><g v-for="item in placingItems" :key="item.id" :transform="`translate(${item.x} ${item.y}) rotate(${item.rotation})`"><polygon v-if="item.type==='SCREEN'&&item.screenCurve" :points="screenPoints(item)" :fill="item.color" /><ellipse v-else-if="item.type==='ROUND_TABLE'||item.shape==='cylinder'" :rx="item.width/2" :ry="item.length/2" :fill="item.color" stroke="#98775b" stroke-width=".025" /><rect v-else :x="-item.width/2" :y="-item.length/2" :width="item.width" :height="item.length" :fill="item.color" stroke="#98775b" stroke-width=".025" /></g></template><polygon v-else-if="placing.type==='SCREEN'&&placing.screenCurve" :points="screenPoints(placing)" :fill="placing.color" stroke="#efaa63" stroke-width=".05" /><rect v-else :x="-placing.width/2" :y="-placing.length/2" :width="placing.width" :height="placing.length" :fill="placing.color" stroke="#efaa63" stroke-width=".05" /></g>
      <g v-if="measuring&&measureStart" pointer-events="none"><line :x1="measureStart[0]" :y1="measureStart[1]" :x2="(measureEnd||cursor)[0]" :y2="(measureEnd||cursor)[1]" stroke="#b44d08" stroke-width=".04" /><text :x="((measureEnd||cursor)[0]+measureStart[0])/2" :y="((measureEnd||cursor)[1]+measureStart[1])/2-.2" text-anchor="middle" font-size=".25" fill="#8d3702">{{ measureLength || Math.hypot(cursor[0]-measureStart[0],cursor[1]-measureStart[1]).toFixed(2) }} m</text></g>
    </svg><div v-if="chosen&&editable&&!placing" class="plan-selection-anchor" :style="toolPosition"><slot /></div><p v-if="!embedded" class="plan-help">{{ $t("拖动物品摆放 · 同组一起移动 · Shift 多选 · 框选模式拖动空白选择（Shift叠加） · 平移模式拖动空白平移 · 滚轮缩放 · 右侧可精确输入") }}</p>
  </div>
</template>
<style scoped>
/* SVG 支持指针捕获，拖出物品仍完成同一次移动；锁定的建筑物不随误触移动。 */
.plan-selection-anchor{position:absolute;z-index:3;transform:translate(-50%,-100%)}
.venue-plan { position:relative;min-width:0; background:#f3f5f7; }.plan-tools { display:flex; justify-content:space-between; align-items:center; gap:12px; padding:12px 16px; font-size:var(--rs-font-size-body); flex-wrap:wrap; }.plan-tools small { color:var(--rs-text-secondary); margin-left:8px; font-weight:400; }.plan-tools>div { display:flex; gap:8px; align-items:center; }.plan-tools button { border:1px solid var(--rs-border); border-radius:5px; background:white; color:inherit; padding:5px 9px; min-width:30px; cursor:pointer; font:inherit; }.plan-svg { display:block; width:100%; height:max(560px,calc(100dvh - 280px)); touch-action:none; user-select:none; }.plan-dimension { font: .23px sans-serif; fill:#647589; }.plan-object { cursor:grab; }.plan-object:active { cursor:grabbing; }.plan-object.locked { cursor:pointer; }.plan-object>rect:not([fill=none]),.plan-object>ellipse { stroke:#596b7c; stroke-width:.018; }.plan-object.selected>rect:not([fill=none]),.plan-object.selected>ellipse { stroke:#1267a7; stroke-width:.04; }.plan-object text { pointer-events:none; font-family:sans-serif; }.plan-help { margin:0; padding:10px 16px; color:var(--rs-text-secondary); font-size:var(--rs-font-size-body); line-height:1.7; }
@media(max-width:650px) { .plan-svg { height:430px; } }
</style>
