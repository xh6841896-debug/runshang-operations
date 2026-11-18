import { distance,outlineEdges,projectOnWall,validOutline,type PlanPoint,type PlanWall,type VenueGeometry } from './blueprint';
import { copyDocument,corners,createObject,layoutIssues,newId,outside,round,type VenueDocument,type VenueObject,type VenueOpening } from './layout';
import { mountOpening } from './structure';
import { distanceGuides,type DistanceGuide } from './measurement';

/** 参数建模先计算完整米制文档；校验成功后由界面写入一次撤销事务，不丢弃既有物品。 */
export interface SpaceOptions {shape:'rectangle'|'L'|'U';width:number;length:number;height:number;thickness:number;notchWidth:number;notchDepth:number}
export interface OpeningOptions {kind:VenueOpening['kind'];offset:number;width:number;height:number;bottom:number;angle:number;needsReview:boolean}
export interface ColumnOptions {x:number;y:number;width:number;length:number;height:number;shape:'box'|'cylinder';count:number;spacing:number;direction:'x'|'y';needsReview:boolean}
const same=(a:PlanPoint,b:PlanPoint)=>distance(a,b)<.0001;
const point=(x:number,y:number)=>({x:round(x),y:round(y)});
function range(value:number,min:number,max:number,label:string){if(!Number.isFinite(value)||value<min||value>max)throw Error(`${label}请输入${min}至${round(max)}米`);}
function geometryOf(doc:VenueDocument){if(!doc.room.geometry)throw Error('请先建立一个空间');return doc.room.geometry;}
function checked(doc:VenueDocument){
  const geometry=geometryOf(doc);
  if(!validOutline(geometry.outline))throw Error('轮廓相交或折回，请调整尺寸或位置');
  if(geometry.walls.length>240)throw Error('场地最多240段墙');
  if(doc.cameras?.some(v=>[v.camera.x,v.camera.targetX].some(x=>x<0||x>doc.room.width)||[v.camera.y,v.camera.targetY].some(y=>y<0||y>doc.room.length)||v.camera.eyeHeight>doc.room.height-.1))throw Error('已有机位超出新空间范围，请先调整机位');
  const issue=layoutIssues(doc).find(item=>item.blocking);if(issue)throw Error(issue.message);return doc;
}
export function setBuildingHeight(source:VenueDocument,height:number,confirmScale=false){range(height,1,50,'层高');const doc=copyDocument(source);doc.room.height=height;if(confirmScale)doc.room.estimated=false;return checked(doc);}
/** 两条不平行的真实墙距用于定位；家具不能遮蔽墙距，左右两面平行墙也不能冒充二维定位。 */
export function buildingDistances(doc:VenueDocument,item:VenueObject){
  const guides=distanceGuides({...doc,objects:[item]},item).filter(g=>g.label.startsWith('距')).sort((a,b)=>a.distance-b.distance);
  const vector=(g:DistanceGuide)=>g.normal??(g.axis==='x'?[1,0]:[0,1]);
  const first=guides[0];if(!first)return [];
  const second=guides.find(g=>Math.abs(vector(g)[0]!*vector(first)[0]!+vector(g)[1]!*vector(first)[1]!)<.95);
  return second?[first,second]:[first];
}
/** 凹角外的画布留白不属于地面；柱子必须完整落在轮廓内。 */
export function insideFloor(p:PlanPoint,outline:PlanPoint[]){
  let inside=false;
  for(const {start:a,end:b} of outlineEdges(outline)){
    if(distance(p,projectOnWall(p,{start:a,end:b,thickness:.2}))<.0001)return true;
    if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside;
  }return inside;
}
/** 按轮廓交点分段检查整条边；两端在U形两臂内，并不代表跨过凹口的中间部分也在地面上。 */
export function segmentInside(a:PlanPoint,b:PlanPoint,outline:PlanPoint[]){
  if(!insideFloor(a,outline)||!insideFloor(b,outline))return false;
  const dx=b.x-a.x,dy=b.y-a.y,stops=[0,1];
  for(const {start:c,end:d} of outlineEdges(outline)){
    const ex=d.x-c.x,ey=d.y-c.y,denominator=dx*ey-dy*ex;if(Math.abs(denominator)<1e-9)continue;
    const t=((c.x-a.x)*ey-(c.y-a.y)*ex)/denominator,u=((c.x-a.x)*dy-(c.y-a.y)*dx)/denominator;
    if(t>0&&t<1&&u>=0&&u<=1)stops.push(t);
  }
  stops.sort((x,y)=>x-y);
  return stops.slice(1).every((end,i)=>{const t=(end+stops[i]!)/2;return insideFloor({x:a.x+dx*t,y:a.y+dy*t},outline);});
}
const footprintInside=(item:VenueObject,outline:PlanPoint[])=>outlineEdges(corners(item).map(([x,y])=>({x,y}))).every(edge=>segmentInside(edge.start,edge.end,outline));
/** 基础形状按输入尺寸生成；替换前核对既有构件，不能用新轮廓静默裁掉物品。 */
export function createSpace(source:VenueDocument,o:SpaceOptions){
  range(o.width,1,300,'空间宽');range(o.length,1,300,'空间深');range(o.height,1,50,'层高');range(o.thickness,.02,2,'墙厚');
  const {width:w,length:l,notchWidth:nw,notchDepth:nd}=o;
  if(o.shape!=='rectangle'){range(nw,.1,w-.1,'缺口宽');range(nd,.1,l-.1,'缺口深');}
  const outline=o.shape==='rectangle'?[point(0,0),point(w,0),point(w,l),point(0,l)]:o.shape==='L'
    ?[point(0,0),point(w,0),point(w,l-nd),point(w-nw,l-nd),point(w-nw,l),point(0,l)]
    :[point(0,0),point((w-nw)/2,0),point((w-nw)/2,nd),point((w+nw)/2,nd),point((w+nw)/2,0),point(w,0),point(w,l),point(0,l)];
  const doc=copyDocument(source);doc.room={...doc.room,width:w,length:l,height:o.height,estimated:false,planOffset:{x:0,y:0},geometry:{outline,walls:outlineEdges(outline).map(edge=>({...edge,thickness:o.thickness}))}};
  if(doc.objects.some(o=>!o.model?.decorative&&!o.model?.overhead&&!footprintInside(o,outline)))throw Error('新轮廓容纳不下已有物品，请先调整物品；当前场地未改变');
  return checked(doc);
}
export function wallForOpening(item:VenueObject,walls:PlanWall[]){return walls.findIndex(w=>!!item.opening&&distance(item,projectOnWall(item,w))<=w.thickness/2+.04&&Math.abs(Math.sin(item.rotation*Math.PI/180-Math.atan2(w.end.y-w.start.y,w.end.x-w.start.x)))<.02);}
function openingInset(item:VenueObject,wall:PlanWall){const p=projectOnWall(item,wall),span=distance(wall.start,wall.end);return ((item.x-p.x)*-(wall.end.y-wall.start.y)+(item.y-p.y)*(wall.end.x-wall.start.x))/span;}
function onWall(doc:VenueDocument,item:VenueObject,wall:PlanWall,center:number,inset=0){
  const span=distance(wall.start,wall.end);
  if(center-item.width/2<-.001||center+item.width/2>span+.001)throw Error('调整后门窗放不下，请先修改门窗宽度或距墙角距离');
  const at=point(wall.start.x+(wall.end.x-wall.start.x)*center/span,wall.start.y+(wall.end.y-wall.start.y)*center/span);
  const mounted=mountOpening({...item,...at},{...doc,room:{...doc.room,geometry:{outline:geometryOf(doc).outline,walls:[wall]}}});
  if(!mounted)throw Error('这段墙不足以安装门窗');
  // 靠外边界安装的门窗会内收半墙厚；拖墙和沿墙移动必须保留该偏移，不能重新吸到墙中心。
  const normal=Math.max(-wall.thickness/2,Math.min(wall.thickness/2,inset));
  const positioned={...mounted,x:round(at.x-(wall.end.y-wall.start.y)/span*normal),y:round(at.y+(wall.end.x-wall.start.x)/span*normal)};
  return outside(positioned,doc)?mounted:positioned;
}
/** 扩建到负坐标时一起迁移构件、机位及参考图原点，避免各视图相互错位。 */
function withGeometry(source:VenueDocument,geometry:VenueGeometry,followOpenings=true){
  const doc=copyDocument(source),points=[...geometry.outline,...geometry.walls.flatMap(w=>[w.start,w.end])];
  const dx=-Math.min(0,...points.map(p=>p.x)),dy=-Math.min(0,...points.map(p=>p.y)),shift=(p:PlanPoint)=>point(p.x+dx,p.y+dy);
  doc.room.geometry={outline:geometry.outline.map(shift),walls:geometry.walls.map(w=>({...w,start:shift(w.start),end:shift(w.end)}))};
  doc.room.width=round(Math.max(source.room.width+dx,...points.map(p=>p.x+dx)));doc.room.length=round(Math.max(source.room.length+dy,...points.map(p=>p.y+dy)));
  if(dx||dy)doc.room.planOffset=point((source.room.planOffset?.x??0)+dx,(source.room.planOffset?.y??0)+dy);
  doc.objects=doc.objects.map(item=>({...item,...shift(item)}));doc.cameras?.forEach(v=>{v.camera.x+=dx;v.camera.y+=dy;v.camera.targetX+=dx;v.camera.targetY+=dy;});
  if(followOpenings){const oldWalls=geometryOf(source).walls;doc.objects=doc.objects.map((item,index)=>{const old=source.objects[index]!,host=wallForOpening(old,oldWalls);if(host<0)return item;const wall=oldWalls[host]!;return onWall(doc,item,doc.room.geometry!.walls[host]!,projectOnWall(old,wall).offset*distance(wall.start,wall.end),openingInset(old,wall));});}
  return checked(doc);
}
export const reshapeBuilding=(source:VenueDocument,geometry:VenueGeometry)=>withGeometry(source,geometry);
/** 矩形空间沿一条外边界向外连接，敞开连接只裁掉公共墙段，拒绝自交和洞口冲突。 */
export function attachSpace(source:VenueDocument,o:{edge:number;offset:number;width:number;depth:number;partition:boolean}){
  const geometry=geometryOf(source),edge=outlineEdges(geometry.outline)[o.edge];if(!edge)throw Error('请选择一条外边界');
  const span=distance(edge.start,edge.end);range(o.width,.2,span,'连接宽');range(o.offset,0,span-o.width,'距边界起点');range(o.depth,.2,300,'向外深度');
  const signed=outlineEdges(geometry.outline).reduce((n,e)=>n+e.start.x*e.end.y-e.end.x*e.start.y,0),direction=Math.sign(signed),ux=(edge.end.x-edge.start.x)/span,uy=(edge.end.y-edge.start.y)/span;
  const p=point(edge.start.x+ux*o.offset,edge.start.y+uy*o.offset),q=point(p.x+ux*o.width,p.y+uy*o.width),out=(a:PlanPoint)=>point(a.x+direction*uy*o.depth,a.y-direction*ux*o.depth),po=out(p),qo=out(q);
  const outline=geometry.outline.flatMap((a,i)=>i===o.edge?[a,p,po,qo,q]:[a]).filter((a,i,all)=>!same(a,all[(i+all.length-1)%all.length]!));
  if(!validOutline(outline))throw Error('连接空间与现有轮廓相交，请调整连接位置、宽度或深度');
  const along=(a:PlanPoint)=>projectOnWall(a,{...edge,thickness:.2}).offset*span;
  const onEdge=(a:PlanPoint)=>distance(a,projectOnWall(a,{...edge,thickness:.2}))<.001;
  const wallDepth=geometry.walls.find(w=>onEdge(w.start)&&onEdge(w.end))?.thickness??.2;
  const walls=geometry.walls.flatMap(w=>{
    if(o.partition||!onEdge(w.start)||!onEdge(w.end))return [w];
    const lo=Math.min(along(w.start),along(w.end)),hi=Math.max(along(w.start),along(w.end)),from=o.offset,to=from+o.width;
    if(hi<=from||lo>=to)return [w];
    if(source.objects.some(item=>wallForOpening(item,[w])===0&&along(item)+item.width/2>from&&along(item)-item.width/2<to))throw Error('连接处有门窗，请先移动门窗或选择保留隔墙');
    const at=(v:number)=>point(edge.start.x+ux*v,edge.start.y+uy*v);
    return [[lo,Math.min(hi,from)],[Math.max(lo,to),hi]].filter(([x,y])=>y!-x!>=.05).map(([x,y])=>({start:at(x!),end:at(y!),thickness:w.thickness}));
  });
  walls.push(...[{start:p,end:po},{start:po,end:qo},{start:qo,end:q}].map(w=>({...w,thickness:wallDepth})));
  return withGeometry(source,{outline,walls},false);
}
/** 直角外围墙同步移动同坐标边界保持闭合；门窗沿宿主墙保留距端点和内收偏移。 */
export function resizeWall(source:VenueDocument,index:number,length:number,thickness:number){
  range(length,.05,300,'墙长');range(thickness,.02,2,'墙厚');const geometry=copyDocument(geometryOf(source)),wall=geometry.walls[index];if(!wall)throw Error('请选择墙段');
  const oldEnd={...wall.end},span=distance(wall.start,wall.end),next=point(wall.start.x+(oldEnd.x-wall.start.x)*length/span,wall.start.y+(oldEnd.y-wall.start.y)*length/span);
  const exterior=outlineEdges(geometry.outline).some(e=>same(e.start,wall.start)&&same(e.end,oldEnd)||same(e.end,wall.start)&&same(e.start,oldEnd));
  const horizontal=Math.abs(wall.start.y-oldEnd.y)<.001,vertical=Math.abs(wall.start.x-oldEnd.x)<.001;
  const move=(p:PlanPoint)=>exterior&&horizontal&&Math.abs(p.x-oldEnd.x)<.001?point(next.x,p.y):exterior&&vertical&&Math.abs(p.y-oldEnd.y)<.001?point(p.x,next.y):same(p,oldEnd)?next:p;
  geometry.outline=geometry.outline.map(move);geometry.walls=geometry.walls.map((w,i)=>({...w,start:move(w.start),end:move(w.end),thickness:i===index?thickness:w.thickness}));
  const nextWall=geometry.walls[index]!;if(!segmentInside(nextWall.start,nextWall.end,geometry.outline))throw Error('墙段超出场地地面，请调整长度');return withGeometry(source,geometry);
}
/** 拖墙仅沿法线平移，共享端点跟随；先计算整份预览，失败时源文档保持不变。 */
export function moveWall(source:VenueDocument,index:number,delta:PlanPoint){
  const geometry=copyDocument(geometryOf(source)),wall=geometry.walls[index];if(!wall)throw Error('请选择墙段');
  const span=distance(wall.start,wall.end),nx=-(wall.end.y-wall.start.y)/span,ny=(wall.end.x-wall.start.x)/span,amount=delta.x*nx+delta.y*ny;
  const move=(p:PlanPoint)=>same(p,wall.start)||same(p,wall.end)?point(p.x+nx*amount,p.y+ny*amount):p;
  geometry.outline=geometry.outline.map(move);geometry.walls=geometry.walls.map(w=>({...w,start:move(w.start),end:move(w.end)}));
  const nextWall=geometry.walls[index]!;if(!segmentInside(nextWall.start,nextWall.end,geometry.outline))throw Error('墙段超出场地地面，请调整位置');return withGeometry(source,geometry);
}
/** 分段保留同一地面轮廓，切点不得穿过既有门窗。 */
export function splitWall(source:VenueDocument,index:number,at:number){
  const doc=copyDocument(source),wall=geometryOf(doc).walls[index];if(!wall)throw Error('请选择墙段');const span=distance(wall.start,wall.end);range(at,.05,span-.05,'分段距离');
  if(doc.objects.some(o=>wallForOpening(o,[wall])===0&&Math.abs(projectOnWall(o,wall).offset*span-at)<o.width/2+.02))throw Error('分段位置穿过门窗，请改用门窗之外的位置');
  const p=point(wall.start.x+(wall.end.x-wall.start.x)*at/span,wall.start.y+(wall.end.y-wall.start.y)*at/span);doc.room.geometry!.walls.splice(index,1,{...wall,end:p},{...wall,start:p});return checked(doc);
}
/** 删除实体墙不删除地面；要求先处理宿主门窗，避免留下悬空构件。 */
export function removeWall(source:VenueDocument,index:number){
  const doc=copyDocument(source),wall=geometryOf(doc).walls[index];if(!wall)throw Error('请选择墙段');if(doc.objects.some(o=>wallForOpening(o,[wall])===0))throw Error('这段墙有门窗，请先移动或删除门窗');doc.room.geometry!.walls.splice(index,1);return checked(doc);
}
/** 门窗以墙角距离定位并保留类型和窗台；相交洞口不允许覆盖已有门窗。 */
export function placeOpening(source:VenueDocument,index:number,o:OpeningOptions,existingId?:string){
  const doc=copyDocument(source),wall=geometryOf(doc).walls[index];if(!wall)throw Error('请先选择安装墙');range(o.width,.4,300,'门窗宽');range(o.height,.3,doc.room.height,'门窗高');range(o.bottom,0,doc.room.height-o.height,'离地高度');range(o.offset,0,distance(wall.start,wall.end)-o.width,'距墙角');
  if(!Number.isFinite(o.angle)||o.angle<0||o.angle>110)throw Error('门扇开启角请输入0至110度');
  const old=doc.objects.find(item=>item.id===existingId),type=o.kind==='window'?'WINDOW':'DOOR';
  let item=createObject(type,0,0,{...old,type,width:o.width,height:o.height,bottom:o.kind==='window'?o.bottom:0,opening:{kind:o.kind,angle:o.angle},needsReview:o.needsReview,model:undefined,label:old?.label??({single:'单开门',double:'双开门',glass:'玻璃门',open:'纯门洞',window:'窗户'}[o.kind]),role:'structure'});
  const previousHost=old?wallForOpening(old,geometryOf(source).walls):-1;
  item=onWall(doc,item,wall,o.offset+o.width/2,old&&previousHost>=0?openingInset(old,geometryOf(source).walls[previousHost]!):0);const center=projectOnWall(item,wall).offset*distance(wall.start,wall.end);
  if(doc.objects.some(other=>other.id!==existingId&&wallForOpening(other,[wall])===0&&Math.abs(projectOnWall(other,wall).offset*distance(wall.start,wall.end)-center)<(other.width+item.width)/2-.001&&(other.bottom??0)<(item.bottom??0)+item.height-.001&&(item.bottom??0)<(other.bottom??0)+other.height-.001))throw Error('门窗与已有洞口重叠，请修改位置或宽度');
  if(existingId)doc.objects=doc.objects.map(o=>o.id===existingId?item:o);else doc.objects.push(item);return checked(doc);
}
/** 整排柱一次预览，核对中心间距与完整占地；任何一根失败都不产生部分添加。 */
export function columnRow(doc:VenueDocument,o:ColumnOptions){
  range(o.x,0,300,'柱中心X');range(o.y,0,300,'柱中心Y');
  range(o.width,.1,10,'柱宽');range(o.length,.1,10,'柱深');range(o.height,.1,doc.room.height,'柱高');if(!Number.isInteger(o.count)||o.count<1||o.count>100||doc.objects.length+o.count>2000)throw Error('柱子数量请输入1至100，场地总物品不超过2000件');if(o.count>1)range(o.spacing,o.direction==='x'||o.shape==='cylinder'?o.width:o.length,300,'柱中心间距');
  const outline=geometryOf(doc).outline,groupId=o.count>1?newId():'';
  return Array.from({length:o.count},(_,i)=>{const item=createObject('OBSTACLE',round(o.x+(o.direction==='x'?i*o.spacing:0)),round(o.y+(o.direction==='y'?i*o.spacing:0)),{width:o.width,length:o.shape==='cylinder'?o.width:o.length,height:o.height,shape:o.shape,label:(o.shape==='cylinder'?'圆柱':'方柱')+(o.count>1?` ${i+1}`:''),needsReview:o.needsReview,groupId});if(!footprintInside(item,outline))throw Error(`第${i+1}根柱超出场地地面，请调整起点、间距或数量`);return item;});
}
/** 建筑模式允许修改固定构件的参数，活动摆放模式仍维持其锁定状态。 */
export function editBuildingItem(source:VenueDocument,id:string,patch:Partial<VenueObject>){
  const doc=copyDocument(source),item=doc.objects.find(o=>o.id===id);if(!item)throw Error('构件已不存在，请重新选择');Object.assign(item,patch);
  if(!item.label.trim()||item.label.length>160)throw Error('构件名称请输入1至160字');
  if(!Number.isFinite(item.rotation)||item.rotation< -360||item.rotation>360)throw Error('旋转角请输入-360至360度');
  if(item.type==='OBSTACLE'&&!item.model&&!footprintInside(item,geometryOf(doc).outline))throw Error('柱子超出场地地面，请调整位置或尺寸');return checked(doc);
}
