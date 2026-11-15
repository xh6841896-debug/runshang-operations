<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
/** 只把真实阶段值平滑绘制出来；未知完成量使用等待动画，不伪造服务器百分比。 */
const props=defineProps<{value?:number;max?:number;label:string;failed?:boolean}>();
const ratio=computed(()=>props.value===undefined?undefined:Math.min(1,Math.max(0,props.value/(props.max||1))));
const drawn=ref(0);let frame=0;
watch(ratio,target=>{
  cancelAnimationFrame(frame);if(target===undefined)return;
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){drawn.value=target;return;}
  const from=drawn.value,start=performance.now();
  const paint=(now:number)=>{const t=Math.min(1,(now-start)/420);drawn.value=from+(target-from)*(1-(1-t)**3);if(t<1)frame=requestAnimationFrame(paint);};
  frame=requestAnimationFrame(paint);
},{immediate:true});
onBeforeUnmount(()=>cancelAnimationFrame(frame));
</script>
<template><div class="venue-progress-track" :class="{waiting:ratio===undefined,failed}" role="progressbar" :aria-label="label" :aria-valuenow="value" :aria-valuemax="ratio===undefined?undefined:max||1" :aria-valuemin="ratio===undefined?undefined:0"><span :style="ratio===undefined?undefined:{transform:`scaleX(${drawn})`}" /></div></template>
<style scoped>
.venue-progress-track{height:6px;width:100%;overflow:hidden;border-radius:6px;background:#edece8}.venue-progress-track>span{display:block;height:100%;background:#69775c;transform-origin:left;border-radius:inherit}.venue-progress-track.failed>span{background:#a3614e}.venue-progress-track.waiting>span{width:32%;animation:venue-progress-wait 1.4s ease-in-out infinite}
@keyframes venue-progress-wait{0%{transform:translateX(-110%)}100%{transform:translateX(420%)}}
@media(prefers-reduced-motion:reduce){.venue-progress-track.waiting>span{animation:none;transform:translateX(105%)}}
</style>
