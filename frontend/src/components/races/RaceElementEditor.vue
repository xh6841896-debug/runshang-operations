<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { RaceElementPosition, RaceScreenLayout, RaceState } from '../../api/races';
import { copyRaceLayout, moveRaceElement, raceElementDefinitions, raceElementPosition } from '../../utils/raceLayout';
import RaceOutput from './RaceOutput.vue';
import RaceStage from './RaceStage.vue';

/** 编辑真实舞台的坐标草稿；预览第二/三轮不发送计分指令，保存权限和修订号仍由父级服务端接口处理。 */
const props=defineProps<{state:RaceState;name:string;screen:'left'|'right';layout:RaceScreenLayout;background?:string}>();
const emit=defineEmits<{'update:layout':[layout:RaceScreenLayout]}>();
const preview=ref<'round2'|'final'>('final'),selected=ref('final-name-1');
// 原版引擎返回未加校准位移的真实几何，坐标输入与拖动使用同一个原版基准。
const bounds=ref<Record<string,RaceElementPosition & {width:number;height:number}>>({});
watch(preview,()=>{bounds.value={};});
const elements=computed(()=>raceElementDefinitions(preview.value==='final',props.state.teams.length).filter(item=>!Object.keys(bounds.value).length||bounds.value[item.id]).map(item=>({...item,...bounds.value[item.id]})));
const element=computed(()=>elements.value.find(item=>item.id===selected.value) || elements.value[0]!);
const position=computed(()=>raceElementPosition(element.value,props.layout));
const previewState=computed<RaceState>(()=>({...props.state,phase:preview.value==='final'?'ROUND3':'ROUND2',finalists:props.state.finalists.length===5?props.state.finalists:props.state.teams.slice(0,5).map(t=>t.no),finishers:[],tiebreakTeams:[],tiebreakScores:{}}));
function coordinate(axis:'x'|'y',event:Event){
  const value=(event.target as HTMLInputElement).valueAsNumber;if(!Number.isFinite(value))return;
  const next={...position.value,[axis]:value/(axis==='x'?1280:1152)*100};
  emit('update:layout',moveRaceElement(props.layout,element.value,next));
}
function reset(all=false){
  const next=copyRaceLayout(props.layout);
  if(all)next.elements={};else delete next.elements![element.value.id];
  emit('update:layout',next);
}
</script>
<template>
  <section class="race-element-editor" :aria-label="$t('画面元素校准')">
    <div class="race-element-tools">
      <div class="element-preview-switch"><button type="button" :aria-pressed="preview==='round2'" @click="preview='round2'">{{ $t('第二轮布局') }}</button><button type="button" :aria-pressed="preview==='final'" @click="preview='final'">{{ $t('第三轮布局') }}</button></div>
      <p>{{ $t('直接拖动队名框、进度条或标题；方向键微调 1 像素，Shift + 方向键移动 10 像素。') }}</p>
      <div class="element-coordinate-fields"><label>{{ $t('选中元素') }}<ArtSelect :model-value="element.id" @update:model-value="selected=String($event)"><option v-for="item in elements" :key="item.id" :value="item.id">{{ $t(item.label) }}</option></ArtSelect></label><label>X · {{ $t('设计像素') }}<input :value="Math.round(position.x*1280)/100" type="number" min="0" max="1280" step="1" @input="coordinate('x',$event)" /></label><label>Y · {{ $t('设计像素') }}<input :value="Math.round(position.y*1152)/100" type="number" min="0" max="1152" step="1" @input="coordinate('y',$event)" /></label><button type="button" class="secondary-action" @click="reset()">{{ $t('复位选中元素') }}</button><button type="button" class="secondary-action" @click="reset(true)">{{ $t('恢复默认位置') }}</button></div>
      <p class="race-help">{{ $t('设计画布为 1280 × 1152。位置按排名槽位保存，预览不改变比赛阶段、队伍或成绩；需保存后才更新正式播放。') }}</p>
    </div>
    <RaceOutput :screen="screen" :layout="layout"><RaceStage :key="preview" :state="previewState" :name="name" :screen="screen" :layout="layout" :background="background" :selected="element.id" editable still @bounds="bounds=$event" @select="selected=$event" @move="emit('update:layout',$event)" /></RaceOutput>
  </section>
</template>
<style scoped>
/* 工具栏留在后台；全屏校准可隐藏工具，仅在真实画面上拖动，退出全屏后保存草稿。 */
.race-element-editor{min-width:0}.race-element-tools{padding:16px 0;color:var(--rs-text)}.race-element-tools p{font-size:var(--rs-font-size-body);line-height:1.8}.element-preview-switch{display:flex;gap:8px}.element-preview-switch button{border:1px solid var(--rs-border);background:var(--rs-surface);color:var(--rs-text);border-radius:7px;padding:8px 14px;cursor:pointer}.element-preview-switch button[aria-pressed=true]{background:var(--rs-primary-soft);border-color:var(--rs-primary);color:var(--rs-primary)}.element-coordinate-fields{display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end}.element-coordinate-fields label{display:grid;gap:7px;font-size:var(--rs-font-size-body)}.element-coordinate-fields label:first-child{width:210px}.element-coordinate-fields input{width:110px;padding:9px 12px;border:1px solid var(--rs-border);border-radius:7px;background:var(--rs-surface);color:var(--rs-text)}.race-element-editor>.race-output{max-width:740px;margin:0 auto}@media(max-width:600px){.element-coordinate-fields label:first-child{width:100%}.element-coordinate-fields input{width:95px}}
</style>
