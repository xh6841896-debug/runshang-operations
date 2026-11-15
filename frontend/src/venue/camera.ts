import { distance, projectOnWall, type PlanPoint } from "./blueprint";
import type { VenueDocument } from "./layout";

/** 相机沿用云端的五个米制字段；平面点位校验与人眼预览使用同一份值。 */
export interface VenueCamera {x:number;y:number;targetX:number;targetY:number;eyeHeight:number}
export function insideFloor(p:PlanPoint,doc:VenueDocument) {
  const outline=doc.room.geometry?.outline??[{x:0,y:0},{x:doc.room.width,y:0},{x:doc.room.width,y:doc.room.length},{x:0,y:doc.room.length}];
  let inside=false;
  for(let i=0,j=outline.length-1;i<outline.length;j=i++) {
    const a=outline[i]!,b=outline[j]!;
    if((a.y>p.y)!==(b.y>p.y) && p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside;
  }
  return inside;
}
export function cameraIssue(c:VenueCamera,doc:VenueDocument) {
  if(!Object.values(c).every(Number.isFinite)||c.eyeHeight<1.2||c.eyeHeight>Math.min(2,doc.room.height-.1))return "请设置有效的人眼高度（1.2至2米，低于层高）。";
  if(!insideFloor(c,doc)||!insideFloor({x:c.targetX,y:c.targetY},doc))return "机位和朝向点都需要放在场地轮廓内。";
  if(Math.hypot(c.x-c.targetX,c.y-c.targetY)<.5)return "朝向点需距离机位至少0.5米。";
  if(doc.room.geometry?.walls.some(w=>distance(c,projectOnWall(c,w))<w.thickness/2+.1))return "机位落在墙体内，请移到通道或厅内。";
  // 悬挂屏幕只阻挡其真实高度范围，不能将人眼上方的设备误认为落地障碍。
  const blocked=doc.objects.some(o=>{if(o.model?.decorative||o.model?.overhead||o.type==='DOOR'||o.type==='EXIT'||o.height+(o.bottom||0)<c.eyeHeight||(o.bottom||0)>c.eyeHeight)return false;const a=-o.rotation*Math.PI/180,dx=c.x-o.x,dy=c.y-o.y;return Math.abs(dx*Math.cos(a)-dy*Math.sin(a))<o.width/2+.1&&Math.abs(dx*Math.sin(a)+dy*Math.cos(a))<o.length/2+.1;});
  return blocked?"机位落在物品或柱子内，请调整拍摄位置。":"";
}
export function initialCamera(doc:VenueDocument):VenueCamera {
  // 从场地内的规则采样点选一对足够分离的点；凹形轮廓也不会把相机默认放到画布留白中。
  const points:PlanPoint[]=[];
  for(let y=1;y<10;y++)for(let x=1;x<10;x++){const p={x:doc.room.width*x/10,y:doc.room.length*y/10};if(insideFloor(p,doc))points.push(p);}
  const center={x:doc.room.width/2,y:doc.room.length/2};
  points.sort((a,b)=>distance(a,center)-distance(b,center));
  const target=points[0]??center;
  const positions=[...points].sort((a,b)=>b.y-a.y||distance(b,target)-distance(a,target));
  const eyeHeight=Math.max(1.2,Math.min(1.6,doc.room.height-.1));
  const make=(p:PlanPoint)=>({x:p.x,y:p.y,targetX:target.x,targetY:target.y,eyeHeight});
  return make(positions.find(p=>!cameraIssue(make(p),doc))??target);
}
