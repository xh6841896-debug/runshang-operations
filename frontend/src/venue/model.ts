import type { VenueModel } from "./layout";

/** OBJ 仅提取有限数量的顶点和面，忽略材质/纹理且不访问任何外部资源；坐标归一化后按用户实测尺寸重建。 */
export function parseObj(text: string): {model:VenueModel;dimensions:{width:number;length:number;height:number}} {
  if(text.length>2_000_000)throw new Error("OBJ 最多2MB，请简化模型。");
  const vertices:number[][]=[],indices:number[]=[];
  for(const line of text.split(/\r?\n/)) {
    const parts=line.trim().split(/\s+/);
    if(parts[0]==='v') {const point=parts.slice(1,4).map(Number);if(point.length!==3 || !point.every(Number.isFinite) || point.some(v=>Math.abs(v)>1e6) || vertices.length>=30000)throw new Error("OBJ 顶点无效或超过30000个。");vertices.push(point);}
    if(parts[0]==='f') {
      const face=parts.slice(1).map(value=>{const raw=Number(value.split('/')[0]);return raw<0?vertices.length+raw:raw-1;});
      if(face.length<3 || face.length>100 || face.some(index=>!Number.isInteger(index) || index<0 || index>=vertices.length))throw new Error("OBJ 面索引无效。");
      for(let i=1;i<face.length-1;i++)indices.push(face[0]!,face[i]!,face[i+1]!);
      if(indices.length>60000)throw new Error("OBJ 最多20000个三角面，请简化模型。");
    }
  }
  if(!vertices.length || !indices.length)throw new Error("OBJ 缺少有效几何，请导出含顶点和面的 OBJ。");
  const min=[0,1,2].map(axis=>Math.min(...vertices.map(v=>v[axis]!))),max=[0,1,2].map(axis=>Math.max(...vertices.map(v=>v[axis]!)));
  const spans=max.map((value,i)=>value-min[i]!);
  if(spans.some(value=>value<=0))throw new Error("模型必须具有非零长宽高。");
  return {model:{vertices:vertices.flatMap(v=>v.map((value,axis)=>(value-min[axis]!)/spans[axis]!-(axis===1?0:.5))),indices},dimensions:{width:spans[0]!,length:spans[2]!,height:spans[1]!}};
}
