<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { uiLanguage } from '../../locales';
import Player from 'xgplayer';
import 'xgplayer/dist/index.min.css';

/** Art 同款播放器直接用于已授权的资源/材料视频；地址只存在弹窗内存，关闭时销毁播放器。 */
const props=defineProps<{url:string;name:string}>();
const host=ref<HTMLElement>(),error=ref('');
let player:Player|undefined;
onMounted(()=>{
 try{const color=getComputedStyle(document.documentElement).getPropertyValue('--rs-primary').trim();player=new Player({el:host.value!,url:props.url,lang:uiLanguage.value==='en'?'en':'zh-cn',autoplay:false,fluid:true,volume:.7,playbackRate:[.5,1,1.25,1.5,2],videoConfig:{preload:'metadata'},commonStyle:{playedColor:color,volumeColor:color}});player.on('error',()=>{error.value='视频暂时无法播放，可能是地址已过期或浏览器不支持此编码。请关闭后重新打开，或下载查看。';});}
 catch{error.value='播放器未能打开，请下载文件查看。';}
});
// 播放中切换控件语言，不重建播放器或重取签名地址。
watch(uiLanguage,value=>{if(player)player.lang=value==='en'?'en':'zh-cn';});
onBeforeUnmount(()=>{player?.destroy();player=undefined;});
</script>
<template><section class="art-video-player" :aria-label="name+$t('视频播放器')"><div ref="host" class="art-video-host" /><p v-if="error" role="alert">{{$t(error)}}</p></section></template>
<style scoped>
/* 视频舞台保留黑底；播放器随弹窗大小缩放，控件与业务表单互不影响。 */
.art-video-player{min-width:0}.art-video-host{width:100%;min-height:240px;background:#070707;border-radius:10px;overflow:hidden}.art-video-player p{color:var(--rs-danger);font-size:var(--rs-font-size-body);line-height:1.7}
</style>
