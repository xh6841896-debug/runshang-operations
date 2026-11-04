import { reactive } from 'vue';

/** 耗时操作只保存当前窗口状态；导出可取消，已经提交的业务写入不提供误导性的撤销按钮。 */
export const longOperations=reactive<{id:number;title:string;message:string;running:boolean;failed:boolean;cancel?:()=>void}[]>([]);
let sequence=0;
export function beginOperation(title:string,cancel?:()=>void){
 const task=reactive({id:++sequence,title,message:'正在准备…',running:true,failed:false,cancel});
 longOperations.push(task);
 // 完成记录只保留最近五项，正在执行的操作始终可见。
 for(const old of longOperations.filter(item=>!item.running).slice(0,-5))dismissOperation(old.id);
 return {update:(message:string)=>task.message=message,finish:(message:string,failed=false)=>{task.message=message;task.running=false;task.failed=failed;task.cancel=undefined;for(const old of longOperations.filter(item=>!item.running).slice(0,-5))dismissOperation(old.id);}};
}
export function clearOperations(){for(const task of longOperations)task.cancel?.();longOperations.splice(0);}
export function dismissOperation(id:number){const index=longOperations.findIndex(item=>item.id===id&&!item.running);if(index>=0)longOperations.splice(index,1);}
