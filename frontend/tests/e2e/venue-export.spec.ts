import { test, expect, type Page, type Download } from '../fixtures/isolated-test';
import { prepareArtPage } from '../fixtures/art-design-server';
import { envelope, resource, user } from '../fixtures/art-design-data';
import { readFile, copyFile } from 'node:fs/promises';
import { createObject, newDocument } from '../../src/venue/layout';

/** 数据只来自隔离夹具，但 SVG 光栅化、Three.js/WebGL 和 PNG 下载都使用真实实现，不访问存储或写业务库。 */
async function fixture(page:Page){
  await prepareArtPage(page);const document=newDocument();document.name='4K 验收场地';document.room.estimated=false;
  document.objects=[createObject('TABLE',5,6,{label:'会议长桌'}),createObject('CHAIR',5,7),createObject('SOFA',8,11)];
  await page.route('**/api/v1/auth/me',route=>route.fulfill({json:envelope({...user,permissions:['resource:read','project:read']})}));
  await page.route('**/api/v1/resources/*/layout',route=>route.fulfill({json:envelope({venueId:resource.id,venueName:'只读场地',revision:0,document,templates:[],activitySnapshot:false})}));
  const loaded=page.waitForResponse(response=>new URL(response.url()).pathname===`/api/v1/resources/${resource.id}/layout`);
  await page.goto(`/resources/${resource.id}/layout`);expect((await loaded).status()).toBe(200);await expect(page.locator('.plan-svg')).toBeVisible();
  await expect(page.locator('.three-host canvas')).toBeVisible();
}
async function pngSize(download:Download){
  const path=await download.path();expect(path).not.toBeNull();const bytes=await readFile(path!);
  expect(bytes.subarray(0,8)).toEqual(Buffer.from([137,80,78,71,13,10,26,10]));
  return {path:path!,width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20)};
}
async function expectPainted(page:Page,path:string){
  const bytes=await readFile(path);
  const colors=await page.evaluate(async source=>{
    const image=new Image();image.src=source;await image.decode();
    const canvas=document.createElement('canvas');canvas.width=64;canvas.height=64;const context=canvas.getContext('2d')!;
    context.drawImage(image,0,0,64,64);const pixels=context.getImageData(0,0,64,64).data,values=new Set<string>();
    for(let index=0;index<pixels.length;index+=4)values.add(`${pixels[index]},${pixels[index+1]},${pixels[index+2]}`);
    return values.size;
  },'data:image/png;base64,'+bytes.toString('base64'));
  expect(colors).toBeGreaterThan(10);
}
test('只读场地的平面和三维导出真实 4K PNG，导出后预览仍可操作',async({page},info)=>{
  test.setTimeout(90000);await fixture(page);
  await page.getByRole('button',{name:'清单',exact:true}).click();
  let downloaded=page.waitForEvent('download');await page.getByRole('button',{name:'导出平面PNG（4K）',exact:true}).click();const plan=await pngSize(await downloaded);
  expect(plan.width).toBe(2688);expect(plan.height).toBe(3840);await expectPainted(page,plan.path);await copyFile(plan.path,info.outputPath('venue-plan-4k.png'));
  const before=await page.locator('.three-host canvas').evaluate((canvas:HTMLCanvasElement)=>({width:canvas.width,height:canvas.height}));
  downloaded=page.waitForEvent('download');await page.getByRole('button',{name:'导出三维图（4K）',exact:true}).click();const three=await pngSize(await downloaded);
  expect(Math.max(three.width,three.height)).toBe(3840);expect(three.width/three.height).toBeCloseTo(before.width/before.height,2);await expectPainted(page,three.path);await copyFile(three.path,info.outputPath('venue-three-4k.png'));
  expect(await page.locator('.three-host canvas').evaluate((canvas:HTMLCanvasElement)=>({width:canvas.width,height:canvas.height}))).toEqual(before);
  await page.getByRole('button',{name:'重置视角',exact:true}).click();await expect(page.getByRole('button',{name:'导出三维图（4K）',exact:true})).toBeEnabled();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('PNG 编码失败可重试，三维导出失败不隐藏或改尺寸的正常预览',async({page})=>{
  test.setTimeout(90000);await fixture(page);
  // 仅让下一次 4K 画布编码失败；仍执行真实离屏 WebGL 渲染和原组件的恢复逻辑。
  await page.evaluate(()=>{
    const original=HTMLCanvasElement.prototype.toBlob;let fail=true;
    HTMLCanvasElement.prototype.toBlob=function(callback,type,quality){if(fail&&Math.max(this.width,this.height)===3840){fail=false;callback(null);return;}original.call(this,callback,type,quality);};
  });
  await page.getByRole('button',{name:'导出三维图（4K）',exact:true}).click();await expect(page.locator('.venue-three [role="alert"]')).toContainText('超高清图片生成失败');await expect(page.locator('.three-host canvas')).toBeVisible();
  const downloaded=page.waitForEvent('download');await page.getByRole('button',{name:'导出三维图（4K）',exact:true}).click();const retried=await pngSize(await downloaded);expect(Math.max(retried.width,retried.height)).toBe(3840);
  await expect(page.locator('.venue-three [role="alert"]')).toHaveCount(0);
});
