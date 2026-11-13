import { distance, projectOnWall, type PlanWall } from './blueprint';
import type { VenueDocument, VenueObject } from './layout';

/** 门窗沿真实墙线安装；构件尺寸不改变原始墙段，预览与渲染按同一洞口分段生成墙体。 */
export function mountOpening(item:VenueObject,doc:VenueDocument) {
  const candidates=doc.room.geometry?.walls.map(w=>({wall:w,point:projectOnWall(item,w)})).filter(c=>distance(item,c.point)<.9).sort((a,b)=>distance(item,a.point)-distance(item,b.point));
  const candidate=candidates?.find(c=>distance(c.wall.start,c.wall.end)>=item.width+.04);
  if(!candidate)return;
  const {wall,point}=candidate,span=distance(wall.start,wall.end),offset=Math.max(item.width/2/span,Math.min(1-item.width/2/span,point.offset));
  const rotation=Math.atan2(wall.end.y-wall.start.y,wall.end.x-wall.start.x),depth=wall.thickness,halfX=(Math.abs(Math.cos(rotation))*item.width+Math.abs(Math.sin(rotation))*depth)/2,halfY=(Math.abs(Math.sin(rotation))*item.width+Math.abs(Math.cos(rotation))*depth)/2;
  return {...item,length:depth,x:Math.max(halfX,Math.min(doc.room.width-halfX,wall.start.x+(wall.end.x-wall.start.x)*offset)),y:Math.max(halfY,Math.min(doc.room.length-halfY,wall.start.y+(wall.end.y-wall.start.y)*offset)),rotation:rotation*180/Math.PI};
}
/** 按洞口的横向范围与离地高度分割实体墙，既保留窗下墙，也兼容仅查看低墙的剖切模式。 */
export function wallSections(wall:PlanWall,objects:VenueObject[],height:number) {
  const span=distance(wall.start,wall.end),angle=Math.atan2(wall.end.y-wall.start.y,wall.end.x-wall.start.x);
  const openings=objects.filter(o=>o.opening&&!o.model&&['DOOR','WINDOW'].includes(o.type)&&distance(o,projectOnWall(o,wall))<=wall.thickness/2+.03&&Math.abs(Math.sin(o.rotation*Math.PI/180-angle))<.02).map(o=>{
    const center=projectOnWall(o,wall).offset*span;return {start:Math.max(0,center-o.width/2),end:Math.min(span,center+o.width/2),bottom:o.bottom||0,top:(o.bottom||0)+o.height};
  });
  const stops=[...new Set([0,span,...openings.flatMap(o=>[o.start,o.end])])].sort((a,b)=>a-b);
  return stops.slice(0,-1).flatMap((start,i)=>{
    const end=stops[i+1]!,mid=(start+end)/2,cut= openIntervals(openings.filter(o=>o.start<mid&&o.end>mid),height);
    return cut.map(([bottom,top])=>({x:wall.start.x+Math.cos(angle)*mid,y:wall.start.y+Math.sin(angle)*mid,width:end-start,bottom,height:top-bottom,angle}));
  });
}
function openIntervals(openings:{bottom:number;top:number}[],height:number):[number,number][] {
  let cursor=0;const solid:[number,number][]=[];
  for(const o of [...openings].sort((a,b)=>a.bottom-b.bottom)){if(o.bottom>cursor)solid.push([cursor,Math.min(height,o.bottom)]);cursor=Math.min(height,Math.max(cursor,o.top));}
  if(cursor<height)solid.push([cursor,height]);return solid.filter(([a,b])=>b-a>.001);
}
