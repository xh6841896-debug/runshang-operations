import type { PlanPoint, VenueGeometry } from "./blueprint";
import { createObject, type VenueObject } from "./layout";

/** 模型只提供图上事实；尺寸依据和疑似构件不写入正式墙体，比例换算由本机完成。 */
export interface BlueprintDimension { start: PlanPoint; end: PlanPoint; metres: number; text: string; scope: string }
export interface ModelBlueprint {
  geometry: VenueGeometry;
  dimensions: BlueprintDimension[];
  height: { metres: number; text: string } | null;
  uncertain: { start: PlanPoint; end: PlanPoint; label: string }[];
  columns?: { center:PlanPoint; width:number; length:number }[];
  openings?: {kind:'door'|'window';start:PlanPoint;end:PlanPoint;height:number|null;bottom:number|null}[];
}

/** 固定柱与轮廓共用同一图纸比例；只有用户应用草稿后才进入正式方案，避免漏柱后渲染成空厅。 */
export function blueprintColumns(model:ModelBlueprint,width:number,length:number,height:number):VenueObject[] {
  const columns=(model.columns??[]).map((column,index)=>createObject("OBSTACLE",column.center.x*width/100,column.center.y*length/100,{
    width:column.width*width/100,length:column.length*length/100,height,
    label:`固定柱${index+1}`,definitionName:"图纸识别固定柱",locked:true,
  }));
  // 门窗端点共用图纸比例；未标高时使用明确的示意值，员工可在结构属性里校对。
  const openings=(model.openings??[]).flatMap((opening,index)=>{
    const dx=(opening.end.x-opening.start.x)*width/100,dy=(opening.end.y-opening.start.y)*length/100,span=Math.hypot(dx,dy);
    if(span<.4)return [];
    const window=opening.kind==='window',bottom=opening.bottom??(window?.9:0),h=Math.min(opening.height??(window?2:3),height-bottom);
    if(h<.3)return [];
    const rotation=Math.atan2(dy,dx)*180/Math.PI,ex=(Math.abs(dx)+Math.abs(dy/span)*.22)/2,ey=(Math.abs(dy)+Math.abs(dx/span)*.22)/2;
    if(ex*2>width||ey*2>length)return [];
    return [createObject(window?'WINDOW':'DOOR',Math.max(ex,Math.min(width-ex,(opening.start.x+opening.end.x)*width/200)),Math.max(ey,Math.min(length-ey,(opening.start.y+opening.end.y)*length/200)),{
      width:span,length:.22,height:h,bottom,rotation,role:'structure',locked:true,
      label:`识别${window?'窗':'门'}${index+1}${opening.height===null?'（高度示意）':''}`,definitionName:'图纸识别门窗',opening:{kind:window?'window':span>1.4?'double':'single',angle:0},
    })];
  });
  return [...columns,...openings];
}

/** 百分比坐标先还原为图片像素，避免把非正方形图片的横纵坐标当成同一比例。 */
export function resolveBlueprintScale(dimensions: BlueprintDimension[], imageWidth: number, imageHeight: number) {
  const minimum = Math.max(imageWidth, imageHeight) * .04;
  const seen = new Set<string>();
  const candidates = dimensions.flatMap((dimension, index) => {
    const a = { x: dimension.start.x * imageWidth / 100, y: dimension.start.y * imageHeight / 100 };
    const b = { x: dimension.end.x * imageWidth / 100, y: dimension.end.y * imageHeight / 100 };
    const pixels = Math.hypot(b.x - a.x, b.y - a.y);
    const key = [a, b].map(p => `${Math.round(p.x)},${Math.round(p.y)}`).sort().join(":");
    if (pixels < minimum || seen.has(key) || !Number.isFinite(dimension.metres) || dimension.metres <= 0) return [];
    seen.add(key);
    return [{ index, scale: dimension.metres / pixels }];
  });
  // 允许扫描和端点定位的小误差；相互冲突的两组尺寸不能靠取平均掩盖。
  const groups = candidates.map(candidate => candidates.filter(other => Math.abs(other.scale / candidate.scale - 1) <= .08))
    .sort((a, b) => b.length - a.length);
  const group = groups[0] ?? [];
  if (!group.length || group.length <= candidates.length / 2) return {
    matched: [] as number[], rejected: dimensions.map((_, index) => index),
    issue: candidates.length ? "尺寸标注比例冲突，请选择可信尺寸手动校准。" : "没有可用的平面尺寸，请手动校准。",
  };
  const scales = group.map(candidate => candidate.scale).sort((a, b) => a - b);
  const middle = Math.floor(scales.length / 2);
  const scale = scales.length % 2 ? scales[middle]! : (scales[middle - 1]! + scales[middle]!) / 2;
  const width = imageWidth * scale, length = imageHeight * scale;
  const matched = group.map(candidate => candidate.index);
  const rejected = dimensions.flatMap((_, index) => matched.includes(index) ? [] : [index]);
  if (width < 1 || length < 1 || Math.max(width, length) > 300) return {
    matched: [] as number[], rejected: dimensions.map((_, index) => index), issue: "标注换算超出场地范围，请核对单位和尺寸端点。",
  };
  return { width, length, matched, rejected,
    issue: rejected.length ? "部分标注与主要比例不一致，已标为待核对。" : group.length === 1 ? "仅有一条可用尺寸，请对照原图核对。" : "" };
}
