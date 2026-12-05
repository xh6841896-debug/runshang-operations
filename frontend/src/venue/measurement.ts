import { corners, round, type VenueDocument, type VenueObject } from "./layout";

export interface DistanceGuide { id:string; axis:"x"|"y"|"normal"; from:[number,number]; to:[number,number]; distance:number; direction:1|-1; label:string; normal?:[number,number] }
export function bounds(item:VenueObject) {
  const points=corners(item),xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
  return {left:Math.min(...xs),right:Math.max(...xs),top:Math.min(...ys),bottom:Math.max(...ys)};
}
/** 尺寸标注使用旋转后的外边界净距；只找同一横向/纵向通道上的物品，避免标到远处无关对象。 */
export function distanceGuides(doc:VenueDocument,item:VenueObject):DistanceGuide[] {
  const b=bounds(item), candidates:DistanceGuide[]=[];
  const add=(id:string,axis:"x"|"y",from:[number,number],to:[number,number],direction:1|-1,label:string)=>{
    const distance=round(Math.abs(to[axis==='x'?0:1]-from[axis==='x'?0:1]));
    if(distance>=0)candidates.push({id,axis,from,to,distance,direction,label});
  };
  // 无轮廓的矩形底图使用实际边界；异形底图只标真实墙段，不把图纸留白当墙。
  const walls=doc.room.geometry?.walls??[
    {start:{x:0,y:0},end:{x:0,y:doc.room.length}}, {start:{x:doc.room.width,y:0},end:{x:doc.room.width,y:doc.room.length}},
    {start:{x:0,y:0},end:{x:doc.room.width,y:0}}, {start:{x:0,y:doc.room.length},end:{x:doc.room.width,y:doc.room.length}},
  ];
  for(const [i,w] of walls.entries()) {
    const t=('thickness' in w?Number(w.thickness):0)/2;
    // 斜墙取旋转矩形与有限墙段的最短净距，包含墙厚；移动沿测距法线，避免误用横向投影。
    if(Math.abs(w.start.x-w.end.x)>.001&&Math.abs(w.start.y-w.end.y)>.001){
      const polygon=corners(item),a:[number,number]=[w.start.x,w.start.y],z:[number,number]=[w.end.x,w.end.y];
      const project=(p:[number,number],s:[number,number],e:[number,number]):[number,number]=>{const dx=e[0]-s[0],dy=e[1]-s[1],r=Math.max(0,Math.min(1,((p[0]-s[0])*dx+(p[1]-s[1])*dy)/(dx*dx+dy*dy)));return [s[0]+r*dx,s[1]+r*dy];};
      const pairs=polygon.flatMap((p,j)=>{const q=polygon[(j+1)%polygon.length]!;return [[p,project(p,a,z)],[project(a,p,q),a],[project(z,p,q),z]] as [number[],number[]][];});
      pairs.sort(([p,q],[r,s])=>Math.hypot(p[0]!-q[0]!,p[1]!-q[1]!)-Math.hypot(r[0]!-s[0]!,r[1]!-s[1]!));
      const [p,q]=pairs[0]!,length=Math.hypot(q[0]!-p[0]!,q[1]!-p[1]!);
      const side=(v:number[])=> (z[0]-a[0])*(v[1]!-a[1])-(z[1]-a[1])*(v[0]!-a[0]);
      if(length>t&&polygon.every(p=>side(p)*side([item.x,item.y])>0)){
        const normal:[number,number]=[(q[0]!-p[0]!)/length,(q[1]!-p[1]!)/length];
        candidates.push({id:`wall-${i}`,axis:'normal',direction:1,from:[p[0]!,p[1]!],to:[q[0]!-normal[0]*t,q[1]!-normal[1]*t],normal,distance:round(length-t),label:'距斜墙'});
      }
    }
    if(Math.abs(w.start.x-w.end.x)<.001 && item.y>=Math.min(w.start.y,w.end.y)&&item.y<=Math.max(w.start.y,w.end.y)) {
      const x=w.start.x;if(x<=b.left)add(`wall-${i}`,'x',[b.left,item.y],[x+t,item.y],-1,'距墙');
      if(x>=b.right)add(`wall-${i}`,'x',[b.right,item.y],[x-t,item.y],1,'距墙');
    }
    if(Math.abs(w.start.y-w.end.y)<.001 && item.x>=Math.min(w.start.x,w.end.x)&&item.x<=Math.max(w.start.x,w.end.x)) {
      const y=w.start.y;if(y<=b.top)add(`wall-${i}`,'y',[item.x,b.top],[item.x,y+t],-1,'距墙');
      if(y>=b.bottom)add(`wall-${i}`,'y',[item.x,b.bottom],[item.x,y-t],1,'距墙');
    }
  }
  for(const other of doc.objects) {
    if(other.model?.decorative||other.model?.overhead||other.id===item.id||item.groupId&&other.groupId===item.groupId||other.type==='NAMEPLATE')continue;
    const c=bounds(other);
    if(c.top<b.bottom&&c.bottom>b.top) {
      if(c.right<=b.left)add(other.id,'x',[b.left,item.y],[c.right,item.y],-1,`距${other.label}`);
      if(c.left>=b.right)add(other.id,'x',[b.right,item.y],[c.left,item.y],1,`距${other.label}`);
    }
    if(c.left<b.right&&c.right>b.left) {
      if(c.bottom<=b.top)add(other.id,'y',[item.x,b.top],[item.x,c.bottom],-1,`距${other.label}`);
      if(c.top>=b.bottom)add(other.id,'y',[item.x,b.bottom],[item.x,c.top],1,`距${other.label}`);
    }
  }
  return (['x','y','normal'] as const).flatMap(axis=>([-1,1] as const).flatMap(direction=>candidates.filter(c=>c.axis===axis&&c.direction===direction).sort((a,b)=>a.distance-b.distance).slice(0,1)));
}
/** 两种画布共用米制吸附结果；参考线来自实际命中的约束，而不是装饰线。 */
export interface SnapGuide { from:[number,number]; to:[number,number]; label:string; kind:'wall'|'object'|'spacing' }
export function snapDrag(items:VenueObject[],others:VenueObject[],dx:number,dy:number,grid:number,tolerance:number,room?:VenueDocument['room']) {
  return createDragSnap(items,others,grid,room)(dx,dy,tolerance);
}
type Bounds = ReturnType<typeof bounds>;
/** 拖动期间固定物品不会移动，包围盒只在手势开始时算一次，保留原有吸附优先顺序。 */
export function createDragSnap(items:VenueObject[],others:VenueObject[],grid:number,room?:VenueDocument['room']) {
  const targets=others.filter(o=>!o.model?.decorative&&!o.model?.overhead).map(o=>({...bounds(o),x:o.x,y:o.y}));
  return (dx:number,dy:number,tolerance:number)=>applyDragSnap(items,targets,dx,dy,grid,tolerance,room);
}
function applyDragSnap(items:VenueObject[],targets:(Bounds&{x:number;y:number})[],dx:number,dy:number,grid:number,tolerance:number,room?:VenueDocument['room']) {
  if(!items.length)return {x:dx,y:dy,guides:[] as SnapGuide[]};
  const anchor=items[0]!;
  let x=grid>0?round(Math.round((anchor.x+dx)/grid)*grid-anchor.x):dx;
  let y=grid>0?round(Math.round((anchor.y+dy)/grid)*grid-anchor.y):dy;
  let bestX=tolerance,bestY=tolerance;
  let guideX:SnapGuide|undefined,guideY:SnapGuide|undefined;
  const consider=(axis:'x'|'y',correction:number,guide:SnapGuide)=>{
    if(Math.abs(correction)>=(axis==='x'?bestX:bestY))return;
    if(axis==='x'){x=dx+correction;bestX=Math.abs(correction);guideX=guide;}
    else{y=dy+correction;bestY=Math.abs(correction);guideY=guide;}
  };
  function alignX(source:number,target:number,a:Bounds,b:Bounds) {
    const correction=target-source;
    if(Math.abs(correction)<bestX){
      consider('x',correction,{from:[target,Math.min(a.top,b.top)],to:[target,Math.max(a.bottom,b.bottom)],label:'边缘 / 中心对齐',kind:'object'});
    }
  }
  function alignY(source:number,target:number,a:Bounds,b:Bounds) {
    const correction=target-source;
    if(Math.abs(correction)<bestY){
      consider('y',correction,{from:[Math.min(a.left,b.left),target],to:[Math.max(a.right,b.right),target],label:'边缘 / 中心对齐',kind:'object'});
    }
  }
  for(const item of items){
    const a=bounds({...item,x:item.x+dx,y:item.y+dy});
    for(const b of targets){
      // 只给更近的命中创建参考线，避免整组拖动为每个未命中组合分配临时对象。
      alignX(a.left,b.left,a,b);alignX(a.right,b.right,a,b);
      alignX(a.left,b.right,a,b);alignX(a.right,b.left,a,b);alignX(item.x+dx,b.x,a,b);
      alignY(a.top,b.top,a,b);alignY(a.bottom,b.bottom,a,b);
      alignY(a.top,b.bottom,a,b);alignY(a.bottom,b.top,a,b);alignY(item.y+dy,b.y,a,b);
    }
  }
  if(items.length===1){
    const a=bounds({...anchor,x:anchor.x+dx,y:anchor.y+dy});
    for(const axis of ['x','y'] as const){
      const horizontal=axis==='x',start=horizontal?'left':'top',end=horizontal?'right':'bottom';
      const row=targets.filter(b=>horizontal?b.top<a.bottom&&b.bottom>a.top:b.left<a.right&&b.right>a.left).sort((p,q)=>p[start]-q[start]);
      for(let i=1;i<row.length;i++){
        const left=row[i-1]!,right=row[i]!,gap=right[start]-left[end];if(gap<0)continue;
        const size=a[end]-a[start],center=(a[start]+a[end])/2;
        const candidates=[{delta:right[end]+gap-a[start],gap},{delta:left[start]-gap-a[end],gap}];
        if(gap>=size)candidates.push({delta:(left[end]+right[start])/2-center,gap:(gap-size)/2});
        for(const candidate of candidates){
          const movedStart=a[start]+candidate.delta,movedEnd=a[end]+candidate.delta;
          const gapStart=movedStart>=right[end]?right[end]:movedEnd<=left[start]?movedEnd:left[end];
          const gapEnd=movedStart>=right[end]?movedStart:movedEnd<=left[start]?left[start]:movedStart;
          const from:[number,number]=horizontal?[gapStart,anchor.y+dy]:[anchor.x+dx,gapStart];
          const to:[number,number]=horizontal?[gapEnd,anchor.y+dy]:[anchor.x+dx,gapEnd];
          consider(axis,candidate.delta,{from,to,label:`等净距 ${round(candidate.gap)} m`,kind:'spacing'});
        }
      }
    }
  }
  const guides:SnapGuide[]=[...(guideX?[guideX]:[]),...(guideY?[guideY]:[])];
  if(room){
    // 墙厚从中心线向两侧各占一半；只吸附有限墙段，不把延长线或异形图留白当墙。
    const walls=room.geometry?.walls??[
      {start:{x:0,y:0},end:{x:room.width,y:0},thickness:0},{start:{x:room.width,y:0},end:{x:room.width,y:room.length},thickness:0},
      {start:{x:room.width,y:room.length},end:{x:0,y:room.length},thickness:0},{start:{x:0,y:room.length},end:{x:0,y:0},thickness:0},
    ];
    const constraints=walls.flatMap(w=>{
      const length=Math.hypot(w.end.x-w.start.x,w.end.y-w.start.y);if(length<.001)return [];
      const tx=(w.end.x-w.start.x)/length,ty=(w.end.y-w.start.y)/length,nx=-ty,ny=tx;
      return items.flatMap(item=>{
        const moved={...item,x:item.x+dx,y:item.y+dy},side=Math.sign((moved.x-w.start.x)*nx+(moved.y-w.start.y)*ny)||1;
        const points=corners(moved),near=points.reduce((a,b)=>((a[0]-w.start.x)*nx+(a[1]-w.start.y)*ny)*side<((b[0]-w.start.x)*nx+(b[1]-w.start.y)*ny)*side?a:b);
        const gap=((near[0]-w.start.x)*nx+(near[1]-w.start.y)*ny)*side-w.thickness/2;
        const along=(near[0]-w.start.x)*tx+(near[1]-w.start.y)*ty;
        return Math.abs(gap)<tolerance&&along>=0&&along<=length?[{nx:nx*side,ny:ny*side,gap,w}]:[];
      });
    }).sort((a,b)=>Math.abs(a.gap)-Math.abs(b.gap));
    let first:typeof constraints[number]|undefined;
    for(const c of constraints){
      // 第一个墙面优先于网格/对齐，第二个仅接受垂直墙，避免斜墙重复修正相互打架。
      if(first&&Math.abs(first.nx*c.nx+first.ny*c.ny)>.01)continue;
      const correction=c.gap+(x-dx)*c.nx+(y-dy)*c.ny;
      x-=correction*c.nx;y-=correction*c.ny;
      guides.push({from:[c.w.start.x,c.w.start.y],to:[c.w.end.x,c.w.end.y],label:'贴墙 · 净距 0 m',kind:'wall'});
      if(first)break;first=c;
    }
    if(first){if(Math.abs(first.nx)>.99)guides.splice(0,guideX?1:0);if(Math.abs(first.ny)>.99&&guideY){const index=guides.indexOf(guideY);if(index>=0)guides.splice(index,1);}}
  }
  return {x:round(x),y:round(y),guides};
}
/** 保留已有批量移动调用契约，实际计算由二维/三维共同的吸附器完成。 */
export function snapMovement(items:VenueObject[],others:VenueObject[],dx:number,dy:number,grid:number,tolerance:number){const {x,y}=snapDrag(items,others,dx,dy,grid,tolerance);return {x,y};}
/** 支撑面必须容纳完整物品占地；旋转桌面和圆桌使用本地坐标判断，避免悬在桌边。 */
export function supportHeight(item:VenueObject,others:VenueObject[]){
  return others.filter(o=>o.id!==item.id&&['TABLE','ROUND_TABLE','CHECKIN','COFFEE_TABLE','STAGE'].includes(o.type)&&corners(item).every(([x,y])=>{
    const angle=-o.rotation*Math.PI/180,dx=x-o.x,dy=y-o.y,localX=dx*Math.cos(angle)-dy*Math.sin(angle),localY=dx*Math.sin(angle)+dy*Math.cos(angle);
    return o.type==='ROUND_TABLE'?(localX/(o.width/2))**2+(localY/(o.length/2))**2<=1.001:Math.abs(localX)<=o.width/2+.001&&Math.abs(localY)<=o.length/2+.001;
  })).reduce((height,o)=>Math.max(height,(o.bottom||0)+o.height),0);
}
/** 高度吸附只在接近地面或支撑面时发生；悬挂中的屏幕不会因平移突然落地。 */
export function snapElevation(items:VenueObject[],others:VenueObject[],delta:number,tolerance:number){
  let result=delta,best=tolerance,label='';
  for(const item of items)for(const [height,name] of [[0,'地面'],[supportHeight(item,others),'支撑面']] as const){
    const correction=height-(item.bottom||0)-delta;
    if(Math.abs(correction)<best){best=Math.abs(correction);result=delta+correction;label=`${name} · ${round(height)} m`;}
  }
  return {delta:round(result),label};
}
