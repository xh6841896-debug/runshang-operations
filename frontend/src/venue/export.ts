import { layoutSvg, type VenueDocument } from './layout';

/** 平面与三维统一使用 4K 长边；像素数量独立于窗口宽度、系统缩放和设备像素比。 */
export function venueExportSize(width:number,height:number){
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw new Error('画面尺寸无效，请调整场地尺寸后重试。');
  const ratio=3840/Math.max(width,height);
  return {width:Math.max(1,Math.round(width*ratio)),height:Math.max(1,Math.round(height*ratio))};
}
export function canvasPng(canvas:HTMLCanvasElement):Promise<Blob>{
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('超高清图片生成失败，请重试。')),'image/png'));
}
/** 从矢量文档直接按目标像素光栅化，避免先生成小图再放大；完成或失败都释放临时画布。 */
export async function venuePlanPng(document:VenueDocument,onStage?:(index:number)=>Promise<void>):Promise<Blob>{
  await onStage?.(0);
  const size=venueExportSize(document.room.width+2,document.room.length+2);
  const url=URL.createObjectURL(new Blob([layoutSvg(document,size)],{type:'image/svg+xml'}));
  const canvas=window.document.createElement('canvas');
  try{
    const image=new Image();image.src=url;await image.decode();
    await onStage?.(1);canvas.width=size.width;canvas.height=size.height;
    const context=canvas.getContext('2d');if(!context)throw new Error('浏览器无法生成超高清平面图。');
    context.fillStyle='#fff';context.fillRect(0,0,size.width,size.height);context.drawImage(image,0,0,size.width,size.height);
    await onStage?.(2);return await canvasPng(canvas);
  }finally{URL.revokeObjectURL(url);canvas.width=0;canvas.height=0;}
}
