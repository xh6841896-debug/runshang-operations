<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { advanceOrbit, MIN_VIEW_SCALE, MAX_VIEW_SCALE, nextZoomScale, wheelZoomFactor } from "../../venue/navigation";
import { useVenueProgress } from "../../venue/progress";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import type { VenueDocument, VenueDragPose, VenueObject } from "../../venue/layout";
import { downloadBlob, objectPresets, round, transformSelection } from "../../venue/layout";
import { canvasPng, venueExportSize } from "../../venue/export";
import { tableclothGeometry } from "../../venue/tablecloth";
import { expandGroups } from "../../venue/editing";
import { screenArc, screenArcLength, screenOutline } from "../../venue/screen-curve";
import type { VenueCamera } from "../../venue/camera";
import { createDragSnap, snapDrag, snapElevation, supportHeight, type SnapGuide } from "../../venue/measurement";
import { mountOpening, wallSections } from "../../venue/structure";
/** 小窗与完整三维复用当前渲染实例；三维只投影同一份编辑文档，不另存模型；延迟加载并在离开预览时释放 WebGL 资源。 */
const props = withDefaults(defineProps<{ document: VenueDocument; active?:boolean; dragPoses?:ReadonlyMap<string,VenueDragPose>; exportable?:boolean; miniature?:boolean; panning?:boolean; camera?:VenueCamera|null; visuals?:Record<string,string>;selected?:string[];editable?:boolean;transformMode?:'translate'|'rotate';elevationOnly?:boolean;snap?:boolean;placing?:VenueObject;placementPose?:{x:number;y:number;bottom:number};hiddenIds?:string[];isolated?:boolean;placingItems?:VenueObject[] }>(),{active:true});
const emit=defineEmits<{fullscreen:[];select:[ids:string[]];begin:[];end:[];reloadVisuals:[];previewPlace:[pose:{x:number;y:number;bottom:number}];transform:[poses:VenueDragPose[]];place:[x:number,y:number,bottom:number,repeat?:boolean]}>();
const progress=useVenueProgress();
const host = ref<HTMLDivElement>(), error = ref("");
const previewScale=ref(1);let fittedDistance=1;
const exporting=ref(false),exportError=ref("");
const textureBusy=ref(false),textureError=ref('');let textureGeneration=0;
const assetsMissing=computed(()=>props.document.objects.some(o=>o.visual&&!props.visuals?.[o.visual.assetId]));
const cutaway=ref(false);
let renderer: THREE.WebGLRenderer | undefined, controls: OrbitControls | undefined, observer: ResizeObserver | undefined;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(45,1,.03,300), content = new THREE.Group();
const sceneItems=new Map<string,THREE.Group>();
let displayedPreview:ReadonlyMap<string,VenueDragPose>|undefined;
// 网页预览以低成本室内补光呈现固定装修；只在带灯具的室内机位启用，不增加云端任务。
const interiorLight=new THREE.AmbientLight("#fff2da",1.6);
const light = new THREE.DirectionalLight("#fff4e3", 2.25);
let frame = 0, timer: ReturnType<typeof setTimeout> | undefined, lastRoom = "", disposed = false, renderPending = true, rebuildPending = true;
let sized = false,textureLoads:Promise<boolean>[]=[];
const walking=ref(false),walkPose=ref({x:0,y:0,height:1.6}),snapLabel=ref(''),toolPosition=ref({left:'50%',top:'50%'});let toolX=0,toolY=0;
const keys=new Set<string>(),velocity=new THREE.Vector3(),guideGroup=new THREE.Group(),assemblyGhost=new THREE.Group();
let lookPointer:{id:number;x:number;y:number}|undefined,yaw=0,pitch=0,lastTick=0,lastPose=0,altPressed=false;
let savedOrbit:{position:THREE.Vector3;target:THREE.Vector3;zoom:number}|undefined;
let cameraMotion:{start:number;position:THREE.Vector3;target:THREE.Vector3;zoom:number;endPosition:THREE.Vector3;endTarget:THREE.Vector3;endZoom:number}|undefined;
let placementPoint:{x:number;y:number;bottom:number}|undefined,ghost:THREE.Mesh|undefined;
let transform:TransformControls|undefined,pointerStart:{x:number;y:number}|undefined;
const transforming=ref(false);
let drag:{
  anchor:VenueObject; items:VenueObject[]; ids:string[]; fixed:VenueObject[];
  room:VenueDocument['room']; snap?:ReturnType<typeof createDragSnap>; lower:number; upper:number;
  pending:boolean; alt:boolean; poses?:VenueDragPose[];
}|undefined;
const selectionBox=new THREE.Box3Helper(new THREE.Box3(),0xf4a75b);
/** 三维操纵器只改变同一米制文档的平面位置、离地高度和转角；拖动期间保留原网格，结束后再重建。 */
/** 吊顶在鸟瞰时隐藏，室内漫游和实际机位显示，避免屋顶挡住整个平面工作区。 */
function syncOverhead(){interiorLight.visible=(walking.value||!!props.camera)&&props.document.objects.some(o=>o.model?.finish==='lamp');for(const object of content.children)if(object.userData.overhead)object.visible=walking.value||!!props.camera;renderPending=true;}
function syncSelection(){
  if(transforming.value)return;
  // 手形工具只平移视角；不选择物品，也不留下可误拖的变换操纵器。
  if(controls)controls.mouseButtons.LEFT=props.panning?THREE.MOUSE.PAN:THREE.MOUSE.ROTATE;
  // 空选择不能匹配同样没有 venueId 的地板或墙网格，否则操纵器会错误附着到建筑。
  transform?.detach();const selectedId=props.selected?.[0],object=selectedId?sceneItems.get(selectedId):undefined;
  selectionBox.visible=!!object&&!props.camera&&!props.placing;
  if(object){selectionBox.box.setFromObject(object);const item=props.document.objects.find(o=>o.id===object.userData.venueId);if(props.editable&&!item?.locked&&!props.camera&&!walking.value&&!props.placing&&!props.panning)transform?.attach(object);}
  if(transform){transform.setMode(props.transformMode||'translate');transform.showX=transform.mode==='translate'&&!props.elevationOnly;transform.showY=true;transform.showZ=transform.mode==='translate'&&!props.elevationOnly;}
  renderPending=true;
}
function selectThree(event:PointerEvent){
  if(!pointerStart||transforming.value||transform?.axis||Math.hypot(event.clientX-pointerStart.x,event.clientY-pointerStart.y)>4||props.camera||walking.value||props.placing||props.panning||event.button!==0)return;
  const rect=renderer!.domElement.getBoundingClientRect(),ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1),camera);
  const hit=ray.intersectObjects(content.children.filter(o=>o.visible&&!o.userData.decorative),true).find(hit=>{let node:THREE.Object3D|null=hit.object;while(node&&!node.userData.venueId)node=node.parent;return !!node;});
  let object:THREE.Object3D|null=hit?.object||null;while(object&&!object.userData.venueId)object=object.parent;
  if(object){
    const id=String(object.userData.venueId);
    // 三维点选与平面一致，拖动前把同组桌椅都交给选区；Alt 允许单独选择一件。
    const group=event.altKey?[]:expandGroups(props.document.objects,[id]).map(item=>item.id).filter(member=>member!==id);
    emit('select',[id,...group]);
  }
}
function setupTransform(){
  transform=new TransformControls(camera,renderer!.domElement);scene.add(transform.getHelper(),selectionBox);selectionBox.visible=false;
  transform.addEventListener('mouseDown',startTransform);
  transform.addEventListener('mouseUp',finishTransform);
  transform.addEventListener('dragging-changed',event=>{if(controls)controls.enabled=!event.value&&!props.camera&&!walking.value;});
  transform.addEventListener('objectChange',()=>{
    if(drag){drag.pending=true;drag.alt=altPressed;}
  });
  renderer!.domElement.addEventListener('pointerdown',event=>{cameraMotion=undefined;renderer!.domElement.focus({preventScroll:true});pointerStart=transform?.axis?undefined:{x:event.clientX,y:event.clientY};});
  renderer!.domElement.addEventListener('pointerup',selectThree);
  renderer!.domElement.addEventListener('pointercancel',()=>{if(drag)transform?.pointerUp(null);});
}

/** 起拖时固定整组选区和吸附参考，拖动中只更新涉及的模型坐标。 */
function startTransform(){
  const {objects,room}=props.document;
  const selected=new Set(props.selected),hidden=new Set(props.hiddenIds);
  const items=objects.filter(item=>selected.has(item.id)&&!item.locked).map(item=>
    item.type==='NAMEPLATE'&&item.bottom===undefined?{...item,bottom:supportHeight(item,objects)}:{...item});
  const anchor=items.find(item=>item.id===transform?.object?.userData.venueId);
  if(!anchor)return;
  cameraMotion=undefined;
  const ids=items.map(item=>item.id),moving=new Set(ids);
  const fixed=objects.filter(item=>!moving.has(item.id)&&!hidden.has(item.id));
  // 整组限制在地面与层高之间，避免移动一件时让同组物品穿进地板。
  drag={anchor,items,ids,fixed,room,
    lower:Math.max(...items.map(item=>-(item.bottom||0))),
    upper:Math.min(...items.map(item=>room.height-item.height-(item.bottom||0))),pending:false,alt:altPressed};
  transforming.value=true;
  emit('begin');
}
function flushTransform(){
  const object=transform?.object;
  if(!drag?.pending||!object)return;
  drag.pending=false;
  const {anchor,items,ids,fixed,room,alt,lower,upper}=drag;
  const axis=transform?.axis,vertical=axis==='Y',dx=object.position.x-anchor.x,dy=object.position.z-anchor.y;
  const tolerance=Math.min(.25,camera.position.distanceTo(object.position)*2*Math.tan(camera.fov*Math.PI/360)/camera.zoom*8/(host.value?.clientHeight||600));
  const snapping=props.snap&&!alt;
  const result=snapping&&!vertical&&transform?.mode==='translate'
    ?(drag.snap??=createDragSnap(items,fixed,room.grid,room))(dx,dy,tolerance)
    :{x:dx,y:dy,guides:[]};
  if(!vertical){if(axis!=='Z')object.position.x=anchor.x+result.x;if(axis!=='X')object.position.z=anchor.y+result.y;}
  let elevation=object.position.y-(anchor.bottom||0),heightLabel='';
  if(vertical&&snapping){
    const moved=items.map(item=>({...item,x:item.x+dx,y:item.y+dy}));
    const snap=snapElevation(moved,fixed,elevation,Math.max(.03,tolerance));
    elevation=snap.delta;heightLabel=snap.label;
  }
  object.position.y=(anchor.bottom||0)+Math.max(lower,Math.min(upper,elevation));
  if(anchor.opening&&snapping&&!vertical){
    const mounted=mountOpening({...anchor,x:object.position.x,y:object.position.z},props.document);
    if(mounted){object.position.x=mounted.x;object.position.z=mounted.y;object.rotation.y=-mounted.rotation*Math.PI/180;}
  }
  showGuides(result.guides,object.position.y);
  if(vertical)snapLabel.value=heightLabel||`离地 ${round(object.position.y)} m`;
  const poses=transformSelection(items,ids,anchor.id,{x:round(object.position.x),y:round(object.position.z),
    rotation:round(-object.rotation.y*180/Math.PI),bottom:round(object.position.y)});
  drag.poses=poses;
  applyPoses(poses);
  emit('transform',poses);
}
function finishTransform(){
  if(!drag)return;
  // 指针可能在下一帧之前释放，先提交最后一个位置，再由父级一次写入文档。
  flushTransform();
  const poses=drag.poses;
  drag=undefined;transforming.value=false;showGuides([]);emit('end');
  if(poses)void nextTick(()=>{
    if(disposed||drag)return;
    restorePoses(new Set(poses.map(item=>item.id)));
    if(rebuildPending)scheduleRebuild();
  });
}
function applyPoses(poses:Iterable<VenueDragPose>){
  let changed=false;
  const selected=props.selected?.[0];
  for(const pose of poses){
    const object=sceneItems.get(pose.id);if(!object)continue;
    object.position.set(pose.x,pose.bottom??object.position.y,pose.y);
    if(pose.rotation!==undefined)object.rotation.y=-pose.rotation*Math.PI/180;
    if(pose.id===selected&&selectionBox.visible)selectionBox.box.setFromObject(object);
    changed=true;
  }
  if(changed)renderPending=true;
}
function restorePoses(ids:ReadonlySet<string>){
  const objects=props.document.objects;
  applyPoses(objects.filter(item=>ids.has(item.id)).map(item=>({id:item.id,x:item.x,y:item.y,rotation:item.rotation,
    bottom:item.bottom??(item.type==='NAMEPLATE'?supportHeight(item,objects):0)})));
}
function clean(group:THREE.Group=content) { group.traverse(node => { if (node instanceof THREE.Mesh || node instanceof THREE.LineSegments || node instanceof THREE.Sprite) { if ("geometry" in node) node.geometry.dispose(); const materials = Array.isArray(node.material) ? node.material : [node.material]; materials.forEach(material => { if ("map" in material) (material.map as THREE.Texture | null)?.dispose(); material.dispose(); }); } }); group.clear(); }
function mesh(geometry: THREE.BufferGeometry, color: string, x: number,y: number,z: number, parent: THREE.Group = content) { const value = new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({ color, roughness:.85 })); value.position.set(x,y,z); value.castShadow=true; value.receiveShadow=true; parent.add(value); return value; }
function box(w:number,h:number,d:number,color:string,x:number,y:number,z:number,parent?:THREE.Group) { return mesh(new THREE.BoxGeometry(w,h,d),color,x,y,z,parent); }
function addTable(group: THREE.Group, object: VenueObject) {
  const {width:w,length:d,height:h,type,color} = object;
  const round = type === "ROUND_TABLE" || object.shape === "cylinder";
  const topHeight = Math.min(h*.25,.055);
  if (round) mesh(new THREE.CylinderGeometry(w/2,w/2,topHeight,48),color,0,h-topHeight/2,0,group).scale.z=d/w;
  else box(w,topHeight,d,color,0,h-topHeight/2,0,group);
  for (const x of [-w*.32,w*.32]) for (const z of [-d*.3,d*.3]) box(.035,h-topHeight,.035,"#48515a",x,(h-topHeight)/2,z,group);
  // 原有自定义颜色作为面料色；默认长桌、圆桌用暖白，签到台用深蓝。
  if (type !== "COFFEE_TABLE") {
    const fabric = color === objectPresets[type].color ? (type === "CHECKIN" ? "#243752" : "#e3d6bd") : color;
    const cloth = mesh(tableclothGeometry(w,d,h,round),fabric,0,0,0,group);
    cloth.material.roughness = .98;
    cloth.material.side = THREE.DoubleSide;
    cloth.receiveShadow = false;
  }
}
function add(o: VenueObject,parent:THREE.Group=content) {
  const group = new THREE.Group(); group.userData.venueId=o.id;group.userData.overhead=o.model?.overhead===true;group.userData.decorative=o.model?.decorative===true;group.position.set(o.x,o.bottom??(o.type==='NAMEPLATE'?supportHeight(o,props.document.objects):0),o.y); group.rotation.y = -o.rotation*Math.PI/180; parent.add(group);
  if(parent===content)sceneItems.set(o.id,group);
  const w=o.width,d=o.length,h=o.height;
  if(o.type==='SCREEN'&&o.screenCurve){
    const outline=screenOutline(o),shape=new THREE.Shape(outline.map(([x,z])=>new THREE.Vector2(x,z)));
    const body=mesh(new THREE.ExtrudeGeometry(shape,{depth:h,bevelEnabled:false}),'#25303e',0,h,0,group);
    body.rotation.x=Math.PI/2;
  }else if(o.model) {
    // 文档只携带经过边界校验的归一化几何，不执行原模型脚本或请求纹理地址。
    const vertices=o.model.vertices.map((value,index)=>value*(index%3===0?w:index%3===1?h:d));
    const geometry=new THREE.BufferGeometry();geometry.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));geometry.setIndex(o.model.indices);geometry.computeVertexNormals();const value=mesh(geometry,o.color,0,0,0,group);
    // 只消费有限内置饰面；未知提示按普通材质处理，不能变成网络地址或着色脚本。
    if(o.model.finish==='stone')value.material.roughness=.22;
    if(o.model.finish==='carpet')value.material.roughness=1;
    if(o.model.finish==='brass'){value.material.roughness=.3;value.material.metalness=.35;}
    if(o.model.finish==='lamp'){value.material.emissive.set(o.color);value.material.emissiveIntensity=.8;}

  } else if ((o.type === "TABLE" || o.type === "CHECKIN" || o.type === "ROUND_TABLE" || o.type === "COFFEE_TABLE") && o.shape !== "ellipsoid") addTable(group,o);
  else if(o.shape==='cylinder') {const value=mesh(new THREE.CylinderGeometry(w/2,w/2,h,32),o.color,0,h/2,0,group);value.scale.z=d/w;}
  else if(o.shape==='ellipsoid') {const value=mesh(new THREE.SphereGeometry(1,24,16),o.color,0,h/2,0,group);value.scale.set(w/2,h/2,d/2);}
  else if(o.type==='SOFA') {box(w,h*.5,d,o.color,0,h*.25,0,group);box(w,h*.5,d*.18,o.color,0,h*.75,d*.41,group);for(const x of [-w*.46,w*.46])box(w*.08,h*.75,d,o.color,x,h*.375,0,group);}
  else if(o.type==='SPEAKER') {box(w,h,d,o.color,0,h/2,0,group);for(const y of [h*.3,h*.7]){const speaker=mesh(new THREE.CylinderGeometry(w*.3,w*.3,.01,24),"#121a24",0,y,-d/2-.005,group);speaker.rotation.x=Math.PI/2;}}
  else if (o.type === "CHAIR") {
    const seat = Math.min(.45,h*.6); box(w,.07,d,o.color,0,seat,0,group); box(w,Math.max(.03,h-seat),.055,o.color,0,seat+(h-seat)/2,d/2-.03,group);
    for(const x of [-w*.38,w*.38]) for(const z of [-d*.38,d*.38]) box(.025,seat,.025,"#53606c",x,seat/2,z,group);
  } else if(o.type === "DOOR" || o.type==='WINDOW') {
    box(.06,h,d,o.color,-w/2+.03,h/2,0,group); box(.06,h,d,o.color,w/2-.03,h/2,0,group); box(w,.06,d,o.color,0,h-.03,0,group);
    if(o.type==='WINDOW')box(w,.06,d,o.color,0,.03,0,group);
    if(o.opening&&o.opening.kind!=='open') {
      const glass=o.type==='WINDOW'||o.opening.kind==='glass',double=o.opening.kind==='double';
      for(let i=0;i<(double?2:1);i++) {
        const hinge=new THREE.Group(),width=(w-.12)/(double?2:1),side=i===0?1:-1;
        hinge.position.x=i===0?-w/2+.06:w/2-.06;hinge.rotation.y=-side*(o.opening.angle||0)*Math.PI/180;group.add(hinge);
        const leaf=box(width,h-.12,.045,glass?'#aac9d5':'#846e58',side*width/2,h/2,0,hinge);
        if(glass){leaf.material.transparent=true;leaf.material.opacity=.3;leaf.material.roughness=.12;leaf.castShadow=false;}
        if(o.type!=='WINDOW')box(.025,.18,.05,'#d5d9df',side*(width-.1),Math.min(1,h/2),-.05,hinge);
      }
    }
  } else if(o.type==='BACKDROP'||o.type==='TRUSS') {
    // 签到墙保留框架、底座和实际占地；灯布使用印刷材质，与发光屏幕分开。
    for(const x of [-w/2+.18,w/2-.18]){box(.16,h,.16,'#b7bfc9',x,h/2,0,group);box(.36,.06,d,'#87919d',x,.03,0,group);}
    box(w,.16,.16,'#b7bfc9',0,h-.08,0,group);
    for(let y=.3;y<h-.2;y+=.5)for(const x of [-w/2+.18,w/2-.18]){const brace=box(.04,.55,.04,'#929eac',x,y,0,group);brace.rotation.z=.38;}
    if(o.type==='BACKDROP')box(w-.3,h-.25,.025,o.color,0,h/2,-d/2+.03,group);
  } else if(o.type==='SCREEN') {
    box(w,h,d,'#25303e',0,h/2,0,group);
  } else if(o.type === "NAMEPLATE") {
    // 旧桌签按完整支撑面推导初始离地值；显式高度始终优先，避免手动升降后重复加桌高。
    const bottom=0;box(w,h,d,o.color,0,h/2,0,group);
    const canvas=document.createElement("canvas"); canvas.width=512; canvas.height=192; const ctx=canvas.getContext("2d"); if(ctx) { ctx.fillStyle=o.color; ctx.fillRect(0,0,512,192); ctx.fillStyle="#172638"; ctx.font="bold 64px sans-serif"; ctx.textAlign="center"; ctx.textBaseline="middle"; ctx.fillText(o.label,256,96,480); const texture=new THREE.CanvasTexture(canvas), plane=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide})); plane.position.set(0,bottom+h/2,-d/2-.001); group.add(plane); }
  } else box(w,h,d,o.color,0,h/2,0,group);
  if(o.visual&&props.visuals?.[o.visual.assetId])addVisual(group,o,props.visuals[o.visual.assetId]!);
}
/** 主视觉沿屏体弧线贴合。部分宽度用于完整显示，保持半径和屏幕正面方向。 */
function curvedScreenFace(object:VenueObject,span:number,height:number){
  const arc=screenArc(object.width,object.screenCurve??0,span),vertices:number[]=[],uv:number[]=[],indices:number[]=[];
  for(const [index,[x,z]] of arc.entries()){
    const u=1-index/(arc.length-1),depth=z-object.length/2-.016;
    vertices.push(x,-height/2,depth,x,height/2,depth);uv.push(u,0,u,1);
    if(index){const left=2*(index-1);indices.push(left,left+1,left+3,left,left+3,left+2);}
  }
  const face=new THREE.BufferGeometry();
  face.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  face.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  face.setIndex(indices);face.computeVertexNormals();
  return face;
}
/** 主视觉来自已授权的图片接口；完整显示和铺满裁剪使用同一套尺寸规则。 */
function addVisual(group:THREE.Group,o:VenueObject,url:string){
  let complete!:(ok:boolean)=>void;textureLoads.push(new Promise<boolean>(resolve=>{complete=resolve;}));
  const screen=o.type==='SCREEN',curved=screen&&!!o.screenCurve;
  const w=screen?screenArcLength(o.width,o.screenCurve??0)*.98:o.width-.3,h=screen?o.height*.97:o.height-.25;
  const texture=new THREE.TextureLoader().load(url,()=>{
    if(disposed||!group.parent){texture.dispose();complete(false);return;}
    texture.colorSpace=THREE.SRGBColorSpace;
    const image=texture.image as HTMLImageElement,ratio=image.width/image.height,target=w/h;
    if(o.visual?.fit==='cover') {texture.repeat.set(Math.min(1,target/ratio),Math.min(1,ratio/target));texture.offset.set((1-texture.repeat.x)/2,(1-texture.repeat.y)/2);}
    else {
      const widthScale=Math.min(1,ratio/target),heightScale=Math.min(1,target/ratio);
      if(curved){
        plane.geometry.dispose();
        plane.geometry=curvedScreenFace(o,.98*widthScale,h*heightScale);
      }else plane.scale.set(widthScale,heightScale,1);
    }
    // 人眼预览的画布镜像校正坐标手性；同步反向补偿UV，防止主视觉文字被镜像。
    if(props.camera){texture.offset.x+=texture.repeat.x;texture.repeat.x*=-1;}
    texture.needsUpdate=true;renderPending=true;complete(true);
  },undefined,()=>complete(false));
  const material=new THREE.MeshStandardMaterial({map:texture,roughness:o.type==='SCREEN'?.3:.95,side:THREE.FrontSide});
  if(o.type==='SCREEN'){material.emissive.set('#ffffff');material.emissiveMap=texture;material.emissiveIntensity=o.visual?.brightness??1;}
  const plane=new THREE.Mesh(curved?curvedScreenFace(o,.98,h):new THREE.PlaneGeometry(w,h),material);
  if(!curved)plane.rotation.y=Math.PI;
  plane.position.set(0,o.height/2,curved?0:-o.length/2-.008);group.add(plane);
}
/** 三维按描出的轮廓挤出地台，墙体只在保存的墙段上生成，门洞和凹角不会被矩形填满。 */
function buildRoom() {
  const {width:w,length:l,height:h,geometry} = props.document.room;
  // 工作台深色主题不改变场地材质，避免同一方案随员工主题产生不同预览。
  const floorColor = props.document.room.appearance?.floor||"#b6a999", wallColor = props.document.room.appearance?.wall||"#e6dfd2";
  if (!geometry) {
    box(w,.12,l,floorColor,w/2,-.06,l/2).castShadow=false;
    box(w,h,.12,wallColor,w/2,h/2,0); box(.12,h,l,wallColor,0,h/2,l/2);
    return;
  }
  const outline = new THREE.Shape(geometry.outline.map(p=>new THREE.Vector2(p.x,-p.y)));
  const floor = mesh(new THREE.ExtrudeGeometry(outline,{depth:.12,bevelEnabled:false}),floorColor,0,-.12,0);
  floor.rotation.x=-Math.PI/2;
  floor.castShadow=false;
  if(props.camera) {
    const ceiling=mesh(new THREE.ShapeGeometry(outline),wallColor,0,h,0);ceiling.rotation.x=-Math.PI/2;ceiling.material.side=THREE.DoubleSide;
  }
  // 剖切只改变观察方式，文档和完整墙体的实测高度保持原值。
  const wallHeight = (cutaway.value||props.isolated) ? Math.min(h,.55) : h;
  for (const {start,end,thickness} of geometry.walls) {
    for(const section of wallSections({start,end,thickness},props.document.objects,wallHeight)){
      const wall=box(section.width,section.height,thickness,wallColor,section.x,section.bottom+section.height/2,section.y);wall.rotation.y=-section.angle;
    }
  }
}
function framing() {
  const {width,length,height,geometry}=props.document.room;
  if (!geometry) return {x:width/2,z:length/2,span:Math.max(width,length,height)};
  const xs=geometry.outline.map(p=>p.x), zs=geometry.outline.map(p=>p.y);
  const minX=Math.min(...xs), maxX=Math.max(...xs), minZ=Math.min(...zs), maxZ=Math.max(...zs);
  return {x:(minX+maxX)/2,z:(minZ+maxZ)/2,span:Math.max(maxX-minX,maxZ-minZ,height,1)};
}
function rebuild(force=false) {
  if (!renderer || disposed) return;
  // 隐藏或拖动时暂存重建请求，避免遍历、销毁和重建仍在交互的全部模型。
  if((!force&&!props.active)||transforming.value||props.dragPoses?.size){rebuildPending=true;return;}
  rebuildPending=false;
  if(timer){clearTimeout(timer);timer=undefined;}
  renderer.setClearColor("#aeb5bf");
  textureLoads=[];sceneItems.clear();clean(); buildRoom();
  const hidden=new Set(props.hiddenIds);
  props.document.objects.filter(o=>!hidden.has(o.id)&&[o.x,o.y,o.width,o.length,o.height,o.rotation].every(Number.isFinite) && o.width>0 && o.length>0 && o.height>0).forEach(o=>add(o));
  const generation=++textureGeneration;textureBusy.value=textureLoads.length>0;textureError.value='';
  void Promise.all(textureLoads).then(values=>{if(generation===textureGeneration&&!disposed){textureBusy.value=false;textureError.value=values.some(ok=>!ok)?'主视觉尚未完整加载，请重新读取素材后再导出。':'';}});
  const {x,z,span}=framing(), h=props.document.room.height;
  light.target.position.set(x,0,z);
  light.position.set(x-span*.45,span*1.5,z-span*.65);
  Object.assign(light.shadow.camera,{left:-span,right:span,top:span,bottom:-span,far:span*4});
  light.shadow.camera.updateProjectionMatrix();
  light.shadow.normalBias = Math.max(.005,span*.0006);
  light.shadow.needsUpdate = true;
  light.color.set(props.document.room.appearance?.light==='daylight'?'#d6eaff':props.document.room.appearance?.light==='neutral'?'#ffffff':'#fff4e3');
  syncOverhead();syncSelection();
  renderPending=true;
  const room=`${x}:${z}:${span}:${h}`;
  if(lastRoom!==room) { lastRoom=room; fit(); }
}
function scheduleRebuild(){
  rebuildPending=true;
  if(!props.active||timer)return;
  timer=setTimeout(()=>{timer=undefined;rebuild();},90);
}
function fit() {
  if(props.camera){applyCamera();return;}
  walking.value=false;keys.clear();velocity.set(0,0,0);camera.fov=45;if(controls)controls.enabled=true;
  const {x,z}=framing(), {width,length,height,geometry}=props.document.room;
  const ground = geometry?.outline ?? [{x:0,y:0},{x:width,y:0},{x:width,y:length},{x:0,y:length}];
  const top = cutaway.value && geometry ? Math.max(.55,...props.document.objects.map(o=>o.height)) : height;
  const target = new THREE.Vector3(x,top/2,z);
  const direction = new THREE.Vector3(.68,.9,.86).normalize();
  const right = new THREE.Vector3().crossVectors(camera.up,direction).normalize();
  const up = new THREE.Vector3().crossVectors(direction,right);
  const vertical = Math.tan(THREE.MathUtils.degToRad(camera.fov/2)), horizontal = vertical*camera.aspect;
  let distance = 1;
  // 依据真实画布宽高比把轮廓和墙高投影到镜头内，窄窗口与 4K 导出保留相同边距。
  for (const point of ground) for (const y of [-.12,top]) {
    const offset = new THREE.Vector3(point.x,y,point.y).sub(target);
    const padding = Math.max(Math.abs(offset.dot(right))/horizontal,Math.abs(offset.dot(up))/vertical)*1.15;
    distance = Math.max(distance,offset.dot(direction)+padding);
  }
  fittedDistance=distance;if(controls){controls.maxDistance=distance/MIN_VIEW_SCALE;controls.minDistance=Math.max(.5,distance/MAX_VIEW_SCALE);}
  moveCamera(target.clone().addScaledVector(direction,distance),target,1);
  controls?.update();
}
/** 相机坐标与提交值一致，采用云端20mm镜头；手动机位下禁止轨道旋转悄悄改变取景。 */
// 显示真实投影倍率，禁止另行累乘数字；动画期间同样从当前相机取值。
function syncPreviewScale(){
  if(!controls||props.camera||walking.value)return;
  const radius=Math.max(.01,camera.position.distanceTo(controls.target));
  previewScale.value=fittedDistance/radius*camera.zoom;
}
function zoom(factor:number,absolute=false){
  if(!controls||props.camera)return;if(walking.value){moveWalk(factor>1?'KeyW':'KeyS',.35);return;}
  const current=fittedDistance/Math.max(.01,camera.position.distanceTo(controls.target))*camera.zoom;
  const pending=cameraMotion?fittedDistance/cameraMotion.endPosition.distanceTo(cameraMotion.endTarget)*cameraMotion.endZoom:current;
  const desired=absolute?current*factor:nextZoomScale(current,pending,factor);
  const pose=advanceOrbit(camera.position,controls.target,camera.zoom,fittedDistance,desired/current);
  moveCamera(new THREE.Vector3(pose.position.x,pose.position.y,pose.position.z),new THREE.Vector3(pose.target.x,pose.target.y,pose.target.z),pose.zoom);
}
/** 滑杆直接定位到实际倍率，不受上一段尚未结束的动画目标影响。 */
function setScale(value:number){
  if(!controls)return;const current=fittedDistance/Math.max(.01,camera.position.distanceTo(controls.target))*camera.zoom;
  zoom(value/current,true);
}
function applyCamera() {
  const c=props.camera;if(!c)return;cameraMotion=undefined;walking.value=false;keys.clear();velocity.set(0,0,0);
  if(controls)controls.enabled=false;
  camera.zoom=1;camera.fov=THREE.MathUtils.radToDeg(2*Math.atan(36/(2*20*camera.aspect)));
  camera.position.set(c.x,c.eyeHeight,c.y);camera.lookAt(c.targetX,c.eyeHeight+.25,c.targetY);
  syncClipping();renderPending=true;
}
/** 深度精度随观察距离分配，避免毫米级装修表面在鸟瞰旋转时互相覆盖闪烁。 */
function syncClipping(){
  const {x,z,span}=framing(),radius=controls?camera.position.distanceTo(controls.target):1;
  camera.near=(props.camera||walking.value) ? .03 : Math.max(.02,Math.min(.5,radius*.01));
  camera.far=Math.max(100,camera.position.distanceTo(new THREE.Vector3(x,props.document.room.height/2,z))+span*2);
  camera.updateProjectionMatrix();
}
// 屏幕预览和 4K 导出使用相同的色调和投影；只在文档改动时更新阴影贴图。
function configureRendering(target: THREE.WebGLRenderer) {
  target.toneMapping = THREE.ACESFilmicToneMapping;
  target.shadowMap.enabled = true;
  target.shadowMap.type = THREE.PCFShadowMap;
}
/** 镜头补间与步行速度按真实时间计算；失焦立即清键，避免切到表单后相机继续走。 */
function moveCamera(position:THREE.Vector3,target:THREE.Vector3,zoom=camera.zoom){
  if(!controls)return;
  if(!sized||matchMedia('(prefers-reduced-motion: reduce)').matches){camera.position.copy(position);controls.target.copy(target);camera.zoom=zoom;syncClipping();controls.update();syncPreviewScale();renderPending=true;return;}
  cameraMotion={start:performance.now(),position:camera.position.clone(),target:controls.target.clone(),zoom:camera.zoom,endPosition:position,endTarget:target,endZoom:zoom};
}
function showGuides(guides:SnapGuide[],height=.03){
  for(const child of guideGroup.children){const line=child as THREE.Line;line.geometry.dispose();(line.material as THREE.Material).dispose();}guideGroup.clear();
  for(const g of guides){const geometry=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(g.from[0],height+.03,g.from[1]),new THREE.Vector3(g.to[0],height+.03,g.to[1])]);guideGroup.add(new THREE.Line(geometry,new THREE.LineBasicMaterial({color:'#b74f37',depthTest:false})));}
  snapLabel.value=guides.map(g=>g.label).join(' · ');renderPending=true;
}
function enterWalk(point?:THREE.Vector3){
  if(props.camera||props.miniature||!controls)return;
  if(!walking.value)savedOrbit={position:camera.position.clone(),target:controls.target.clone(),zoom:camera.zoom};
  walking.value=true;controls.enabled=false;cameraMotion=undefined;keys.clear();velocity.set(0,0,0);
  camera.zoom=1;
  const {x,z}=framing(),height=Math.min(1.6,Math.max(.2,props.document.room.height-.1)),position=point?new THREE.Vector3(point.x,height,point.z):new THREE.Vector3(x,height,z+Math.min(3,props.document.room.length*.3));
  camera.position.copy(position);camera.lookAt(x,height,z);const angles=new THREE.Euler().setFromQuaternion(camera.quaternion,'YXZ');yaw=angles.y;pitch=angles.x;
  syncOverhead();syncSelection();renderer?.domElement.focus({preventScroll:true});updateWalkPose();renderPending=true;
}
function leaveWalk(){walking.value=false;keys.clear();velocity.set(0,0,0);lookPointer=undefined;if(controls)controls.enabled=!props.camera;if(savedOrbit)moveCamera(savedOrbit.position,savedOrbit.target,savedOrbit.zoom);syncOverhead();syncSelection();}
function updateWalkPose(){walkPose.value={x:round(camera.position.x),y:round(camera.position.z),height:round(camera.position.y)};}
function moveWalk(code:string,distance:number){
  const forward=new THREE.Vector3(-Math.sin(yaw),0,-Math.cos(yaw)),right=new THREE.Vector3(Math.cos(yaw),0,-Math.sin(yaw));
  if(code==='KeyW'||code==='ArrowUp')camera.position.addScaledVector(forward,distance);
  if(code==='KeyS'||code==='ArrowDown')camera.position.addScaledVector(forward,-distance);
  if(code==='KeyD'||code==='ArrowRight')camera.position.addScaledVector(right,distance);
  if(code==='KeyA'||code==='ArrowLeft')camera.position.addScaledVector(right,-distance);
  if(code==='KeyE')camera.position.y+=distance;if(code==='KeyQ')camera.position.y-=distance;
  camera.position.y=Math.max(.05,Math.min(props.document.room.height-.05,camera.position.y));updateWalkPose();renderPending=true;
}
function walkKey(event:KeyboardEvent){
  altPressed=event.altKey;
  if(!walking.value)return;
  if(event.key==='Escape'){event.preventDefault();event.stopPropagation();leaveWalk();return;}
  // 漫游时隔离删除、旋转等编辑快捷键；保存与切换/聚焦仍可交给工作页处理。
  if(!event.ctrlKey&&!event.metaKey&&!['1','3','f','F'].includes(event.key))event.stopPropagation();
  if(['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','ShiftLeft','ShiftRight','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.code)){
    event.preventDefault();event.stopPropagation();if(event.type==='keydown')keys.add(event.code);else keys.delete(event.code);
  }
}
function trackAlt(event:KeyboardEvent){altPressed=event.altKey;}
// 捕获滚轮避免双重处理；OrbitControls仍保留触摸屏的原生双指缩放。
function walkWheel(event:WheelEvent){
  if(props.camera||!controls)return;
  // 轨道与近距离统一由此处缩放，禁止OrbitControls再处理同一个滚轮事件。
  event.preventDefault();event.stopImmediatePropagation();if(!event.deltaY)return;
  if(walking.value){moveWalk(event.deltaY<0?'KeyW':'KeyS',.35);return;}
  zoom(wheelZoomFactor(event));
}
function walkHere(event:MouseEvent){if(props.camera||props.miniature||props.placing||transforming.value||transform?.axis)return;const hit=pointerRay(event as PointerEvent).intersectObjects(content.children.filter(o=>o.visible&&!o.userData.decorative),true).find(hit=>{let o:THREE.Object3D|null=hit.object;while(o&&!o.userData.venueId)o=o.parent;return !!o;});if(hit){let o:THREE.Object3D|null=hit.object;while(o&&!o.userData.venueId)o=o.parent;if(o){emit('select',[String(o.userData.venueId)]);focus(String(o.userData.venueId));return;}}const point=pointerRay(event as PointerEvent).ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0),0),new THREE.Vector3());if(point)enterWalk(point);}
function loseFocus(){keys.clear();velocity.set(0,0,0);altPressed=false;lookPointer=undefined;}
function lookStart(event:PointerEvent){if(!walking.value||event.button!==0&&event.button!==2)return;event.preventDefault();lookPointer={id:event.pointerId,x:event.clientX,y:event.clientY};renderer?.domElement.setPointerCapture(event.pointerId);}
function lookMove(event:PointerEvent){
  if(lookPointer?.id===event.pointerId){yaw-=(event.clientX-lookPointer.x)*.004;pitch=Math.max(-1.5,Math.min(1.5,pitch-(event.clientY-lookPointer.y)*.004));camera.quaternion.setFromEuler(new THREE.Euler(pitch,yaw,0,'YXZ'));lookPointer={id:event.pointerId,x:event.clientX,y:event.clientY};renderPending=true;}
  if(props.placing&&!walking.value)previewPlacement(event);
}
function lookEnd(event:PointerEvent){if(lookPointer?.id===event.pointerId){lookPointer=undefined;if(renderer?.domElement.hasPointerCapture(event.pointerId))renderer.domElement.releasePointerCapture(event.pointerId);}if(props.placing&&props.editable&&event.button===0&&pointerStart&&Math.hypot(event.clientX-pointerStart.x,event.clientY-pointerStart.y)<4){previewPlacement(event);if(placementPoint)emit('place',placementPoint.x,placementPoint.y,placementPoint.bottom,event.shiftKey);}}
function pointerRay(event:PointerEvent){const rect=renderer!.domElement.getBoundingClientRect(),ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1),camera);return ray;}
/** 三维直接放置到地面或完整容纳物品的桌台；墙面吸附与二维使用同一规则。 */
function previewPlacement(event:PointerEvent){
  const item=props.placing;if(!item||!renderer)return;const ray=pointerRay(event),points=[0,...new Set(props.document.objects.filter(o=>!props.hiddenIds?.includes(o.id)).filter(o=>['TABLE','ROUND_TABLE','COFFEE_TABLE','CHECKIN','STAGE'].includes(o.type)).map(o=>(o.bottom||0)+o.height))];
  const candidates=points.flatMap(bottom=>{const p=ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0),-bottom),new THREE.Vector3());if(!p)return [];if(bottom>0&&(!props.snap||event.altKey||Math.abs(supportHeight({...item,x:p.x,y:p.z},props.document.objects.filter(o=>!props.hiddenIds?.includes(o.id)))-bottom)>.001))return [];return [{p,bottom,distance:ray.ray.origin.distanceTo(p)}];}).sort((a,b)=>a.distance-b.distance);
  const hit=candidates[0];if(!hit){placementPoint=undefined;if(ghost)ghost.visible=false;return;}
  const result=props.snap&&!event.altKey?snapDrag([item],props.document.objects.filter(o=>!props.hiddenIds?.includes(o.id)),hit.p.x-item.x,hit.p.z-item.y,props.document.room.grid,.12,props.document.room):{x:hit.p.x-item.x,y:hit.p.z-item.y,guides:[]};
  placementPoint={x:round(item.x+result.x),y:round(item.y+result.y),bottom:item.bottom??hit.bottom};
  showPlacement(placementPoint);emit('previewPlace',placementPoint);showGuides(result.guides,placementPoint.bottom);renderPending=true;
}
/** 待放物品的参数和光标位置也驱动三维小窗；取消工具时一起清除，不生成业务物品。 */
function showPlacement(pose:{x:number;y:number;bottom:number}){
  const item=props.placing;if(!item)return;placementPoint={...pose,bottom:item.bottom??pose.bottom};
  if(props.placingItems?.length){if(ghost)ghost.visible=false;assemblyGhost.visible=true;assemblyGhost.position.set(placementPoint.x,placementPoint.bottom,placementPoint.y);assemblyGhost.rotation.y=-item.rotation*Math.PI/180;renderPending=true;return;}assemblyGhost.visible=false;
  if(!ghost){ghost=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial({color:'#a38f70',transparent:true,opacity:.45,depthWrite:false}));scene.add(ghost);}(ghost.material as THREE.MeshBasicMaterial).color.set(item.color);ghost.visible=true;ghost.scale.set(item.width,item.height,item.length);ghost.position.set(placementPoint.x,placementPoint.bottom+item.height/2,placementPoint.y);ghost.rotation.y=-item.rotation*Math.PI/180;renderPending=true;
}
/** 组合的预览成员共用一个透明父组，转动和移位不重建整场景。 */
function buildAssemblyGhost(){
  clean(assemblyGhost);for(const item of props.placingItems||[])add(item,assemblyGhost);
  assemblyGhost.traverse(node=>{if(node instanceof THREE.Mesh){node.castShadow=false;node.receiveShadow=false;for(const material of Array.isArray(node.material)?node.material:[node.material]){material.transparent=true;material.opacity=.45;material.depthWrite=false;}}});
  assemblyGhost.visible=!!props.placing&&!!props.placingItems?.length;if(placementPoint)showPlacement(placementPoint);renderPending=true;
}
/** 选中物品的操作条跟随投影位置；F 和双击聚焦物品，地面双击仍进入步行观察。 */
function focus(id?:string){
  if(!controls||props.camera)return;if(walking.value)leaveWalk();
  const ids=id?[id]:props.selected||[],box=new THREE.Box3();
  content.children.filter(o=>ids.includes(String(o.userData.venueId))).forEach(o=>box.union(new THREE.Box3().setFromObject(o)));if(box.isEmpty())return;
  const center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3()),distance=Math.max(.8,Math.max(size.x,size.y,size.z)*1.8/(Math.tan(camera.fov*Math.PI/360)*Math.min(1,camera.aspect)));
  const direction=camera.position.clone().sub(controls.target).normalize();moveCamera(center.clone().addScaledVector(direction,distance),center,1);
}
function dragPreview(event:DragEvent){previewPlacement(event as unknown as PointerEvent);}
function dropAt(event:DragEvent){previewPlacement(event as unknown as PointerEvent);if(placementPoint)emit('place',placementPoint.x,placementPoint.y,placementPoint.bottom,event.shiftKey);}
function positionTools(){
  const selected=props.selected?.[0];
  if(!selected||!props.editable||!host.value||transforming.value)return;
  const object=sceneItems.get(selected);if(!object)return;
  const box=new THREE.Box3().setFromObject(object),point=box.getCenter(new THREE.Vector3());point.y=box.max.y;point.project(camera);
  const x=Math.max(152,Math.min(host.value.clientWidth-152,(point.x+1)/2*host.value.clientWidth)),y=Math.max(52,Math.min(host.value.clientHeight-12,(1-point.y)/2*host.value.clientHeight-20));
  if(Math.abs(x-toolX)>.5||Math.abs(y-toolY)>.5){toolX=x;toolY=y;toolPosition.value={left:x+'px',top:y+'px'};}
}
function animate(now=performance.now()) {
  frame=0;
  if(disposed||!props.active)return;
  frame=requestAnimationFrame(animate);const dt=Math.min(.05,(now-(lastTick||now))/1000);lastTick=now;
  // 平面编辑优先占用当前帧；小窗在松手后同步最终位置，完整三维与分屏仍实时更新。
  if(!renderer||document.visibilityState==='hidden'||(props.miniature&&props.dragPoses?.size))return;
  flushTransform();
  if(cameraMotion&&controls){const t=Math.min(1,(now-cameraMotion.start)/240),eased=1-(1-t)**3;camera.position.lerpVectors(cameraMotion.position,cameraMotion.endPosition,eased);controls.target.lerpVectors(cameraMotion.target,cameraMotion.endTarget,eased);camera.zoom=THREE.MathUtils.lerp(cameraMotion.zoom,cameraMotion.endZoom,eased);controls.update();syncPreviewScale();renderPending=true;if(t===1)cameraMotion=undefined;}
  if(walking.value){
    const desired=new THREE.Vector3(Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft')),Number(keys.has('KeyE'))-Number(keys.has('KeyQ')),Number(keys.has('KeyS')||keys.has('ArrowDown'))-Number(keys.has('KeyW')||keys.has('ArrowUp')));
    if(desired.lengthSq()>0)desired.normalize().multiplyScalar(keys.has('ShiftLeft')||keys.has('ShiftRight')?5:1.8);
    velocity.lerp(desired,1-Math.exp(-14*dt));
    if(velocity.lengthSq()>.0001){const local=velocity.clone().applyAxisAngle(new THREE.Vector3(0,1,0),yaw).multiplyScalar(dt);camera.position.add(local);camera.position.y=Math.max(.05,Math.min(props.document.room.height-.05,camera.position.y));renderPending=true;if(now-lastPose>100){updateWalkPose();lastPose=now;}}
  }
  const changed=props.camera||walking.value?false:controls?.update();if(changed||renderPending){syncClipping();renderer.render(scene,camera);positionTools();renderPending=false;}
}
function lost(event: Event) { event.preventDefault(); error.value="三维画布暂时不可用，可继续二维编辑。关闭再开启三维可重新载入。"; }
/** 离屏画布单独渲染 4K，不截取屏幕像素，也不改变当前视角、交互画布或设备像素比。 */
async function exportImage() {
  if(!renderer || exporting.value)return;exporting.value=true;exportError.value='';
  // 在截取画布前记录当前视图，后续切换视图不会改变这张图的文件名。
  const variant=cutaway.value && props.document.room.geometry ? "剖切布置图" : "完整墙体预览";
  const filename=`${props.document.name}-${variant}.png`;
  const operation=progress?.start('导出三维图',['读取素材','渲染4K画面','编码PNG']);
  let output:THREE.WebGLRenderer|undefined;
  try{
    await operation?.step(0);if(assetsMissing.value)throw new Error('主视觉尚未读取，请等待素材加载或重新读取后再导出。');
    rebuild(true);
    if((await Promise.all(textureLoads)).some(ok=>!ok))throw new Error('主视觉尚未完整读取，请重试导出。');
    selectionBox.visible=false;guideGroup.visible=false;if(ghost)ghost.visible=false;assemblyGhost.visible=false;if(transform)transform.getHelper().visible=false;
    const size=venueExportSize(host.value?.clientWidth||0,host.value?.clientHeight||0),context=renderer.getContext();
    const maximum=Math.min(renderer.capabilities.maxTextureSize,context.getParameter(context.MAX_RENDERBUFFER_SIZE));
    if(Math.max(size.width,size.height)>maximum)throw new Error('当前设备不支持 4K 三维导出，请换用支持 4K 的设备；平面图可使用 SVG。');
    await operation?.step(1);output=new THREE.WebGLRenderer({antialias:true,alpha:false});configureRendering(output);output.setPixelRatio(1);output.setSize(size.width,size.height,false);
    output.setClearColor(renderer.getClearColor(new THREE.Color()),renderer.getClearAlpha());
    const exportCamera=camera.clone();exportCamera.aspect=size.width/size.height;exportCamera.updateProjectionMatrix();
    output.render(scene,exportCamera);
    light.shadow.needsUpdate = true;
    const outputContext=output.getContext();
    if(outputContext.isContextLost()||outputContext.drawingBufferWidth!==size.width||outputContext.drawingBufferHeight!==size.height)throw new Error('当前设备无法完成 4K 三维渲染，请释放图形内存后重试。');
    await operation?.step(2);const blob=await canvasPng(output.domElement);
    if(!disposed){downloadBlob(filename,blob);operation?.finish('4K 图片已交给浏览器下载');}
  }catch(cause){if(!disposed){exportError.value=cause instanceof Error?cause.message:'超高清三维图生成失败，请重试。';operation?.fail(exportError.value);}}
  finally{output?.dispose();output?.forceContextLoss();if(transform)transform.getHelper().visible=true;guideGroup.visible=true;if(props.placing&&placementPoint)showPlacement(placementPoint);syncSelection();exporting.value=false;}
}
/** Teleport 重新挂载后即使尺寸相同也重绘，避免静止场景的画布缓冲区被清空后一直留白。 */
function resizePreview(){
  if(!props.active||!host.value||!renderer)return;const w=host.value.clientWidth,h=host.value.clientHeight;if(!w||!h)return;
  renderer.setSize(w,h);camera.aspect=w/h;syncClipping();renderPending=true;
  if(props.camera)applyCamera();if(!sized){sized=true;fit();}
}
// 分屏和全屏只更新投影宽高比；保留员工已经旋转、平移的观察角度。
onMounted(() => { try { renderer=new THREE.WebGLRenderer({antialias:true,alpha:false}); configureRendering(renderer); renderer.setPixelRatio(Math.min(devicePixelRatio,2)); renderer.setClearColor("#f5f7f9"); renderer.domElement.setAttribute("aria-label","场地三维同步预览，可拖动旋转、滚轮缩放、右键平移"); renderer.domElement.setAttribute("role","img"); host.value!.appendChild(renderer.domElement); renderer.domElement.addEventListener("webglcontextlost",lost); controls=new OrbitControls(camera,renderer.domElement); controls.enableDamping=true;controls.zoomToCursor=true;controls.minDistance=.5;controls.maxDistance=1000; controls.addEventListener("change",()=>{renderPending=true;syncPreviewScale();}); controls.maxPolarAngle=Math.PI/2-.02; scene.add(new THREE.HemisphereLight("#e4eeff","#92836e",1.4)); light.castShadow=true; light.shadow.mapSize.set(2048,2048); light.shadow.autoUpdate=false; light.shadow.bias=-.0001; scene.add(light,light.target,interiorLight,content,guideGroup,assemblyGhost); observer=new ResizeObserver(resizePreview); observer.observe(host.value!);setupTransform();
  const canvas=renderer.domElement;canvas.tabIndex=0;canvas.addEventListener('keydown',walkKey);canvas.addEventListener('keyup',walkKey);canvas.addEventListener('blur',loseFocus);window.addEventListener('blur',loseFocus);window.addEventListener('keydown',trackAlt);window.addEventListener('keyup',trackAlt);
  canvas.addEventListener('pointerdown',lookStart);canvas.addEventListener('pointermove',lookMove);canvas.addEventListener('pointerup',lookEnd);canvas.addEventListener('pointercancel',loseFocus);canvas.addEventListener('contextmenu',e=>e.preventDefault());canvas.addEventListener('wheel',walkWheel,{passive:false,capture:true});canvas.addEventListener('dblclick',walkHere);
  rebuild(); animate(); } catch { error.value="此浏览器未提供可用的 WebGL。二维编辑和方案保存仍可使用，请在支持三维的浏览器中预览。"; } });
watch(cutaway,()=>{ rebuild(); if(props.active)fit(); });
watch(()=>props.camera,()=>{cutaway.value=false;rebuild();if(props.active)fit();},{deep:true});
// 频繁的拖动坐标从轻量预览入口同步。正式文档修改才安排整场重建。
watch(()=>props.document,scheduleRebuild,{deep:true});
watch(()=>props.dragPoses,poses=>{
  if(transforming.value)return;
  if(props.active&&poses?.size){
    displayedPreview=poses;
    if(!props.miniature)applyPoses(poses.values());
  }else if(!poses?.size){
    if(displayedPreview)restorePoses(new Set(displayedPreview.keys()));
    displayedPreview=undefined;
    if(rebuildPending)scheduleRebuild();
  }
});
watch(()=>props.active,active=>{
  if(!active){
    if(drag)transform?.pointerUp(null);
    cancelAnimationFrame(frame);frame=0;lastTick=0;
    loseFocus();
    return;
  }
  if(!renderer||disposed)return;
  if(rebuildPending)rebuild();
  if(props.dragPoses?.size){
    displayedPreview=props.dragPoses;
    if(!props.miniature)applyPoses(displayedPreview.values());
  }
  resizePreview();
  if(!frame)frame=requestAnimationFrame(animate);
},{flush:'post'});
watch(()=>props.visuals,()=>rebuild(),{deep:true});
watch(()=>props.placing,value=>{syncSelection();if(value&&walking.value)leaveWalk();if(value&&placementPoint){showPlacement(placementPoint);return;}if(ghost)ghost.visible=false;assemblyGhost.visible=false;placementPoint=undefined;showGuides([]);});
watch(()=>props.placingItems,buildAssemblyGhost,{immediate:true});
watch(()=>[props.hiddenIds,props.isolated],()=>rebuild(),{deep:true});
watch(()=>props.placementPose,value=>{if(value&&props.placing)showPlacement(value);},{deep:true});
watch(()=>props.miniature,async value=>{if(value&&walking.value)leaveWalk();await nextTick();if(!disposed){resizePreview();if(value)fit();}},{flush:'post'});
watch(()=>[props.selected,props.editable,props.transformMode,props.elevationOnly,props.panning],syncSelection,{deep:true});
onBeforeUnmount(()=> { disposed=true;window.removeEventListener('blur',loseFocus);window.removeEventListener('keydown',trackAlt);window.removeEventListener('keyup',trackAlt);showGuides([]);ghost?.geometry.dispose();(ghost?.material as THREE.Material|undefined)?.dispose(); if(timer) clearTimeout(timer); cancelAnimationFrame(frame); observer?.disconnect(); controls?.dispose();transform?.dispose();selectionBox.geometry.dispose();(Array.isArray(selectionBox.material)?selectionBox.material:[selectionBox.material]).forEach(m=>m.dispose()); light.shadow.dispose();clean(assemblyGhost); clean(); renderer?.domElement.removeEventListener("webglcontextlost",lost); renderer?.dispose(); renderer?.forceContextLoss(); });
// 工作台把导出动作集中到检查导出区，仍复用本组件的真实离屏渲染与失败恢复。
defineExpose({exportImage,fit,zoom,setScale,focus,dragPreview,dropAt,scale:previewScale});
</script>
<template><section class="venue-three" :class="{'camera-view':props.camera}"><div class="three-heading"><strong>{{ $t(props.miniature?'3D视图（鸟瞰）':props.camera?'当前机位预览':'三维同步预览') }}</strong><span v-if="document.room.geometry" class="three-mode">{{ $t(isolated?"隔离低墙":cutaway?"剖切":"完整墙体") }} · {{ document.room.height }} m</span><div><button v-if="!miniature&&!props.camera" type="button" :aria-pressed="walking" aria-label="自由漫游" @click="walking?leaveWalk():enterWalk()">{{ walking?'退出漫游':'自由漫游' }}</button><button type="button" @click="emit('fullscreen')">{{ $t(props.miniature?'切换至3D':'全屏三维') }}</button><button v-if="exportable!==false" type="button" :aria-label="$t('导出三维图（4K）')" :disabled="!!error||exporting" @click="exportImage">{{ exporting?$t("正在导出…"):$t("导出4K") }}</button><button v-if="document.room.geometry && !props.camera" type="button" :aria-pressed="cutaway" :aria-label="$t(cutaway?'显示完整墙体':'剖切查看室内')" @click="cutaway=!cutaway">{{ cutaway?$t("完整墙体"):$t("剖切") }}</button><button type="button" :aria-label="$t('重置视角')" @click="fit">{{ $t("重置") }}</button></div></div><p v-if="error" role="status">{{ $t(error) }}</p><p v-if="assetsMissing" role="status">{{ $t("主视觉尚未读取") }} <button type="button" @click="emit('reloadVisuals')">{{ $t("重新读取主视觉") }}</button></p><p v-if="textureBusy" role="status">{{ $t("正在加载主视觉…") }}</p><p v-if="textureError" role="alert">{{ $t(textureError) }}</p><p v-if="exportError" role="alert">{{ $t(exportError) }}</p><div v-show="!error" ref="host" class="three-host" :class="{'is-walking':walking}" />
  <div v-if="selected?.length&&editable&&!placing&&!walking&&!transforming" class="three-selection-anchor" :style="toolPosition"><slot /></div><div v-if="walking" class="walk-hud" role="status"><strong>自由漫游</strong><span>拖动环视 · WASD 移动 · Q/E 升降 · Shift 加速 · Esc 退出</span><output aria-label="漫游位置">X {{ walkPose.x }} / Y {{ walkPose.y }} · 视高 {{ walkPose.height }} m</output><div class="walk-pad" aria-label="触屏漫游方向"><button aria-label="漫游向前" @click="moveWalk('KeyW',.5)">↑</button><button aria-label="漫游向左" @click="moveWalk('KeyA',.5)">←</button><button aria-label="漫游向后" @click="moveWalk('KeyS',.5)">↓</button><button aria-label="漫游向右" @click="moveWalk('KeyD',.5)">→</button><button aria-label="降低视高" @click="moveWalk('KeyQ',.2)">−</button><button aria-label="升高视高" @click="moveWalk('KeyE',.2)">＋</button></div></div><div v-if="snapLabel" class="three-snap-status" role="status">{{ snapLabel }}</div><small>{{ $t(props.camera?'在右侧平面图设置位置与朝向，云端使用这组机位；材质和光照以渲染结果为准。':'拖动旋转 · 滚轮缩放 · 右键平移') }}</small></section></template>
<style scoped>
/* 漫游控件独立于编辑操纵器，手机提供触屏方向与高度控制，键盘焦点仍留在画布。 */
.three-selection-anchor{position:absolute;z-index:4;transform:translate(-50%,-100%)}.venue-three{position:relative}.is-walking{cursor:grab}.is-walking:active{cursor:grabbing}.walk-hud{position:absolute;bottom:14px;left:14px;right:14px;display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 14px;background:#fffffff2;border-radius:10px;color:#444;font-size:11px;box-shadow:0 4px 20px #0001}.walk-hud output{font-variant-numeric:tabular-nums}.walk-pad{display:flex;gap:4px}.walk-pad button{width:32px;height:32px;border:1px solid #ddd;border-radius:6px;background:#fff;color:#333}.three-snap-status{position:absolute;top:48px;left:50%;transform:translateX(-50%);padding:6px 12px;border-radius:12px;background:#fff9f2;color:#923c2a;font-size:11px;pointer-events:none;white-space:nowrap}
/* 预览高度固定，编辑属性时不引发布局跳动；失败提示不阻止二维工作流。 */
.three-mode{font-size:12px;color:var(--rs-text-secondary)}.three-heading{align-items:center;flex-wrap:wrap}.three-heading>div{display:flex;gap:8px;flex-wrap:wrap}.venue-three>[role="alert"]{color:var(--rs-danger)}
/* Three的XZ地面与Blender的XY地面左右手性不同；仅人眼展示镜像对齐云端，业务坐标始终不变。 */
.camera-view .three-host{height:auto;aspect-ratio:16/9}.camera-view .three-host :deep(canvas){transform:scaleX(-1)}
/* 窄屏就近工具移到画布下边，避免工具栏盖住物品上方的三维升降轴和旋转环。 */
@media(max-width:760px){.three-selection-anchor{left:50%!important;top:auto!important;bottom:3.5rem;transform:translateX(-50%);}}
.venue-three { border-top:1px solid var(--rs-border); background:#f5f7f9; }.three-heading { display:flex; justify-content:space-between; gap:12px; padding:12px 16px; font-size:var(--rs-font-size-body); }.three-heading button { border:1px solid var(--rs-border); padding:5px 9px; background:white; border-radius:5px; font:inherit; cursor:pointer; }.three-host { height:380px; min-width:0; overflow:hidden; }.three-host :deep(canvas) { display:block; width:100%; height:100%; }.venue-three small,.venue-three>p { display:block; padding:12px 16px; color:var(--rs-text-secondary); font-size:var(--rs-font-size-body); line-height:1.8; }
</style>
