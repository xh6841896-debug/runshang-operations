<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { defaultRaceDemo, racePresentationNames, type RaceState, type RaceElementPosition, type RaceScreenPresentation } from "../../api/races";
import { appPath } from "../../app-path";
import { defaultRaceBackgrounds } from "../../composables/useRaceBackgrounds";
import "../../styles/race-display.css";

/** 每个输出窗口使用隔离渲染器；只传递授权快照，双窗口共享成绩但不承诺逐帧动画同步。 */
const props = withDefaults(defineProps<{ state: RaceState; name: string; backgrounds: { left: string; right: string };revision?:number;preflight?:boolean;resume?:number;screen?:'both'|'left'|'right';still?:boolean;editing?:boolean;presentation?:RaceScreenPresentation }>(),{revision:0,preflight:false,resume:0,screen:'both',presentation:'LIVE'});
const emit=defineEmits<{applied:[revision:number];bounds:[elements:Record<string,RaceElementPosition & {width:number;height:number}>,screen:'left'|'right'];status:[state:'STARTING'|'READY'|'ERROR']}>();
const frame=ref<HTMLIFrameElement>(), error=ref("");
const mediaReady=ref(false),applied=ref(false);
const attempt=ref(0);
const variant=computed(()=>props.presentation==='STEPS'?'steps':props.presentation==='MOUNTAIN'?'tiandu':undefined);
const demo=computed(()=>props.state.screenDemo??defaultRaceDemo());
// 山体决赛的管理卡片保留静态舞台参考，两个独立窗口负责实际 WebGL 演出。
const previewImage=computed(()=>variant.value==='tiandu'&&!props.preflight&&demo.value.phase==='ROUND3'
  ? appPath('race-engine/variants/projection-tiandu.webp'):'');
const source=computed(()=>appPath(variant.value
  ? `race-engine/variants/index.html?variant=${variant.value}&projection=1&screen=${props.screen}`
  : 'race-engine/index.html'));
const useSample=computed(()=>props.presentation==='CLASSIC');
const outputState=computed<RaceState>(()=>useSample.value
  ? {...demo.value,rulesVersion:2,finishers:[],reducedMotion:false,leftBackground:null,rightBackground:null}
  : props.state);
const demoBackgrounds=defaultRaceBackgrounds();
const hasOutput=computed(()=>!!variant.value || outputState.value.teams.length>0);
const engineKey=computed(()=>`${props.presentation}:${attempt.value}:${variant.value?props.screen:outputState.value.teams.map(t=>t.no).join(',')}`);
function publish() {
  if(!frame.value?.contentWindow)return;
  if(variant.value){
    // 只传彩排子快照，不将正式队名、成绩或签名图片地址发送给演示播放器。
    const snapshot=JSON.parse(JSON.stringify({demo:demo.value,revision:props.revision,resume:props.resume,still:!props.preflight}));
    frame.value.contentWindow.postMessage({type:'race:demo-snapshot',snapshot},window.location.origin);
    return;
  }
  const snapshot=JSON.parse(JSON.stringify({state:outputState.value,backgrounds:useSample.value?demoBackgrounds:props.backgrounds,revision:props.revision,resume:props.resume,still:props.still,editing:props.editing,rehearsal:useSample.value}));
  frame.value.contentWindow.postMessage({type:'race:snapshot',snapshot},window.location.origin);
}
function message(event:MessageEvent) {
  // 只响应本站当前渲染器，其他标签页或外部嵌入页面不能请求比赛快照。
  if(event.origin!==window.location.origin || event.source!==frame.value?.contentWindow)return;
  if(variant.value){
    if(event.data?.type==='race:projection-ready')publish();
    if(event.data?.type==='race:projection-applied' && Number.isInteger(event.data.revision)
      && event.data.revision>=0 && event.data.revision<=props.revision){
      error.value='';emit('applied',event.data.revision);emit('status','READY');
    }
    if(event.data?.type==='race:projection-error'){error.value='演示素材加载失败，请重新检查素材。';emit('status','ERROR');}
    return;
  }
  if(event.data?.type==='race:element-bounds' && (event.data.screen==='left'||event.data.screen==='right'))emit('bounds',event.data.elements,event.data.screen);
  if(event.data?.type==='race:engine-ready'){error.value='';applied.value=false;mediaReady.value=!props.preflight;emit('status','STARTING');publish();if(props.preflight)checkMedia();}
  if(event.data?.type==='race:engine-applied' && Number.isInteger(event.data.revision) && event.data.revision>=0 && event.data.revision<=props.revision){applied.value=true;emit('applied',event.data.revision);if(mediaReady.value&&!error.value)emit('status','READY');}
  if(event.data?.type==='race:media-ready'){mediaReady.value=true;if(applied.value&&!error.value)emit('status','READY');}
  if(['race:engine-error','race:media-error'].includes(event.data?.type)){error.value='影片或动效检查失败，请重试检查，必要时切换静态成绩。';emit('status','ERROR');}
}
function checkMedia(){
  if(variant.value){attempt.value++;return;}
  error.value='';mediaReady.value=false;emit('status','STARTING');frame.value?.contentWindow?.postMessage({type:'race:preflight'},window.location.origin);
}
defineExpose({checkMedia});
watch(engineKey,()=>{error.value='';applied.value=false;mediaReady.value=false;emit('status','STARTING');});
watch(()=>[props.state,props.backgrounds,props.revision,props.resume,props.still,props.editing],publish,{deep:true,flush:'post'});
onMounted(()=>window.addEventListener('message',message));
onBeforeUnmount(()=>window.removeEventListener('message',message));
</script>
<template>
  <div class="race-wall" :data-screen="screen" :data-presentation="presentation" :aria-label="screen==='both'?$t('1、3号屏组合画面'):screen==='left'?$t('1号屏画面'):$t('3号屏画面')">
    <img v-if="previewImage&&screen!=='both'" class="race-projection-thumbnail" :src="previewImage"
      :style="{backgroundImage:'url('+demoBackgrounds[screen]+')'}" :alt="$t('山体 3D 版舞台参考')" />
    <iframe v-else-if="hasOutput" :key="engineKey" ref="frame" class="race-engine" :class="{'race-engine-projection':variant}"
      :src="source" :title="$t(presentation==='LIVE'?'原版赛事动效 · 1号屏与3号屏':racePresentationNames[presentation])"
      tabindex="-1" @load="publish" />
    <div v-else class="race-wall-empty"><strong>{{ name }}</strong><span>{{ $t("等待设置参赛队伍") }}</span></div>
    <p v-if="error" class="race-engine-error" role="alert">{{ $t(error) }}</p>
  </div>
</template>
<style scoped>
/* 演示渲染器按传入屏号输出画布；原版仍按既有的组合画布方案裁切。 */
.race-wall[data-presentation] .race-engine-projection{left:0;width:100%}
.race-projection-thumbnail{display:block;width:100%;height:100%;background-size:100% 100%}
</style>
