import { expect,it } from 'vitest';
import { alignToReference, arrayCopies, assemblyDocument, expandGroups, placeAssembly, replaceObjects, selectionBounds, syncMaterials } from '../src/venue/editing';
import { createObject, layoutIssues, newDocument } from '../src/venue/layout';

/** 用真实米制物品验证组内坐标、关联和受保护构件，避免批量动作悄悄拆散已有布置。 */
it('按旋转后的边缘对齐，基准与锁定组合保持原位',()=>{
  const a=createObject('TABLE',3,3,{width:2,length:1,rotation:90}),b=createObject('TABLE',7,6,{width:2,groupId:'pair'}),chair=createObject('CHAIR',8,7,{groupId:'pair'}),locked=createObject('TABLE',10,3,{locked:true});
  const items=[a,b,chair,locked],updates=alignToReference(items,items.map(o=>o.id),a.id,'left'),map=new Map(updates.map(o=>[o.id,o]));
  expect(map.has(a.id)).toBe(false);expect(map.has(locked.id)).toBe(false);
  expect(map.get(chair.id)!.x-map.get(b.id)!.x).toBe(1);expect(map.get(chair.id)!.y-map.get(b.id)!.y).toBe(1);
  const moved=items.map(o=>({...o,...map.get(o.id)}));expect(selectionBounds(moved.filter(o=>o.groupId==='pair')).left).toBeCloseTo(selectionBounds([a]).left);expect(b.x).toBe(7);
  chair.locked=true;expect(alignToReference(items,items.map(o=>o.id),a.id,'top')).toEqual([]);
});
it('阵列按整体净距复制，原件不变且桌签指向新桌椅',()=>{
  const table=createObject('TABLE',3,3,{groupId:'table'}),chair=createObject('CHAIR',3,4,{groupId:'table'}),sign=createObject('NAMEPLATE',3,3,{groupId:'table',tableId:table.id,seatId:chair.id,rosterId:'person-1',bottom:.75});
  const objects=[table,chair,sign],copies=arrayCopies(objects,[chair.id],{rows:1,columns:3,gapX:1,gapY:.5});expect(copies).toHaveLength(6);expect(expandGroups(objects,[chair.id])).toHaveLength(3);
  const first=copies.slice(0,3),second=copies.slice(3),oldBox=selectionBounds(objects),box=selectionBounds(first);
  expect(box.left-oldBox.right).toBeCloseTo(1);expect(new Set(copies.map(o=>o.id)).size).toBe(6);expect(first[0]!.groupId).not.toBe(second[0]!.groupId);expect(first[2]).toMatchObject({tableId:first[0]!.id,seatId:first[1]!.id,bottom:.75});expect(first[2]!.rosterId).toBeUndefined();expect(table.x).toBe(3);
  expect(()=>arrayCopies(objects,[table.id],{rows:1000,columns:1000,gapX:1,gapY:1})).toThrow('2000');
});
it('同类替换保留位置、朝向、座号与关系，不修改锁定和固定物品',()=>{
  const a=createObject('CHAIR',3,3,{label:'A座',rotation:45,bottom:.3,groupId:'row'}),b=createObject('CHAIR',5,5,{locked:true}),c=createObject('CHAIR',7,7,{role:'structure'});
  const model=createObject('CHAIR',0,0,{width:.7,length:.6,color:'#aa3344',definitionName:'宴会椅'});
  const next=replaceObjects([a,b,c],[a.id],a.id,model,'sameType');expect(next[0]).toMatchObject({id:a.id,label:'A座',x:3,y:3,rotation:45,bottom:.3,groupId:'row',width:.7,color:'#aa3344',definitionName:'宴会椅'});expect(next[1]).toBe(b);expect(next[2]).toBe(c);expect(a.width).toBe(.45);
  expect(()=>replaceObjects([a],[a.id],a.id,createObject('SOFA',0,0),'selection')).toThrow('同类型');
});
it('主视觉保留选项及材质同步不传播尺寸或共享可变图片参数',()=>{
  const source=createObject('SCREEN',3,3,{color:'#aabbcc',visual:{assetId:'shared-visual',fit:'cover',brightness:2}}),target=createObject('SCREEN',7,5,{width:2,rotation:90,bottom:1});
  const prototype=createObject('SCREEN',0,0,{visual:{assetId:'other-visual',fit:'contain',brightness:1}});
  expect(replaceObjects([source],[source.id],source.id,prototype,'selection')[0]!.visual?.assetId).toBe('shared-visual');
  const next=syncMaterials([source,target],[source.id,target.id],source.id,'sameType',true);expect(next[1]).toMatchObject({x:7,y:5,width:2,rotation:90,bottom:1,color:'#aabbcc',visual:source.visual});expect(next[1]!.visual).not.toBe(source.visual);expect(target.visual).toBeUndefined();
});
it('组合模板归一化占地与高度，重复摆放保留旋转和组内关系但不复用原ID',()=>{
  const doc=newDocument(),table=createObject('TABLE',5,6,{rotation:30,bottom:.5}),chair=createObject('CHAIR',6,7,{bottom:.5}),sign=createObject('NAMEPLATE',5,6,{tableId:table.id,seatId:chair.id,rosterId:'person-2',bottom:1.25});doc.objects=[table,chair,sign];
  const saved=assemblyDocument(doc,doc.objects.map(o=>o.id),'一桌一椅');expect(layoutIssues(saved).some(i=>i.blocking)).toBe(false);expect(Math.min(...saved.objects.map(o=>o.bottom||0))).toBe(0);
  const copy=placeAssembly(saved.objects,8,9,90,.2),again=placeAssembly(saved.objects,12,9,0),base=selectionBounds(saved.objects);
  expect(copy[0]!.rotation).toBe(120);expect(copy[1]!.x-copy[0]!.x).toBeCloseTo(-1);expect(copy[1]!.y-copy[0]!.y).toBeCloseTo(1);expect(copy[2]).toMatchObject({tableId:copy[0]!.id,seatId:copy[1]!.id,bottom:.95});expect(copy[0]!.groupId).not.toBe(again[0]!.groupId);expect(base.right-base.left).toBeGreaterThan(1.8);
  expect(()=>assemblyDocument({...doc,objects:[{...table,locked:true},chair]},[table.id,chair.id],'组合')).toThrow('未锁定');
});
