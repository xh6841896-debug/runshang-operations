import { geometryFits, type VenueGeometry } from "./blueprint";

/** 唯一坐标系为俯视米制：x向右、y向下，旋转围绕物品中心；三维映射到x/z地面。 */
export type ObjectType = "TABLE" | "ROUND_TABLE" | "CHAIR" | "STAGE" | "LECTERN" | "SCREEN" | "BOOTH" | "CHECKIN" | "NAMEPLATE" | "OBSTACLE" | "DOOR" | "EXIT" | "SOFA" | "COFFEE_TABLE" | "SPEAKER" | "CUSTOM";
export interface VenueModel { vertices: number[]; indices: number[] }
export interface VenueObject { id: string; type: ObjectType; x: number; y: number; width: number; length: number; height: number; rotation: number; label: string; color: string; locked: boolean; groupId: string; seats: number; shape?: "box" | "cylinder" | "ellipsoid"; model?: VenueModel; definitionName?: string; tableId?: string; seatId?: string; rosterId?: string }
// 原始图纸留在浏览器；保存的几何沿用场地和活动方案的现有权限及版本控制。
export interface VenueDocument { schemaVersion: 1; name: string; room: { width: number; length: number; height: number; estimated: boolean; grid: number; geometry?: VenueGeometry }; objects: VenueObject[] }
export const objectPresets: Record<ObjectType, { label: string; width: number; length: number; height: number; color: string; seats: number }> = {
  TABLE: { label: "长桌", width: 1.8, length: .6, height: .75, color: "#b8a48a", seats: 0 },
  ROUND_TABLE: { label: "圆桌", width: 1.8, length: 1.8, height: .75, color: "#b8a48a", seats: 0 },
  CHAIR: { label: "椅子", width: .45, length: .45, height: .85, color: "#5f829b", seats: 1 },
  STAGE: { label: "舞台", width: 6, length: 2.5, height: .5, color: "#62748b", seats: 0 },
  LECTERN: { label: "讲台", width: .7, length: .5, height: 1.1, color: "#91775a", seats: 0 },
  SCREEN: { label: "屏幕", width: 4, length: .15, height: 2.3, color: "#34455d", seats: 0 },
  BOOTH: { label: "展位", width: 3, length: 3, height: 2.5, color: "#93b3a1", seats: 0 },
  CHECKIN: { label: "签到台", width: 2, length: .7, height: .75, color: "#c39169", seats: 0 },
  NAMEPLATE: { label: "桌签", width: .25, length: .1, height: .12, color: "#e1bb62", seats: 0 },
  OBSTACLE: { label: "固定柱 / 障碍", width: .6, length: .6, height: 3, color: "#abb2ba", seats: 0 },
  DOOR: { label: "出入口", width: 1.2, length: .12, height: 2.2, color: "#63a18f", seats: 0 },
  EXIT: { label: "安全出口", width: 1.5, length: .3, height: .15, color: "#3b9064", seats: 0 },
  SOFA: { label: "沙发", width: 2, length: .85, height: .85, color: "#6e8e96", seats: 3 },
  COFFEE_TABLE: { label: "茶几", width: 1.1, length: .55, height: .4, color: "#94795c", seats: 0 },
  SPEAKER: { label: "音响", width: .45, length: .4, height: .8, color: "#354354", seats: 0 },
  CUSTOM: { label: "自定义物品", width: 1, length: 1, height: 1, color: "#82909f", seats: 0 },
};
export const newId = () => `v_${crypto.getRandomValues(new Uint32Array(3)).join("_")}`;
export function newDocument(): VenueDocument { return { schemaVersion: 1, name: "场地布置", room: { width: 12, length: 18, height: 3.5, estimated: true, grid: .1 }, objects: [] }; }
export function createObject(type: ObjectType, x: number, y: number, extra: Partial<VenueObject> = {}): VenueObject { const preset = objectPresets[type]; return { ...preset, id: newId(), type, x, y, rotation: 0, locked: type === "OBSTACLE" || type === "DOOR", groupId: "", ...extra }; }
export const copyDocument = <T,>(value: T): T => JSON.parse(JSON.stringify(value));
export const round = (n: number) => Math.round(n * 1000) / 1000;
export function corners(o: VenueObject): [number, number][] { const angle = o.rotation * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle); return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b]) => [o.x + a! * o.width / 2 * c - b! * o.length / 2 * s, o.y + a! * o.width / 2 * s + b! * o.length / 2 * c]); }
export function outside(o: VenueObject, doc: VenueDocument) { return corners(o).some(([x,y]) => x < -.001 || y < -.001 || x > doc.room.width + .001 || y > doc.room.length + .001); }
export function intersects(a: VenueObject, b: VenueObject) {
  const ac = corners(a), bc = corners(b);
  // 分离轴检测旋转矩形，轻微相切不算重叠；圆桌采用外接矩形保守提示。
  for (const points of [ac,bc]) for (let i = 0; i < 2; i++) { const p = points[i]!, q = points[i+1]!, axis = [-(q[1]-p[1]),q[0]-p[0]]; const av = ac.map(p => p[0]*axis[0]! + p[1]*axis[1]!), bv = bc.map(p => p[0]*axis[0]! + p[1]*axis[1]!); if (Math.max(...av) <= Math.min(...bv) + .00001 || Math.max(...bv) <= Math.min(...av) + .00001) return false; }
  return true;
}
export interface LayoutIssue { id: string; other?: string; message: string; blocking: boolean }
export function layoutIssues(doc: VenueDocument): LayoutIssue[] {
  if (![doc.room.width,doc.room.length,doc.room.height,doc.room.grid].every(v=>Number.isFinite(v) && v>0) || doc.room.width>300 || doc.room.length>300 || doc.room.height>50) return [{id:"",message:"请填写有效的场地长宽高和网格间距",blocking:true}];
  const result: LayoutIssue[] = [], buckets = new Map<string, VenueObject[]>(), pairs = new Set<string>();
  if (doc.room.geometry && !geometryFits(doc.room.geometry, doc.room)) result.push({ id:"", message:"场地轮廓或墙段超出画布，请增大底图长宽", blocking:true });
  for (const o of doc.objects) {
    if (![o.x,o.y,o.width,o.length,o.height,o.rotation].every(Number.isFinite) || o.width < .02 || o.length < .02 || o.height < .01 || o.width>300 || o.length>300 || Math.abs(o.x)>300 || Math.abs(o.y)>300) { result.push({ id: o.id, message: `${o.label}：尺寸无效`, blocking: true }); continue; }
    if (outside(o,doc)) { result.push({ id: o.id, message: `${o.label}：超出场地边界`, blocking: true }); continue; }
    if (o.height > doc.room.height) result.push({ id: o.id, message: `${o.label}：超过场地层高`, blocking: true });
    if (["NAMEPLATE","SCREEN"].includes(o.type)) continue;
    const points = corners(o), minX = Math.floor(Math.min(...points.map(p=>p[0]))/2), maxX = Math.floor(Math.max(...points.map(p=>p[0]))/2), minY = Math.floor(Math.min(...points.map(p=>p[1]))/2), maxY = Math.floor(Math.max(...points.map(p=>p[1]))/2);
    for (let x = minX; x <= maxX; x++) for (let y = minY; y <= maxY; y++) { const key = `${x}:${y}`, list = buckets.get(key) || []; for (const other of list) { const pair = [o.id,other.id].sort().join(":"); if (pairs.has(pair)) continue; pairs.add(pair); if (intersects(o,other) && result.length < 120) result.push({ id: o.id, other: other.id, message: `${o.label} 与 ${other.label} ${[o.type,other.type].some(t=>t === "DOOR" || t === "EXIT") ? '遮挡出入口' : '可能重叠'}`, blocking: false }); } list.push(o); buckets.set(key,list); }
  }
  return result;
}
export type BatchPattern = "CLASSROOM" | "THEATER" | "ROUND" | "U" | "BOARD" | "EXPO";
export interface BatchOptions { pattern: BatchPattern; rows: number; columns: number; startX: number; startY: number; gapX: number; gapY: number; width: number; length: number; height: number; chairs: number }
export const patternLabels: Record<BatchPattern,string> = { CLASSROOM: "课桌培训", THEATER: "剧院座席", ROUND: "圆桌宴会", U: "U形会议", BOARD: "回字会议", EXPO: "展位排列" };
export function generateBatch(options: BatchOptions): VenueObject[] {
  const o = options, result: VenueObject[] = [];
  if (![o.rows,o.columns,o.chairs].every(Number.isInteger) || o.rows < 1 || o.columns < 1 || o.rows*o.columns > 300 || o.chairs < 0 || o.chairs > 16 || ![o.startX,o.startY,o.gapX,o.gapY,o.width,o.length,o.height].every(Number.isFinite) || Math.min(o.width,o.length,o.height) < .02 || o.gapX < 0 || o.gapY < 0) throw new Error("请填写有效尺寸，最多300组、每组最多16把椅子");
  for (let row = 0; row < o.rows; row++) for (let col = 0; col < o.columns; col++) {
    if ((o.pattern === "U" || o.pattern === "BOARD") && row > 0 && (o.pattern === "U" || row < o.rows-1) && col > 0 && col < o.columns-1) continue;
    const x = o.startX + col*(o.width+o.gapX), y = o.startY + row*(o.length+o.gapY), groupId = newId(), label = `${row+1}排${col+1}组`;
    const type = o.pattern === "THEATER" ? "CHAIR" : o.pattern === "ROUND" ? "ROUND_TABLE" : o.pattern === "EXPO" ? "BOOTH" : "TABLE";
    const angle=o.pattern === "U" || o.pattern === "BOARD" ? row===0?180:col===0?90:col===o.columns-1?-90:0 : 0;
    result.push(createObject(type,x,y,{ width:o.width,length:o.pattern === "ROUND" ? o.width : o.length,height:o.height,rotation:angle,groupId,label,seats:type === "CHAIR" ? 1 : 0 }));
    if (["THEATER","EXPO"].includes(o.pattern)) continue;
    for (let i = 0; i < o.chairs; i++) {
      let cx: number, cy: number, rotation = 0;
      if (o.pattern === "ROUND") { const a = i*Math.PI*2/o.chairs, radius = o.width/2 + .4; cx=x+Math.cos(a)*radius; cy=y+Math.sin(a)*radius; rotation=a*180/Math.PI-90; }
      else { const dx=((i+.5)/o.chairs-.5)*o.width,dy=o.length/2+.38,a=angle*Math.PI/180; cx=x+dx*Math.cos(a)-dy*Math.sin(a); cy=y+dx*Math.sin(a)+dy*Math.cos(a); rotation=angle; }
      result.push(createObject("CHAIR",round(cx),round(cy),{groupId,rotation:round(rotation),label:`${label}-${i+1}号` }));
    }
  }
  if (result.length > 2000) throw new Error("本次生成超过2000个物品，请减少排数或数量");
  return result;
}
export function inventory(doc: VenueDocument) { const groups = new Map<string,{ type:string; label:string; width:number; length:number; height:number; quantity:number }>(); for (const o of doc.objects) { const key=[o.type,o.definitionName || (o.type==='CUSTOM'?o.label:''),o.shape || 'box',o.color,o.width,o.length,o.height,JSON.stringify(o.model || null)].join(":"); const value=groups.get(key) || { type:o.type,label:o.definitionName || (o.type==='CUSTOM'?o.label:objectPresets[o.type].label),width:o.width,length:o.length,height:o.height,quantity:0 }; value.quantity++; groups.set(key,value); } return [...groups.values()]; }
export function escapeXml(value: string) { return value.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"})[c]!); }
/** SVG 保留矢量几何与安全转义；PNG 调用方可指定光栅化所需的原生像素尺寸。 */
export function layoutSvg(doc: VenueDocument, pixels?:{width:number;height:number}) { const {width,length}=doc.room; const geometry=doc.room.geometry; const ground=geometry
  ? `<polygon points="${geometry.outline.map(p=>`${p.x},${p.y}`).join(" ")}" fill="#fff" stroke="#6d7c8e" stroke-width=".04"/>${geometry.walls.map(w=>`<line x1="${w.start.x}" y1="${w.start.y}" x2="${w.end.x}" y2="${w.end.y}" stroke="#48637a" stroke-width="${w.thickness}"/>`).join("")}`
  : `<rect x="0" y="0" width="${width}" height="${length}" fill="#fff" stroke="#6d7c8e" stroke-width=".04"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 ${width+2} ${length+2}" width="${pixels?.width ?? (width+2)*80}" height="${pixels?.height ?? (length+2)*80}">${ground}${doc.objects.map(o=>`<g transform="translate(${o.x} ${o.y}) rotate(${o.rotation})"><${o.type === "ROUND_TABLE" ? `ellipse cx="0" cy="0" rx="${o.width/2}" ry="${o.length/2}"` : `rect x="${-o.width/2}" y="${-o.length/2}" width="${o.width}" height="${o.length}"`} fill="${/^#[0-9a-f]{6}$/i.test(o.color)?o.color:'#aaaaaa'}" stroke="#465366" stroke-width=".02"/><text x="0" y=".04" text-anchor="middle" font-family="sans-serif" font-size="${Math.min(.18,o.width/Math.max(2,o.label.length))}" fill="#1f2c3c">${escapeXml(o.label)}</text></g>`).join("")}<text x="0" y="-.4" font-family="sans-serif" font-size=".25">${escapeXml(doc.name)} · ${width}m × ${length}m${doc.room.estimated?' · 估算底图':''}</text></svg>`; }
export function downloadBlob(name: string, content: Blob) { const url=URL.createObjectURL(content), a=document.createElement("a"); a.href=url; a.download=name; a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000); }
export function csvValue(value: unknown) { const text=String(value); return `"${(/^(?:[\s\uFEFF]*[=+\-@]|[\t\r])/.test(text)?"'":"")+text.replace(/"/g,'""')}"`; }

/** 等间距按旋转后包围盒之间的实际空隙排列，两端固定，锁定物品不参与移动。 */
export function distribute(items: VenueObject[], axis: "x" | "y") {
  const list=items.filter(item=>!item.locked).sort((a,b)=>a[axis]-b[axis]);
  if(list.length<3)return;
  const size=(item:VenueObject)=>{const values=corners(item).map(point=>point[axis==='x'?0:1]);return Math.max(...values)-Math.min(...values);};
  const start=list[0]![axis]-size(list[0]!)/2, end=list.at(-1)![axis]+size(list.at(-1)!)/2;
  const gap=(end-start-list.reduce((n,item)=>n+size(item),0))/(list.length-1);
  let cursor=start;for(const item of list){item[axis]=round(cursor+size(item)/2);cursor+=size(item)+gap;}
}
/** 框选保留旋转物品，只要包围盒与选区相交即可，避免细小桌签难以选中。 */
export function selectWithin(objects:VenueObject[],rect:{x:number;y:number;width:number;height:number}) {
  return objects.filter(item=>{const points=corners(item),xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);return Math.max(...xs)>=rect.x && Math.min(...xs)<=rect.x+rect.width && Math.max(...ys)>=rect.y && Math.min(...ys)<=rect.y+rect.height;}).map(item=>item.id);
}
