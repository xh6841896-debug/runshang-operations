<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { isRaceFinal, isRaceTiebreak, racePoints, raceTeams, type RaceScreenLayout, type RaceState } from '../../api/races';
import { appPath } from '../../app-path';
import { moveRaceElement, raceElementDefinitions, raceElementPosition, type RaceElementDefinition } from '../../utils/raceLayout';

/** 新版真实舞台画面与校准共用同一组件；只有显式校准模式接收拖动，位移不会成为计分或名次依据。 */
const props=withDefaults(defineProps<{state:RaceState;name:string;screen:'left'|'right';layout:RaceScreenLayout;background?:string;revision?:number;editable?:boolean;selected?:string;still?:boolean}>(),{revision:0});
const emit=defineEmits<{move:[layout:RaceScreenLayout];select:[id:string];applied:[revision:number];mediaError:[]}>();
const host=ref<HTMLElement>(),drag=ref<{id:string;pointer:number;startX:number;startY:number;x:number;y:number;width:number;height:number}>();
const teams=computed(()=>raceTeams(props.state)),final=computed(()=>isRaceFinal(props.state)),columns=computed(()=>final.value || props.state.phase==='QUALIFIED');
const elements=computed(()=>raceElementDefinitions(columns.value,teams.value.length));
const target=computed(()=>props.state.rulesVersion===2?100:150);
const title=computed(()=>props.state.phase==='AWARDS'?'荣耀时刻':props.state.phase==='QUALIFIED'?'五强晋级':isRaceTiebreak(props.state)?'同分加赛':final.value?'巅峰问鼎':'勇者突围');
const subtitle=computed(()=>{
  if(props.state.phase==='AWARDS')return '团体一等奖 · 团体二等奖';
  if(props.state.phase==='QUALIFIED')return '五强集结 · 下一轮从零出发';
  if(props.state.phase==='FINAL_REVIEW')return '常规赛结束 · 等待最终结果确认';
  if(isRaceTiebreak(props.state))return '10 分抢答 · 同分队伍争夺晋级或奖项席位';
  if(!final.value)return '10 支队伍 · 5 个晋级席位';
  return props.state.finalSection==='BUZZER'?`登顶目标 ${target.value} 分 · 已完成 ${props.state.finalQuestions || 0} / 25 道抢答`:'五队竞逐 · 必答题 10 / 30 分';
});
const bronze=computed(()=>props.state.teams.filter(t=>!props.state.finalists.includes(t.no)));
function style(element:RaceElementDefinition){const p=raceElementPosition(element,props.layout);return {left:`${p.x}%`,top:`${p.y}%`,width:`${element.width}%`,height:`${element.height}%`};}
function team(element:RaceElementDefinition){return teams.value[element.slot ?? 0];}
function progress(element:RaceElementDefinition){const value=team(element);return value?Math.min(100,racePoints(props.state,value)/target.value*100):0;}
function start(event:PointerEvent,element:RaceElementDefinition){
  if(!props.editable || event.button!==0)return;
  const rect=host.value!.getBoundingClientRect(),position=raceElementPosition(element,props.layout);
  if(!rect.width || !rect.height)return;
  event.preventDefault();emit('select',element.id);
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  drag.value={id:element.id,pointer:event.pointerId,startX:event.clientX,startY:event.clientY,...position,width:rect.width,height:rect.height};
}
function move(event:PointerEvent,element:RaceElementDefinition){
  const current=drag.value;if(!props.editable || !current || current.pointer!==event.pointerId || current.id!==element.id)return;
  emit('move',moveRaceElement(props.layout,element,{x:current.x+(event.clientX-current.startX)/current.width*100,y:current.y+(event.clientY-current.startY)/current.height*100}));
}
function end(event:PointerEvent){if(drag.value?.pointer===event.pointerId)drag.value=undefined;}
function keyboard(event:KeyboardEvent,element:RaceElementDefinition){
  if(!props.editable)return;
  const direction:Record<string,[number,number]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]},step=direction[event.key];
  if(!step)return;event.preventDefault();emit('select',element.id);
  const position=raceElementPosition(element,props.layout),distance=event.shiftKey?10:1;
  emit('move',moveRaceElement(props.layout,element,{x:position.x+step[0]*distance/1280*100,y:position.y+step[1]*distance/1152*100}));
}
// 应用回执代表当前组件已接收快照并更新 DOM，不代表芯象、HDMI 或 LED 的实际输出已经确认。
let generation=0,disposed=false;
watch(()=>[props.revision,props.state],async()=>{const request=++generation;await nextTick();if(!disposed && request===generation)emit('applied',props.revision);},{immediate:true,deep:true});
watch(()=>props.editable,()=>{drag.value=undefined;});
onBeforeUnmount(()=>{disposed=true;generation++;});
</script>
<template>
  <section ref="host" class="race-native-stage" :class="{'is-editing':editable,'is-still':still,'is-awards':state.phase==='AWARDS'}" :data-screen="screen" :aria-label="screen==='left'?$t('1号屏画面'):$t('3号屏画面')">
    <img v-if="background" class="stage-visual" :src="background" alt="" @error="emit('mediaError')" />
    <div class="stage-orbit" aria-hidden="true"></div><span class="stage-brand">{{ name }}</span>
    <span class="stage-side">{{ screen==='left'?'01':'03' }} / LIVE</span>
    <img v-if="columns" class="stage-trophy" :src="appPath('race-engine/trophy.svg')" alt="" />
    <template v-for="element in elements" :key="`${element.kind}-${element.slot===undefined?element.id:(team(element)?.no ?? element.slot)}`">
      <div class="stage-element" :class="[`stage-${element.kind}`,{'is-selected':editable && selected===element.id,'is-qualifying':element.kind==='row' && (element.slot ?? 0)<5,'is-tied':team(element) && state.tiebreakTeams?.includes(team(element)!.no),'is-long-name':(team(element)?.name.length || 0)>16}]" :style="style(element)" :data-element="element.id" :role="editable?'button':undefined" :tabindex="editable?0:undefined" :aria-label="editable?$t(element.label):undefined" @pointerdown="start($event,element)" @pointermove="move($event,element)" @pointerup="end" @pointercancel="end" @lostpointercapture="end" @keydown="keyboard($event,element)" @focus="editable && emit('select',element.id)">
        <span v-if="editable" class="element-handle">{{ $t(element.label) }}</span>
        <h1 v-if="element.kind==='title'">{{ $t(title) }}</h1>
        <p v-else-if="element.kind==='subtitle'">{{ $t(subtitle) }}</p>
        <template v-else-if="team(element)">
          <template v-if="element.kind==='row'"><b class="stage-rank">{{ String((element.slot || 0)+1).padStart(2,'0') }}</b><span class="stage-team-number">{{ String(team(element)!.no).padStart(2,'0') }}</span><strong class="stage-team-name">{{ team(element)!.name }}</strong><span class="stage-seat">{{ (element.slot || 0)<5?$t('晋级区'):$t('追赶区') }}</span><b class="stage-points" :key="`${team(element)!.no}-${racePoints(state,team(element)!)}`">{{ racePoints(state,team(element)!) }}</b></template>
          <template v-if="element.kind==='name'"><span class="stage-name-number">{{ String(team(element)!.no).padStart(2,'0') }}</span><strong>{{ team(element)!.name }}</strong><small v-if="state.phase==='AWARDS'">{{ (element.slot || 0)<2?$t('团体一等奖'):$t('团体二等奖') }}</small><small v-else-if="state.finishers.includes(team(element)!.no)">{{ $t('已登顶') }}</small></template>
          <template v-if="element.kind==='progress'"><span class="stage-target">{{ final?target:$t('晋级') }}</span><div class="stage-column" role="progressbar" :aria-label="team(element)!.name" :aria-valuemin="0" :aria-valuemax="target" :aria-valuenow="Math.min(target,racePoints(state,team(element)!))"><i :style="{height:`${progress(element)}%`}"></i><span class="stage-halfway">{{ target/2 }}</span></div><b class="stage-progress-score" :key="`${team(element)!.no}-${racePoints(state,team(element)!)}`">{{ racePoints(state,team(element)!) }}</b><small v-if="isRaceTiebreak(state) && state.tiebreakTeams?.includes(team(element)!.no)">{{ $t('加赛') }} {{ state.tiebreakScores?.[team(element)!.no] || 0 }}</small></template>
          <span v-if="element.kind==='row' && isRaceTiebreak(state) && state.tiebreakTeams?.includes(team(element)!.no)" class="stage-extra">{{ $t('加赛') }} {{ state.tiebreakScores?.[team(element)!.no] || 0 }}</span>
        </template>
      </div>
    </template>
    <footer class="stage-footer"><span>2026 · FUJIAN</span><span>{{ state.phase==='QUALIFIED'?$t('晋级名单已确认'):$t('中国（福建）国际贸易单一窗口报关技能竞赛') }}</span></footer>
    <div v-if="state.phase==='AWARDS' && !still && !editable" class="stage-confetti" aria-hidden="true"><i v-for="n in 28" :key="n" :style="{'--piece':n,left:`${n*37%100}%`,animationDelay:`${n%7*.12}s`}"></i></div>
    <p v-if="state.phase==='AWARDS' && bronze.length" class="stage-bronze">{{ $t('团体三等奖') }} · {{ bronze.map(t=>t.name).join(' / ') }}</p>
  </section>
</template>
<style scoped>
/* 舞台以单侧 1280×1152 为设计坐标，字体与装饰随画布缩放；校准选择框不进入正式播放。 */
.race-native-stage{position:relative;container-type:inline-size;isolation:isolate;width:100%;height:100%;overflow:hidden;background:radial-gradient(ellipse at 50% 20%,#245d8160,transparent 55%),linear-gradient(150deg,#071a31,#0b3151 62%,#071a31);color:#f1f6fb;font-family:"Microsoft YaHei","PingFang SC",sans-serif}.stage-visual{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;opacity:.38;z-index:-1}.stage-orbit{position:absolute;inset:1.8%;border:1px solid #d2b37255;pointer-events:none}.stage-orbit:before,.stage-orbit:after{content:'';position:absolute;width:38%;height:1px;top:16%;background:linear-gradient(90deg,transparent,#e1c47b88,transparent);animation:stage-glint 6s ease-in-out infinite}.stage-orbit:after{right:0}.stage-brand{position:absolute;left:6%;top:3%;font-size:1.15cqw;letter-spacing:.08em;color:#a4b7ca;max-width:80%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.stage-side{position:absolute;right:4.2%;top:3%;font:1.1cqw/1.5 monospace;color:#e0bf7e}.stage-element{position:absolute;box-sizing:border-box;transition:left .65s cubic-bezier(.22,1,.36,1),top .65s cubic-bezier(.22,1,.36,1);z-index:2}.stage-title{text-align:center;display:grid;place-items:center}.stage-title h1{margin:0;color:#f9dfaa;font-size:4.4cqw;letter-spacing:.22em;font-weight:600;text-shadow:0 0 2cqw #eac77420}.stage-subtitle{display:grid;place-items:center;text-align:center}.stage-subtitle p{margin:0;color:#b9cbda;font-size:1.5cqw;letter-spacing:.12em}.stage-row{display:flex;align-items:center;gap:1.4cqw;border:1px solid #53749355;background:linear-gradient(90deg,#133652e6,#0a233dd9);border-radius:.55cqw;padding:0 1.5cqw;font-size:1.65cqw}.stage-row.is-qualifying{border-left:3px solid #dfbf75;background:linear-gradient(90deg,#22435ae8,#0c2a42e0)}.stage-rank{font:500 2.7cqw/1 monospace;color:#c6d3df;width:4cqw}.is-qualifying .stage-rank{color:#ebce8c}.stage-team-number{font:1.15cqw/1.5 monospace;color:#91abc1;min-width:2cqw}.stage-team-name{font-weight:500;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.stage-seat{font-size:1.15cqw;color:#a2b8ca;letter-spacing:.1em}.is-qualifying .stage-seat{color:#dfc58b}.stage-points{font:500 3cqw/1 monospace;color:#f0d394;min-width:6cqw;text-align:right;animation:score-arrive .55s ease-out}.stage-extra{position:absolute;right:10cqw;bottom:0;font-size:.85cqw;color:#facf87}.stage-trophy{position:absolute;left:44.5%;top:20%;width:11%;height:12%;object-fit:contain;filter:drop-shadow(0 0 2cqw #e5bb5a44)}.stage-name{display:flex;align-items:center;justify-content:center;flex-direction:column;gap:.4cqw;padding:.8cqw;background:linear-gradient(115deg,#a47f40,#f0d59a 45%,#b48b48);border:1px solid #f5deae;box-shadow:inset 0 1px #fff6,0 .5cqw 2cqw #0003;color:#142c41;text-align:center;border-radius:.5cqw}.stage-name strong{font-size:1.55cqw;line-height:1.6;overflow-wrap:anywhere;font-weight:600}.stage-name small{font-size:.95cqw}.stage-name.is-long-name strong{font-size:1.2cqw;line-height:1.45}.stage-name-number{position:absolute;top:-1.8cqw;font:1.3cqw/1 monospace;color:#b6cadb}.stage-progress{display:flex;align-items:center;flex-direction:column}.stage-target{height:8%;font:1.3cqw/1 monospace;letter-spacing:.1em;color:#ebcf8f}.stage-column{position:relative;width:75%;height:76%;border:1px solid #698aa470;border-top:2px solid #e6c57d;border-bottom:3px solid #d4b57b;background:linear-gradient(90deg,#071c35,#153f5e,#081e38);border-radius:.5cqw;overflow:hidden}.stage-column>i{position:absolute;left:0;right:0;bottom:0;background:linear-gradient(90deg,#98703c,#f5db9d 45%,#c69a50);box-shadow:0 0 2cqw #e9c87b55;transition:height .85s cubic-bezier(.16,1,.3,1)}.stage-halfway{position:absolute;left:0;right:0;top:50%;border-top:1px dashed #bfd5e240;color:#d4e0e9;font:1cqw/1 monospace}.stage-progress-score{margin-top:.9cqw;font:500 3cqw/1 monospace;color:#f7dca5;animation:score-arrive .55s ease-out}.stage-progress>small{color:#ffda9a;font-size:1cqw}.is-tied{filter:drop-shadow(0 0 .5cqw #f8cf8055)}.stage-footer{position:absolute;bottom:3.8%;left:6%;right:6%;display:flex;align-items:center;justify-content:space-between;border-top:1px solid #a5b9ca33;padding-top:1.1cqw;font-size:.95cqw;letter-spacing:.08em;color:#a8b9c9}.stage-bronze{position:absolute;bottom:6.8%;left:6%;right:6%;font-size:.95cqw;text-align:center;color:#b9c8d7;margin:0}.is-awards .stage-title h1{color:#ffe8af}.stage-confetti{position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:5}.stage-confetti i{position:absolute;top:-5%;width:.55cqw;height:1.3cqw;background:#efd494;animation:stage-confetti 3s ease-in both;transform:rotate(calc(var(--piece)*37deg))}.stage-confetti i:nth-child(3n){background:#e5ebf2}.is-editing .stage-element{cursor:grab;touch-action:none;outline:1px dashed #73b9f080;transition:none}.is-editing .stage-element:active{cursor:grabbing}.is-editing .stage-element.is-selected{outline:2px solid #69c6ff;z-index:8;box-shadow:0 0 0 .25cqw #69c6ff30}.element-handle{position:absolute;top:-1.6cqw;left:0;max-width:100%;white-space:nowrap;font-size:.9cqw;color:#fff;background:#0868a8;padding:.2cqw .5cqw;line-height:1.2;border-radius:.2cqw;pointer-events:none}.is-editing .stage-trophy{opacity:.5}.is-editing *, .is-still *{animation:none!important}.is-still .stage-element,.is-still .stage-column>i{transition:none}
@keyframes stage-glint{0%,100%{opacity:.3}50%{opacity:1}}@keyframes score-arrive{0%{filter:brightness(1.8);transform:translateY(-.5cqw)}100%{filter:brightness(1);transform:none}}@keyframes stage-confetti{0%{top:-5%;opacity:0}10%{opacity:1}100%{top:105%;opacity:0;transform:translateX(calc((var(--piece) - 14)*.3cqw)) rotate(calc(var(--piece)*90deg))}}
</style>
