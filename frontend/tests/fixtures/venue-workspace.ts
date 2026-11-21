import {expect,type Page} from "@playwright/test";
import {newDocument} from "../../src/venue/layout";

/** 用已确认的矩形底图直接进入布置，避免把尚待校准的草图当成场地资产。 */
export function readyFloor(){
 const doc=newDocument(),outline=[{x:0,y:0},{x:12,y:0},{x:12,y:18},{x:0,y:18}];
 doc.room.estimated=false;doc.room.geometry={outline,walls:outline.map((start,i)=>({start,end:outline[(i+1)%4]!,thickness:.2}))};return doc;
}
export async function category(page:Page,name:string){
 const button=page.getByRole("navigation",{name:"场地资源分类"}).getByRole("button",{name,exact:true});
 if(await button.getAttribute("aria-pressed")!=="true")await button.click();
}
export async function placeAsset(page:Page,name:string){
 await category(page,"布置");await page.locator(".venue-asset-drawer").getByRole("button",{name,exact:true}).click();
 const svg=page.locator(".plan-svg");await svg.hover();const point=await svg.evaluate((e:SVGSVGElement)=>{const v=e.createSVGPoint();v.x=6;v.y=8;const p=v.matrixTransform(e.getScreenCTM()!),r=e.getBoundingClientRect();return {x:p.x-r.x,y:p.y-r.y};});
 await svg.click({position:point});await expect(page.getByLabel("名称 / 桌签文字",{exact:true})).toBeVisible();
}
