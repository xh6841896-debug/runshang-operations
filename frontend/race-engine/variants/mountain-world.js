import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { TEAM_COLORS } from './summit-stage.js';
import { clamp,ease } from './board-art.js';
import { curve } from './film-composite.js';
import { summitMotion,spritePixelScale,MOUNTAIN_AVATAR_HEIGHT } from './mountain-avatar.js';
import { drawSummitRouteMap } from './summit-route-map.js';
import routeData from './tiandu-routes.json';

const WIDTH=1280,HEIGHT=820,TOP=171,ROUTE_STEPS=320,ROUTE_SIDES=6;
const mix=(a,b,p)=>a+(b-a)*p;
const colorizeTerrain=mesh=>{
  const lower=new THREE.Color('#215275'), middle=new THREE.Color('#526b87'), upper=new THREE.Color('#c2ab95');
  const position=mesh.geometry.attributes.position;
  const normals=mesh.geometry.attributes.normal;
  const colors=new Float32Array(position.count*4);
  const shade=new THREE.Color();
  // 山脚接主视觉的蓝色光流，暖光只落在峰脊。节理颜色跟着几何法线走，转到背坡仍有岩面层次。
  for(let index=0;index<position.count;index++) {
    const y=position.getY(index),x=position.getX(index),z=position.getZ(index);
    shade.copy(lower).lerp(middle,ease((y-.4)/4.6)).lerp(upper,ease((y-5.7)/5.2));
    shade.multiplyScalar(.83+.21*Math.abs(normals.getY(index))+.09*Math.sin(x*2.13+z*.97)*Math.sin(z*.98-y*1.83));
    shade.toArray(colors,index*4);
    // 山脚裁切边缘透明过渡到底部城市光流，岩壁和登山路线仍保持完整。
    colors[index*4+3]=ease((y+.62)/1.64);
  }
  mesh.geometry.setAttribute('color',new THREE.BufferAttribute(colors,4));
  mesh.material.color.set('#ffffff');
  mesh.material.vertexColors=true;
  mesh.material.transparent=true;
  mesh.material.alphaTest=.02;
  mesh.material.roughness=.88;
  mesh.renderOrder=-2;
};

export async function loadTianduTerrain() {
  const {scene}=await new GLTFLoader().loadAsync('./models/tiandu-stage.glb');
  return scene;
}

/** 天都峰的独立 3D 舞台。队伍位置、路线亮段和导览图共用计分进度。 */
export class MountainWorld {
  constructor(stage,terrain) {
    this.renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
    this.renderer.setSize(WIDTH,HEIGHT,false);
    this.renderer.setClearColor(0,0);
    this.renderer.outputColorSpace=THREE.SRGBColorSpace;
    this.renderer.toneMapping=THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure=.94;
    this.scene=new THREE.Scene();
    this.scene.fog=new THREE.Fog('#345879',38,58);
    this.root=new THREE.Group();
    this.scene.add(this.root);
    this.camera=new THREE.PerspectiveCamera(29,WIDTH/HEIGHT,.1,90);
    this.camera.position.set(-27,13.8,-22);
    this.camera.lookAt(0,4.3,0);
    this.camera.setViewOffset(WIDTH,HEIGHT,-62,0,WIDTH,HEIGHT);
    this.scene.add(new THREE.HemisphereLight('#d5eaff','#153668',1.25));
    const key=new THREE.DirectionalLight('#ffedcf',2.4);
    key.position.set(-12,15,9);
    this.scene.add(key);
    const rim=new THREE.DirectionalLight('#6cd9ff',1.48);
    rim.position.set(12,9,-7);
    this.scene.add(rim);
    terrain.traverse(object=>{if(object.isMesh)colorizeTerrain(object);});
    this.root.add(terrain);

    this.composite=Object.assign(document.createElement('canvas'),{width:WIDTH,height:HEIGHT});
    this.glowMap=this.glowTexture();
    this.paths=routeData.routes.map(route=>new THREE.CatmullRomCurve3(route.map(point=>new THREE.Vector3(...point))));
    this.paths.forEach(path=>{path.arcLengthDivisions=640;});
    this.routes=this.paths.map((path,index)=>this.buildRoute(path,TEAM_COLORS[index]));
    this.markers=TEAM_COLORS.map((color,index)=>this.buildMascot(stage,index,color));

    this.summit=new THREE.Vector3(...routeData.summit);
    const cupMap=new THREE.CanvasTexture(stage.trophy);
    cupMap.colorSpace=THREE.SRGBColorSpace;
    this.cup=new THREE.Sprite(new THREE.SpriteMaterial({map:cupMap,transparent:true,depthWrite:false,toneMapped:false}));
    this.cup.center.set(.5,0);
    this.cup.scale.set(.94,1.18,1);
    this.cup.position.copy(this.summit);
    this.cup.renderOrder=4;
    this.cupGlow=new THREE.Sprite(new THREE.SpriteMaterial({map:this.glowMap,color:'#ffce70',transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}));
    this.cupGlow.position.copy(this.summit).add(new THREE.Vector3(0,.52,0));
    this.cupGlow.scale.set(2.7,2.7,1);
    this.cupGlow.renderOrder=3;
    this.flag=new THREE.Mesh(new THREE.OctahedronGeometry(.16),new THREE.MeshBasicMaterial({color:'#ffde94',toneMapped:false}));
    this.flag.position.copy(this.summit).add(new THREE.Vector3(0,.26,0));
    this.root.add(this.flag,this.cupGlow,this.cup);
    this.reset();
  }

  glowTexture() {
    const canvas=Object.assign(document.createElement('canvas'),{width:64,height:64});
    const context=canvas.getContext('2d'),gradient=context.createRadialGradient(32,32,0,32,32,31);
    gradient.addColorStop(0,'#fff');
    gradient.addColorStop(.26,'#ffffffb0');
    gradient.addColorStop(.57,'#ffffff35');
    gradient.addColorStop(1,'#fff0');
    context.fillStyle=gradient;
    context.fillRect(0,0,64,64);
    return new THREE.CanvasTexture(canvas);
  }

  buildRoute(path,color) {
    const geometry=new THREE.TubeGeometry(path,ROUTE_STEPS,.024,ROUTE_SIDES,false);
    const guide=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color,transparent:true,opacity:.42,depthWrite:false,toneMapped:false}));
    const litGeometry=geometry.clone();
    litGeometry.setDrawRange(0,0);
    const lit=new THREE.Mesh(litGeometry,new THREE.MeshBasicMaterial({color,transparent:true,opacity:.92,depthWrite:false,toneMapped:false}));
    const marker=new THREE.Sprite(new THREE.SpriteMaterial({color,map:this.glowMap,transparent:true,depthWrite:false,toneMapped:false}));
    marker.scale.set(.35,.35,1);
    this.root.add(guide,lit,marker);
    return {lit,marker};
  }

  buildMascot(stage,index,color) {
    // 继续用原福小窗姿态和比例；头标与角色各自是一个精灵，方便地图之外认队。
    const textures=Array.from({length:3},(_,mood)=>{
      const source=mood===0?stage.flags:stage.expressions;
      const frame=mood===0?stage.frames[index]:stage.expressionFrames[(mood===1?0:2)*5+index];
      const width=frame.right-frame.left+1,height=frame.bottom-frame.top+1;
      const canvas=Object.assign(document.createElement('canvas'),{width:Math.round(240*width/height),height:240});
      canvas.getContext('2d').drawImage(source,frame.left,frame.top,width,height,0,0,canvas.width,240);
      const texture=new THREE.CanvasTexture(canvas);
      texture.colorSpace=THREE.SRGBColorSpace;
      texture.userData.aspect=width/height;
      return texture;
    });
    const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:textures[0],transparent:true,depthWrite:false,sizeAttenuation:false,toneMapped:false}));
    sprite.center.set(.5,0);
    sprite.renderOrder=5;
    const badgeCanvas=Object.assign(document.createElement('canvas'),{width:64,height:48});
    const c=badgeCanvas.getContext('2d');
    c.fillStyle='#092442';c.strokeStyle=color;c.lineWidth=3;
    c.beginPath();c.roundRect(3,4,58,40,13);c.fill();c.stroke();
    c.fillStyle='#fff';c.textAlign='center';c.font='700 27px Arial';
    c.fillText(String(index+1).padStart(2,'0'),32,34);
    const badgeMap=new THREE.CanvasTexture(badgeCanvas);
    badgeMap.colorSpace=THREE.SRGBColorSpace;
    const badge=new THREE.Sprite(new THREE.SpriteMaterial({map:badgeMap,transparent:true,depthWrite:false,sizeAttenuation:false,toneMapped:false}));
    const size=spritePixelScale(25,this.camera,HEIGHT);
    badge.scale.set(size*1.33,size,1);
    badge.renderOrder=6;
    this.root.add(sprite,badge);
    return {sprite,badge,textures};
  }

  focus(index,fraction=0) {
    // 从真实路线取方位，走最短旋转路径，背坡加分也能转到正对观众的位置。
    const point=this.paths[index].getPointAt(Math.min(fraction,.76));
    const target=Math.atan2(this.camera.position.x,this.camera.position.z)-Math.atan2(point.x-this.summit.x,point.z-this.summit.z);
    const delta=target-this.yaw;
    this.turnTo(this.yaw+Math.atan2(Math.sin(delta),Math.cos(delta)));
  }

  rotate(direction) {this.turnTo(this.targetYaw+direction*Math.PI/3);}

  turnTo(angle) {
    this.fromYaw=this.yaw;
    this.targetYaw=angle;
    this.turnAt=performance.now();
  }

  reset() {
    this.yaw=0;
    this.fromYaw=0;
    this.targetYaw=0;
    this.turnAt=0;
    this.lastEvent=null;
  }

  project(point) {
    const p=this.root.localToWorld(point.clone()).project(this.camera);
    return {x:(p.x+1)*WIDTH/2,y:TOP+(1-p.y)*HEIGHT/2};
  }

  /** 峰顶相邻队伍的图标轻微分开，地面光点依然标记真实位置。 */
  separateAvatars(avatars) {
    const shifts=avatars.map(()=>0);
    for(let left=0;left<avatars.length;left++) {
      if(!this.markers[left].sprite.visible)continue;
      for(let right=left+1;right<avatars.length;right++) {
        if(!this.markers[right].sprite.visible)continue;
        const dx=avatars[right].x-avatars[left].x,dy=Math.abs(avatars[right].y-avatars[left].y);
        const overlap=Math.max(0,83-Math.abs(dx))*(1-ease((dy-24)/62));
        const shift=Math.sign(dx||1)*overlap/2;
        shifts[left]-=shift;
        shifts[right]+=shift;
      }
    }
    const cameraRight=new THREE.Vector3(1,0,0).applyQuaternion(this.camera.quaternion);
    shifts.forEach((shift,index)=>{
      const pixels=Math.max(-54,Math.min(54,shift));
      if(Math.abs(pixels)<1)return;
      const state=avatars[index];
      const {sprite,badge}=this.markers[index];
      const offset=cameraRight.clone().multiplyScalar(pixels*state.perPixel);
      for(const object of [sprite,badge]){
        const world=this.root.localToWorld(object.position.clone()).add(offset);
        object.position.copy(this.root.worldToLocal(world));
      }
      state.shift=pixels;
    });
  }

  render(c,t,teams,event,{arrival=1,peopleAlpha=1,trophyReveal=0}={}) {
    const now=performance.now();
    if(event&&event!==this.lastEvent)this.focus(event.index,event.old/100);
    this.lastEvent=event;
    this.yaw=mix(this.fromYaw,this.targetYaw,ease((now-this.turnAt)/620));
    const entrance=curve(arrival,.2,.75,.22,1),scale=.035+.965*entrance;
    const scores=teams.map((team,index)=>summitMotion(team.score,event?.index===index?event:null,now));
    const active=event?.index??-1;
    this.root.scale.setScalar(scale);
    this.root.rotation.y=this.yaw+(1-entrance)*Math.PI*1.4;
    this.root.position.y=-(1-entrance)*.75;
    this.flag.visible=trophyReveal<=0;
    this.cup.visible=trophyReveal>0;
    this.cup.material.opacity=ease(trophyReveal/.5);
    this.cup.position.y=this.summit.y+.15*ease(trophyReveal);
    this.cupGlow.visible=this.cup.visible;
    this.cupGlow.material.opacity=ease(trophyReveal)*(.43+.07*Math.sin(t*2));
    this.root.updateMatrixWorld(true);
    this.camera.updateMatrixWorld();

    const cameraUp=new THREE.Vector3(0,1,0).applyQuaternion(this.camera.quaternion);
    const spriteHeight=spritePixelScale(MOUNTAIN_AVATAR_HEIGHT,this.camera,HEIGHT);
    const avatars=scores.map((state,index)=>{
      const fraction=clamp(state.progress/100);
      const {lit,marker}=this.routes[index];
      const position=this.paths[index].getPointAt(fraction);
      lit.geometry.setDrawRange(0,Math.floor(fraction*ROUTE_STEPS)*ROUTE_SIDES*6);
      marker.position.copy(position);
      marker.visible=arrival>.5;
      marker.material.opacity=index===active?1:.72;
      const {sprite,badge,textures}=this.markers[index];
      const isActive=index===active;
      const mood=isActive?(event.new>event.old?1:2):0;
      const walking=isActive&&state.travel>0&&state.travel<1;
      sprite.material.map=textures[mood];
      sprite.scale.set(spriteHeight*textures[mood].userData.aspect,spriteHeight,1);
      sprite.material.rotation=walking?Math.sin(state.travel*25)*.045:0;
      sprite.position.copy(position);
      sprite.position.y+=walking?.037*Math.abs(Math.sin(state.travel*32)):0;
      sprite.material.opacity=peopleAlpha;
      sprite.visible=state.handoff===1&&state.progress>.05;
      badge.visible=sprite.visible;
      badge.material.opacity=peopleAlpha;
      const foot=this.root.localToWorld(position.clone());
      const depth=-foot.clone().applyMatrix4(this.camera.matrixWorldInverse).z;
      const perPixel=depth*2/(HEIGHT*this.camera.projectionMatrix.elements[5]);
      badge.position.copy(this.root.worldToLocal(foot.addScaledVector(cameraUp,(MOUNTAIN_AVATAR_HEIGHT+13)*perPixel)));
      return {...state,...this.project(position),perPixel,shift:0,start:this.project(this.paths[index].getPointAt(0))};
    });
    this.separateAvatars(avatars);

    this.renderer.render(this.scene,this.camera);
    const m=this.composite.getContext('2d');
    m.clearRect(0,0,WIDTH,HEIGHT);
    m.drawImage(this.renderer.domElement,0,0);
    m.globalCompositeOperation='destination-in';
    const mask=m.createLinearGradient(0,HEIGHT-128,0,HEIGHT);
    mask.addColorStop(0,'#fff');
    mask.addColorStop(.48,'#ffffffd0');
    mask.addColorStop(1,'#fff0');
    m.fillStyle=mask;
    m.fillRect(0,0,WIDTH,HEIGHT);
    m.globalCompositeOperation='source-over';
    c.save();
    c.globalAlpha=ease(arrival/.14);
    // 接地阴影与主视觉地平线共用色温；保留原图中的建筑和光流细节。
    c.save();c.translate(646,917);c.scale(1,.116);
    const contact=c.createRadialGradient(0,0,42,0,0,555);
    contact.addColorStop(0,'#061d4b9a');contact.addColorStop(.65,'#154a8364');contact.addColorStop(1,'#0e417300');
    c.fillStyle=contact;c.fillRect(-560,-560,1120,1120);c.restore();
    c.drawImage(this.composite,0,TOP);
    c.restore();
    drawSummitRouteMap(c,this.paths,this.summit,scores.map(state=>state.progress),active,ease((arrival-.65)/.35),this.yaw);
    return avatars;
  }

  dispose() {
    // 几何、原画贴图和模型材质都是该舞台独占，热更新或离开时统一释放。
    const geometries=new Set(),materials=new Set(),textures=new Set([this.glowMap]);
    this.scene.traverse(object=>{
      if(object.geometry)geometries.add(object.geometry);
      if(object.material) {
        materials.add(object.material);
        if(object.material.map)textures.add(object.material.map);
      }
    });
    this.markers.flatMap(marker=>marker.textures).forEach(texture=>textures.add(texture));
    geometries.forEach(item=>item.dispose());
    materials.forEach(item=>item.dispose());
    textures.forEach(item=>item.dispose());
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
