export interface ViewPoint {x:number;y:number;z:number}
export const MAX_ORBIT_SCALE=1000;
/** 倍率由实际距离和透视投影共同决定；近距离改用镜头放大，目标点不随倍率漂移。 */
export function advanceOrbit(position:ViewPoint,target:ViewPoint,zoom:number,fittedDistance:number,factor:number){
  const dx=position.x-target.x,dy=position.y-target.y,dz=position.z-target.z;
  const radius=Math.max(.01,Math.hypot(dx,dy,dz));
  const scale=Math.max(.1,Math.min(MAX_ORBIT_SCALE,fittedDistance/radius*zoom*factor));
  const distance=Math.max(.5,fittedDistance/scale);
  return {position:{x:target.x+dx/radius*distance,y:target.y+dy/radius*distance,z:target.z+dz/radius*distance},target:{...target},zoom:scale*distance/fittedDistance};
}
