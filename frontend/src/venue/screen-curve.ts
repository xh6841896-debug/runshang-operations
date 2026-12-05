import type { VenueObject } from "./layout";

export const MAX_SCREEN_CURVE=120;
const SEGMENTS=24;

// 宽度是屏幕两端的直线距离。正角使两端向屏幕正面（局部 -Y）弯曲；占地仍以原中心旋转。
export function screenArc(width:number,angle:number,span=1):[number,number][] {
  const half=Math.abs(angle)*Math.PI/360;
  if(!half)return [[-width*span/2,0],[width*span/2,0]];
  const radius=width/(2*Math.sin(half)),mid=width/4*Math.tan(half/2),direction=Math.sign(angle);
  return Array.from({length:SEGMENTS+1},(_,index)=>{
    const step=(2*index/SEGMENTS-1)*half*span;
    return [radius*Math.sin(step),direction*(mid-2*radius*Math.sin(step/2)**2)];
  });
}

export function screenArcLength(width:number,angle:number) {
  const half=Math.abs(angle)*Math.PI/360;
  return half?width*half/Math.sin(half):width;
}

/** 平面、尺寸边界和保存模板使用同一个弧形屏幕占地。 */
export function footprintDepth(item:Pick<VenueObject,"type"|"width"|"length"|"screenCurve">) {
  const curve=item.type==="SCREEN"?item.screenCurve??0:0;
  return item.length+item.width/2*Math.tan(Math.abs(curve)*Math.PI/720);
}
export function screenOutline(item:Pick<VenueObject,"width"|"length"|"screenCurve">):[number,number][] {
  const arc=screenArc(item.width,item.screenCurve??0),offset=item.length/2;
  return [...arc.map(([x,y]):[number,number]=>[x,y-offset]),...arc.reverse().map(([x,y]):[number,number]=>[x,y+offset])];
}
export function screenPoints(item:Pick<VenueObject,"width"|"length"|"screenCurve">) {
  return screenOutline(item).map(point=>point.join(",")).join(" ");
}
