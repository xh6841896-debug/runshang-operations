import { reactive, watch } from 'vue';
import { useAuthStore } from '../stores/auth';

// 工作台只保存卡片位置，按员工隔离；不保存卡片内的业务记录或定位信息。
export type DashboardWidget='projects'|'todos'|'calendar'|'updates';
const ids:DashboardWidget[]=['projects','todos','calendar','updates'];
const defaults=()=>({main:['projects','todos'] as DashboardWidget[],aside:['calendar','updates'] as DashboardWidget[]});
type Layout=ReturnType<typeof defaults>;
function normalize(saved:unknown):Layout{
 const source=saved&&typeof saved==='object'?saved as Record<string,unknown>:{},seen=new Set<DashboardWidget>();
 function column(value:unknown):DashboardWidget[]{
  if(!Array.isArray(value))return [];
  const result:DashboardWidget[]=[];
  for(const entry of value){if(typeof entry!=='string'||!ids.includes(entry as DashboardWidget)||seen.has(entry as DashboardWidget))continue;const id=entry as DashboardWidget;seen.add(id);result.push(id);}
  return result;
 }
 const main=column(source.main),aside=column(source.aside);
 if(!main.length&&!aside.length)return defaults();
 for(const id of ids)if(!seen.has(id)){if(id==='projects')main.unshift(id);else (id==='todos'?main:aside).push(id);}
 return {main,aside};
}
export function useDashboardLayout(){
 const auth=useAuthStore(),layout=reactive<Layout>(defaults());let restoring=false;
 watch(()=>auth.user?.id,id=>{restoring=true;let saved:unknown;try{saved=id?JSON.parse(localStorage.getItem('runshang.dashboard-layout.v1:'+id)||'null'):undefined;}catch{/* 存储损坏只重置展示布局。 */}Object.assign(layout,normalize(saved));restoring=false;},{immediate:true});
 watch(layout,value=>{if(restoring||!auth.user?.id)return;try{localStorage.setItem('runshang.dashboard-layout.v1:'+auth.user.id,JSON.stringify(normalize(value)));}catch{/* 浏览器禁止存储时仍可调整当前布局。 */}},{deep:true,flush:'post'});
 function reset(){Object.assign(layout,defaults());}
 return {layout,reset};
}
