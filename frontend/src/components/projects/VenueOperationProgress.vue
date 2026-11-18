<script setup lang="ts">
import { watch } from 'vue';
import VenueProgressBar from './VenueProgressBar.vue';
import { useVenueProgress } from '../../venue/progress';
/** 独立编辑器显示阶段进度，云端未知时长不显示虚假的剩余时间或百分比。 */
const progress=useVenueProgress();const task=progress?.current;
// 只收起已经结束的消息；重试或新任务会取消旧定时器，卸载后不再修改进度状态。
watch(()=>[task?.value?.id,task?.value?.status] as const,([id,status],_previous,onCleanup)=>{
  if(!status||status==='running')return;
  const timer=setTimeout(()=>{if(task?.value?.id===id)progress?.dismiss();},status==='done'?3000:8000);
  onCleanup(()=>clearTimeout(timer));
},{immediate:true,flush:'sync'});
</script>
<template><Transition name="operation"><aside v-if="task" class="venue-operation-progress" role="status" aria-label="场地操作进度"><header><strong>{{ task.title }}</strong><button v-if="task.status!=='running'" aria-label="关闭场地进度" @click="progress?.dismiss()">×</button></header><p :class="{failed:task.status==='failed'}">{{ task.message }}</p><VenueProgressBar label="阶段完成进度" :value="task.completed" :max="task.steps.length" :failed="task.status==='failed'" /><small>{{ task.status==='running'?'已完成 '+task.completed+'/'+task.steps.length+' 个阶段，处理时长不固定':task.status==='failed'?'操作未完成，可在原入口重试':'已完成' }}</small></aside></Transition></template>
<style scoped>
/* 进度浮层避开主操作区，不拦截画布操作；完成后由用户关闭，失败不被“100%”掩盖。 */
.venue-operation-progress{pointer-events:none;position:absolute;z-index:60;right:calc(var(--studio-right) + 10px);top:62px;width:300px;max-width:calc(100% - 90px);padding:13px 15px;background:#fff;border:1px solid #e8e8e8;border-radius:10px;box-shadow:0 5px 22px #0001;color:#444}.venue-operation-progress header{display:flex;justify-content:space-between;align-items:center;font-size:12px}.venue-operation-progress button{pointer-events:auto;border:0;background:none;color:#777;font-size:20px}.venue-operation-progress p{font-size:11px;line-height:1.5;margin:8px 0}.venue-operation-progress small{display:block;color:#888;font-size:10px;margin-top:8px}.venue-operation-progress .failed{color:#a34432}
.operation-enter-active,.operation-leave-active{transition:opacity .2s ease,transform .2s ease}.operation-enter-from,.operation-leave-to{opacity:0;transform:translateY(-6px)}
@media(prefers-reduced-motion:reduce){.operation-enter-active,.operation-leave-active{transition:none}}
</style>
