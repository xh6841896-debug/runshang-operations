import { test, expect, type Page, type Download } from '../fixtures/isolated-test';
import { prepareArtPage } from '../fixtures/art-design-server';
import { envelope, resource, user } from '../fixtures/art-design-data';
import { readFile, copyFile } from 'node:fs/promises';
import { createObject, newDocument, type VenueDocument } from '../../src/venue/layout';

/** 数据只来自隔离夹具，但 SVG 光栅化、Three.js/WebGL 和 PNG 下载都使用真实实现，不访问存储或写业务库。 */
async function fixture(page:Page, editable=false, configure?:()=>Promise<void>){
  await prepareArtPage(page);let document=newDocument(), revision=0;document.name='4K 验收场地';document.room.estimated=false;
  document.objects=editable
    ? [createObject('TABLE',3,3,{label:'会议长桌'}),createObject('ROUND_TABLE',8,4),createObject('CHAIR',3,3.75),createObject('CHECKIN',8,6.8)]
    : [createObject('TABLE',5,6,{label:'会议长桌'}),createObject('CHAIR',5,7),createObject('SOFA',8,11)];
  if(editable) document.room.length=9;
  await page.route('**/api/v1/auth/me',route=>route.fulfill({json:envelope({...user,permissions:['resource:read','project:read',...(editable?['resource:manage']:[])]})}));
  await page.route('**/api/v1/resources/*/layout',route=>{
    if(route.request().method()==='PUT') {
      document=route.request().postDataJSON().document as VenueDocument;
      revision++;
    }
    return route.fulfill({json:envelope({venueId:resource.id,venueName:editable?'图纸建模场地':'只读场地',revision,document,templates:[],activitySnapshot:false})});
  });
  await page.route('**/api/v1/venue-layout/deepseek',route=>route.fulfill({json:envelope(false)}));
  await configure?.();
  const loaded=page.waitForResponse(response=>new URL(response.url()).pathname===`/api/v1/resources/${resource.id}/layout`);
  await page.goto(`/resources/${resource.id}/layout`);expect((await loaded).status()).toBe(200);await expect(page.locator('.plan-svg')).toBeAttached();
  await expect(page.locator('.three-host canvas')).toBeAttached({timeout:20000});
  return () => document;
}
// 窄屏在原位置切换视图，保持真实 Three.js 实例和建模草稿，不恢复上下堆叠。
async function showThree(page:Page){if((page.viewportSize()?.width||0)<=650)await page.getByRole('navigation',{name:'切换场地视图'}).getByRole('button',{name:'三维预览',exact:true}).click();}
async function showPlan(page:Page){if((page.viewportSize()?.width||0)<=650)await page.getByRole('navigation',{name:'切换场地视图'}).getByRole('button',{name:'二维编辑',exact:true}).click();}
async function pngSize(download:Download){
  const path=await download.path();expect(path).not.toBeNull();const bytes=await readFile(path!);
  expect(bytes.subarray(0,8)).toEqual(Buffer.from([137,80,78,71,13,10,26,10]));
  return {path:path!,width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20)};
}
async function expectPainted(page:Page,path:string, checkFraming=false){
  const bytes=await readFile(path);
  const result=await page.evaluate(async source=>{
    const image=new Image();image.src=source;await image.decode();
    const canvas=document.createElement('canvas');canvas.width=64;canvas.height=64;const context=canvas.getContext('2d')!;
    context.drawImage(image,0,0,64,64);const pixels=context.getImageData(0,0,64,64).data,values=new Set<string>();
    for(let index=0;index<pixels.length;index+=4)values.add(`${pixels[index]},${pixels[index+1]},${pixels[index+2]}`);
    let edgePainted=false;
    for(let x=0;x<64;x++) for(const index of [4*x,4*(63*64+x),4*x*64,4*(x*64+63)])
      if(pixels[index]!==pixels[0] || pixels[index+1]!==pixels[1] || pixels[index+2]!==pixels[2]) edgePainted=true;
    return {colors:values.size,edgePainted};
  },'data:image/png;base64,'+bytes.toString('base64'));
  expect(result.colors).toBeGreaterThan(10);
  if(checkFraming) expect(result.edgePainted).toBe(false);
}

/** 最小矢量 PDF 夹具，经过真实 PDF worker 生成描图底图。 */
function planPdf() {
  const lines='0.5 w 10 10 m 110 10 l 110 80 l 70 80 l 70 60 l 10 60 l h S\n';
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 120 90] /Resources << >> /Contents 4 0 R >>',
    `<< /Length ${lines.length} >>\nstream\n${lines}endstream`];
  let pdf='%PDF-1.4\n';
  const offsets=objects.map((object,i)=>{const offset=pdf.length;pdf+=`${i+1} 0 obj\n${object}\nendobj\n`;return offset;});
  const xref=pdf.length;
  pdf+=`xref\n0 5\n0000000000 65535 f \n${offsets.map(value=>`${String(value).padStart(10,'0')} 00000 n \n`).join('')}trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf,'ascii');
}
test('只读场地的平面和三维导出真实 4K PNG，导出后预览仍可操作',async({page},info)=>{
  test.setTimeout(90000);await fixture(page);
  await page.locator('.venue-workflow').getByRole('button',{name:/检查导出/}).click();
  let downloaded=page.waitForEvent('download');await page.getByRole('button',{name:'导出平面PNG（4K）',exact:true}).click();const plan=await pngSize(await downloaded);
  expect(plan.width).toBe(2688);expect(plan.height).toBe(3840);await expectPainted(page,plan.path);await copyFile(plan.path,info.outputPath('venue-plan-4k.png'));
  await showThree(page);
  const before=await page.locator('.three-host canvas').evaluate((canvas:HTMLCanvasElement)=>({width:canvas.width,height:canvas.height}));
  downloaded=page.waitForEvent('download');await page.getByRole('button',{name:'导出三维图（4K）',exact:true}).click();const three=await pngSize(await downloaded);
  expect(Math.max(three.width,three.height)).toBe(3840);expect(three.width/three.height).toBeCloseTo(before.width/before.height,2);await expectPainted(page,three.path);await copyFile(three.path,info.outputPath('venue-three-4k.png'));
  expect(await page.locator('.three-host canvas').evaluate((canvas:HTMLCanvasElement)=>({width:canvas.width,height:canvas.height}))).toEqual(before);
  await page.getByRole('button',{name:'重置视角',exact:true}).click();await expect(page.getByRole('button',{name:'导出三维图（4K）',exact:true})).toBeEnabled();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('图纸自动生成可校准的三维草稿，保留凹角、内墙和开口',async({page},info)=>{
  test.setTimeout(90000);
  const saved=await fixture(page,true);
  await page.locator('.venue-workflow').getByRole('button',{name:/建模/}).click();
  const editor=page.getByRole('region',{name:'图纸建模'});
  const canvas=editor.locator('svg.blueprint-svg');
  const file=editor.getByLabel('导入平面图');
  const apply=editor.getByRole('button',{name:'应用识别模型'});
  await file.setInputFiles({name:'矢量图纸.pdf',mimeType:'application/pdf',buffer:planPdf()});
  await expect(editor.getByText('矢量图纸.pdf')).toBeVisible();
  await expect(canvas.locator('image')).toHaveCount(1);
  await expect(apply).toBeEnabled();
  const drawing=await page.evaluate(()=>{
    const canvas=document.createElement('canvas');canvas.width=1200;canvas.height=900;
    const context=canvas.getContext('2d')!;
    context.fillStyle='#fff';context.fillRect(0,0,1200,900);
    context.strokeStyle='#344251';context.lineWidth=8;
    context.beginPath();context.moveTo(100,100);context.lineTo(500,100);
    context.moveTo(536,100);context.lineTo(1100,100);context.lineTo(1100,800);context.lineTo(700,800);
    context.lineTo(700,600);context.lineTo(100,600);context.lineTo(100,100);
    context.moveTo(100,355);context.lineTo(1100,355);context.stroke();
    context.lineWidth=2;context.beginPath();context.moveTo(100,38);context.lineTo(1100,38);context.stroke();
    return canvas.toDataURL('image/png').split(',')[1]!;
  });
  await file.setInputFiles({name:'凹角平面图.png',mimeType:'image/png',buffer:Buffer.from(drawing,'base64')});
  await expect(editor.getByText('凹角平面图.png')).toBeVisible();
  await expect(apply).toBeEnabled();
  await showThree(page);await expect(page.getByRole('button',{name:'剖切查看室内'})).toBeVisible();await showPlan(page);
  expect(saved().room.geometry).toBeUndefined();
  await editor.getByRole('button',{name:'校准实际尺寸'}).click();
  // 自动草稿在校准时按图上两点缩放，校准本身不写入原场地方案。
  const pick=async(x:number,y:number)=>{
    await canvas.scrollIntoViewIfNeeded();
    const position=await canvas.evaluate((element:SVGSVGElement,[x,y]:[number,number])=>{
      const point=element.createSVGPoint();point.x=x;point.y=y;
      const client=point.matrixTransform(element.getScreenCTM()!);
      return {x:client.x,y:client.y};
    },[x,y] as [number,number]);
    await page.mouse.click(position.x,position.y);
  };
  await pick(100,100);await pick(1100,100);
  // 距离框在有校准点时仍须清楚可填，避免空值被提交后只出现泛化错误。
  const metres=editor.getByLabel('两点实际距离（米）');
  const calibrate=editor.getByRole('button',{name:'校准比例'});
  await expect(metres).toBeVisible();
  await expect(calibrate).toBeDisabled();
  await metres.fill('10');
  await calibrate.click();
  await expect(editor.getByText(/比例已校准/)).toBeVisible();
  await apply.click();
  await expect(editor.getByRole('button',{name:'留门洞'})).toBeEnabled();
  await page.getByRole('button',{name:'保存场地底图'}).click();
  await expect(page.getByRole('status').filter({hasText:'场地底图与默认布置已保存'})).toBeVisible();
  const room=saved().room;
  const {outline,walls}=room.geometry!;
  expect(room.estimated).toBe(false);
  expect(outline.length).toBe(6);
  expect(Math.max(...outline.map(p=>p.x))).toBeCloseTo(11,0);
  expect(walls.some(w=>Math.abs(w.start.y-3.55)<.1 && Math.abs(w.end.x-w.start.x)>9)).toBe(true);
  const top=walls.filter(w=>Math.abs(w.start.y-1)<.12 && Math.abs(w.end.y-1)<.12);
  expect(top.some(w=>w.start.x<4 && w.end.x<5.12)).toBe(true);
  expect(top.some(w=>w.start.x>5.22 && w.end.x>10)).toBe(true);
  expect(top.some(w=>w.start.x<5.18 && w.end.x>5.18)).toBe(false);
  expect(walls.every(w=>w.start.y>.7 && w.end.y>.7)).toBe(true);
  expect(JSON.stringify(saved())).not.toMatch(/blob:|凹角平面图/);
  await page.reload();
  await expect(page.locator('.plan-svg polygon')).toHaveCount(2);
  await page.locator('.venue-workflow').getByRole('button',{name:/检查导出/}).click();
  await showThree(page);await page.getByRole('button',{name:'剖切查看室内'}).click();
  await expect(page.getByRole('button',{name:'显示完整墙体'})).toBeVisible();
  const downloaded=page.waitForEvent('download');
  await page.getByRole('button',{name:'导出三维图（4K）',exact:true}).click();
  const rendered=await pngSize(await downloaded);
  await expectPainted(page,rendered.path,true);
  await copyFile(rendered.path,info.outputPath('venue-blueprint-render.png'));
});
test('PNG 编码失败可重试，三维导出失败不隐藏或改尺寸的正常预览',async({page})=>{
  test.setTimeout(90000);await fixture(page);await page.locator('.venue-workflow').getByRole('button',{name:/检查导出/}).click();await showThree(page);
  // 仅让下一次 4K 画布编码失败；仍执行真实离屏 WebGL 渲染和原组件的恢复逻辑。
  await page.evaluate(()=>{
    const original=HTMLCanvasElement.prototype.toBlob;let fail=true;
    HTMLCanvasElement.prototype.toBlob=function(callback,type,quality){if(fail&&Math.max(this.width,this.height)===3840){fail=false;callback(null);return;}original.call(this,callback,type,quality);};
  });
  await page.getByRole('button',{name:'导出三维图（4K）',exact:true}).click();await expect(page.locator('.venue-three [role="alert"]')).toContainText('超高清图片生成失败');await expect(page.locator('.three-host canvas')).toBeVisible();
  const downloaded=page.waitForEvent('download');await page.getByRole('button',{name:'导出三维图（4K）',exact:true}).click();const retried=await pngSize(await downloaded);expect(Math.max(retried.width,retried.height)).toBe(3840);
  await expect(page.locator('.venue-three [role="alert"]')).toHaveCount(0);
});

test('DeepSeek 识图只在主动提交后调用，返回结果应用前保持原方案',async({page})=>{
  test.setTimeout(90000);
  const result={geometry:{outline:[{x:5,y:10},{x:95,y:10},{x:95,y:90},{x:5,y:90}],walls:[
    {start:{x:5,y:10},end:{x:45,y:10},thickness:.4},
    {start:{x:55,y:10},end:{x:95,y:10},thickness:.4},
    {start:{x:95,y:10},end:{x:95,y:90},thickness:.4},
  ]},dimensions:[
    {start:{x:5,y:5},end:{x:95,y:5},metres:54,text:'54米',scope:'主体总跨度'},
    {start:{x:98,y:10},end:{x:98,y:90},metres:36,text:'36米',scope:'主体进深'},
  ],height:{metres:8.9,text:'层高8.9米'},columns:[{center:{x:20,y:40},width:1,length:1.5}],uncertain:[{start:{x:45,y:10},end:{x:45,y:90},label:'疑似活动隔断'}]};
  let uploads=0;
  // 这里只替代模型 HTTP 响应，实际导入、选择、三维生成和保存仍由页面处理。
  const saved=await fixture(page,true,async()=>{
    await page.route('**/api/v1/venue-layout/deepseek*',route=>{
      const request=route.request();
      if(request.method()==='GET') return route.fulfill({json:envelope(true)});
      uploads++;
      expect(new URL(request.url()).searchParams.get('venueId')).toBe(resource.id);
      expect(request.postDataBuffer()?.includes(Buffer.from('filename="drawing.png"'))).toBe(true);
      return route.fulfill({json:envelope(result)});
    });
  });
  await page.locator('.venue-workflow').getByRole('button',{name:/建模/}).click();
  const editor=page.getByRole('region',{name:'图纸建模'});
  await editor.getByLabel('导入平面图').setInputFiles({name:'验收图纸.pdf',mimeType:'application/pdf',buffer:planPdf()});
  const model=editor.getByRole('button',{name:'用 DeepSeek 识图'});
  await expect(editor.getByText('验收图纸.pdf',{exact:true})).toBeVisible({timeout:30000});
  await expect(model).toBeEnabled({timeout:20000});
  expect(uploads).toBe(0);
  await model.click();
  await expect(editor.getByText('比例已校准',{exact:true})).toBeVisible();
  await editor.locator('.blueprint-review>summary').click();
  await expect(editor.getByText('层高：8.9 米',{exact:true})).toBeVisible();
  await editor.getByRole('button',{name:'1. 疑似活动隔断',exact:true}).click();
  await expect(editor.locator('.blueprint-uncertain')).toHaveAttribute('stroke','#df7b13');
  await editor.getByRole('button',{name:'确认是墙，加入模型',exact:true}).click();
  await expect(editor.locator('.blueprint-uncertain')).toHaveCount(0);
  // 校对节点用真实 SVG 键盘操作，草稿改动在应用前仍不写原方案。
  await editor.getByRole('button',{name:'调整节点',exact:true}).click();
  await editor.getByRole('button',{name:'轮廓节点1',exact:true}).press('ArrowRight');
  expect(uploads).toBe(1);
  expect(saved().room.geometry).toBeUndefined();
  await editor.getByRole('button',{name:'应用识别模型'}).click();
  await page.getByRole('button',{name:'保存场地底图'}).click();
  await expect.poll(()=>saved().room.geometry?.walls.length).toBe(4);
  expect(saved().objects.filter(item=>item.definitionName==='图纸识别固定柱')).toHaveLength(1);
  expect(saved().room.geometry?.outline[0]?.x).toBeCloseTo(3.1);
  expect(saved().room.height).toBe(8.9);
  expect(saved().room.width).toBe(60);
  expect(saved().room.length).toBe(45);
  expect(saved().room.estimated).toBe(false);
});

/** 真实工作台的阶段切换、同步视图和暂停入口；云端请求全部由既有隔离夹具承接。 */
test('五阶段场地工作台并排预览，窄屏原位切换，渲染暂停原因可见',async({page},info)=>{
  const mobile=info.project.name==='mobile-chromium';
  if(!mobile)await page.setViewportSize({width:1440,height:1000});
  await fixture(page,true);
  const flow=page.getByRole('navigation',{name:'场地设计流程'});
  await expect(flow.getByRole('button')).toHaveCount(5);
  await expect(flow.getByRole('button',{name:/选场地/})).toHaveAttribute('aria-current','step');
  await expect(page.getByRole('region',{name:'场地选择与概况'})).toBeVisible();
  await expect(page.locator('.plan-svg')).toBeHidden();
  await expect(page.locator('.three-host canvas')).toBeVisible();
  await flow.getByRole('button',{name:/建模/}).click();
  await expect(page.getByRole('region',{name:'图纸建模',exact:true}).getByRole('button',{name:'用 DeepSeek 识图'})).toBeVisible();
  if(!mobile){
    const plan=await page.locator('.venue-view-plan').boundingBox(),three=await page.locator('.venue-view-three').boundingBox();
    expect(three!.x).toBeGreaterThanOrEqual(plan!.x+plan!.width-1);expect(Math.abs(three!.y-plan!.y)).toBeLessThan(2);
  }
  await flow.getByRole('button',{name:/摆放/}).click();
  await page.getByRole('button',{name:'添加物品',exact:true}).click();
  await expect(page.getByLabel('名称 / 桌签文字')).toHaveValue('长桌');
  if(mobile){await showThree(page);await expect(page.locator('.three-host canvas')).toBeVisible();await expect(page.locator('.plan-svg')).toBeHidden();await showPlan(page);await expect(page.locator('.plan-svg')).toBeVisible();}
  else {const canvas=await page.locator('.three-host canvas').boundingBox();expect(canvas!.y+canvas!.height).toBeLessThanOrEqual(page.viewportSize()!.height);await page.screenshot({path:info.outputPath('venue-workflow-desktop.png'),fullPage:false});}
  await flow.getByRole('button',{name:/渲染/}).click();
  await expect(page.getByRole('button',{name:'提交云端渲染',exact:true})).toBeVisible();
  await expect(page.locator('.venue-render .three-host canvas')).toBeVisible();
  await expect(page.locator('.plan-svg')).toBeHidden();
  if(!mobile)await page.screenshot({path:info.outputPath('venue-render-desktop.png'),fullPage:false});
  await expect(page.getByRole('button',{name:'提交云端渲染',exact:true})).toBeDisabled();
  await expect(page.getByText('云端渲染已暂停，请管理员核对实际用量后开放任务额度。',{exact:true}).first()).toBeVisible();
  await flow.getByRole('button',{name:/检查导出/}).click();
  await expect(page.getByRole('button',{name:'导出平面SVG',exact:true})).toBeVisible();
  await expect(page.getByRole('region',{name:'检查与物料'}).getByRole('table')).toBeVisible();
  if(!mobile)await page.screenshot({path:info.outputPath('venue-export-desktop.png'),fullPage:false});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});


/** 已付费返回的图只重扫保存，真实页面点击也不会创建第二个渲染任务。 */
test('渲染失败保留图片后可本机恢复，不再提交云端',async({page})=>{
 let resumed=0,paid=0;let job={id:'retained-job',status:'FAILED',createdAt:'2026-11-12T04:45:00Z',message:'文件安全扫描未完成',imageAvailable:false,canResume:true};
 await fixture(page,true,async()=>{
  await page.route('**/api/v1/venue-render/status',route=>route.fulfill({json:envelope({available:false,message:'云端渲染已暂停'})}));
  await page.route('**/api/v1/venue-render/jobs?*',route=>route.fulfill({json:envelope([job])}));
  await page.route('**/api/v1/venue-render/jobs',route=>{paid++;return route.fulfill({status:500,json:{message:'禁止重复收费'}});});
  await page.route('**/api/v1/venue-render/jobs/retained-job/resume',route=>{resumed++;expect(route.request().method()).toBe('POST');job={...job,status:'SUCCEEDED',message:'',imageAvailable:true,canResume:false};return route.fulfill({json:envelope(job)});});
 });
 await page.locator('.venue-workflow').getByRole('button',{name:/渲染/}).click();
 await expect(page.getByRole('button',{name:'提交云端渲染',exact:true})).toBeDisabled();
 await page.getByRole('button',{name:'重新扫描并保存',exact:true}).click();
 await expect(page.getByRole('button',{name:'查看已保存图片',exact:true})).toBeVisible();
 expect(resumed).toBe(1);expect(paid).toBe(0);
});
