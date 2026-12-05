import { bounds } from './measurement';
import { copyDocument, createObject, isStructure, newDocument, newId, round, type VenueDocument, type VenueObject } from './layout';

export type Alignment='left'|'centerX'|'right'|'top'|'centerY'|'bottom';
export type EditScope='selection'|'sameType';
export interface ArrayOptions {rows:number;columns:number;gapX:number;gapY:number}
/** 选择、对齐与阵列以组合为最小单元，避免只选中一把椅子就拆散桌椅的相对位置。 */
export function expandGroups(objects:VenueObject[],ids:string[]){
  // 框选数百件物品时也只扫描两遍物品表。
  const selected=new Set(ids);
  const groups=new Set(objects.filter(o=>selected.has(o.id)&&o.groupId).map(o=>o.groupId));
  return objects.filter(o=>selected.has(o.id)||!!o.groupId&&groups.has(o.groupId));
}
export function selectionBounds(items:VenueObject[]){
  const boxes=items.map(bounds);return {left:Math.min(...boxes.map(b=>b.left)),right:Math.max(...boxes.map(b=>b.right)),top:Math.min(...boxes.map(b=>b.top)),bottom:Math.max(...boxes.map(b=>b.bottom))};
}
function editable(item:VenueObject){return !item.locked&&!isStructure(item);}
/** 基准所在组合保持不动；锁定或包含建筑构件的组合整体跳过。边缘使用旋转后的真实包围盒。 */
export function alignToReference(objects:VenueObject[],ids:string[],referenceId:string,mode:Alignment){
  const reference=objects.find(o=>o.id===referenceId);if(!reference)throw new Error('请先选择基准物品');
  const items=expandGroups(objects,ids),units=new Map<string,VenueObject[]>();
  for(const item of items){const key=item.groupId||item.id;units.set(key,[...(units.get(key)||[]),item]);}
  const referenceItems=reference.groupId?objects.filter(o=>o.groupId===reference.groupId):[reference],base=selectionBounds(referenceItems);
  const coordinate=(b:ReturnType<typeof selectionBounds>)=>mode==='centerX'?(b.left+b.right)/2:mode==='centerY'?(b.top+b.bottom)/2:b[mode];
  const horizontal=['left','centerX','right'].includes(mode);
  return [...units.values()].filter(unit=>!unit.some(o=>o.id===referenceId)&&unit.every(editable)).flatMap(unit=>{
    const delta=coordinate(base)-coordinate(selectionBounds(unit));return unit.map(o=>({id:o.id,x:round(o.x+(horizontal?delta:0)),y:round(o.y+(horizontal?0:delta))}));
  });
}
/** 每次复制均重建对象 ID 和内部桌签关联；跨出复制范围的关联不能指回原来的桌椅。 */
function cloneUnit(source:VenueObject[],groupId:string){
  const ids=new Map(source.map(o=>[o.id,newId()]));
  return source.map(o=>{const item=copyDocument(o);item.id=ids.get(o.id)!;item.groupId=groupId;delete item.rosterId;
    if(item.tableId){const id=ids.get(item.tableId);if(id)item.tableId=id;else delete item.tableId;}
    if(item.seatId){const id=ids.get(item.seatId);if(id)item.seatId=id;else delete item.seatId;}
    return item;
  });
}
/** 原件占阵列第一格；净距以整个选中单元的占地计算，每份组合保留内部坐标、朝向和高差。 */
export function arrayCopies(objects:VenueObject[],ids:string[],options:ArrayOptions){
  const source=expandGroups(objects,ids),{rows,columns,gapX,gapY}=options;
  if(!source.length||!source.every(editable))throw new Error('阵列只能使用未锁定的活动物品');
  if(!Number.isInteger(rows)||!Number.isInteger(columns)||rows<1||columns<1||rows*columns<2||rows*columns*source.length+objects.length-source.length>2000||![gapX,gapY].every(v=>Number.isFinite(v)&&v>=0))throw new Error('请填写至少两格阵列、非负净距，方案最多2000件');
  const box=selectionBounds(source),result:VenueObject[]=[];
  for(let row=0;row<rows;row++)for(let col=0;col<columns;col++)if(row||col){
    const copy=cloneUnit(source,source.length>1?newId():'');for(const o of copy){o.x=round(o.x+col*(box.right-box.left+gapX));o.y=round(o.y+row*(box.bottom-box.top+gapY));}result.push(...copy);
  }
  return result;
}
function targets(objects:VenueObject[],ids:string[],reference:VenueObject,scope:EditScope){return objects.filter(o=>editable(o)&&o.type===reference.type&&(scope==='sameType'||ids.includes(o.id)));}
/** 同类型号替换保留座号、坐标、离地值和组合；材质和模型数据独立复制，避免多个物品共享可变引用。 */
export function replaceObjects(objects:VenueObject[],ids:string[],referenceId:string,prototype:VenueObject,scope:EditScope,keepVisual=true){
  const source=objects.find(o=>o.id===referenceId);if(!source||prototype.type!==source.type||isStructure(prototype))throw new Error('请选择同类型的活动物品预设');
  if(![prototype.width,prototype.length,prototype.height].every(v=>Number.isFinite(v)&&v>=.02)||!/^#[0-9a-f]{6}$/i.test(prototype.color))throw new Error('请填写有效的替换尺寸和颜色');
  const changed=new Map(targets(objects,ids,source,scope).map(o=>[o.id,o]));
  return objects.map(o=>{if(!changed.has(o.id))return o;const next={...o,type:prototype.type,width:prototype.width,length:prototype.length,height:prototype.height,color:prototype.color,seats:prototype.seats,definitionName:prototype.definitionName||prototype.label};
    delete next.shape;delete next.model;if(prototype.shape)next.shape=prototype.shape;if(prototype.model)next.model=copyDocument(prototype.model);
    if(!keepVisual){delete next.visual;if(prototype.visual)next.visual=copyDocument(prototype.visual);}return next;
  });
}
/** 材质同步只修改颜色及明确勾选的主视觉，不改变尺寸、方向、座位数或名单关联。 */
export function syncMaterials(objects:VenueObject[],ids:string[],referenceId:string,scope:EditScope,includeVisual=false){
  const source=objects.find(o=>o.id===referenceId);if(!source)throw new Error('请先选择材质来源');
  const changed=new Set(targets(objects,ids,source,scope).map(o=>o.id));
  return objects.map(o=>{if(o.id===source.id||!changed.has(o.id))return o;const next={...o,color:source.color};if(includeVisual){delete next.visual;if(source.visual)next.visual=copyDocument(source.visual);}return next;});
}
/** 组合模板只打包所选活动物品，归一化到局部坐标；名单不进入可复用素材，姓名由既有服务端模板边界脱敏。 */
export function assemblyDocument(doc:VenueDocument,ids:string[],name:string){
  const source=expandGroups(doc.objects,ids);if(source.length<2||!source.every(editable))throw new Error('请选择至少两件未锁定的活动物品保存为组合');
  const box=selectionBounds(source),minBottom=Math.min(...source.map(o=>o.bottom||0)),result=newDocument(),padX=Math.min(.5,(300-box.right+box.left)/2),padY=Math.min(.5,(300-box.bottom+box.top)/2);
  result.name=name;result.objects=cloneUnit(source,newId()).map(o=>({...o,x:round(o.x-box.left+padX),y:round(o.y-box.top+padY),bottom:round((o.bottom||0)-minBottom)}));
  result.room={width:Math.max(1,round(box.right-box.left+padX*2)),length:Math.max(1,round(box.bottom-box.top+padY*2)),height:Math.min(50,Math.max(1,...result.objects.map(o=>(o.bottom||0)+o.height+.1))),estimated:false,grid:doc.room.grid};return result;
}
/** 组合以占地中心作为摆放锚点；每次落点产生独立的一组，旋转不改变内部桌椅关系。 */
export function placeAssembly(source:VenueObject[],x:number,y:number,rotation:number,bottom=0,clone=true){
  if(!source.length)return [];const box=selectionBounds(source),cx=(box.left+box.right)/2,cy=(box.top+box.bottom)/2,angle=rotation*Math.PI/180;
  const items=clone?cloneUnit(source,newId()):source;
  return items.map(o=>{const dx=o.x-cx,dy=o.y-cy;return {...o,x:round(x+dx*Math.cos(angle)-dy*Math.sin(angle)),y:round(y+dx*Math.sin(angle)+dy*Math.cos(angle)),rotation:round(o.rotation+rotation),bottom:round((o.bottom||0)+bottom)};});
}
/** 复用默认型号时保留当前对象类型，实际替换字段由 replaceObjects 的白名单决定。 */
export function defaultReplacement(item:VenueObject){return createObject(item.type,0,0);}
