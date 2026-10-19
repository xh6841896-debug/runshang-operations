<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import type { RaceState } from "../../api/races";
import { appPath } from "../../app-path";
import "../../styles/race-display.css";

/** 原仓库渲染器在同一个隔离页面中输出两侧，共用原动画时钟；这里仅传递已授权的快照。 */
const props = defineProps<{ state: RaceState; name: string; backgrounds: { left: string; right: string } }>();
const frame=ref<HTMLIFrameElement>(), error=ref("");
const engineKey=computed(()=>props.state.teams.map(t=>t.no).join(','));
function publish() {
  if(!frame.value?.contentWindow)return;
  const snapshot=JSON.parse(JSON.stringify({state:props.state,backgrounds:props.backgrounds}));
  frame.value.contentWindow.postMessage({type:'race:snapshot',snapshot},window.location.origin);
}
function message(event:MessageEvent) {
  // 只响应本站当前渲染器，其他标签页或外部嵌入页面不能请求比赛快照。
  if(event.origin!==window.location.origin || event.source!==frame.value?.contentWindow)return;
  if(event.data?.type==='race:engine-ready'){error.value='';publish();}
  if(event.data?.type==='race:engine-error')error.value='原版动效加载失败，请刷新播放页。';
}
watch(()=>[props.state,props.backgrounds],publish,{deep:true,flush:'post'});
onMounted(()=>window.addEventListener('message',message));
onBeforeUnmount(()=>window.removeEventListener('message',message));
</script>
<template><div class="race-wall" aria-label="1、3号屏组合画面"><iframe v-if="state.teams.length" :key="engineKey" ref="frame" class="race-engine" :src="appPath('race-engine/index.html')" title="原版赛事动效 · 1号屏与3号屏" tabindex="-1" @load="publish" /><div v-else class="race-wall-empty"><strong>{{ name }}</strong><span>等待设置参赛队伍</span></div><p v-if="error" class="race-engine-error" role="alert">{{ error }}</p></div></template>
