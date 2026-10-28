<script setup lang="ts">
import { computed } from 'vue';
import { defaultRaceLayout, type RaceScreenLayout } from '../../api/races';
/** 每块屏独立映射画布，成绩仍读取同一快照；偏移按输出尺寸百分比计算。 */
const props=defineProps<{layout?:RaceScreenLayout;screen:'both'|'left'|'right'}>();
const config=computed(()=>props.screen==='both'?{...defaultRaceLayout(),width:2560}:props.layout||defaultRaceLayout());
const canvas=computed(()=>{
  const c=config.value,ratio=c.width/c.height,native=props.screen==='both'?20/9:10/9;
  let width=100,height=100;
  if(c.fit==='CONTAIN'){if(ratio>native)width=native/ratio*100;else height=ratio/native*100;}
  if(c.fit==='COVER'){if(ratio>native)height=ratio/native*100;else width=native/ratio*100;}
  return {width:`${width*c.zoom/100}%`,height:`${height*c.zoom/100}%`,left:`${50+c.offsetX}%`,top:`${50+c.offsetY}%`};
});
</script>
<template><div class="race-output" :style="{aspectRatio:`${config.width}/${config.height}`,'--output-ratio':config.width/config.height}" :data-output="screen"><div class="race-output-canvas" :style="canvas"><slot /></div></div></template>
<style scoped>
/* 默认完整显示，全屏按配置比例适配显示器，避免沿用组合屏比例裁掉内容。 */
.race-output{position:relative;width:100%;overflow:hidden;background:#030b18}.race-output-canvas{position:absolute;transform:translate(-50%,-50%);overflow:hidden}.race-output-canvas :deep(.race-wall),.race-output-canvas :deep(.race-safe-screen){width:100%!important;height:100%!important;aspect-ratio:auto!important}
</style>
