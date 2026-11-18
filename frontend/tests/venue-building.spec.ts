import { expect,it } from 'vitest';
import { createObject,newDocument } from '../src/venue/layout';
import { outlineArea } from '../src/venue/blueprint';
import { wallSections } from '../src/venue/structure';
import { createSpace,attachSpace,resizeWall,moveWall,splitWall,removeWall,placeOpening,columnRow,editBuildingItem } from '../src/venue/building';

const rectangle=()=>createSpace(newDocument(),{shape:'rectangle',width:20,length:12,height:4,thickness:.2,notchWidth:6,notchDepth:4});
/** 参数建模生成真实米制轮廓，异形凹口必须反映在面积中，失败时不改原方案。 */
it('矩形、L形和U形按尺寸生成，错误尺寸不落入模型',()=>{
  const doc=rectangle();expect(outlineArea(doc.room.geometry!.outline)).toBe(240);expect(doc.room.estimated).toBe(false);
  for(const shape of ['L','U'] as const){const next=createSpace(newDocument(),{shape,width:20,length:12,height:4,thickness:.2,notchWidth:6,notchDepth:4});expect(outlineArea(next.room.geometry!.outline)).toBe(216);}
  expect(()=>createSpace(doc,{shape:'L',width:20,length:12,height:4,thickness:.2,notchWidth:20,notchDepth:4})).toThrow();expect(doc.room.geometry!.outline).toHaveLength(4);
});
/** 前厅只与指定外边界拼接；敞开连接去掉公共墙，隔墙模式保留公共段。 */
it('向外拼接前厅，开敞和隔墙均不生成重复公共墙',()=>{
  const doc=rectangle();const next=attachSpace(doc,{edge:2,offset:4,width:10,depth:5,partition:false});
  expect(outlineArea(next.room.geometry!.outline)).toBe(290);expect(next.room.length).toBe(17);
  expect(next.room.geometry!.walls.some(w=>w.start.y===12&&w.end.y===12&&Math.abs(w.end.x-w.start.x)===10)).toBe(false);
  const partitioned=attachSpace(doc,{edge:2,offset:4,width:10,depth:5,partition:true});
  const span=(value:typeof doc)=>value.room.geometry!.walls.filter(w=>w.start.y===12&&w.end.y===12).reduce((n,w)=>n+Math.abs(w.end.x-w.start.x),0);expect(span(partitioned)).toBe(20);expect(span(next)).toBe(10);
  expect(()=>attachSpace(doc,{edge:2,offset:19,width:10,depth:5,partition:false})).toThrow();
});
it('向左拼接同步平移构件、机位和参考图，旧方案保持不变',()=>{
  const doc=rectangle();doc.objects=[createObject('TABLE',4,4)];doc.cameras=[{id:'a',name:'机位',camera:{x:5,y:5,targetX:10,targetY:5,eyeHeight:1.6}}];
  const next=attachSpace(doc,{edge:3,offset:2,width:6,depth:3,partition:false});
  expect(next.objects[0]!.x).toBe(7);expect(next.cameras![0]!.camera.x).toBe(8);expect(next.room.planOffset).toEqual({x:3,y:0});expect(doc.objects[0]!.x).toBe(4);
});
/** 墙长和拖墙都维护闭合结构；已安装门窗跟随宿主墙，不允许缩短后把门挤出墙端。 */
it('改外墙尺寸保持相邻墙连接，拖动墙体让门窗跟随',()=>{
  let doc=rectangle();doc=placeOpening(doc,1,{kind:'window',offset:2,width:3,height:1.8,bottom:.9,angle:0,needsReview:false});
  const expanded=resizeWall(doc,0,24,.25);expect(expanded.room.geometry!.outline[1]!.x).toBe(24);expect(expanded.room.geometry!.outline[2]!.x).toBe(24);expect(expanded.objects[0]!.x).toBeCloseTo(23.9);
  const moved=moveWall(doc,1,{x:2,y:3});expect(moved.objects[0]!.x).toBeCloseTo(21.9);expect(moved.objects[0]!.y).toBe(doc.objects[0]!.y);
  expect(moveWall(doc,1,{x:-1,y:0}).objects[0]!.x).toBeCloseTo(18.9);
  expect(()=>resizeWall(doc,1,3,.2)).toThrow(/门窗/);
});
it('门窗按墙角距离安装并切出真实洞口，冲突时保留原模型',()=>{
  const doc=placeOpening(rectangle(),0,{kind:'double',offset:2,width:1.8,height:2.4,bottom:0,angle:30,needsReview:true});
  const door=doc.objects[0]!;expect(door.x).toBe(2.9);expect(door.opening?.kind).toBe('double');expect(door.needsReview).toBe(true);
  expect(wallSections(doc.room.geometry!.walls[0]!,doc.objects,4).some(w=>w.bottom===2.4)).toBe(true);
  expect(()=>placeOpening(doc,0,{kind:'single',offset:2.5,width:1,height:2.2,bottom:0,angle:0,needsReview:false})).toThrow(/重叠/);
  expect(()=>removeWall(doc,0)).toThrow(/门窗/);expect(()=>splitWall(doc,0,2.9)).toThrow(/门窗/);
  expect(splitWall(rectangle(),0,8).room.geometry!.walls).toHaveLength(5);
});
/** 柱列先计算整组预览，超出地面或重叠时不添加任何一根。 */
it('方柱圆柱按数量和中心间距生成，缺角与越界被明确拒绝',()=>{
  const doc=rectangle();const items=columnRow(doc,{x:2,y:2,width:.6,length:.6,height:4,shape:'cylinder',count:4,spacing:3,direction:'x',needsReview:false});
  expect(items.map(item=>item.x)).toEqual([2,5,8,11]);expect(items.every(item=>item.role==='structure'&&item.shape==='cylinder')).toBe(true);
  const withColumn={...doc,objects:[items[0]!]};expect(editBuildingItem(withColumn,items[0]!.id,{rotation:45,label:'A柱'}).objects[0]).toMatchObject({rotation:45,label:'A柱'});expect(()=>editBuildingItem(withColumn,items[0]!.id,{rotation:361})).toThrow(/旋转角/);
  expect(()=>columnRow(doc,{x:3,y:3,width:2,length:.6,height:4,shape:'cylinder',count:2,spacing:1,direction:'y',needsReview:false})).toThrow(/柱中心间距/);
  expect(()=>columnRow(doc,{x:19,y:2,width:.6,length:.6,height:4,shape:'box',count:4,spacing:3,direction:'x',needsReview:false})).toThrow(/超出/);
  const u=createSpace(newDocument(),{shape:'U',width:20,length:12,height:4,thickness:.2,notchWidth:6,notchDepth:4});
  expect(()=>columnRow(u,{x:10,y:2,width:10,length:1,height:4,shape:'box',count:1,spacing:3,direction:'x',needsReview:false})).toThrow(/超出/);
});
