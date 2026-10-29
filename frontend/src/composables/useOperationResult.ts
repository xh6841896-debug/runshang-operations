import { computed, shallowRef } from 'vue';
import { useAuthStore } from '../stores/auth';
/** 结果只来自已返回的业务响应，按当前员工隔离且仅留内存；刷新或手改地址不能伪造成功状态。 */
interface OperationResult {id:string;owner:string;type:'success'|'failure';title:string;message:string;lines:{label:string;message:string}[];returnTo:string}
const latest=shallowRef<OperationResult>();
export function useOperationResult(){
 const auth=useAuthStore();
 const current=computed(()=>latest.value?.owner===auth.user?.id?latest.value:undefined);
 function publish(input:Omit<OperationResult,'id'|'owner'>){
  const id=crypto.randomUUID();
  latest.value={...input,id,owner:auth.user?.id||'',returnTo:input.returnTo.startsWith('/')&&!input.returnTo.startsWith('//')&&!input.returnTo.includes('\\')?input.returnTo:'/'};
  return {path:'/result/'+input.type,query:{operation:id}};
 }
 return {current,publish};
}
