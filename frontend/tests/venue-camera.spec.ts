import { expect, it } from "vitest";
import { cameraIssue, initialCamera, insideFloor } from "../src/venue/camera";
import { createObject, newDocument } from "../src/venue/layout";

/** 验证凹形场地留白、真实遮挡和无效朝向，避免图上能选、提交才失败。 */
it("凹形场地的初始机位位于实际地面内，不能选中轮廓外的画布留白",()=>{
  const doc=newDocument();doc.room.geometry={outline:[{x:0,y:0},{x:12,y:0},{x:12,y:6},{x:6,y:6},{x:6,y:18},{x:0,y:18}],walls:[]};
  const camera=initialCamera(doc);expect(cameraIssue(camera,doc)).toBe("");expect(insideFloor({x:10,y:10},doc)).toBe(false);
  expect(cameraIssue({...camera,x:10,y:10},doc)).toContain("轮廓内");
});
it("镜头不能落在墙或柱内，门洞可以通行，近距离目标不能提交",()=>{
  const doc=newDocument();doc.room.geometry={outline:[{x:0,y:0},{x:12,y:0},{x:12,y:18},{x:0,y:18}],walls:[{start:{x:2,y:0},end:{x:2,y:10},thickness:.2}]};
  const c={x:2,y:3,targetX:6,targetY:8,eyeHeight:1.6};expect(cameraIssue(c,doc)).toContain("墙体");
  doc.objects=[createObject('OBSTACLE',4,4)];expect(cameraIssue({...c,x:4,y:4},doc)).toContain("柱子");
  doc.objects=[createObject('DOOR',4,4)];expect(cameraIssue({...c,x:4,y:4},doc)).toBe("");
  expect(cameraIssue({...c,x:6,y:8},doc)).toContain("0.5米");
});
