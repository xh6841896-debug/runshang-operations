import { describe, expect, it } from "vitest";
import { blueprintColumns, resolveBlueprintScale, type BlueprintDimension } from "../src/venue/blueprint-model";

/** 用非正方形图纸和真实标注关系验证米制换算，避免尺寸箭头、重复标注及冲突导致错误比例。 */
const horizontal: BlueprintDimension = { start: {x:10,y:10}, end: {x:90,y:10}, metres:49.3, text:"49.3米", scope:"主体总跨度" };
const vertical: BlueprintDimension = { start: {x:10,y:20}, end: {x:10,y:75}, metres:23.7, text:"23.7米", scope:"厅内进深" };

describe("图纸标注比例", () => {
  it("在非正方形图片上交叉校准长宽，画布留白不等于厅内净尺寸", () => {
    const result = resolveBlueprintScale([horizontal, vertical],1000,700);
    expect(result.matched).toEqual([0,1]);
    expect(result.width).toBeCloseTo(61.592,2);
    expect(result.length! / result.width!).toBeCloseTo(.7);
    expect(result.width).toBeGreaterThan(49.3);
  });
  it("少量冲突标注不会拉歪主要比例，且必须显示为待核对", () => {
    const result = resolveBlueprintScale([horizontal,vertical,{...vertical,metres:7,start:{x:50,y:20},end:{x:50,y:75}}],1000,700);
    expect(result.matched).toEqual([0,1]);
    expect(result.rejected).toEqual([2]);
    expect(result.issue).toContain("待核对");
  });
  it("互相矛盾的标注不自动取平均，等待手动校准", () => {
    const result = resolveBlueprintScale([horizontal,{...vertical,metres:7}],1000,700);
    expect(result.width).toBeUndefined();
    expect(result.issue).toContain("冲突");
  });
  it("重复标注不能增加支持票，缺失尺寸或文字框般短线不校准", () => {
    const duplicate={...horizontal,start:horizontal.end,end:horizontal.start};
    expect(resolveBlueprintScale([horizontal,duplicate],1000,700).matched).toHaveLength(1);
    expect(resolveBlueprintScale([],1000,700).width).toBeUndefined();
    expect(resolveBlueprintScale([{...horizontal,end:{x:11,y:10}}],1000,700).width).toBeUndefined();
  });
});

/** 固定柱必须与轮廓使用相同的横纵换算，供同步预览和最终渲染共用。 */
it("固定柱按图纸双轴比例换算，保留层高和固定属性",()=>{
  const result=blueprintColumns({geometry:{outline:[],walls:[]},dimensions:[],height:null,uncertain:[],columns:[{center:{x:25,y:50},width:1,length:2}]},80,40,8.9);
  expect(result).toHaveLength(1);expect(result[0]).toMatchObject({type:"OBSTACLE",x:20,y:20,width:.8,length:.8,height:8.9,locked:true});
});
it('识别门窗沿图上端点生成原生构件，缺少标高使用可修改的示意值',()=>{
  const result=blueprintColumns({geometry:{outline:[],walls:[]},dimensions:[],height:null,uncertain:[],openings:[{kind:'door',start:{x:10,y:50},end:{x:20,y:50},height:null,bottom:null},{kind:'window',start:{x:40,y:20},end:{x:40,y:40},height:2.2,bottom:1}]},50,30,8.9);
  expect(result[0]).toMatchObject({type:'DOOR',x:7.5,y:15,width:5,height:3,opening:{kind:'double',angle:0},role:'structure'});
  expect(result[1]).toMatchObject({type:'WINDOW',x:20,y:9,width:6,height:2.2,bottom:1,rotation:90});
});
