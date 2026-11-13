<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import type { VenueDocument, VenueObject } from "../../venue/layout";
import { downloadBlob, objectPresets } from "../../venue/layout";
import { canvasPng, venueExportSize } from "../../venue/export";
import { tableclothGeometry } from "../../venue/tablecloth";
import type { VenueCamera } from "../../venue/camera";
import { wallSections } from "../../venue/structure";
/** 三维只投影同一份编辑文档，不另存模型；延迟加载并在离开预览时释放 WebGL 资源。 */
const props = defineProps<{ document: VenueDocument; exportable?:boolean; camera?:VenueCamera|null; visuals?:Record<string,string>;selected?:string[];editable?:boolean;transformMode?:'translate'|'rotate' }>();
const emit=defineEmits<{fullscreen:[];select:[ids:string[]];begin:[];end:[];reloadVisuals:[];transform:[value:{id:string;x:number;y:number;rotation:number}]}>();
const host = ref<HTMLDivElement>(), error = ref("");
const exporting=ref(false),exportError=ref("");
const textureBusy=ref(false),textureError=ref('');let textureGeneration=0;
const assetsMissing=computed(()=>props.document.objects.some(o=>o.visual&&!props.visuals?.[o.visual.assetId]));
const cutaway=ref(false);
let renderer: THREE.WebGLRenderer | undefined, controls: OrbitControls | undefined, observer: ResizeObserver | undefined;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(45,1,.05,2000), content = new THREE.Group();
const light = new THREE.DirectionalLight("#fff4e3", 2.25);
let frame = 0, timer: ReturnType<typeof setTimeout> | undefined, lastRoom = "", disposed = false, renderPending = true;
let sized = false,textureLoads:Promise<boolean>[]=[];
let transform:TransformControls|undefined,transforming=false,pointerStart:{x:number;y:number}|undefined;
const selectionBox=new THREE.Box3Helper(new THREE.Box3(),0xf4a75b);
/** 三维操纵器只改变同一米制文档的平面位置/转角；拖动期间保留原网格，结束后再重建。 */
function syncSelection(){
  if(transforming)return;
  transform?.detach();const object=content.children.find(o=>o.userData.venueId===props.selected?.[0]);
  selectionBox.visible=!!object&&!props.camera;
  if(object){selectionBox.box.setFromObject(object);const item=props.document.objects.find(o=>o.id===object.userData.venueId);if(props.editable&&!item?.locked&&!props.camera)transform?.attach(object);}
  if(transform){transform.setMode(props.transformMode||'translate');transform.showX=transform.mode==='translate';transform.showY=transform.mode==='rotate';transform.showZ=transform.mode==='translate';}
  renderPending=true;
}
function selectThree(event:PointerEvent){
  if(!pointerStart||transforming||transform?.axis||Math.hypot(event.clientX-pointerStart.x,event.clientY-pointerStart.y)>4||props.camera)return;
  const rect=renderer!.domElement.getBoundingClientRect(),ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1),camera);
  const hit=ray.intersectObjects(content.children,true).find(hit=>{let node:THREE.Object3D|null=hit.object;while(node&&!node.userData.venueId)node=node.parent;return !!node;});
  let object:THREE.Object3D|null=hit?.object||null;while(object&&!object.userData.venueId)object=object.parent;
  if(object)emit('select',[String(object.userData.venueId)]);
}
function setupTransform(){
  transform=new TransformControls(camera,renderer!.domElement);scene.add(transform.getHelper(),selectionBox);selectionBox.visible=false;
  transform.addEventListener('mouseDown',()=>{transforming=true;emit('begin');});
  transform.addEventListener('mouseUp',()=>{transforming=false;emit('end');rebuild();});
  transform.addEventListener('dragging-changed',event=>{if(controls)controls.enabled=!event.value&&!props.camera;});
  transform.addEventListener('objectChange',()=>{const object=transform?.object;if(!object)return;selectionBox.box.setFromObject(object);emit('transform',{id:String(object.userData.venueId),x:object.position.x,y:object.position.z,rotation:-object.rotation.y*180/Math.PI});renderPending=true;});
  renderer!.domElement.addEventListener('pointerdown',event=>{pointerStart=transform?.axis?undefined:{x:event.clientX,y:event.clientY};});
  renderer!.domElement.addEventListener('pointerup',selectThree);
}
function clean() { content.traverse(node => { if (node instanceof THREE.Mesh || node instanceof THREE.LineSegments || node instanceof THREE.Sprite) { if ("geometry" in node) node.geometry.dispose(); const materials = Array.isArray(node.material) ? node.material : [node.material]; materials.forEach(material => { if ("map" in material) (material.map as THREE.Texture | null)?.dispose(); material.dispose(); }); } }); content.clear(); }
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
function add(o: VenueObject) {
  const group = new THREE.Group(); group.userData.venueId=o.id;group.position.set(o.x,o.bottom||0,o.y); group.rotation.y = -o.rotation*Math.PI/180; content.add(group);
  const w=o.width,d=o.length,h=o.height;
  if(o.model) {
    // 文档只携带经过边界校验的归一化几何，不执行原模型脚本或请求纹理地址。
    const vertices=o.model.vertices.map((value,index)=>value*(index%3===0?w:index%3===1?h:d));
    const geometry=new THREE.BufferGeometry();geometry.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));geometry.setIndex(o.model.indices);geometry.computeVertexNormals();mesh(geometry,o.color,0,0,0,group);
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
    // 桌签放在覆盖其中心的桌面上，位置仍取二维坐标；没有桌面时放在地面。
    const support = props.document.objects.find(v=>v.id===o.tableId) || props.document.objects.filter(v=>["TABLE","ROUND_TABLE","CHECKIN","COFFEE_TABLE"].includes(v.type)).find(v=> { const a=-v.rotation*Math.PI/180,dx=o.x-v.x,dy=o.y-v.y; return Math.abs(dx*Math.cos(a)-dy*Math.sin(a))<=v.width/2 && Math.abs(dx*Math.sin(a)+dy*Math.cos(a))<=v.length/2; });
    const bottom=support?.height || 0; box(w,h,d,o.color,0,bottom+h/2,0,group);
    const canvas=document.createElement("canvas"); canvas.width=512; canvas.height=192; const ctx=canvas.getContext("2d"); if(ctx) { ctx.fillStyle=o.color; ctx.fillRect(0,0,512,192); ctx.fillStyle="#172638"; ctx.font="bold 64px sans-serif"; ctx.textAlign="center"; ctx.textBaseline="middle"; ctx.fillText(o.label,256,96,480); const texture=new THREE.CanvasTexture(canvas), plane=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide})); plane.position.set(0,bottom+h/2,-d/2-.001); group.add(plane); }
  } else box(w,h,d,o.color,0,h/2,0,group);
  if(o.visual&&props.visuals?.[o.visual.assetId])addVisual(group,o,props.visuals[o.visual.assetId]!);
}
/** 主视觉来自已授权的图片接口；完整显示和铺满裁剪使用同一套尺寸规则。 */
function addVisual(group:THREE.Group,o:VenueObject,url:string){
  let complete!:(ok:boolean)=>void;textureLoads.push(new Promise<boolean>(resolve=>{complete=resolve;}));
  const w=o.type==='SCREEN'?o.width*.98:o.width-.3,h=o.type==='SCREEN'?o.height*.97:o.height-.25,texture=new THREE.TextureLoader().load(url,()=>{
    if(disposed||!group.parent){texture.dispose();complete(false);return;}
    texture.colorSpace=THREE.SRGBColorSpace;
    const image=texture.image as HTMLImageElement,ratio=image.width/image.height,target=w/h;
    if(o.visual?.fit==='cover') {texture.repeat.set(Math.min(1,target/ratio),Math.min(1,ratio/target));texture.offset.set((1-texture.repeat.x)/2,(1-texture.repeat.y)/2);}
    else plane.scale.set(Math.min(1,ratio/target),Math.min(1,target/ratio),1);
    // 人眼预览的画布镜像校正坐标手性；同步反向补偿UV，防止主视觉文字被镜像。
    if(props.camera){texture.offset.x+=texture.repeat.x;texture.repeat.x*=-1;}
    texture.needsUpdate=true;renderPending=true;complete(true);
  },undefined,()=>complete(false));
  const material=new THREE.MeshStandardMaterial({map:texture,roughness:o.type==='SCREEN'?.3:.95,side:THREE.FrontSide});
  if(o.type==='SCREEN'){material.emissive.set('#ffffff');material.emissiveMap=texture;material.emissiveIntensity=o.visual?.brightness??1;}
  const plane=new THREE.Mesh(new THREE.PlaneGeometry(w,h),material);plane.rotation.y=Math.PI;plane.position.set(0,o.height/2,-o.length/2-.008);group.add(plane);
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
  const wallHeight = cutaway.value ? Math.min(h,.55) : h;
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
function rebuild() {
  // 所有重建入口统一避开正在拖动的对象，包括先前定时器与异步主视觉返回。
  if (!renderer || disposed || transforming) return;
  renderer.setClearColor("#aeb5bf");
  textureLoads=[];clean(); buildRoom();
  props.document.objects.filter(o=>[o.x,o.y,o.width,o.length,o.height,o.rotation].every(Number.isFinite) && o.width>0 && o.length>0 && o.height>0).forEach(add);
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
  syncSelection();
  renderPending=true;
  const room=`${x}:${z}:${span}:${h}`;
  if(lastRoom!==room) { lastRoom=room; fit(); }
}
function fit() {
  if(props.camera){applyCamera();return;}
  camera.fov=45;if(controls)controls.enabled=true;
  const {x,z,span}=framing(), {width,length,height,geometry}=props.document.room;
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
  camera.position.copy(target).addScaledVector(direction,distance);
  controls?.target.copy(target);
  camera.far=Math.max(100,span*10);
  camera.updateProjectionMatrix();
  controls?.update();
}
/** 相机坐标与提交值一致，采用云端20mm镜头；手动机位下禁止轨道旋转悄悄改变取景。 */
function applyCamera() {
  const c=props.camera;if(!c)return;
  if(controls)controls.enabled=false;
  camera.fov=THREE.MathUtils.radToDeg(2*Math.atan(36/(2*20*camera.aspect)));
  camera.position.set(c.x,c.eyeHeight,c.y);camera.lookAt(c.targetX,c.eyeHeight+.25,c.targetY);
  camera.far=1000;camera.updateProjectionMatrix();renderPending=true;
}
// 屏幕预览和 4K 导出使用相同的色调和投影；只在文档改动时更新阴影贴图。
function configureRendering(target: THREE.WebGLRenderer) {
  target.toneMapping = THREE.ACESFilmicToneMapping;
  target.shadowMap.enabled = true;
  target.shadowMap.type = THREE.PCFShadowMap;
}
function animate() { if(disposed) return; frame=requestAnimationFrame(animate); if(renderer && document.visibilityState!=='hidden') { const changed=props.camera?false:controls?.update(); if(changed || renderPending) {renderer.render(scene,camera);renderPending=false;} } }
function lost(event: Event) { event.preventDefault(); error.value="三维画布暂时不可用，可继续二维编辑。关闭再开启三维可重新载入。"; }
/** 离屏画布单独渲染 4K，不截取屏幕像素，也不改变当前视角、交互画布或设备像素比。 */
async function exportImage() {
  if(!renderer || exporting.value)return;exporting.value=true;exportError.value='';
  // 在截取画布前记录当前视图，后续切换视图不会改变这张图的文件名。
  const variant=cutaway.value && props.document.room.geometry ? "剖切布置图" : "完整墙体预览";
  const filename=`${props.document.name}-${variant}.png`;
  let output:THREE.WebGLRenderer|undefined;
  try{
    if(assetsMissing.value)throw new Error('主视觉尚未读取，请等待素材加载或重新读取后再导出。');
    rebuild();
    if((await Promise.all(textureLoads)).some(ok=>!ok))throw new Error('主视觉尚未完整读取，请重试导出。');
    selectionBox.visible=false;if(transform)transform.getHelper().visible=false;
    const size=venueExportSize(host.value?.clientWidth||0,host.value?.clientHeight||0),context=renderer.getContext();
    const maximum=Math.min(renderer.capabilities.maxTextureSize,context.getParameter(context.MAX_RENDERBUFFER_SIZE));
    if(Math.max(size.width,size.height)>maximum)throw new Error('当前设备不支持 4K 三维导出，请换用支持 4K 的设备；平面图可使用 SVG。');
    output=new THREE.WebGLRenderer({antialias:true,alpha:false});configureRendering(output);output.setPixelRatio(1);output.setSize(size.width,size.height,false);
    output.setClearColor(renderer.getClearColor(new THREE.Color()),renderer.getClearAlpha());
    const exportCamera=camera.clone();exportCamera.aspect=size.width/size.height;exportCamera.updateProjectionMatrix();
    output.render(scene,exportCamera);
    light.shadow.needsUpdate = true;
    const outputContext=output.getContext();
    if(outputContext.isContextLost()||outputContext.drawingBufferWidth!==size.width||outputContext.drawingBufferHeight!==size.height)throw new Error('当前设备无法完成 4K 三维渲染，请释放图形内存后重试。');
    const blob=await canvasPng(output.domElement);
    if(!disposed)downloadBlob(filename,blob);
  }catch(cause){if(!disposed)exportError.value=cause instanceof Error?cause.message:'超高清三维图生成失败，请重试。';}
  finally{output?.dispose();output?.forceContextLoss();if(transform)transform.getHelper().visible=true;syncSelection();exporting.value=false;}
}
// 分屏和全屏只更新投影宽高比；保留员工已经旋转、平移的观察角度。
onMounted(() => { try { renderer=new THREE.WebGLRenderer({antialias:true,alpha:false}); configureRendering(renderer); renderer.setPixelRatio(Math.min(devicePixelRatio,2)); renderer.setClearColor("#f5f7f9"); renderer.domElement.setAttribute("aria-label","场地三维同步预览，可拖动旋转、滚轮缩放、右键平移"); renderer.domElement.setAttribute("role","img"); host.value!.appendChild(renderer.domElement); renderer.domElement.addEventListener("webglcontextlost",lost); controls=new OrbitControls(camera,renderer.domElement); controls.enableDamping=true; controls.addEventListener("change",()=>{renderPending=true;}); controls.maxPolarAngle=Math.PI/2-.02; scene.add(new THREE.HemisphereLight("#e4eeff","#92836e",1.4)); light.castShadow=true; light.shadow.mapSize.set(2048,2048); light.shadow.autoUpdate=false; light.shadow.bias=-.0001; scene.add(light,light.target,content); observer=new ResizeObserver(()=> { if(!host.value || !renderer) return; const w=host.value.clientWidth,h=host.value.clientHeight; if(!w || !h)return; renderer.setSize(w,h); renderPending=true;  camera.aspect=w/h; camera.updateProjectionMatrix(); if(props.camera)applyCamera();if(!sized){sized=true;fit();} }); observer.observe(host.value!);setupTransform(); rebuild(); animate(); } catch { error.value="此浏览器未提供可用的 WebGL。二维编辑和方案保存仍可使用，请在支持三维的浏览器中预览。"; } });
watch(cutaway,()=>{ rebuild(); fit(); });
watch(()=>props.camera,()=>{cutaway.value=false;rebuild();fit();},{deep:true});
// 限频而非等待拖动结束，持续拖动时三维仍会跟随；静止时不重复绘制整场物品。
watch(()=>props.document,()=> { if(transforming){const items=new Map(props.document.objects.map(o=>[o.id,o]));for(const object of content.children){const item=items.get(String(object.userData.venueId));if(item){object.position.set(item.x,item.bottom||0,item.y);object.rotation.y=-item.rotation*Math.PI/180;}}renderPending=true;return;}if(!timer) timer=setTimeout(()=>{timer=undefined;rebuild();},90); },{deep:true});
watch(()=>props.visuals,rebuild,{deep:true});
watch(()=>[props.selected,props.editable,props.transformMode],syncSelection,{deep:true});
onBeforeUnmount(()=> { disposed=true; if(timer) clearTimeout(timer); cancelAnimationFrame(frame); observer?.disconnect(); controls?.dispose();transform?.dispose();selectionBox.geometry.dispose();(Array.isArray(selectionBox.material)?selectionBox.material:[selectionBox.material]).forEach(m=>m.dispose()); light.shadow.dispose(); clean(); renderer?.domElement.removeEventListener("webglcontextlost",lost); renderer?.dispose(); renderer?.forceContextLoss(); });
// 工作台把导出动作集中到检查导出区，仍复用本组件的真实离屏渲染与失败恢复。
defineExpose({exportImage});
</script>
<template><section class="venue-three" :class="{'camera-view':props.camera}"><div class="three-heading"><strong>{{ $t(props.camera?'当前机位预览':'三维同步预览') }}</strong><span v-if="document.room.geometry" class="three-mode">{{ $t(cutaway?"剖切":"完整墙体") }} · {{ document.room.height }} m</span><div><button type="button" @click="emit('fullscreen')">{{ $t("全屏三维") }}</button><button v-if="exportable!==false" type="button" :aria-label="$t('导出三维图（4K）')" :disabled="!!error||exporting" @click="exportImage">{{ exporting?$t("正在导出…"):$t("导出4K") }}</button><button v-if="document.room.geometry && !props.camera" type="button" :aria-pressed="cutaway" :aria-label="$t(cutaway?'显示完整墙体':'剖切查看室内')" @click="cutaway=!cutaway">{{ cutaway?$t("完整墙体"):$t("剖切") }}</button><button type="button" :aria-label="$t('重置视角')" @click="fit">{{ $t("重置") }}</button></div></div><p v-if="error" role="status">{{ $t(error) }}</p><p v-if="assetsMissing" role="status">{{ $t("主视觉尚未读取") }} <button type="button" @click="emit('reloadVisuals')">{{ $t("重新读取主视觉") }}</button></p><p v-if="textureBusy" role="status">{{ $t("正在加载主视觉…") }}</p><p v-if="textureError" role="alert">{{ $t(textureError) }}</p><p v-if="exportError" role="alert">{{ $t(exportError) }}</p><div v-show="!error" ref="host" class="three-host" /><small>{{ $t(props.camera?'在右侧平面图设置位置与朝向，云端使用这组机位；材质和光照以渲染结果为准。':'拖动旋转 · 滚轮缩放 · 右键平移') }}</small></section></template>
<style scoped>
/* 预览高度固定，编辑属性时不引发布局跳动；失败提示不阻止二维工作流。 */
.three-mode{font-size:12px;color:var(--rs-text-secondary)}.three-heading{align-items:center;flex-wrap:wrap}.three-heading>div{display:flex;gap:8px;flex-wrap:wrap}.venue-three>[role="alert"]{color:var(--rs-danger)}
/* Three的XZ地面与Blender的XY地面左右手性不同；仅人眼展示镜像对齐云端，业务坐标始终不变。 */
.camera-view .three-host{height:auto;aspect-ratio:16/9}.camera-view .three-host :deep(canvas){transform:scaleX(-1)}
.venue-three { border-top:1px solid var(--rs-border); background:#f5f7f9; }.three-heading { display:flex; justify-content:space-between; gap:12px; padding:12px 16px; font-size:var(--rs-font-size-body); }.three-heading button { border:1px solid var(--rs-border); padding:5px 9px; background:white; border-radius:5px; font:inherit; cursor:pointer; }.three-host { height:380px; min-width:0; overflow:hidden; }.three-host :deep(canvas) { display:block; width:100%; height:100%; }.venue-three small,.venue-three>p { display:block; padding:12px 16px; color:var(--rs-text-secondary); font-size:var(--rs-font-size-body); line-height:1.8; }
</style>
