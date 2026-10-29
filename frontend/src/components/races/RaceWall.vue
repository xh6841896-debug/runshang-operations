<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import type { RaceState, RaceElementPosition } from "../../api/races";
import { appPath } from "../../app-path";
import "../../styles/race-display.css";

/** 每个输出窗口使用隔离渲染器；只传递授权快照，双窗口共享成绩但不承诺逐帧动画同步。 */
const props = withDefaults(defineProps<{ state: RaceState; name: string; backgrounds: { left: string; right: string };revision?:number;preflight?:boolean;resume?:number;screen?:'both'|'left'|'right';still?:boolean;editing?:boolean }>(),{revision:0,preflight:false,resume:0,screen:'both'});
const emit=defineEmits<{applied:[revision:number];bounds:[elements:Record<string,RaceElementPosition & {width:number;height:number}>,screen:'left'|'right'];status:[state:'STARTING'|'READY'|'ERROR']}>();
const frame=ref<HTMLIFrameElement>(), error=ref("");
const mediaReady=ref(false),applied=ref(false);
const engineKey=computed(()=>props.state.teams.map(t=>t.no).join(','));
function publish() {
  if(!frame.value?.contentWindow)return;
  const snapshot=JSON.parse(JSON.stringify({state:props.state,backgrounds:props.backgrounds,revision:props.revision,resume:props.resume,still:props.still,editing:props.editing}));
  frame.value.contentWindow.postMessage({type:'race:snapshot',snapshot},window.location.origin);
}
function message(event:MessageEvent) {
  // 只响应本站当前渲染器，其他标签页或外部嵌入页面不能请求比赛快照。
  if(event.origin!==window.location.origin || event.source!==frame.value?.contentWindow)return;
  if(event.data?.type==='race:element-bounds' && (event.data.screen==='left'||event.data.screen==='right'))emit('bounds',event.data.elements,event.data.screen);
  if(event.data?.type==='race:engine-ready'){error.value='';applied.value=false;mediaReady.value=!props.preflight;emit('status','STARTING');publish();if(props.preflight)checkMedia();}
  if(event.data?.type==='race:engine-applied' && Number.isInteger(event.data.revision) && event.data.revision>=0 && event.data.revision<=props.revision){applied.value=true;emit('applied',event.data.revision);if(mediaReady.value&&!error.value)emit('status','READY');}
  if(event.data?.type==='race:media-ready'){mediaReady.value=true;if(applied.value&&!error.value)emit('status','READY');}
  if(['race:engine-error','race:media-error'].includes(event.data?.type)){error.value='影片或动效检查失败，请重试检查，必要时切换静态成绩。';emit('status','ERROR');}
}
function checkMedia(){error.value='';mediaReady.value=false;emit('status','STARTING');frame.value?.contentWindow?.postMessage({type:'race:preflight'},window.location.origin);}
defineExpose({checkMedia});
watch(()=>[props.state,props.backgrounds,props.revision,props.resume,props.still,props.editing],publish,{deep:true,flush:'post'});
onMounted(()=>window.addEventListener('message',message));
onBeforeUnmount(()=>window.removeEventListener('message',message));
</script>
<template><div class="race-wall" :data-screen="screen" :aria-label="screen==='both'?$t('1、3号屏组合画面'):screen==='left'?$t('1号屏画面'):$t('3号屏画面')"><iframe v-if="state.teams.length" :key="engineKey" ref="frame" class="race-engine" :src="appPath('race-engine/index.html')" :title="$t('原版赛事动效 · 1号屏与3号屏')" tabindex="-1" @load="publish" /><div v-else class="race-wall-empty"><strong>{{ name }}</strong><span>{{ $t("等待设置参赛队伍") }}</span></div><p v-if="error" class="race-engine-error" role="alert">{{ $t(error) }}</p></div></template>
