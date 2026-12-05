<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { defaultRaceDemo, type RaceState, type RaceElementPosition, type RaceScreenPresentation } from "../../api/races";
import { appPath } from "../../app-path";
import "../../styles/race-display.css";

/** 正式计分和样例彩排共用台阶画布。渲染器只读当前已授权的快照。 */
const props = withDefaults(defineProps<{ state: RaceState; name: string; backgrounds: { left: string; right: string };revision?:number;preflight?:boolean;resume?:number;screen?:'both'|'left'|'right';still?:boolean;editing?:boolean;presentation?:RaceScreenPresentation }>(),{revision:0,preflight:false,resume:0,screen:'both',presentation:'LIVE'});
const emit=defineEmits<{applied:[revision:number];bounds:[elements:Record<string,RaceElementPosition & {width:number;height:number}>,screen:'left'|'right'];status:[state:'STARTING'|'READY'|'ERROR'] }>();
const frame=ref<HTMLIFrameElement>(),error=ref(""),attempt=ref(0);
const source=computed(()=>appPath(`race-engine/variants/index.html?variant=steps&projection=1&screen=${props.screen}`));
const hasOutput=computed(()=>props.presentation==='STEPS'||props.state.teams.length>0);
const engineKey=computed(()=>`${props.presentation}:${props.screen}:${attempt.value}`);

function publish() {
  if(!frame.value?.contentWindow)return;
  const rehearsal=props.presentation==='STEPS';
  const snapshot=JSON.parse(JSON.stringify({
    demo:rehearsal ? props.state.screenDemo??defaultRaceDemo() : props.state,
    backgrounds:rehearsal ? undefined : props.backgrounds,
    layouts:{left:props.state.leftLayout?.elements,right:props.state.rightLayout?.elements},
    revision:props.revision,resume:props.resume,still:props.still||!props.preflight,editing:props.editing,
  }));
  frame.value.contentWindow.postMessage({type:'race:demo-snapshot',snapshot},window.location.origin);
}

function message(event:MessageEvent) {
  // 只响应当前同源 iframe，外部标签页不能请求场次数据或报告播放成功。
  if(event.origin!==window.location.origin || event.source!==frame.value?.contentWindow)return;
  if(event.data?.type==='race:projection-ready')publish();
  if(event.data?.type==='race:projection-applied' && Number.isInteger(event.data.revision) &&
    event.data.revision>=0 && event.data.revision<=props.revision){
    error.value='';emit('applied',event.data.revision);emit('status','READY');
  }
  if(event.data?.type==='race:element-bounds' && (event.data.screen==='left'||event.data.screen==='right'))
    emit('bounds',event.data.elements,event.data.screen);
  if(event.data?.type==='race:projection-error'){
    error.value='影片或动效检查失败，请重试检查，必要时切换静态成绩。';emit('status','ERROR');
  }
}
function checkMedia(){attempt.value++;}
defineExpose({checkMedia});
watch(engineKey,()=>{error.value='';emit('status','STARTING');});
watch(()=>[props.state,props.backgrounds,props.revision,props.resume,props.still,props.editing],publish,{deep:true,flush:'post'});
onMounted(()=>window.addEventListener('message',message));
onBeforeUnmount(()=>window.removeEventListener('message',message));
</script>

<template>
  <div class="race-wall" :data-screen="screen" :data-presentation="presentation" :aria-label="screen==='both'?$t('1、3号屏组合画面'):screen==='left'?$t('1号屏画面'):$t('3号屏画面')">
    <iframe v-if="hasOutput" :key="engineKey" ref="frame" class="race-engine race-engine-projection"
      :src="source" :title="$t('台阶动画版')" tabindex="-1" @load="publish" />
    <div v-else class="race-wall-empty"><strong>{{ name }}</strong><span>{{ $t("等待设置参赛队伍") }}</span></div>
    <p v-if="error" class="race-engine-error" role="alert">{{ $t(error) }}</p>
  </div>
</template>
<style scoped>
/* 台阶画布本身按屏号布局，外层仅负责整幅缩放与裁切。 */
.race-wall[data-presentation] .race-engine-projection{left:0;width:100%}
</style>
