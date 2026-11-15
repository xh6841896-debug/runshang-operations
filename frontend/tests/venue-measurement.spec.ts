import { expect, it } from 'vitest';
import { createObject, newDocument, layoutIssues } from '../src/venue/layout';
import { distanceGuides, snapMovement, snapDrag, snapElevation, supportHeight } from '../src/venue/measurement';
import { mountOpening, wallSections } from '../src/venue/structure';
import { generateBatch, inventory, transformSelection } from '../src/venue/layout';
import { cameraIssue } from '../src/venue/camera';

/** 真实米制净距与整组移动，确保尺寸提示可以直接用于现场布置。 */
it('测量旋转物品边缘净距，忽略同组椅子并选择最近参照',()=>{
  const doc=newDocument(),table=createObject('TABLE',4,4,{width:2,length:1,rotation:90,groupId:'desk'});
  doc.objects=[table,createObject('CHAIR',4,5,{groupId:'desk'}),createObject('TABLE',7,4,{width:2})];
  const guides=distanceGuides(doc,table);
  expect(guides.find(g=>g.axis==='x'&&g.direction===1)?.distance).toBe(1.5);
  expect(guides.find(g=>g.axis==='y'&&g.direction===-1)?.distance).toBe(3);
  expect(guides.some(g=>g.id===doc.objects[1]!.id)).toBe(false);
});
it('异形场地不将画布留白当墙，吸附整组保持内部间距',()=>{
  const doc=newDocument();doc.room.geometry={outline:[{x:2,y:2},{x:8,y:2},{x:8,y:7},{x:2,y:7}],walls:[]};
  const a=createObject('TABLE',3,3),b=createObject('CHAIR',3,4);
  expect(distanceGuides(doc,a)).toEqual([]);
  const target=createObject('TABLE',6,3);
  expect(snapMovement([a,b],[target],2.96,.01,.1,.08)).toEqual({x:3,y:0});
});
it('斜墙净距包含墙厚，修改距离沿垂直于斜墙的方向移动',()=>{
  const doc=newDocument(),item=createObject('TABLE',5,5,{width:2,length:2});
  doc.room.geometry={outline:[{x:0,y:0},{x:12,y:0},{x:12,y:18}],walls:[{start:{x:0,y:0},end:{x:10,y:10},thickness:.2}]};
  expect(distanceGuides(doc,item).some(g=>g.axis==='normal')).toBe(false);
  item.y=9;
  const guide=distanceGuides(doc,item).find(g=>g.axis==='normal')!;
  expect(guide.distance).toBeCloseTo(Math.SQRT2-.1,2);expect(guide.normal?.[0]).toBeCloseTo(Math.SQRT1_2);expect(guide.normal?.[1]).toBeCloseTo(-Math.SQRT1_2);
});
it('窗户安装到边界墙时保留窗台、上墙且不超出画布',()=>{
  const doc=newDocument(),wall={start:{x:0,y:0},end:{x:12,y:0},thickness:.2};
  doc.room.geometry={outline:[{x:0,y:0},{x:12,y:0},{x:12,y:18},{x:0,y:18}],walls:[wall]};
  const window=mountOpening(createObject('WINDOW',6,.3),doc)!;
  expect(window.y).toBe(.1);expect(window.rotation).toBe(0);
  const sections=wallSections(wall,[window],3.5).filter(s=>s.x===6);
  expect(sections.map(s=>[s.bottom,s.height])).toEqual([[0,.9],[2.9,.6000000000000001]]);
  expect(wallSections(wall,[window],.5).every(s=>s.height<=.5)).toBe(true);
  doc.objects=[window,createObject('TABLE',4,4,{locked:true})];expect(inventory(doc).map(o=>o.label)).toEqual(['长桌']);
  doc.objects=[createObject('BACKDROP',6,6)];expect(inventory(doc).find(o=>o.label==='签到墙灯布画面')).toMatchObject({width:5.7,height:2.75,quantity:1});
});
it('拖动第三件物品时可吸附到与前两件相同的净距',()=>{
  const a=createObject('TABLE',2,3,{width:1}),b=createObject('TABLE',4,3,{width:1}),c=createObject('TABLE',5,3,{width:1});
  expect(snapMovement([c],[a,b],.96,0,.1,.08).x).toBe(1);
});
it('三维旋转整组保持相对位置且不移动锁定项，悬挂屏幕不阻挡下方机位',()=>{
  const table=createObject('TABLE',3,3),chair=createObject('CHAIR',6,3),locked=createObject('OBSTACLE',7,3);
  const result=transformSelection([table,chair,locked],[table.id,chair.id,locked.id],table.id,{x:4,y:4,rotation:90});
  expect(result.find(o=>o.id===chair.id)).toMatchObject({x:4,y:7,rotation:90});expect(result.some(o=>o.id===locked.id)).toBe(false);expect(chair.x).toBe(6);
  const doc=newDocument();doc.room.height=6;doc.objects=[createObject('SCREEN',3,3,{bottom:3})];expect(cameraIssue({x:3,y:3,targetX:5,targetY:7,eyeHeight:1.6},doc)).toBe('');
});
it('按人数补足末组椅子，通道宽度叠加在含椅子的净距之外',()=>{
  const objects=generateBatch({pattern:'CLASSROOM',rows:2,columns:2,startX:2,startY:3,gapX:1,gapY:1,width:1.8,length:.6,height:.75,chairs:3,people:10,gapMode:'seating',aisleWidth:1.2});
  expect(objects.filter(o=>o.type==='CHAIR')).toHaveLength(10);
  const tables=objects.filter(o=>o.type==='TABLE');expect(tables).toHaveLength(4);
  expect(tables[1]!.x-tables[0]!.x-1.8).toBeCloseTo(2.2);
  expect(tables[2]!.y-tables[0]!.y-.6).toBeCloseTo(1.605);
});

/** 吸附使用实际墙面、有限墙段与世界网格；悬挂和支撑面不会改变同组相对高度。 */
it('优先贴实际墙面且包含墙厚，离开有限墙段不吸附',()=>{
  const doc=newDocument(),item=createObject('TABLE',2,2,{width:1,length:1});
  doc.room.geometry={outline:[{x:0,y:0},{x:12,y:0},{x:12,y:18}],walls:[{start:{x:0,y:0},end:{x:0,y:4},thickness:.2}]};
  const result=snapDrag([item],[], -1.36,0,.1,.08,doc.room);
  expect(result.x).toBe(-1.4);expect(result.guides.some(g=>g.kind==='wall')).toBe(true);
  expect(snapDrag([item],[],-1.36,5,.1,.08,doc.room).guides).toEqual([]);
  const shifted=createObject('TABLE',2.03,2.04);
  expect(snapDrag([shifted],[],.1,.1,.1,.08).x+shifted.x).toBeCloseTo(2.1);
});
it('斜墙沿法线贴合旋转物品，边缘相接和中间等净距有真实参考线',()=>{
  const doc=newDocument();doc.room.geometry={outline:[],walls:[{start:{x:0,y:0},end:{x:10,y:10},thickness:.2}]};
  const item=createObject('TABLE',4,6+.14,{width:2,length:2});
  const result=snapDrag([item],[],0,0,0,.08,doc.room);
  expect((item.y+result.y-item.x-result.x)/Math.SQRT2-Math.SQRT2).toBeCloseTo(.1,3);
  const a=createObject('TABLE',2,3,{width:1}),b=createObject('TABLE',6,3,{width:1}),c=createObject('TABLE',3.2,3,{width:1});
  expect(snapDrag([c],[a],-.16,0,0,.08).x).toBeCloseTo(-.2);
  const middle=snapDrag([c],[a,b],.76,0,0,.08);expect(middle.x).toBeCloseTo(.8);expect(middle.guides.some(g=>g.kind==='spacing')).toBe(true);
});
it('物品落到旋转桌面或舞台，悬空高度和整组高差可以保留',()=>{
  const table=createObject('TABLE',4,4,{width:2,length:1,rotation:45,bottom:.3});
  const sign=createObject('NAMEPLATE',4,4,{width:.2,length:.1,bottom:1});
  expect(supportHeight(sign,[table])).toBe(1.05);
  expect(snapElevation([sign],[table],.02,.08)).toMatchObject({delta:.05});
  expect(snapElevation([sign],[table],.3,.08)).toMatchObject({delta:.3,label:''});
  expect(supportHeight({...sign,x:5.5},[table])).toBe(0);
  const chair=createObject('CHAIR',5,4,{bottom:.5});
  expect(transformSelection([sign,chair],[sign.id,chair.id],sign.id,{x:4,y:4,rotation:0,bottom:1.3}).find(o=>o.id===chair.id)?.bottom).toBe(.8);
});

it('桌面支撑不产生重叠误报，负数离地高度不能保存',()=>{
  const doc=newDocument();doc.objects=[createObject('STAGE',4,4),createObject('CHAIR',4,4,{bottom:.5})];
  expect(layoutIssues(doc).some(i=>i.other)).toBe(false);doc.objects[1]!.bottom=-.1;
  expect(layoutIssues(doc).some(i=>i.blocking&&i.message.includes('离地高度'))).toBe(true);
});
