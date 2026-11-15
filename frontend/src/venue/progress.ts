import { inject, nextTick, ref, type InjectionKey } from 'vue';
/** 只按真实步骤完成情况推进，不用计时器伪造服务器百分比；旧任务不能覆盖后来任务。 */
export function createVenueProgress(){
  const current=ref<{id:number;title:string;steps:string[];completed:number;message:string;status:'running'|'done'|'failed'}>();let sequence=0;
  function start(title:string,steps:string[]){const id=++sequence;current.value={id,title,steps,completed:0,message:steps[0]||'正在处理',status:'running'};
    return {async step(index:number,message?:string){if(current.value?.id!==id)return;current.value.completed=Math.max(current.value.completed,Math.min(index,steps.length-1));current.value.message=message||steps[index]!;await nextTick();await new Promise<void>(resolve=>setTimeout(resolve,0));},finish(message:string){if(current.value?.id!==id)return;current.value.completed=steps.length;current.value.message=message;current.value.status='done';},fail(message:string){if(current.value?.id!==id)return;current.value.message=message;current.value.status='failed';}};
  }
  function dismiss(){if(current.value?.status!=='running')current.value=undefined;}
  return {current,start,dismiss};
}
export const venueProgressKey:InjectionKey<ReturnType<typeof createVenueProgress>>=Symbol('venue-progress');
export const useVenueProgress=()=>inject(venueProgressKey,undefined);
