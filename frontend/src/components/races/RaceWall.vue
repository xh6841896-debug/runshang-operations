<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import type { RaceState } from "../../api/races";
import { appPath } from "../../app-path";
import { defaultRaceLayout } from '../../api/races';
import RaceStage from './RaceStage.vue';
import "../../styles/race-display.css";

/** 每个输出窗口使用隔离渲染器；只传递授权快照，双窗口共享成绩但不承诺逐帧动画同步。 */
const props = withDefaults(defineProps<{ state: RaceState; name: string; backgrounds: { left: string; right: string };revision?:number;preflight?:boolean;resume?:number;screen?:'both'|'left'|'right' }>(),{revision:0,preflight:false,resume:0,screen:'both'});
const emit=defineEmits<{applied:[revision:number];status:[state:'STARTING'|'READY'|'ERROR']}>();
const frame=ref<HTMLIFrameElement>(), error=ref("");
const mediaReady=ref(false),applied=ref(false);
const engineKey=computed(()=>props.state.teams.map(t=>t.no).join(','));
const native=computed(()=>props.state.rulesVersion===2);
const sides=computed<('left'|'right')[]>(()=>props.screen==='both'?['left','right']:[props.screen]);
const sideLayout=(side:'left'|'right')=>(side==='left'?props.state.leftLayout:props.state.rightLayout)||defaultRaceLayout();
let nativeCheck=0,disposed=false;
function publish() {
  if(!frame.value?.contentWindow)return;
  const snapshot=JSON.parse(JSON.stringify({state:props.state,backgrounds:props.backgrounds,revision:props.revision,resume:props.resume}));
  frame.value.contentWindow.postMessage({type:'race:snapshot',snapshot},window.location.origin);
}
function message(event:MessageEvent) {
  // 只响应本站当前渲染器，其他标签页或外部嵌入页面不能请求比赛快照。
  if(event.origin!==window.location.origin || event.source!==frame.value?.contentWindow)return;
  if(event.data?.type==='race:engine-ready'){error.value='';applied.value=false;mediaReady.value=!props.preflight;emit('status','STARTING');publish();if(props.preflight)checkMedia();}
  if(event.data?.type==='race:engine-applied' && Number.isInteger(event.data.revision) && event.data.revision>=0 && event.data.revision<=props.revision){applied.value=true;emit('applied',event.data.revision);if(mediaReady.value&&!error.value)emit('status','READY');}
  if(event.data?.type==='race:media-ready'){mediaReady.value=true;if(applied.value&&!error.value)emit('status','READY');}
  if(['race:engine-error','race:media-error'].includes(event.data?.type)){error.value='影片或动效检查失败，请重试检查，必要时切换静态成绩。';emit('status','ERROR');}
}
function checkMedia(){
  error.value='';mediaReady.value=false;emit('status','STARTING');
  if(!native.value){frame.value?.contentWindow?.postMessage({type:'race:preflight'},window.location.origin);return;}
  const request=++nativeCheck;
  // 新舞台无旧版影片依赖；检查本地字体和授权背景，检查失败可切换真实静态成绩。
  void Promise.all([document.fonts?.ready,...sides.value.map(side=>props.backgrounds[side]).filter(Boolean).map(url=>new Promise<void>((resolve,reject)=>{
    const image=new Image(),timer=setTimeout(()=>{image.onload=null;image.onerror=null;reject(Error('背景加载超时'));},15000);
    image.onload=()=>{clearTimeout(timer);resolve();};image.onerror=()=>{clearTimeout(timer);reject(Error('背景加载失败'));};image.src=url;
  }))]).then(()=>{if(disposed || request!==nativeCheck)return;mediaReady.value=true;if(applied.value)emit('status','READY');}).catch(()=>{if(disposed || request!==nativeCheck)return;error.value='舞台素材加载失败，请重试或切换静态成绩。';emit('status','ERROR');});
}
function nativeApplied(revision:number){applied.value=true;emit('applied',revision);if(mediaReady.value && !error.value)emit('status','READY');}
function nativeMediaError(){error.value='舞台素材加载失败，请重试或切换静态成绩。';emit('status','ERROR');}
defineExpose({checkMedia});
watch(()=>[props.state,props.backgrounds,props.revision,props.resume],publish,{deep:true,flush:'post'});
watch(()=>[native.value,props.backgrounds.left,props.backgrounds.right],()=>{if(native.value)checkMedia();},{immediate:true});
onMounted(()=>window.addEventListener('message',message));
onBeforeUnmount(()=>{disposed=true;nativeCheck++;window.removeEventListener('message',message);});
</script>
<template><div class="race-wall" :data-screen="screen" :aria-label="screen==='both'?$t('1、3号屏组合画面'):screen==='left'?$t('1号屏画面'):$t('3号屏画面')"><div v-if="native && state.teams.length" class="race-native-pair"><RaceStage v-for="side in sides" :key="side" :state="state" :name="name" :screen="side" :layout="sideLayout(side)" :background="backgrounds[side]" :revision="revision" @applied="nativeApplied" @media-error="nativeMediaError" /></div><iframe v-else-if="state.teams.length" :key="engineKey" ref="frame" class="race-engine" :src="appPath('race-engine/index.html')" :title="$t('原版赛事动效 · 1号屏与3号屏')" tabindex="-1" @load="publish" /><div v-else class="race-wall-empty"><strong>{{ name }}</strong><span>{{ $t("等待设置参赛队伍") }}</span></div><p v-if="error" class="race-engine-error" role="alert">{{ $t(error) }}</p></div></template>
<style scoped>
/* 两侧共用一份授权快照，各自应用元素坐标；旧场次继续使用原版隔离渲染器。 */
.race-native-pair{display:flex;position:absolute;inset:0}.race-native-pair>*{flex:1;min-width:0}
</style>
