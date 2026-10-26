<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { VenueDocument, VenueObject } from "../../venue/layout";
import { downloadBlob } from "../../venue/layout";
/** 三维只投影同一份编辑文档，不另存模型；延迟加载并在离开预览时释放 WebGL 资源。 */
const props = defineProps<{ document: VenueDocument }>();
const host = ref<HTMLDivElement>(), error = ref("");
let renderer: THREE.WebGLRenderer | undefined, controls: OrbitControls | undefined, observer: ResizeObserver | undefined;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(45,1,.05,2000), content = new THREE.Group();
let frame = 0, timer: ReturnType<typeof setTimeout> | undefined, lastRoom = "", disposed = false, renderPending = true;
function clean() { content.traverse(node => { if (node instanceof THREE.Mesh || node instanceof THREE.LineSegments || node instanceof THREE.Sprite) { if ("geometry" in node) node.geometry.dispose(); const materials = Array.isArray(node.material) ? node.material : [node.material]; materials.forEach(material => { if ("map" in material) (material.map as THREE.Texture | null)?.dispose(); material.dispose(); }); } }); content.clear(); }
function mesh(geometry: THREE.BufferGeometry, color: string, x: number,y: number,z: number, parent: THREE.Group = content) { const value = new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({ color, roughness:.85 })); value.position.set(x,y,z); parent.add(value); return value; }
function box(w:number,h:number,d:number,color:string,x:number,y:number,z:number,parent?:THREE.Group) { return mesh(new THREE.BoxGeometry(w,h,d),color,x,y,z,parent); }
function add(o: VenueObject) {
  const group = new THREE.Group(); group.position.set(o.x,0,o.y); group.rotation.y = -o.rotation*Math.PI/180; content.add(group);
  const w=o.width,d=o.length,h=o.height;
  if (o.type === "TABLE" || o.type === "CHECKIN" || o.type === "ROUND_TABLE") {
    if(o.type === "ROUND_TABLE") { const top=mesh(new THREE.CylinderGeometry(w/2,w/2,.07,32),o.color,0,h-.035,0,group); top.scale.z=d/w; }
    else box(w,.07,d,o.color,0,h-.035,0,group);
    for(const x of [-w*.35,w*.35]) for(const z of [-d*.3,d*.3]) box(.045,Math.max(.01,h-.07),.045,"#64717b",x,(h-.07)/2,z,group);
  } else if (o.type === "CHAIR") {
    const seat = Math.min(.45,h*.6); box(w,.07,d,o.color,0,seat,0,group); box(w,Math.max(.03,h-seat),.055,o.color,0,seat+(h-seat)/2,d/2-.03,group);
    for(const x of [-w*.38,w*.38]) for(const z of [-d*.38,d*.38]) box(.025,seat,.025,"#53606c",x,seat/2,z,group);
  } else if(o.type === "DOOR") {
    box(.06,h,d,o.color,-w/2+.03,h/2,0,group); box(.06,h,d,o.color,w/2-.03,h/2,0,group); box(w,.06,d,o.color,0,h-.03,0,group);
  } else if(o.type === "NAMEPLATE") {
    // 桌签放在覆盖其中心的桌面上，位置仍取二维坐标；没有桌面时放在地面。
    const support = props.document.objects.filter(v=>["TABLE","ROUND_TABLE","CHECKIN"].includes(v.type)).find(v=> { const a=-v.rotation*Math.PI/180,dx=o.x-v.x,dy=o.y-v.y; return Math.abs(dx*Math.cos(a)-dy*Math.sin(a))<=v.width/2 && Math.abs(dx*Math.sin(a)+dy*Math.cos(a))<=v.length/2; });
    const bottom=support?.height || 0; box(w,h,d,o.color,0,bottom+h/2,0,group);
    const canvas=document.createElement("canvas"); canvas.width=512; canvas.height=192; const ctx=canvas.getContext("2d"); if(ctx) { ctx.fillStyle=o.color; ctx.fillRect(0,0,512,192); ctx.fillStyle="#172638"; ctx.font="bold 64px sans-serif"; ctx.textAlign="center"; ctx.textBaseline="middle"; ctx.fillText(o.label,256,96,480); const texture=new THREE.CanvasTexture(canvas), plane=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide})); plane.position.set(0,bottom+h/2,-d/2-.001); group.add(plane); }
  } else box(w,h,d,o.color,0,h/2,0,group);
}
function rebuild() {
  if (!renderer || disposed) return; clean(); const {width:w,length:l,height:h}=props.document.room;
  box(w,.06,l,"#edf0f3",w/2,-.035,l/2); box(w,h,.04,"#dce3e9",w/2,h/2,0); box(.04,h,l,"#e5eaef",0,h/2,l/2);
  // 网格严格裁在场地轮廓内，长方形场地不能被正方形辅助网格误导。
  const lines:number[]=[],step=Math.max(w,l)>100?5:1;
  for(let x=0;x<=w;x+=step) lines.push(x,.003,0,x,.003,l);
  for(let z=0;z<=l;z+=step) lines.push(0,.003,z,w,.003,z);
  content.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position",new THREE.Float32BufferAttribute(lines,3)),new THREE.LineBasicMaterial({color:"#c4cfd9"})));
  props.document.objects.filter(o=>[o.x,o.y,o.width,o.length,o.height,o.rotation].every(Number.isFinite) && o.width>0 && o.length>0 && o.height>0).forEach(add); renderPending=true; const room=`${w}:${l}:${h}`; if(lastRoom!==room) { lastRoom=room; fit(); }
}
function fit() { const {width:w,length:l}=props.document.room, span=Math.max(w,l); camera.position.set(w/2+span*.8,span*.8,l/2+span*.9); controls?.target.set(w/2,0,l/2); camera.far=Math.max(100,span*10); camera.updateProjectionMatrix(); controls?.update(); }
function animate() { if(disposed) return; frame=requestAnimationFrame(animate); if(renderer && document.visibilityState!=='hidden') { const changed=controls?.update(); if(changed || renderPending) {renderer.render(scene,camera);renderPending=false;} } }
function lost(event: Event) { event.preventDefault(); error.value="三维画布暂时不可用，可继续二维编辑。关闭再开启三维可重新载入。"; }
function exportImage() { if(!renderer) return; rebuild(); renderer.render(scene,camera); renderer.domElement.toBlob(blob=> { if(blob) downloadBlob(`${props.document.name}-三维预览.png`,blob); },"image/png"); }
onMounted(() => { try { renderer=new THREE.WebGLRenderer({antialias:true,alpha:false}); renderer.setPixelRatio(Math.min(devicePixelRatio,2)); renderer.setClearColor("#f5f7f9"); renderer.domElement.setAttribute("aria-label","场地三维同步预览，可拖动旋转、滚轮缩放、右键平移"); renderer.domElement.setAttribute("role","img"); host.value!.appendChild(renderer.domElement); renderer.domElement.addEventListener("webglcontextlost",lost); controls=new OrbitControls(camera,renderer.domElement); controls.enableDamping=true; controls.addEventListener("change",()=>{renderPending=true;}); controls.maxPolarAngle=Math.PI/2-.02; scene.add(new THREE.HemisphereLight("#ffffff","#8795a3",2.7)); const light=new THREE.DirectionalLight("#ffffff",2.3); light.position.set(10,20,10); scene.add(light,content); observer=new ResizeObserver(()=> { if(!host.value || !renderer) return; const w=host.value.clientWidth,h=host.value.clientHeight; renderer.setSize(w,h); renderPending=true; camera.aspect=w/Math.max(1,h); camera.updateProjectionMatrix(); }); observer.observe(host.value!); rebuild(); animate(); } catch { error.value="此浏览器未提供可用的 WebGL。二维编辑和方案保存仍可使用，请在支持三维的浏览器中预览。"; } });
// 限频而非等待拖动结束，持续拖动时三维仍会跟随；静止时不重复绘制整场物品。
watch(()=>props.document,()=> { if(!timer) timer=setTimeout(()=>{timer=undefined;rebuild();},90); },{deep:true});
onBeforeUnmount(()=> { disposed=true; if(timer) clearTimeout(timer); cancelAnimationFrame(frame); observer?.disconnect(); controls?.dispose(); clean(); renderer?.domElement.removeEventListener("webglcontextlost",lost); renderer?.dispose(); renderer?.forceContextLoss(); });
</script>
<template><section class="venue-three"><div class="three-heading"><strong>三维同步预览</strong><div><button type="button" :disabled="!!error" @click="exportImage">导出三维图</button><button type="button" @click="fit">重置视角</button></div></div><p v-if="error" role="status">{{ error }}</p><div v-show="!error" ref="host" class="three-host" /><small>左键旋转 · 滚轮缩放 · 右键平移 · 示意模型，尺寸取自二维文档</small></section></template>
<style scoped>
/* 预览高度固定，编辑属性时不引发布局跳动；失败提示不阻止二维工作流。 */
.venue-three { border-top:1px solid var(--rs-border); background:#f5f7f9; }.three-heading { display:flex; justify-content:space-between; gap:12px; padding:12px 16px; font-size:13px; }.three-heading button { border:1px solid var(--rs-border); padding:5px 9px; background:white; border-radius:5px; font:inherit; cursor:pointer; }.three-host { height:380px; min-width:0; overflow:hidden; }.three-host :deep(canvas) { display:block; width:100%; height:100%; }.venue-three small,.venue-three>p { display:block; padding:12px 16px; color:var(--rs-text-secondary); font-size:12px; line-height:1.8; }
</style>
