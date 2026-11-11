import { distance, maxOutlinePoints, maxPlanWalls, outlineEdges, projectOnWall, validOutline, type PlanPoint, type PlanWall, type VenueGeometry } from "./blueprint";

export interface BlueprintRecognition {
  geometry: VenueGeometry;
  width: number;
  length: number;
  metresPerPixel: number;
  inferredBoundary?: boolean;
}

type Raster = { width: number; height: number; data: Uint8ClampedArray };
type Run = { start: number; end: number; low: number; high: number };

/** 从亮度直方图自动分离墨迹和纸面。透明图按白底解码，深底蓝图按反色处理。 */
function luminance(raster: Raster) {
  const values = new Uint8Array(raster.width * raster.height);
  let dark = 0;
  for (let i = 0; i < values.length; i++) {
    const j = i * 4, alpha = raster.data[j+3]! / 255;
    values[i] = Math.round((raster.data[j]!*.299 + raster.data[j+1]!*.587 + raster.data[j+2]!*.114)*alpha + 255*(1-alpha));
    if (values[i]! < 112) dark++;
  }
  if (dark > values.length * .55) for (let i = 0; i < values.length; i++) values[i] = 255-values[i]!;
  const histogram = new Uint32Array(256);
  let total = 0;
  for (const value of values) { histogram[value] = histogram[value]!+1; total += value; }
  let count=0, sum=0, best=0, threshold=0;
  for (let i = 0; i < 255; i++) {
    count+=histogram[i]!; sum+=i*histogram[i]!;
    if (!count || count===values.length) continue;
    const diff=sum/count-(total-sum)/(values.length-count);
    const score=count*(values.length-count)*diff*diff;
    if (score > best) { best=score; threshold=i; }
  }
  return {values, threshold};
}

/** 两次一维滑窗执行矩形形态运算；边界在识别前加白边，避免借图边缘闭合。 */
function morph(mask: Uint8Array, width: number, height: number, before: number, after: number, dilate: boolean) {
  const pass = (input: Uint8Array, size: number, lines: number, stride: number, offset: number) => {
    const output = new Uint8Array(input.length), window = before+after+1;
    for (let line=0; line<lines; line++) {
      const base=line*offset;
      let count=0;
      for (let i=0;i<Math.min(size,after+1);i++) count+=input[base+i*stride]!;
      for (let i=0;i<size;i++) {
        output[base+i*stride]=Number(dilate?count>0:count===window);
        if (i>=before) count-=input[base+(i-before)*stride]!;
        if (i+after+1<size) count+=input[base+(i+after+1)*stride]!;
      }
    }
    return output;
  };
  return pass(pass(mask,width,height,1,width),height,width,width,1);
}

function flood(mask: Uint8Array, width: number, start: number, mark: number, queue: Int32Array) {
  let head=0, tail=1;
  const target=mask[start]!;
  queue[0]=start; mask[start]=mark;
  const add=(index:number)=>{if(mask[index]===target){mask[index]=mark;queue[tail++]=index;}};
  while (head<tail) {
    const i=queue[head++]!, x=i%width;
    if(x>0) add(i-1);
    if(x+1<width) add(i+1);
    if(i>=width) add(i-width);
    if(i+width<mask.length) add(i+width);
  }
  return tail;
}

/** 仅为闭合地面跨过墙线断口。实际墙段仍从原始像素提取，门洞不会被闭合运算填成墙。 */
function footprint(mask: Uint8Array, width: number, height: number, radius: number, cleanup: number) {
  const closed=morph(morph(mask,width,height,radius,radius,true),width,height,radius,radius,false);
  const queue=new Int32Array(closed.length);
  flood(closed,width,0,2,queue);
  for(let i=0;i<closed.length;i++) closed[i]=Number(closed[i]!==2);
  const opened=morph(morph(closed,width,height,cleanup,cleanup,false),width,height,cleanup,cleanup,true);
  let area=0;
  const result=new Uint8Array(opened.length);
  for(let i=0;i<opened.length;i++) if(opened[i]===1) {
    const size=flood(opened,width,i,2,queue);
    if(size<=area) continue;
    result.fill(0);
    for(let j=0;j<size;j++) result[queue[j]!]=1;
    area=size;
  }
  return {mask:result,area};
}

/** 沿最大地面的外边界走格边，保留凹角；随后删除像素阶梯和扫描噪点。 */
function boundary(mask: Uint8Array, width: number, height: number): PlanPoint[] {
  const first=mask.indexOf(1), stride=width+1;
  if(first<0) return [];
  const edges=new Uint8Array(stride*(height+1));
  for(let y=0;y<height;y++) for(let x=0;x<width;x++) {
    const pixel=y*width+x, p=y*stride+x;
    if(!mask[pixel]) continue;
    if(y===0 || !mask[pixel-width]) edges[p]=edges[p]!|1;
    if(x+1===width || !mask[pixel+1]) edges[p+1]=edges[p+1]!|2;
    if(y+1===height || !mask[pixel+width]) edges[p+stride+1]=edges[p+stride+1]!|4;
    if(x===0 || !mask[pixel-1]) edges[p+stride]=edges[p+stride]!|8;
  }
  const start=first+Math.floor(first/width), steps=[1,stride,-1,-stride];
  const points:PlanPoint[]=[];
  let p=start, direction=3;
  do {
    points.push({x:p%stride,y:Math.floor(p/stride)});
    const next=[(direction+1)%4,direction,(direction+3)%4,(direction+2)%4].find(d=>edges[p]!&(1<<d));
    if(next===undefined || points.length>edges.length) return [];
    direction=next; p+=steps[direction]!;
  } while(p!==start);
  return points;
}

function simplify(points: PlanPoint[], tolerance: number) {
  const first=points[0];
  if(!first) return [];
  const opposite=points.reduce((best,p,i)=>distance(first,p)>distance(first,points[best]!)?i:best,0);
  const keep = (path: PlanPoint[]) => {
    const result: PlanPoint[]=[];
    const split=(left:number,right:number)=>{
      const start=path[left]!, end=path[right]!;
      let index=-1, max=tolerance;
      for(let i=left+1;i<right;i++){
        const point=path[i]!, gap=distance(point,projectOnWall(point,{start,end,thickness:1}));
        if(gap>max){max=gap;index=i;}
      }
      if(index<0){result.push(start);return;}
      split(left,index);split(index,right);
    };
    split(0,path.length-1);
    return result;
  };
  return [...keep(points.slice(0,opposite+1)),...keep([...points.slice(opposite),first])];
}

/** 尺寸线和标注有时贴着外墙形成浅凸起；只有凸起底边仍有连续墙线时才收回。 */
function trimAnnotations(outline: PlanPoint[], core: Uint8Array, width: number, span: number) {
  const cleaned=[...outline], margin=Math.max(2,Math.round(span*.006));
  for(let i=0;i<cleaned.length;i++) for(let skip=3;skip<=5 && i+skip<cleaned.length;skip++) {
    const a=cleaned[i]!, b=cleaned[i+skip]!, length=distance(a,b);
    const dx=b.x-a.x, dy=b.y-a.y;
    if(length<span*.055 || length>span*.25 || Math.min(Math.abs(dx),Math.abs(dy))>length*.065) continue;
    const depth=cleaned.slice(i+1,i+skip).map(p=>(dx*(p.y-a.y)-dy*(p.x-a.x))/length);
    if(depth.some(d=>d>0 || d< -span*.027) || Math.min(...depth)> -span*.008) continue;
    let hits=0;
    for(let j=1;j<=20;j++) {
      const x=a.x+dx*j/21, y=a.y+dy*j/21;
      for(let d=-margin;d<=margin;d++) if(core[Math.floor(y+d*dx/length)*width+Math.floor(x-d*dy/length)]) {hits++;break;}
    }
    if(hits>=17) {cleaned.splice(i+1,skip-1);break;}
  }
  return validOutline(cleaned)?cleaned:outline;
}

/** 找出有连续墨迹支撑的横竖墙段，合并平行的相邻像素行，保留真实间隙。 */
function axialWalls(mask: Uint8Array, width: number, height: number, horizontal: boolean, min: number, band: number) {
  const runs: Run[]=[];
  const long=horizontal?width:height, short=horizontal?height:width;
  for(let line=0;line<short;line++) {
    let start=-1, last=-1;
    for(let i=0;i<=long;i++) {
      if(i<long && mask[horizontal?line*width+i:i*width+line]) {
        if(start<0) start=i;
        last=i;
      } else if(start>=0 && (i-last>2 || i===long)) {
        if(last-start>=min) runs.push({start,end:last,low:line,high:line});
        start=-1;
      }
    }
  }
  const merged: Run[]=[];
  for(const run of runs.sort((a,b)=>(b.end-b.start)-(a.end-a.start))) {
    const group=merged.find(other=>run.low>=other.low-1 && run.low<=other.high+1 && Math.max(other.high,run.high)-Math.min(other.low,run.low)<=band
      && Math.min(other.end,run.end)-Math.max(other.start,run.start) >= .65*(run.end-run.start));
    if(group) {group.low=Math.min(group.low,run.low);group.high=Math.max(group.high,run.high);}
    else merged.push(run);
    if(merged.length>=420) break;
  }
  const centre=(run:Run)=>(run.low+run.high)/2+.5;
  const endTolerance=Math.max(4,band*2);
  return merged.filter(run=>{
    const line=centre(run);
    const neighbors=merged.filter(other=>{
      const gap=Math.abs(centre(other)-line);
      return gap>1 && gap<=band*3 && Math.abs(other.start-run.start)<=endTolerance && Math.abs(other.end-run.end)<=endTolerance;
    });
    // 楼梯踏步等短线会成排重复，保留最外层边缘，内部重复线不当作墙。
    return neighbors.length<3 || !neighbors.some(other=>centre(other)<line) || !neighbors.some(other=>centre(other)>line);
  }).map(run=>{
    const line=centre(run);
    const point=(v:number)=>horizontal?{x:v+.5,y:line}:{x:line,y:v+.5};
    return {start:point(run.start),end:point(run.end),thickness:run.high-run.low+1};
  });
}

/** 成对的近邻平行线和有厚度的长线可作为墙体证据，单独的尺寸标线不参与补全。 */
function structuralWalls(walls: PlanWall[], band: number) {
  const horizontal=walls[0]?.start.y===walls[0]?.end.y;
  const axis=(p:PlanPoint)=>horizontal?p.x:p.y;
  const offset=(p:PlanPoint)=>horizontal?p.y:p.x;
  return walls.filter(wall=>wall.thickness>=3 || walls.some(other=>{
    const gap=Math.abs(offset(wall.start)-offset(other.start));
    const overlap=Math.min(axis(wall.end),axis(other.end))-Math.max(axis(wall.start),axis(other.start));
    return gap>=1.5 && gap<=band+2 && overlap>=.78*distance(wall.start,wall.end)
      && overlap>=.65*distance(other.start,other.end);
  }));
}

/** 某侧轮廓线因柱头或扫描变细时，与可信墙线相接的端点也能证明它属于建筑。 */
function meetsStructuralWall(wall: PlanWall, perpendicular: PlanWall[], margin: number) {
  return [wall.start,wall.end].some(point=>perpendicular.some(other=>distance(point,projectOnWall(point,other))<=margin));
}

/** 大开口两边可能把成段的隔墙与外墙隔开，用两处独立墙角确认这类内部结构。 */
function hasTwoWallJunctions(wall: PlanWall, perpendicular: PlanWall[], margin: number) {
  let first=1, last=0;
  for(const other of perpendicular) for(const endpoint of [other.start,other.end]) {
    const point=projectOnWall(endpoint,wall);
    if(distance(endpoint,point)>margin) continue;
    first=Math.min(first,point.offset); last=Math.max(last,point.offset);
  }
  return last-first>=.25;
}

function envelope(points: PlanPoint[]) {
  const xs=points.map(p=>p.x), ys=points.map(p=>p.y);
  return {width:Math.max(...xs)-Math.min(...xs),length:Math.max(...ys)-Math.min(...ys)};
}

/** 只在地面识别图层连接近乎共线、两端都有墙线证据的断口，渲染墙体继续使用原始墨迹。 */
function bridgeOpenBoundary(mask: Uint8Array, width: number, horizontal: PlanWall[], vertical: PlanWall[], span: number, band: number) {
  const bridged=mask.slice();
  const draw=(a:PlanPoint,b:PlanPoint)=>{
    const steps=Math.ceil(distance(a,b));
    for(let i=0;i<=steps;i++) {
      const t=i/Math.max(1,steps);
      bridged[Math.floor(a.x+(b.x-a.x)*t)+Math.floor(a.y+(b.y-a.y)*t)*width]=1;
    }
  };
  const extend=(walls: PlanWall[], axis:"x"|"y", offset:"x"|"y")=>{
    for(const first of walls) {
      draw(first.start,first.end);
      for(const next of walls) {
        const gap=next.start[axis]-first.end[axis];
        if(gap<=0 || gap>span*.29 || Math.abs(first.end[offset]-next.start[offset])>band) continue;
        const support=distance(first.start,first.end)+distance(next.start,next.end);
        if(support>=Math.max(span*.055,gap*.72)) draw(first.end,next.start);
      }
    }
  };
  extend(horizontal,"x","y");
  extend(vertical,"y","x");
  return bridged;
}

function obliqueWalls(outline: PlanPoint[], ink: Uint8Array, width: number, span: number) {
  const output: PlanWall[]=[];
  const range=Math.max(2,Math.round(span*.008)), minimum=Math.max(12,span*.024);
  for (const {start,end} of outlineEdges(outline)) {
    const dx=end.x-start.x, dy=end.y-start.y, length=distance(start,end);
    if (length<minimum || Math.min(Math.abs(dx),Math.abs(dy))/length<.1) continue;
    const point=(i:number)=>({x:start.x+dx*i/length,y:start.y+dy*i/length});
    let from=-1, last=-1;
    for(let i=0;i<=Math.ceil(length);i++) {
      const p=point(i);
      let supported=false;
      for(let d=-range;d<=range;d++) if(ink[Math.floor(p.y+d*dx/length)*width+Math.floor(p.x-d*dy/length)]) {supported=true;break;}
      if(supported && i<length){if(from<0) from=i;last=i;}
      else if(from>=0 && (i-last>3 || i>=length)){
        if(last-from>=minimum) output.push({start:point(from),end:point(last),thickness:2});
        from=-1;
      }
    }
  }
  return output;
}

/** CAD 双线用共同覆盖区间生成一面墙。取交集保证两端不越过图纸上已有的开口。 */
function collapseWallFaces(walls: PlanWall[], band: number) {
  const consumed=new Set<PlanWall>(), result:PlanWall[]=[];
  for(const wall of walls) {
    if(consumed.has(wall)) continue;
    const axis=wall.start.y===wall.end.y?"x":wall.start.x===wall.end.x?"y":undefined;
    if(!axis) {result.push(wall);continue;}
    const across=axis==="x"?"y":"x";
    const partner=walls.find(other=>{
      if(other===wall || consumed.has(other) || other.start[across]!==other.end[across]) return false;
      const gap=Math.abs(other.start[across]-wall.start[across]);
      return gap>=1.5 && gap<=band && Math.abs(other.start[axis]-wall.start[axis])<=band
        && Math.abs(other.end[axis]-wall.end[axis])<=band;
    });
    if(!partner) {result.push(wall);continue;}
    consumed.add(wall);consumed.add(partner);
    const middle=(wall.start[across]+partner.start[across])/2;
    const start={...wall.start,[axis]:Math.max(wall.start[axis],partner.start[axis]),[across]:middle};
    const end={...wall.end,[axis]:Math.min(wall.end[axis],partner.end[axis]),[across]:middle};
    result.push({start,end,thickness:Math.abs(wall.start[across]-partner.start[across])+(wall.thickness+partner.thickness)/2});
  }
  return result;
}

/** 识别结果只保留主体场地、与其相连的墙段和真实留白，供用户叠图校对。 */
export function recognizeBlueprint(raster: Raster): BlueprintRecognition | undefined {
  const span=Math.max(raster.width,raster.height);
  if (Math.min(raster.width,raster.height)<24 || span>960) return;
  const {values,threshold}=luminance(raster);
  const radius=Math.max(3,Math.round(span*.021)), pad=radius+4;
  const width=raster.width+pad*2,height=raster.height+pad*2;
  const core=new Uint8Array(width*height), ink=new Uint8Array(width*height);
  const weak=Math.min(225,Math.max(155,threshold+23)), strong=Math.min(190,Math.max(84,threshold-8));
  let active=0;
  for(let y=0;y<raster.height;y++) for(let x=0;x<raster.width;x++) {
    const value=values[y*raster.width+x]!, i=(y+pad)*width+x+pad;
    core[i]=Number(value<=strong);
    ink[i]=Number(value<=weak); active+=ink[i]!;
  }
  if(active<Math.max(30,span*.4) || active>values.length*.52) return;
  const thick=morph(morph(core,width,height,0,1,false),width,height,1,0,true);
  const cleanup=Math.max(2,Math.min(Math.round(span*.022),Math.round(Math.min(raster.width,raster.height)*.08)));
  let floor=footprint(thick,width,height,radius,cleanup);
  if(floor.area<values.length*.12) {
    const fallback=footprint(core,width,height,Math.max(2,Math.round(radius*.72)),cleanup);
    if(fallback.area>floor.area) floor=fallback;
  }
  const min=Math.max(12,Math.round(span*.033)), band=Math.max(2,Math.round(span*.006));
  const horizontal=axialWalls(ink,width,height,true,min,band), vertical=axialWalls(ink,width,height,false,min,band);
  const pairedH=structuralWalls(horizontal,band), pairedV=structuralWalls(vertical,band);
  const structuralH=horizontal.filter(w=>pairedH.includes(w) || meetsStructuralWall(w,pairedV,band));
  const structuralV=vertical.filter(w=>pairedV.includes(w) || meetsStructuralWall(w,pairedH,band));
  let points=boundary(floor.mask,width,height);
  let inferredBoundary=false;
  if(structuralH.length>=3 && structuralV.length>=3) {
    const walls=envelope([...structuralH,...structuralV].flatMap(w=>[w.start,w.end]));
    const coversStructure=(outline:PlanPoint[])=>{
      if(!outline.length) return false;
      const size=envelope(outline);
      return size.width>=walls.width*.78 && size.length>=walls.length*.78;
    };
    if(!coversStructure(points)) {
      const bridged=bridgeOpenBoundary(thick,width,structuralH,structuralV,span,band);
      const recovered=footprint(bridged,width,height,radius,cleanup);
      const recoveredPoints=boundary(recovered.mask,width,height);
      // 一个封闭的小条带不能代表整张图；只有补全结果同时覆盖主要横、纵墙线才采用。
      if(recovered.area<floor.area*1.35 || !coversStructure(recoveredPoints)) return;
      floor=recovered; points=recoveredPoints; inferredBoundary=true;
    }
  }
  if(floor.area<values.length*.025) return;
  const outline=trimAnnotations(simplify(points,Math.max(2,span*.01)),core,width,span);
  if(outline.length>maxOutlinePoints || !validOutline(outline)) return;
  const near=morph(floor.mask,width,height,band,band,true);
  const strokes=[...horizontal,...vertical,...obliqueWalls(outline,ink,width,span)]
    .filter(w=>{
      // 尺寸标注通常在外轮廓外；整条线至少八成位于建筑附近才参与组墙。
      let inside=0;
      for(let i=0;i<9;i++) {
        const x=Math.floor(w.start.x+(w.end.x-w.start.x)*i/8), y=Math.floor(w.start.y+(w.end.y-w.start.y)*i/8);
        inside+=near[y*width+x]||0;
      }
      return inside>=7;
    });
  const edges=outlineEdges(outline), joint=Math.max(3,span*.008);
  const touches=(w:PlanWall, other:PlanWall, margin=joint)=>[w.start,w.end].some(p=>distance(p,projectOnWall(p,other))<=margin);
  const connected=strokes.filter(w=>edges.some(edge=>touches(w,{...edge,thickness:1},joint*1.5)));
  if(inferredBoundary) for(const [parallel,perpendicular] of [[pairedH,pairedV],[pairedV,pairedH]] as const) {
    for(const wall of parallel) if(strokes.includes(wall) && !connected.includes(wall)
      && distance(wall.start,wall.end)>=span*.12 && hasTwoWallJunctions(wall,perpendicular,joint)) connected.push(wall);
  }
  const seen=new Set(connected);
  for(let i=0;i<connected.length;i++) for(const w of strokes) {
    if(!seen.has(w) && (touches(w,connected[i]!) || touches(connected[i]!,w))){seen.add(w);connected.push(w);}
  }
  if(connected.length<3) return;
  // 厚墙在扫描件中常呈现为多条平行线，只保留基本覆盖同一段的较长候选。
  const walls:PlanWall[]=[];
  const candidates=inferredBoundary?collapseWallFaces(connected,band):connected;
  for(const wall of candidates.sort((a,b)=>distance(b.start,b.end)-distance(a.start,a.end))) {
    const margin=Math.max(2,(wall.thickness+1)*.7);
    const duplicate=walls.some(other=>{
      const a=projectOnWall(wall.start,other), b=projectOnWall(wall.end,other);
      return distance(wall.start,a)<=margin && distance(wall.end,b)<=margin
        && distance(a,b)>=distance(wall.start,wall.end)*.85;
    });
    if(!duplicate) walls.push(wall);
    if(walls.length===maxPlanWalls) break;
  }
  const thickness=walls.map(w=>w.thickness).sort((a,b)=>a-b);
  const estimate=.24/thickness[Math.floor(thickness.length/2)]!;
  const source=(p:PlanPoint)=>({x:Math.min(raster.width,Math.max(0,p.x-pad)),y:Math.min(raster.height,Math.max(0,p.y-pad))});
  const sourceOutline=outline.map(source);
  if(!validOutline(sourceOutline)) return;
  return {width:raster.width,length:raster.height,metresPerPixel:Math.min(120/span,Math.max(8/span,estimate)),inferredBoundary,
    geometry:{outline:sourceOutline,walls:walls.map(w=>({...w,start:source(w.start),end:source(w.end)}))}};
}

/** 比例可在识别后用图纸上的尺寸线核对，重算同一批线段而无需重新识别。 */
export function scaleRecognizedBlueprint(result: BlueprintRecognition, width: number, length: number): VenueGeometry | undefined {
  const scale=width/result.width;
  const point=(p:PlanPoint)=>({x:Math.round(p.x*scale*1000)/1000,y:Math.round(p.y*length/result.length*1000)/1000});
  const outline=result.geometry.outline.map(point);
  if(!validOutline(outline)) return;
  const walls=result.geometry.walls.map(w=>({
    start:point(w.start),end:point(w.end),thickness:Math.min(.6,Math.max(.06,Math.round(w.thickness*scale*100)/100))
  })).filter(w=>distance(w.start,w.end)>=.05);
  return {outline,walls};
}
