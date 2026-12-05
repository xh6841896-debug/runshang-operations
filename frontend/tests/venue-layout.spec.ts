import { parseObj } from "../src/venue/model";
import { describe, expect, it } from "vitest";
import { recognizeBlueprint } from "../src/venue/blueprint-recognition";
import { outlineArea } from "../src/venue/blueprint";
import { createObject, copyDocument, distribute, selectWithin, csvValue, generateBatch, inventory, layoutIssues, layoutSvg, newDocument, outside } from "../src/venue/layout";

it("薄双线图纸含多个宽开口时补全地面，保留独立墙段和入口",()=>{
  // 合成宴会厅的宽开口、独立隔墙和右侧尺寸线，业务原图无需进入源码。
  const width=560,height=520,data=new Uint8ClampedArray(width*height*4).fill(255);
  function line(x:number,y:number,endX:number,endY:number) {
    for(let py=y;py<=endY;py++) for(let px=x;px<=endX;px++) {
      const pixel=(py*width+px)*4;
      data[pixel]=0;data[pixel+1]=0;data[pixel+2]=0;
    }
  }
  function horizontal(x:number,end:number,y:number) {line(x,y,end,y);line(x,y+3,end,y+3);}
  function vertical(y:number,end:number,x:number) {line(x,y,x,end);line(x+3,y,x+3,end);}
  for(const [start,end] of [[55,150],[223,330],[397,458]] as const) horizontal(start,end,80);
  vertical(80,240,55);vertical(284,450,55);vertical(80,450,455);
  horizontal(55,185,447);horizontal(325,458,447);
  horizontal(55,127,285);horizontal(195,325,285);horizontal(390,458,285);
  horizontal(195,325,259);vertical(259,288,195);vertical(259,288,322);
  line(476,80,476,450);line(467,80,498,80);line(467,450,498,450);
  const result=recognizeBlueprint({width,height,data});
  expect(result?.inferredBoundary).toBe(true);
  expect(outlineArea(result!.geometry.outline)).toBeGreaterThan(135_000);
  expect(Math.max(...result!.geometry.outline.map(point=>point.x))).toBeLessThan(465);
  const partition=result!.geometry.walls.filter(wall=>Math.abs(wall.start.y-286)<4 && Math.abs(wall.end.y-286)<4);
  const covers=(x:number)=>partition.some(wall=>wall.start.x<x && wall.end.x>x);
  expect(covers(260)).toBe(true);
  expect(covers(158)).toBe(false);
  expect(covers(354)).toBe(false);
});

/** 真实米制几何与批量排布规则回归，避免外观修改破坏物料数量和导出安全。 */
describe("venue geometry and batch layout", () => {
  it("detects a rotated object outside the room", () => { const doc=newDocument(), o=createObject("TABLE",.6,3,{width:2,length:1,rotation:90}); expect(outside(o,doc)).toBe(false); o.rotation=45; expect(outside(o,doc)).toBe(true); doc.objects=[o]; expect(layoutIssues(doc).some(v=>v.blocking)).toBe(true); });
  it("builds stable group counts for classroom and roundtable presets", () => { const common={rows:2,columns:3,startX:2,startY:3,gapX:1,gapY:1,width:1.8,length:.6,height:.75,chairs:3}; const values=generateBatch({...common,pattern:"CLASSROOM"}); expect(values).toHaveLength(24); expect(new Set(values.map(v=>v.groupId)).size).toBe(6); expect(values.filter(o=>o.type==="CHAIR")).toHaveLength(18); expect(new Set(values.map(o=>o.id)).size).toBe(24); const round=generateBatch({...common,rows:1,columns:1,chairs:8,pattern:"ROUND"}); expect(round).toHaveLength(9); expect(round[0]?.length).toBe(1.8); });
  it("detects overlap and exit obstruction but permits a nameplate on a table", () => { const doc=newDocument(); doc.objects=[createObject("TABLE",3,3),createObject("CHAIR",3,3),createObject("NAMEPLATE",3,3),createObject("EXIT",3,3)]; const values=layoutIssues(doc); expect(values.some(v=>v.message.includes("遮挡出入口"))).toBe(true); expect(values.some(v=>v.message.includes("桌签"))).toBe(false); expect(inventory(doc).reduce((n,v)=>n+v.quantity,0)).toBe(4); });
  it("stops dense collision warnings at the existing cap and still checks later objects", () => {
    // 16 把重叠的椅子已产生 120 个提示。其余重叠项不追加，最后的超高物品仍阻止保存。
    const doc=newDocument();
    const chairs=Array.from({length:32},()=>createObject("CHAIR",3,3));
    const tall=createObject("TABLE",6,6,{height:4});
    doc.objects=[...chairs,tall];
    const issues=layoutIssues(doc);
    expect(issues).toHaveLength(121);
    expect(issues[119]).toMatchObject({id:chairs[15]!.id,other:chairs[14]!.id,blocking:false});
    expect(issues[120]).toMatchObject({id:tall.id,blocking:true});
  });
  it("orients U-shape side tables and roundtable chairs toward the meeting",()=> { const common={rows:3,columns:3,startX:3,startY:3,gapX:1,gapY:1.3,width:1.8,length:.6,height:.75,chairs:3}; const u=generateBatch({...common,pattern:"U"}),left=u.find(o=>o.label==="2排1组")!,chair=u.find(o=>o.label==="2排1组-1号")!; expect(left.rotation).toBe(90); expect(chair.x).toBeLessThan(left.x); const circle=generateBatch({...common,pattern:"ROUND",rows:1,columns:1,chairs:8}); expect(circle[1]?.rotation).toBe(-90); });
  it("exports names as escaped text and protects spreadsheet cells", () => { const doc=newDocument(); doc.name="<script>"; doc.objects=[createObject("NAMEPLATE",2,2,{label:'<img onerror="alert(1)">'})]; const svg=layoutSvg(doc); expect(svg).not.toContain("<script>"); expect(svg).not.toContain("<img"); expect(svg).toContain("&lt;img"); expect(csvValue("=1+1")).toBe('"\'=1+1"'); });
  it("rejects excessive batch input before allocating objects", () => { expect(()=>generateBatch({pattern:"CLASSROOM",rows:1000,columns:1000,startX:0,startY:0,gapX:0,gapY:0,width:1,length:1,height:1,chairs:3})).toThrow("最多300组"); });
});

/** 自定义物品按定义和尺寸分别统计，模板修改不能改变已经复制到活动中的对象。 */
it("自定义库存与快照相互隔离",()=>{const doc=newDocument(),first=createObject("CUSTOM",2,2,{label:"沙发A",definitionName:"沙发A",seats:3}),second=createObject("CUSTOM",4,4,{label:"沙发B",definitionName:"沙发B",seats:2});doc.objects=[first,second];const snapshot=copyDocument(doc);first.width=3;expect(snapshot.objects[0]?.width).toBe(1);expect(inventory(doc).map(row=>row.label)).toEqual(["沙发A","沙发B"]);});
it("按真实空隙等间距排列且不移动锁定项",()=>{const a=createObject("TABLE",2,2,{width:2}),b=createObject("CHAIR",3,2,{width:1}),c=createObject("TABLE",10,2,{width:4}),locked=createObject("OBSTACLE",8,4);distribute([a,b,c,locked],"x");expect(a.x).toBe(2);expect(c.x).toBe(10);expect(b.x).toBeCloseTo(5.5);expect(locked.x).toBe(8);expect(selectWithin([a,b,c],{x:1,y:1,width:3,height:2})).toEqual([a.id]);});
it("OBJ 导入忽略外部材质，按长宽高归一化并拒绝坏面索引",()=>{const text="mtllib https://invalid/secret\nv 0 0 0\nv 2 0 0\nv 0 3 0\nv 0 0 4\nf 1 2 3\nf 1 3 4";const value=parseObj(text);expect(value.dimensions).toEqual({width:2,length:4,height:3});expect(value.model.indices).toHaveLength(6);expect(value.model.vertices.every(Number.isFinite)).toBe(true);expect(()=>parseObj(text+"\nf 1 2 99")).toThrow("索引");});
