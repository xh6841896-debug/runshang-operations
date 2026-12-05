/** 台阶舞台以 1280 × 1152 为坐标基准，移位和后台拖动都使用同一份画布几何。 */
export function placeElement(context,id,x,y,width,height){
  const canvas=context.canvas;
  if(canvas.raceBounds)
    canvas.raceBounds[id]={x:x/12.8,y:y/11.52,width:width/12.8,height:height/11.52};
  const saved=canvas.raceElements?.[id];
  if(!saved)return;
  const left=Math.max(0,Math.min(1280-width,saved.x*12.8));
  const top=Math.max(0,Math.min(1152-height,saved.y*11.52));
  context.translate(left-x,top-y);
}
