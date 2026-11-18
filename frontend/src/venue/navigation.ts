export interface ViewPoint {x:number;y:number;z:number}
// 三种画布使用同一实际倍率范围；适合画布为100%，避免滚轮把场地缩成找不到的点。
export const MIN_VIEW_SCALE=.25, MAX_VIEW_SCALE=20;
export const clampViewScale=(value:number)=>Math.max(MIN_VIEW_SCALE,Math.min(MAX_VIEW_SCALE,value));
/** 滚轮像素、行与页单位统一；触控板保留连续小步，单次大幅滚动不跳过整个场景。 */
export function wheelZoomFactor(event:Pick<WheelEvent,'deltaY'|'deltaMode'>){
  const pixels=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?480:1);
  return Math.exp(-Math.max(-120,Math.min(120,pixels))*.002);
}
/** 反向滚动立即从当前画面回退，不继续追逐尚未完成的正向动画目标。 */
export function nextZoomScale(current:number,target:number,factor:number){
  const base=(factor-1)*(target-current)<0?current:target;
  return clampViewScale(base*factor);
}
/** 倍率由实际距离和透视投影共同决定；近距离改用镜头放大，目标点不随倍率漂移。 */
export function advanceOrbit(position:ViewPoint,target:ViewPoint,zoom:number,fittedDistance:number,factor:number){
  const dx=position.x-target.x,dy=position.y-target.y,dz=position.z-target.z;
  const radius=Math.max(.01,Math.hypot(dx,dy,dz));
  const scale=clampViewScale(fittedDistance/radius*zoom*factor);
  const distance=Math.max(.5,fittedDistance/scale);
  return {position:{x:target.x+dx/radius*distance,y:target.y+dy/radius*distance,z:target.z+dz/radius*distance},target:{...target},zoom:scale*distance/fittedDistance};
}
