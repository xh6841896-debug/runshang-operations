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
    if(other.id===item.id||item.groupId&&other.groupId===item.groupId||other.type==='NAMEPLATE')continue;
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
/** 智能吸附以屏幕像素容差换算为米，整组采用同一偏移；按 Alt 临时跳过吸附。 */
export function snapMovement(items:VenueObject[],others:VenueObject[],dx:number,dy:number,grid:number,tolerance:number) {
  let x=round(Math.round(dx/grid)*grid),y=round(Math.round(dy/grid)*grid),bestX=tolerance,bestY=tolerance;
  for(const item of items) {
    const a=bounds(item);
    for(const other of others) {
      const b=bounds(other);
      for(const correction of [b.left-a.left-dx,b.right-a.right-dx,other.x-item.x-dx])if(Math.abs(correction)<bestX){x=round(dx+correction);bestX=Math.abs(correction);}
      for(const correction of [b.top-a.top-dy,b.bottom-a.bottom-dy,other.y-item.y-dy])if(Math.abs(correction)<bestY){y=round(dy+correction);bestY=Math.abs(correction);}
    }
  }
  // 单件摆放可沿用相邻物品的净距；整组仍使用同一偏移，不改组内桌椅间隔。
  if(items.length===1){
    const item=items[0]!,a=bounds({...item,x:item.x+dx,y:item.y+dy});
    const row=others.map(o=>bounds(o)).filter(b=>b.top<a.bottom&&b.bottom>a.top).sort((p,q)=>p.left-q.left);
    for(let i=1;i<row.length;i++){
      const left=row[i-1]!,right=row[i]!,gap=right.left-left.right;if(gap<0)continue;
      for(const correction of [right.right+gap-a.left,left.left-gap-a.right])if(Math.abs(correction)<bestX){x=round(dx+correction);bestX=Math.abs(correction);}
    }
    const column=others.map(o=>bounds(o)).filter(b=>b.left<a.right&&b.right>a.left).sort((p,q)=>p.top-q.top);
    for(let i=1;i<column.length;i++){
      const top=column[i-1]!,bottom=column[i]!,gap=bottom.top-top.bottom;if(gap<0)continue;
      for(const correction of [bottom.bottom+gap-a.top,top.top-gap-a.bottom])if(Math.abs(correction)<bestY){y=round(dy+correction);bestY=Math.abs(correction);}
    }
  }
  return {x,y};
}
