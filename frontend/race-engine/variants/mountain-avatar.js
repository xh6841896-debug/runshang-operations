import { clamp,ease } from './board-art.js';

export const MOUNTAIN_AVATAR_HEIGHT=101;

/** 变动提示先出现，角色、比分和路线随后一起前进。跨越底座时只显示同一份原 IP。 */
export function summitMotion(score,event,now){
  if(!event)return {progress:score,handoff:score>0?1:0,travel:0,age:0};
  const age=(now-event.at)/1000;
  const travel=ease(clamp((age-.17)/(event.duration-.27)));
  const progress=event.old+(event.new-event.old)*travel;
  let handoff=1;
  if(event.old===0)handoff=ease(clamp(travel/.38));
  if(event.new===0)handoff=1-ease(clamp((travel-.62)/.38));
  return {progress,handoff,travel,age};
}

/** 配合Sprite关闭距离衰减，以舞台像素确定大小，山脚、山腰和峰顶不再越走越小。 */
export function spritePixelScale(pixelHeight,camera,viewportHeight){
  return pixelHeight*2/(viewportHeight*camera.projectionMatrix.elements[5]);
}
