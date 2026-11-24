<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { defaultRaceLayout, type RaceScreenLayout } from '../../api/races';
/** 每块屏独立映射画布，成绩仍读取同一快照；偏移按输出尺寸百分比计算。 */
const props=defineProps<{layout?:RaceScreenLayout;screen:'both'|'left'|'right';fillViewport?:boolean}>();
const config=computed(()=>props.screen==='both'?{...defaultRaceLayout(),width:2560}:props.layout||defaultRaceLayout());
const output=ref<HTMLElement>(),viewportRatio=ref<number>();
let observer:ResizeObserver|undefined;
// 独立播放按容器的实际宽高适配，窗口移动或全屏时重新计算。后台预览仍使用保存的宽高。
onMounted(()=>{
  if(!props.fillViewport || !output.value)return;
  observer=new ResizeObserver(([entry])=>{
    if(!entry)return;
    const {width,height}=entry.contentRect;
    if(width>0 && height>0)viewportRatio.value=width/height;
  });
  observer.observe(output.value);
});
onBeforeUnmount(()=>observer?.disconnect());
const canvas=computed(()=>{
  const c=config.value,native=props.screen==='both'?20/9:10/9;
  const ratio=(viewportRatio.value??c.width/c.height)/native;
  let width=1,height=1,scaleX=1,scaleY=1;
  if(c.fit==='COVER'){
    if(ratio>1)height=ratio;else width=1/ratio;
  }else{
    if(ratio>1)width=1/ratio;else height=ratio;
    // 拉伸时仍让内层按原生比例排版，再缩放整幅画面，避免排名元素重新排布。
    if(c.fit==='STRETCH'){scaleX=1/width;scaleY=1/height;}
  }
  return {width:`${width*c.zoom}%`,height:`${height*c.zoom}%`,left:`${50+c.offsetX}%`,top:`${50+c.offsetY}%`,transform:`translate(-50%,-50%) scale(${scaleX},${scaleY})`};
});
</script>
<template>
  <div ref="output" class="race-output" :class="{'race-output-viewport':fillViewport}" :style="fillViewport?undefined:{aspectRatio:`${config.width}/${config.height}`,'--output-ratio':config.width/config.height}" :data-output="screen">
    <div class="race-output-canvas" :style="canvas"><slot /></div>
  </div>
</template>
<style scoped>
/* 独立播放占满可用容器，裁切留在容器边界；后台的尺寸预览使用正常文档流。 */
.race-output{position:relative;width:100%;overflow:hidden;background:#030b18}.race-output-viewport{position:absolute;inset:0}.race-output-canvas{position:absolute;overflow:hidden}.race-output-canvas :deep(.race-wall),.race-output-canvas :deep(.race-safe-screen){width:100%!important;height:100%!important;aspect-ratio:auto!important}
</style>
