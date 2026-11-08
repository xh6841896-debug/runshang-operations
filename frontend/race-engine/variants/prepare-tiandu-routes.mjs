import { readFile, writeFile } from 'node:fs/promises';
import { CatmullRomCurve3, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const model=await readFile(new URL('../../public/race-engine/variants/models/tiandu-stage.glb',import.meta.url));
const {scene}=await new GLTFLoader().parseAsync(model.buffer.slice(model.byteOffset,model.byteOffset+model.byteLength),'');
scene.updateMatrixWorld(true);
const terrain=scene.getObjectByProperty('isMesh',true),summit=new Vector3(),vertex=new Vector3();
const positions=terrain.geometry.attributes.position;
for(let index=0;index<positions.count;index++){
  terrain.localToWorld(vertex.fromBufferAttribute(positions,index));
  if(vertex.y>summit.y)summit.copy(vertex);
}

const ray=new Raycaster(),down=new Vector3(0,-1,0);
const format=point=>point.toArray().map(value=>Number(value.toFixed(4)));
// 五个山脚方位相差 72°。每路在自己的扇区内绕岩肩，最后汇到主峰附近的独立落点。
const radii=[10,9.15,10.25,9.75,8.4],bend=[.24,-.19,.24,-.24,.18];
const bearings=radii.map((_,index)=>-2.27+index*Math.PI*2/5);
const routes=bearings.map((bearing,index)=>{
  const guides=[1,.89,.75,.61,.49,.37,.26,.16,.065,.012].map((radius,step)=>{
    const t=step/9,angle=bearing+bend[index]*Math.sin(t*Math.PI*2)*Math.sin(t*Math.PI);
    return new Vector3(summit.x+Math.sin(angle)*radius*radii[index],0,summit.z+Math.cos(angle)*radius*radii[index]);
  });
  const path=new CatmullRomCurve3(guides);
  // 路线贴到实际 GLB 三角面，浏览器计分时只读取坐标，无需逐帧投射。
  return Array.from({length:241},(_,step)=>{
    const point=path.getPointAt(step/240);
    ray.set(new Vector3(point.x,22,point.z),down);
    const [hit]=ray.intersectObject(terrain,false);
    if(!hit)throw new Error(`路线 ${index+1} 超出网格：${point.x}, ${point.z}`);
    point.y=hit.point.y+.105;
    return format(point);
  });
});
summit.y+=.06;
await writeFile(new URL('./tiandu-routes.json',import.meta.url),JSON.stringify({summit:format(summit),routes})+'\n');
console.log(routes.map(route=>({start:route[0],finish:route.at(-1),points:route.length})));
