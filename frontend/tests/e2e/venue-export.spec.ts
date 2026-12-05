import { test, expect, type Page, type Download } from '../fixtures/isolated-test';
import { prepareArtPage } from '../fixtures/art-design-server';
import { envelope, resource, user } from '../fixtures/art-design-data';
import { readFile, copyFile } from 'node:fs/promises';
import { createObject, newDocument, type VenueDocument } from '../../src/venue/layout';

/** 数据只来自隔离夹具，但 SVG 光栅化、Three.js/WebGL 和 PNG 下载都使用真实实现，不访问存储或写业务库。 */
async function fixture(page:Page, editable=false, configure?:()=>Promise<void>, seats=0){
  await prepareArtPage(page);let document=newDocument(), revision=0;document.name='4K 验收场地';document.room.estimated=false;
  document.objects=editable
    ? [createObject('TABLE',3,3,{label:'会议长桌'}),createObject('ROUND_TABLE',8,4),createObject('CHAIR',3,3.75),createObject('CHECKIN',8,6.8)]
    : [createObject('TABLE',5,6,{label:'会议长桌'}),createObject('CHAIR',5,7),createObject('SOFA',8,11)];
  // 容量样本使用规则座位阵列，使不同物件数量的浏览器采样可重复。
  if(seats) {
    document.room.length=45; document.room.width=32;
    document.objects=Array.from({length:seats},(_,i)=>createObject('CHAIR',1+i%32,1+Math.floor(i/32)));
  }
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
  await page.route('**/api/v1/venue-layout/visuals?*',route=>route.fulfill({json:envelope({id:'f0000000-0000-4000-8000-000000000001',url:''})}));
  await configure?.();
  const loaded=page.waitForResponse(response=>new URL(response.url()).pathname===`/api/v1/resources/${resource.id}/layout`);
  await page.goto(`/resources/${resource.id}/layout`);expect((await loaded).status()).toBe(200);await expect(page.locator('.plan-svg')).toBeAttached();
  await expect(page.locator('.three-host canvas')).toBeAttached({timeout:20000});
  return () => document;
}
/** 分类面板可收起；重复进入同一类别不误关当前工具。 */
async function openCategory(page:Page,name:string){const item=page.getByRole('navigation',{name:'场地资源分类'}).getByRole('button',{name,exact:true});if(await item.getAttribute('aria-pressed')!=='true')await item.click();}
async function openExport(page:Page){await page.getByRole('navigation',{name:'场地编辑工具'}).getByRole('button',{name:'图纸清单',exact:true}).click();}
/** 用真实描图完成最小矩形；建模仍需确认轮廓与尺寸，模式切换和正式保存分别验证。 */
async function pickPlan(page:Page,x:number,y:number){
 const svg=page.locator('svg.blueprint-svg');await svg.scrollIntoViewIfNeeded();
 const p=await svg.evaluate((e:SVGSVGElement,[x,y])=>{const p=e.createSVGPoint();p.x=x!;p.y=y!;const c=p.matrixTransform(e.getScreenCTM()!),box=e.getBoundingClientRect();return {x:c.x-box.x,y:c.y-box.y};},[x,y]);await svg.click({position:p});
}
async function confirmRectangle(page:Page){
 await openCategory(page,'场地建模');await page.getByRole('navigation',{name:'建筑工具分类'}).getByRole('button',{name:'墙体',exact:true}).click();await page.getByRole('button',{name:'自由绘制轮廓',exact:true}).click();
 for(const [x,y] of [[.5,.5],[11.5,.5],[11.5,8.5],[.5,8.5]])await pickPlan(page,x!,y!);
 await page.getByRole('button',{name:'闭合轮廓',exact:true}).click();await saveLayout(page);await openCategory(page,'布置');await expect(page.locator('.stage-place')).toBeVisible();
}
// 保存仍通过真实组件发送修订号；界面模式切换不再偷偷触发业务写入。
async function saveLayout(page:Page){const saved=page.waitForResponse(r=>r.request().method()==='PUT'&&new URL(r.url()).pathname.endsWith('/layout'));await page.getByRole('button',{name:'保存方案',exact:true}).click();await saved;await expect(page.getByRole('button',{name:'保存方案',exact:true})).toBeEnabled();}
async function enterRender(page:Page){await saveLayout(page);await page.getByRole('navigation',{name:'场地编辑工具'}).getByRole('button',{name:'渲染',exact:true}).click();}
async function toggleFullscreen(page:Page){await page.locator('.studio-utilities').getByRole('button',{name:/^(全屏|退出全屏)$/}).click();}

/** 工作台使用真实组件和隔离API，验证新增物品、净距修改与全屏返回都保留当前方案。 */
test('专业工作台可以点选放置、输入净距并全屏编辑',async({page},info)=>{
  test.setTimeout(90000);
  await fixture(page,true);await confirmRectangle(page);
  const studio=page.locator('#venue-studio');
  await openCategory(page,'布置');
  const library=page.locator('.venue-asset-drawer');await expect(library).toBeVisible();
  await library.getByRole('button',{name:'椅子',exact:true}).click();if(page.viewportSize()!.width<=760)await expect(library).toHaveCount(0);else await expect(library).toBeVisible();
  const svg=page.locator('svg.plan-svg');
  const point=await svg.evaluate((e:SVGSVGElement)=>{const p=e.createSVGPoint();p.x=6;p.y=5;const q=p.matrixTransform(e.getScreenCTM()!);return {x:q.x,y:q.y};});
  await page.mouse.click(point.x,point.y);
  await expect(page.getByLabel('名称 / 桌签文字')).toHaveValue('椅子');
  const dimension=svg.locator('.distance-guide [role=button]').first();await expect(dimension).toBeVisible();await dimension.click();
  const prompt=page.getByRole('dialog');await prompt.locator('input').fill('1.25');await prompt.getByRole('button',{name:'应用',exact:true}).click();
  await expect(svg.locator('.distance-guide').filter({hasText:'1.25 m'})).toHaveCount(1);
  await page.getByRole('button',{name:'全屏',exact:true}).click();await expect(studio).toHaveClass(/venue-focus/);
  await expect(page.locator('.venue-view-three')).toBeHidden();
  await toggleFullscreen(page);await expect(studio).not.toHaveClass(/venue-focus/);
  await page.locator('.studio-menu').filter({has:page.getByText('显隐',{exact:true})}).locator('summary').click();await page.getByRole('button',{name:'左右对照',exact:true}).click();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await toggleFullscreen(page);
  await studio.screenshot({path:info.outputPath('venue-studio.png')});
});

test('主视觉与命名机位保存在方案中，刷新可以恢复个人草稿',async({page},info)=>{
  test.setTimeout(90000);
  let visual='';const asset='11111111-1111-4111-8111-111111111111';
  await fixture(page,true,async()=>{
    await page.route('**/api/v1/venue-layout/visuals?*',r=>r.fulfill({json:envelope({id:asset,url:visual})}));
    await page.route('**/api/v1/venue-layout/visuals/*?*',r=>r.fulfill({json:envelope({url:visual})}));
  });await confirmRectangle(page);
  visual=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=640;c.height=320;const x=c.getContext('2d')!;x.fillStyle='#134a76';x.fillRect(0,0,640,320);x.fillStyle='#fff';x.font='bold 60px sans-serif';x.fillText('EVENT 2026',90,180);return c.toDataURL('image/png');});
  await openCategory(page,'舞台');const library=page.locator('.venue-asset-drawer');await library.getByRole('button',{name:'屏幕',exact:true}).click();
  const point=await page.locator('svg.plan-svg').evaluate((e:SVGSVGElement)=>{const p=e.createSVGPoint();p.x=6;p.y=6;const q=p.matrixTransform(e.getScreenCTM()!);return {x:q.x,y:q.y};});await page.mouse.click(point.x,point.y);
  await page.getByLabel('上传主视觉（PNG/JPG）').setInputFiles({name:'visual.png',mimeType:'image/png',buffer:Buffer.from(visual.split(',')[1]!,'base64')});await expect(page.getByAltText('物品主视觉预览')).toBeVisible();
  await enterRender(page);await page.getByText('精确坐标',{exact:true}).click();for(const [name,value] of [['镜头X(m)','6'],['镜头Y(m)','1'],['目标X(m)','6'],['目标Y(m)','6']])await page.getByLabel(name!).fill(value!);await page.getByLabel('机位名称').fill('舞台正面');await page.getByRole('button',{name:'保存机位到方案',exact:true}).click();
  await expect(page.getByLabel('已保存机位')).toHaveValue(/v_/);
  await expect(page.locator('.venue-draft-status')).toContainText('草稿已保存');
  page.on('dialog',dialog=>dialog.accept());await page.reload();await expect(page.locator('.form-draft-notice')).toContainText('有未提交的草稿');await page.getByRole('button',{name:'恢复填写',exact:true}).click();
  // 恢复后的摆放入口沿用新资源分类，已保存机位和主视觉仍须保留。
  await openCategory(page,'布置');await enterRender(page);await expect(page.getByLabel('已保存机位').getByRole('option',{name:'舞台正面'})).toHaveCount(1);
  await page.getByLabel('已保存机位').selectOption({label:'舞台正面'});await expect(page.getByText('正在加载主视觉…',{exact:true})).toHaveCount(0);await toggleFullscreen(page);await page.locator('#venue-studio').screenshot({path:info.outputPath('venue-studio-render.png')});
});

test('建模可直接安装窗户并编辑固定构件，活动物料排除建筑',async({page})=>{
  test.setTimeout(90000);const saved=await fixture(page,true);await confirmRectangle(page);
  await openCategory(page,'场地建模');
  await page.getByRole('navigation',{name:'建筑工具分类'}).getByRole('button',{name:'门窗',exact:true}).click();await page.getByRole('button',{name:'窗户',exact:true}).click();await pickPlan(page,6,.5);
  await expect(page.getByRole('heading',{name:'编辑门窗',exact:true})).toBeVisible();await expect(page.getByLabel('窗台高度(m)')).toHaveValue('0.9');
  await page.getByLabel('门窗宽(m)',{exact:true}).fill('2.5');await page.getByLabel('门窗宽(m)',{exact:true}).blur();const savedResponse=page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/layout'));await page.getByRole('button',{name:'保存方案',exact:true}).click();await savedResponse;await openCategory(page,'布置');await expect(page.locator('.stage-place')).toBeVisible();
  expect(saved().objects.find(o=>o.type==='WINDOW')).toMatchObject({width:2.5,opening:{kind:'window'},bottom:.9,role:'structure'});
  await page.locator('.plan-object').filter({hasText:'窗户'}).click();await page.getByRole('button',{name:'在建模中编辑固定构件',exact:true}).click();await expect(page.getByRole('region',{name:'场地建模工作台'}).getByLabel('门窗宽(m)',{exact:true})).toHaveValue('2.5');
  await enterRender(page);await openExport(page);
  const download=page.waitForEvent('download');await page.getByRole('button',{name:'导出物料CSV',exact:true}).click();const file=await download;const content=await readFile((await file.path())!,'utf8');
  expect(content).toContain('长桌');expect(content).not.toContain('窗户');
});
// 窄屏在原位置切换视图，保持真实 Three.js 实例和建模草稿，不恢复上下堆叠。
async function showThree(page:Page){const views=page.getByRole('navigation',{name:'画布布局'});if(await views.isVisible())await views.getByRole('button',{name:/^3D/}).click();}
async function showPlan(page:Page){if(await page.locator('.venue-views').getAttribute('data-layout')!=='plan')await page.getByRole('navigation',{name:'画布布局'}).getByRole('button',{name:/^平面/}).click();}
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
/** 未闭合轮廓、私有图纸与校准阶段跨刷新恢复，正式方案不能误保存成半成品。 */
test('未完成描图刷新后恢复原图、三个轮廓点和当前步骤',async({page})=>{
  test.setTimeout(90000);let drawing='',recoveredDrawing='',recognizedAsPng:boolean|undefined;
  await fixture(page,true,async()=>{
    await page.route('**/api/v1/venue-layout/visuals/*?*',route=>route.fulfill({json:envelope({url:recoveredDrawing})}));
    await page.route('**/api/v1/venue-layout/deepseek',route=>route.fulfill({json:envelope(true)}));
    await page.route('**/api/v1/venue-layout/deepseek?*',route=>{const body=route.request().postDataBuffer()!;recognizedAsPng=body.includes(Buffer.from('Content-Type: image/png'))&&body.includes(Buffer.from([137,80,78,71,13,10,26,10]));return route.fulfill({json:envelope({geometry:{outline:[],walls:[]},dimensions:[],height:null,uncertain:[]})});});
  });
  drawing=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=600;c.height=400;const x=c.getContext('2d')!;x.fillStyle='#fff';x.fillRect(0,0,600,400);x.strokeStyle='#000';x.lineWidth=5;x.strokeRect(50,50,500,300);return c.toDataURL('image/png');});
  await openCategory(page,'场地建模');
  recoveredDrawing=await page.evaluate(async source=>{const image=new Image();image.src=source;await image.decode();const c=document.createElement('canvas');c.width=image.width;c.height=image.height;c.getContext('2d')!.drawImage(image,0,0);return c.toDataURL('image/jpeg',.88);},drawing);
  await page.getByLabel('导入平面图',{exact:true}).setInputFiles({name:'恢复用底图.png',mimeType:'image/png',buffer:Buffer.from(drawing.split(',')[1]!,'base64')});
  await expect(page.getByRole('button',{name:'轮廓不对，重新描绘',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'轮廓不对，重新描绘',exact:true}).click();
  for(const [x,y] of [[1,1],[8,1],[8,4]])await pickPlan(page,x!,y!);
  await expect(page.locator('.blueprint-svg>circle')).toHaveCount(3);
  await expect(page.getByRole('button',{name:'保存方案',exact:true})).toBeDisabled();
  await expect(page.locator('.venue-draft-status')).toContainText('草稿已保存');
  page.on('dialog',dialog=>dialog.accept());await page.reload();await page.getByRole('button',{name:'恢复填写',exact:true}).click();
  await expect(page.locator('.blueprint-svg image')).toHaveCount(1);await expect(page.locator('.blueprint-svg>circle')).toHaveCount(3);
  await expect(page.locator('.model-steps [aria-current=step]')).toContainText('确认轮廓');
  await expect(page.getByRole('button',{name:'闭合轮廓',exact:true})).toBeEnabled();
  await expect(page.getByRole('button',{name:'保存方案',exact:true})).toBeDisabled();
  // 私有底图使用JPEG压缩，恢复后再次识图必须发送PNG真实字节，而非只改文件名。
  const sent=page.waitForResponse(r=>r.request().method()==='POST'&&r.url().includes('/venue-layout/deepseek?'));await page.getByRole('button',{name:'DeepSeek 辅助读图',exact:true}).click();await sent;expect(recognizedAsPng).toBe(true);
});
test('只读场地的平面和三维导出真实 4K PNG，导出后预览仍可操作',async({page},info)=>{
  test.setTimeout(90000);await fixture(page);
  await openExport(page);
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
  await openCategory(page,'场地建模');
  const editor=page.locator('#venue-studio');
  const canvas=editor.locator('svg.blueprint-svg');
  const file=editor.getByLabel('导入平面图');
  const apply=editor.getByRole('button',{name:'采用草稿并细调'});
  const confirmOutline=editor.getByRole('button',{name:'确认轮廓 → 校准尺寸'});
  await file.setInputFiles({name:'矢量图纸.pdf',mimeType:'application/pdf',buffer:planPdf()});
  // 正式静态资源冷加载包含PDF worker，等待实际底图就绪后再验证后续描绘。
  await expect(editor.getByText('矢量图纸.pdf')).toBeVisible({timeout:30000});
  await expect(canvas.locator('image')).toHaveCount(1);
  await expect(confirmOutline).toBeEnabled();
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
  await expect(confirmOutline).toBeEnabled();
  await showThree(page);await expect(page.getByRole('button',{name:'剖切查看室内'})).toBeVisible();await showPlan(page);
  expect(saved().room.geometry).toBeUndefined();
  await confirmOutline.click();
  // 自动草稿在校准时按图上两点缩放，校准本身不写入原场地方案。
  const pick=async(x:number,y:number)=>{
    await canvas.scrollIntoViewIfNeeded();await canvas.hover();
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
  const calibrate=editor.getByRole('button',{name:'校准比例并继续'});
  await expect(metres).toBeVisible();
  await expect(calibrate).toBeDisabled();
  await metres.fill('10');
  await calibrate.click();
  await expect(editor.locator('.model-steps [aria-current=step]')).toContainText('校对结构');
  await apply.click();
  await expect(editor.getByRole('button',{name:'留门洞'})).toBeEnabled();
  await page.getByRole('button',{name:'保存方案'}).click();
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
  await openCategory(page,'布置');await enterRender(page);await openExport(page);
  await showThree(page);await page.getByRole('button',{name:'剖切查看室内'}).click();
  await expect(page.getByRole('button',{name:'显示完整墙体'})).toBeVisible();
  const downloaded=page.waitForEvent('download');
  await page.getByRole('button',{name:'导出三维图（4K）',exact:true}).click();
  const rendered=await pngSize(await downloaded);
  await expectPainted(page,rendered.path,true);
  await copyFile(rendered.path,info.outputPath('venue-blueprint-render.png'));
});
test('PNG 编码失败可重试，三维导出失败不隐藏或改尺寸的正常预览',async({page})=>{
  test.setTimeout(90000);await fixture(page);await openExport(page);await showThree(page);
  // 仅让下一次 4K 画布编码失败；仍执行真实离屏 WebGL 渲染和原组件的恢复逻辑。
  await page.evaluate(()=>{
    const original=HTMLCanvasElement.prototype.toBlob;let fail=true;
    HTMLCanvasElement.prototype.toBlob=function(callback,type,quality){if(fail&&Math.max(this.width,this.height)===3840){fail=false;callback(null);return;}original.call(this,callback,type,quality);};
  });
  await page.getByRole('button',{name:'导出三维图（4K）',exact:true}).click();await expect(page.locator('.venue-three [role="alert"]')).toContainText('超高清图片生成失败');await expect(page.locator('.three-host canvas')).toBeVisible();
  const downloaded=page.waitForEvent('download');await page.getByRole('button',{name:'导出三维图（4K）',exact:true}).click();const retried=await pngSize(await downloaded);expect(Math.max(retried.width,retried.height)).toBe(3840);
  await expect(page.locator('.venue-three [role="alert"]')).toHaveCount(0);
});

test('DeepSeek 辅助读图保留本机凹形轮廓，尺寸仍需手动校准',async({page})=>{
 test.setTimeout(90000);let uploads=0;
 const result={geometry:{outline:[{x:5,y:10},{x:95,y:10},{x:95,y:90},{x:5,y:90}],walls:[]},dimensions:[{start:{x:5,y:5},end:{x:95,y:5},metres:54,text:'54米',scope:'主体总跨度'},{start:{x:98,y:10},end:{x:98,y:90},metres:36,text:'36米',scope:'主体进深'}],height:{metres:8.9,text:'层高8.9米'},columns:[{center:{x:20,y:40},width:1,length:1.5}],uncertain:[{start:{x:80,y:10},end:{x:80,y:80},label:'待核对墙线'}]};
 const saved=await fixture(page,true,async()=>{await page.route('**/api/v1/venue-layout/deepseek*',route=>{if(route.request().method()==='GET')return route.fulfill({json:envelope(true)});uploads++;return route.fulfill({json:envelope(result)});});});
 await openCategory(page,'场地建模');const editor=page.locator('#venue-studio');
 await editor.getByLabel('导入平面图').setInputFiles({name:'验收图纸.pdf',mimeType:'application/pdf',buffer:planPdf()});
 await expect(editor.getByRole('button',{name:'确认轮廓 → 校准尺寸'})).toBeEnabled({timeout:30000});expect(uploads).toBe(0);
 const outline=editor.locator('svg.blueprint-svg>polygon');await expect(outline).toBeAttached();const count=(await outline.getAttribute('points'))!.split(' ').length;expect(count).toBe(6);
 await editor.getByRole('button',{name:'DeepSeek 辅助读图',exact:true}).click();await expect.poll(()=>uploads).toBe(1);await expect(editor.locator('.blueprint-review')).toBeAttached();
 expect((await outline.getAttribute('points'))!.split(' ').length).toBe(count);expect(saved().room.geometry).toBeUndefined();
 await editor.getByRole('button',{name:'确认轮廓 → 校准尺寸'}).click();await pickPlan(page,200,200);await pickPlan(page,2200,200);await editor.getByLabel('两点实际距离（米）').fill('10');await editor.getByRole('button',{name:'校准比例并继续'}).click();
 // 模型百分比标注叠到本机像素几何上，确认墙段必须落在同一米制位置。
 await editor.locator('.blueprint-review>summary').click();await editor.getByRole('button',{name:'1. 待核对墙线',exact:true}).click();await editor.getByRole('button',{name:'确认是墙，加入模型',exact:true}).click();
 // 采用前不能写入识别构件；员工明确采用后，构件才随确认过的轮廓一起保存。
 expect(saved().objects.some(o=>o.definitionName==='图纸识别固定柱')).toBe(false);
 await editor.getByRole('button',{name:'采用草稿并细调',exact:true}).click();await saveLayout(page);await openCategory(page,'布置');
 expect(saved().room.geometry?.outline).toHaveLength(count);expect(saved().room.height).toBe(8.9);expect(saved().room.estimated).toBe(false);
 // 明确采用识图草稿后纳入柱子，坐标按手工标定比例转换，原本机轮廓保持不变。
 const recognized=saved().objects.filter(o=>o.definitionName==='图纸识别固定柱');expect(recognized).toHaveLength(1);// 有原家具时画布保留旧边界；用同一张图纸中已标定的 80% 墙端核对 20% / 40% 柱心。
 const anchor=saved().room.geometry!.walls.at(-1)!.end;expect(recognized[0]!.x).toBeCloseTo(anchor.x/4,2);expect(recognized[0]!.y).toBeCloseTo(anchor.y/2,2);
 const added=saved().room.geometry!.walls.at(-1)!;expect(added.start.x).toBeCloseTo(9.6,1);expect(added.end.y).toBeCloseTo(7.2,1);
 await openCategory(page,'场地建模');await page.locator('.building-reference summary').click();await page.getByRole('button',{name:'导入图纸 / 辅助识图',exact:true}).click();await page.locator('.model-steps').getByRole('button',{name:/确认轮廓/}).click();
 const appliedPoints=await outline.getAttribute('points');await editor.getByRole('button',{name:'DeepSeek 辅助读图',exact:true}).click();await expect.poll(()=>uploads).toBe(2);await expect(editor.getByRole('button',{name:'DeepSeek 辅助读图',exact:true})).toBeEnabled();
 expect(await outline.getAttribute('points')).toBe(appliedPoints);await expect(editor.getByRole('button',{name:'采用草稿并细调',exact:true})).toHaveCount(0);
});

/** 参考式工作台由资源分类进入编辑，渲染和导出按需打开；所有云端接口均为隔离替身。 */
test('分类工作台切换视图与输出，渲染暂停原因保持可见',async({page},info)=>{
  const mobile=info.project.name==='mobile-chromium';if(!mobile)await page.setViewportSize({width:1440,height:1000});
  await fixture(page,true);await expect(page.locator('.venue-workflow')).toHaveCount(0);await expect(page.getByRole('navigation',{name:'场地资源分类'}).getByRole('button')).toHaveCount(5);
  await expect(page.getByRole('complementary',{name:'建筑建模工具'})).toBeVisible();await confirmRectangle(page);
  await openCategory(page,'布置');await page.locator('.venue-asset-drawer').getByRole('button',{name:'长桌',exact:true}).click();
  const svg=page.locator('svg.plan-svg');await svg.hover();const point=await svg.evaluate((e:SVGSVGElement)=>{const p=e.createSVGPoint();p.x=6;p.y=6;const q=p.matrixTransform(e.getScreenCTM()!),box=e.getBoundingClientRect();return {x:q.x-box.x,y:q.y-box.y};});await svg.click({position:point});
  await expect(page.getByLabel('名称 / 桌签文字')).toHaveValue('长桌');await showThree(page);await expect(page.locator('.three-host canvas')).toBeVisible();await expect(page.locator('.plan-svg')).toBeHidden();await showPlan(page);await expect(page.locator('.plan-svg')).toBeVisible();
  await enterRender(page);await expect(page.locator('.studio-output')).toBeVisible();await expect(page.locator('.venue-render .three-host canvas')).toBeVisible();
  await expect(page.getByRole('button',{name:'提交云端渲染',exact:true})).toBeDisabled();await expect(page.getByText('云端渲染已暂停，请管理员核对实际用量后开放任务额度。',{exact:true}).first()).toBeVisible();
  await openExport(page);await expect(page.getByRole('button',{name:'导出平面SVG',exact:true})).toBeVisible();await expect(page.getByRole('region',{name:'检查与物料'}).getByRole('table')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});


test('点选机位与朝向同步人眼预览，提交当前坐标且切换机位不收费',async({page})=>{
 let sent:{camera:{x:number;y:number;targetX:number;targetY:number;eyeHeight:number}}|undefined;
 await fixture(page,true,async()=>{
  await page.route('**/api/v1/venue-render/status',route=>route.fulfill({json:envelope({available:true,message:'就绪'})}));
  await page.route('**/api/v1/venue-render/jobs?*',route=>route.fulfill({json:envelope([])}));
  await page.route('**/api/v1/venue-render/jobs',route=>{sent=route.request().postDataJSON();return route.fulfill({json:envelope({})});});
 });
 await confirmRectangle(page);await enterRender(page);
 const svg=page.getByRole('img',{name:'拍摄机位平面图'});const pick=async(x:number,y:number)=>{await svg.scrollIntoViewIfNeeded();const c=await svg.evaluate((e:SVGSVGElement,[x,y])=>{const p=e.createSVGPoint();p.x=x!;p.y=y!;const c=p.matrixTransform(e.getScreenCTM()!);return {x:c.x,y:c.y};},[x,y]);await page.mouse.click(c.x,c.y);};
 await pick(3,7);await page.getByRole('button',{name:'设置朝向',exact:true}).click();await pick(8,2);await page.getByLabel('人眼高度(m)',{exact:true}).fill('1.7');
 await expect(page.getByText('当前机位预览',{exact:true})).toBeVisible();expect(sent).toBeUndefined();
 await page.getByRole('button',{name:'提交云端渲染',exact:true}).click();await expect.poll(()=>sent?.camera).toEqual({x:3,y:7,targetX:8,targetY:2,eyeHeight:1.7});
});

test('云端渲染提交丢失响应时使用原任务而不再次扣额度',async({page})=>{
 const attempts:unknown[]=[];
 const jobs=new Map<string,{id:string;status:string;createdAt:string;message:string;imageAvailable:boolean}>();
 let historyVisible=false;
 await fixture(page,true,async()=>{
  await page.route('**/api/v1/venue-render/status',route=>route.fulfill({json:envelope({available:true,message:'就绪'})}));
  await page.route('**/api/v1/venue-render/jobs?*',route=>route.fulfill({json:envelope(historyVisible?[...jobs.values()]:[])}));
  await page.route('**/api/v1/venue-render/jobs',route=>{
   const payload=route.request().postDataJSON();
   attempts.push(payload);
   // 首次建单已成功，但代理中断响应，任务列表暂时也不可见。
   if(!jobs.has(payload.id))jobs.set(payload.id,{id:payload.id,status:'QUEUED',createdAt:'2026-11-12T00:00:00Z',message:'',imageAvailable:false});
   if(attempts.length===1)return route.abort('connectionreset');
   historyVisible=true;
   return route.fulfill({json:envelope(jobs.get(payload.id))});
  });
 });
 await confirmRectangle(page);await enterRender(page);
 await page.getByRole('button',{name:'提交云端渲染',exact:true}).click();
 await expect(page.locator('.render-submit [role="alert"]')).toBeVisible();
 await page.getByLabel('机位名称',{exact:true}).fill('后续机位');
 await page.locator('.render-submit button.primary-action').click();
 await expect.poll(()=>attempts.length).toBe(2);
 expect(attempts[1]).toEqual(attempts[0]);
 expect(jobs.size).toBe(1);
 await expect(page.getByRole('button',{name:'提交云端渲染',exact:true})).toBeDisabled();
});

/** 跨域私有附件由浏览器直接保存，验证实际PNG字节而非仅确认按钮出现。 */
test('已保存的渲染图片可以下载PNG，不创建收费任务',async({page})=>{
 let paid=0;
 const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aVEkAAAAASUVORK5CYII=','base64');
 await fixture(page,false,async()=>{
  await page.route('**/api/v1/venue-render/jobs?*',r=>r.fulfill({json:envelope([{id:'download-job',status:'SUCCEEDED',createdAt:'2026-11-12T00:00:00Z',message:'',imageAvailable:true}])}));
  await page.route('**/api/v1/venue-render/jobs/download-job/download',r=>r.fulfill({json:envelope('https://storage.example.invalid/venue-result.png')}));
  await page.route('https://storage.example.invalid/venue-result.png',r=>r.fulfill({body:bytes,headers:{'Content-Type':'image/png','Content-Disposition':'attachment; filename="venue-result.png"'}}));
  await page.route('**/api/v1/venue-render/jobs',r=>{paid++;return r.abort();});
 });
 await page.getByRole('navigation',{name:'场地编辑工具'}).getByRole('button',{name:'渲染',exact:true}).click();
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'保存图片（PNG）',exact:true}).click();const file=await download;expect(file.suggestedFilename()).toBe('venue-result.png');expect(await readFile((await file.path())!)).toEqual(bytes);expect(paid).toBe(0);
});

/** 原有失败恢复与新增阶段推进联用，仍不能通过机位设置绕过扫描恢复。 */
test('渲染失败保留图片后可本机恢复，不再提交云端',async({page})=>{
 let resumed=0,paid=0;let job={id:'retained-job',status:'FAILED',createdAt:'2026-11-12T04:45:00Z',message:'文件安全扫描未完成',imageAvailable:false,canResume:true};
 await fixture(page,true,async()=>{
  await page.route('**/api/v1/venue-render/status',route=>route.fulfill({json:envelope({available:false,message:'云端渲染已暂停'})}));
  await page.route('**/api/v1/venue-render/jobs?*',route=>route.fulfill({json:envelope([job])}));
  await page.route('**/api/v1/venue-render/jobs',route=>{paid++;return route.fulfill({status:500,json:{message:'禁止重复收费'}});});
  await page.route('**/api/v1/venue-render/jobs/retained-job/resume',route=>{resumed++;expect(route.request().method()).toBe('POST');job={...job,status:'SUCCEEDED',message:'',imageAvailable:true,canResume:false};return route.fulfill({json:envelope(job)});});
 });
 await confirmRectangle(page);await enterRender(page);
 await expect(page.getByRole('button',{name:'提交云端渲染',exact:true})).toBeDisabled();
 await page.getByRole('button',{name:'重新扫描并保存',exact:true}).click();
 await expect(page.getByRole('button',{name:'查看已保存图片',exact:true})).toBeVisible();
 expect(resumed).toBe(1);expect(paid).toBe(0);
});

/** 独立页使用正式路由和真实组件，所有写请求只进入隔离夹具。 */
test('独立场地页保留草稿并允许自由切换编辑模式',async({page},info)=>{
  test.setTimeout(60000);let writes=0;if(!info.project.name.startsWith('mobile'))await page.setViewportSize({width:1920,height:1080});
  await fixture(page,false,async()=>{
    const doc=newDocument();doc.room.width=20;doc.room.length=14;doc.room.height=4.5;doc.room.estimated=false;
    const outline=[{x:0,y:0},{x:20,y:0},{x:20,y:14},{x:0,y:14}];doc.room.geometry={outline,walls:outline.map((start,i)=>({start,end:outline[(i+1)%4]!,thickness:.2}))};
    doc.objects=[createObject('STAGE',10,2,{label:'主舞台',width:7,length:2})];
    for(let row=0;row<3;row++)for(let col=0;col<4;col++){
      const x=4+col*4,y=5+row*2.5;
      doc.objects.push(createObject('TABLE',x,y,{label:row===0&&col===0?'会议长桌':`${row+1}排${col+1}桌`}));
      for(let chair=0;chair<2;chair++)doc.objects.push(createObject('CHAIR',x-.5+chair,y+.8,{label:'会议椅'}));
    }
    await page.route('**/api/v1/auth/me',r=>r.fulfill({json:envelope({...user,permissions:['resource:read','resource:manage','project:read']})}));
    await page.route('**/api/v1/resources/*/layout',r=>{if(r.request().method()==='PUT'){writes++;Object.assign(doc,r.request().postDataJSON().document);}return r.fulfill({json:envelope({venueId:resource.id,venueName:'会议场地（隔离示例）',revision:1+writes,document:doc,templates:[],activitySnapshot:false})});});
  });
  await expect(page.locator('.art-sidebar')).toHaveCount(0);await expect(page.locator('.art-header')).toHaveCount(0);
  await expect(page.locator('.studio-category-rail')).toBeVisible();await expect(page.locator('.venue-workflow')).toHaveCount(0);await expect(page.locator('.plan-tools')).toHaveCount(0);await openCategory(page,'已存素材');await page.locator('.venue-scene-tree').getByRole('button',{name:'会议长桌',exact:true}).click();
  await page.getByLabel('名称 / 桌签文字').fill('培训长桌');await openCategory(page,'场地建模');
  await pickPlan(page,10,.06);await expect(page.getByRole('region',{name:'场地建模工作台'}).getByLabel('墙长(m)',{exact:true})).toHaveValue('20');
  await page.locator('#venue-studio').screenshot({path:info.outputPath('independent-venue-model.png')});
  await openCategory(page,'已存素材');await expect(page.locator('.venue-scene-tree').getByRole('button',{name:'培训长桌',exact:true})).toBeVisible();expect(writes).toBe(0);
  await saveLayout(page);expect(writes).toBe(1);
  await openCategory(page,'布置');await expect(page.getByRole('complementary',{name:'物品库'})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  const canvas=await page.locator('.venue-view-plan').boundingBox();expect(canvas!.height).toBeGreaterThan(200);
  const library=await page.locator('.venue-asset-drawer').boundingBox();if(page.viewportSize()!.width>700)expect(library!.x+library!.width).toBeLessThanOrEqual(canvas!.x+1);else expect(library!.y).toBeGreaterThanOrEqual(canvas!.y+canvas!.height-1);
  await page.locator('#venue-studio').screenshot({path:info.outputPath('independent-venue-workspace.png')});
  // 新控制器操作真实三维相机；同时覆盖数字快捷键与放大后可读的缩放状态。
  await page.getByRole('navigation',{name:'场地资源分类'}).getByRole('button',{name:'布置',exact:true}).focus();await page.keyboard.press('3');await expect(page.locator('.venue-views')).toHaveAttribute('data-layout','three');
  await page.getByRole('button',{name:'放大画布',exact:true}).click();await expect(page.getByRole('slider',{name:'画布缩放'})).toHaveValue('125');await page.locator('#venue-studio').screenshot({path:info.outputPath('independent-venue-three.png')});
  await page.keyboard.press('1');await expect(page.locator('.venue-views')).toHaveAttribute('data-layout','plan');
});

/** 独立入口同样执行会话守卫，未登录时不得先请求场地文档。 */
test('独立场地页拒绝匿名读取方案',async({page})=>{
  let reads=0;
  await page.route('**/api/v1/auth/me',r=>r.fulfill({status:401,json:{code:'UNAUTHENTICATED',message:'请先登录'}}));
  await page.route('**/api/v1/resources/*/layout',r=>{reads++;return r.fulfill({status:403,json:{code:'FORBIDDEN',message:'无权限'}});});
  await page.goto(`/resources/${resource.id}/layout`);await expect(page).toHaveURL(/\/login\?redirect=/);expect(reads).toBe(0);
});

/** 用真实 SVG/Three 事件验证贴墙、悬空、漫游和大倍率缩放；所有保存仅进入隔离接口。 */
test('物品可贴墙并保留离地高度，三维支持漫游与直接放置',async({page},info)=>{
  test.setTimeout(90000);if(!info.project.name.startsWith('mobile'))await page.setViewportSize({width:1600,height:1000});
  const doc=newDocument();doc.room.width=20;doc.room.length=14;doc.room.height=4.5;doc.room.estimated=false;
  const outline=[{x:0,y:0},{x:20,y:0},{x:20,y:14},{x:0,y:14}];doc.room.geometry={outline,walls:outline.map((start,i)=>({start,end:outline[(i+1)%4]!,thickness:.2}))};
  doc.objects=[createObject('TABLE',5,5,{label:'测试长桌',width:1.8,length:.6}),createObject('STAGE',10,3,{label:'测试舞台'})];
  await fixture(page,false,async()=>{
    await page.route('**/api/v1/auth/me',r=>r.fulfill({json:envelope({...user,permissions:['resource:read','resource:manage','project:read']})}));
    await page.route('**/api/v1/resources/*/layout',r=>{if(r.request().method()==='PUT')Object.assign(doc,r.request().postDataJSON().document);return r.fulfill({json:envelope({venueId:resource.id,venueName:'交互验证场地',revision:1,document:doc,templates:[],activitySnapshot:false})});});
  });
  await openCategory(page,'已存素材');await page.locator('.venue-scene-tree').getByRole('button',{name:'测试长桌',exact:true}).click();
  const height=page.getByLabel('离地高度(m)');await height.fill('0.35');await expect(height).toHaveValue('0.35');
  // 指针拖动真实米制物品至墙面，包含 0.1m 半墙厚；释放后用保存文档核对实际坐标。
  const svg=page.locator('.plan-svg');await page.getByRole('button',{name:'收起属性',exact:true}).click();
  await svg.hover();const points=await svg.evaluate((e:SVGSVGElement)=>[5,1.03].map(x=>{const p=e.createSVGPoint();p.x=x;p.y=5;const q=p.matrixTransform(e.getScreenCTM()!);return {x:q.x,y:q.y};}));
  await page.mouse.move(points[0]!.x,points[0]!.y);await page.mouse.down();await page.mouse.move(points[1]!.x,points[1]!.y,{steps:16});await expect(svg.locator('.snap-guide')).not.toHaveCount(0);await page.mouse.up();
  await saveLayout(page);expect(doc.objects[0]!.x).toBeCloseTo(1,2);expect(doc.objects[0]!.bottom).toBe(.35);
  await showThree(page);const canvas=page.locator('.venue-view-three .three-host canvas');await expect(canvas).toBeVisible();
  await page.getByRole('button',{name:'自由漫游',exact:true}).click();const pose=page.getByRole('status').filter({has:page.getByLabel('漫游位置')});await expect(pose).toBeVisible();
  const before=await page.getByLabel('漫游位置').textContent();await canvas.focus();await page.keyboard.down('w');await page.waitForTimeout(350);await page.keyboard.up('w');await expect(page.getByLabel('漫游位置')).not.toHaveText(before!);
  const after=await page.getByLabel('漫游位置').textContent();await page.getByRole('button',{name:'升高视高'}).click();await expect(page.getByLabel('漫游位置')).not.toHaveText(after!);
  await page.locator('#venue-studio').screenshot({path:info.outputPath('venue-free-walk.png')});
  await canvas.focus();await page.keyboard.press('Escape');await expect(page.getByLabel('漫游位置')).toHaveCount(0);
  // 三维放置不强迫切回二维，撤销仍使用同一文档事务。
  await openCategory(page,'布置');await page.locator('.venue-asset-drawer').getByRole('button',{name:'椅子',exact:true}).click();await expect(page.locator('.venue-views')).toHaveAttribute('data-layout','three');
  await canvas.hover({position:{x:10,y:10}});const readyBox=(await canvas.boundingBox())!;await canvas.click({position:{x:readyBox.width*.5,y:readyBox.height*.5}});
  await expect(page.getByLabel('名称 / 桌签文字')).toHaveValue('椅子');await page.getByLabel('离地高度(m)').fill('0.6');await saveLayout(page);expect(doc.objects.find(o=>o.type==='CHAIR')?.bottom).toBe(.6);
  await openCategory(page,'已存素材');await page.locator('.venue-scene-tree').getByRole('button',{name:'椅子',exact:true}).click();
  await page.getByRole('button',{name:'收起属性',exact:true}).click();await canvas.hover({position:{x:10,y:10}});
  // 从真实 WebGL 画面定位绿色升降箭头，再发送指针拖拽；不调用组件内部变换函数。
  const shot=await canvas.screenshot({scale:'css',path:info.outputPath('vertical-handle-before.png')});
  const handle=await page.evaluate(async source=>{const image=new Image();image.src=source;await image.decode();const c=document.createElement('canvas');c.width=image.width;c.height=image.height;const ctx=c.getContext('2d')!;ctx.drawImage(image,0,0);const data=ctx.getImageData(0,0,c.width,c.height).data,rows:{x:number;y:number;count:number}[]=[];for(let y=0;y<c.height;y++){const xs:number[]=[];for(let x=0;x<c.width;x++){const i=(y*c.width+x)*4;if(data[i+1]!>140&&data[i+1]!>data[i]!*1.6&&data[i+1]!>data[i+2]!*1.6)xs.push(x);}if(xs.length>=3)rows.push({x:xs.reduce((a,b)=>a+b,0)/xs.length,y,count:xs.length});}return rows.find(row=>row.y>(rows[0]?.y||0)+3);},'data:image/png;base64,'+shot.toString('base64'));
  expect(handle,'选中物品应显示绿色垂直移动轴').toBeTruthy();const rect=(await canvas.boundingBox())!;
  await page.mouse.move(rect.x+handle!.x,rect.y+handle!.y);await page.mouse.down();await page.mouse.move(rect.x+handle!.x,rect.y+handle!.y-35,{steps:12});await page.mouse.up();await canvas.screenshot({path:info.outputPath('vertical-handle-after.png'),scale:'css'});
  if(await page.getByRole('button',{name:'显示属性面板',exact:true}).getAttribute('aria-pressed')!=='true')await page.getByRole('button',{name:'显示属性面板',exact:true}).click();await expect.poll(async()=>Number(await page.getByLabel('离地高度(m)').inputValue())).toBeGreaterThan(.6);
  await page.getByRole('button',{name:'撤销',exact:true}).click();await expect(page.getByLabel('离地高度(m)')).toHaveValue('0.6');
  await page.getByRole('button',{name:'收起属性',exact:true}).click();
  for(let n=0;n<13;n++)await page.getByRole('button',{name:'放大画布',exact:true}).click();await expect.poll(async()=>Number(await page.getByRole('slider',{name:'画布缩放'}).inputValue())).toBeGreaterThan(800);
  await page.getByRole('button',{name:'适合画布',exact:true}).click();await showPlan(page);
  for(let n=0;n<13;n++)await page.getByRole('button',{name:'放大画布',exact:true}).click();await expect.poll(async()=>Number(await page.getByRole('slider',{name:'画布缩放'}).inputValue())).toBeGreaterThan(800);
});

/** 连续摆放、旋转预览、就近操作和从资源库拖入，验证的是一整条编辑流程。 */
test('摆放预览可旋转连放并从物品库拖入，选中后就近操作与聚焦',async({page})=>{
  test.setTimeout(60000);const saved=await fixture(page,true);await confirmRectangle(page);
  await openCategory(page,'布置');const library=page.locator('.venue-asset-drawer');await library.getByRole('button',{name:'长桌',exact:true}).click();
  await page.keyboard.press('r');await page.getByLabel('连续摆放',{exact:true}).check();
  const svg=page.locator('svg.plan-svg'),pick=async(x:number,y:number)=>{await svg.hover();const p=await svg.evaluate((e:SVGSVGElement,[x,y])=>{const p=e.createSVGPoint();p.x=x!;p.y=y!;const q=p.matrixTransform(e.getScreenCTM()!),r=e.getBoundingClientRect();return {x:q.x-r.x,y:q.y-r.y};},[x,y]);await svg.click({position:p});};
  await pick(5,4);await expect(page.getByLabel('连续摆放',{exact:true})).toBeChecked();await pick(8,4);await page.keyboard.press('Escape');
  const toolbar=page.getByRole('toolbar',{name:'选中物品快捷操作'});await expect(toolbar).toBeVisible();await toolbar.getByRole('button',{name:'旋转选中物品'}).click();
  await toolbar.getByRole('button',{name:'聚焦选中物品'}).click();await expect.poll(async()=>Number(await page.getByRole('slider',{name:'画布缩放'}).inputValue())).toBeGreaterThan(100);
  await page.getByRole('button',{name:'适合画布',exact:true}).click();await saveLayout(page);expect(saved().objects.filter(o=>o.type==='TABLE'&&[90,180].includes(o.rotation))).toHaveLength(2);
  await openCategory(page,'布置');const chair=page.locator('.venue-asset-drawer').getByRole('button',{name:'椅子',exact:true});const old=saved().objects.length;
  await svg.hover();const target=await svg.evaluate((e:SVGSVGElement)=>{const p=e.createSVGPoint();p.x=8;p.y=7;const q=p.matrixTransform(e.getScreenCTM()!),r=e.getBoundingClientRect();return {x:q.x-r.x,y:q.y-r.y};});
  await chair.dragTo(svg,{targetPosition:target});await page.keyboard.press('Escape');await saveLayout(page);expect(saved().objects).toHaveLength(old+1);
});

/** 组件联动以桌面工作流为验收目标：待放参数、画布、对象树与保存后的选择保持一致。 */
test('物品库与待放参数联动，取消恢复原选择且保存不打断继续编辑',async({page})=>{
  test.setTimeout(60000);const saved=await fixture(page,true);await confirmRectangle(page);
  await openCategory(page,'已存素材');await page.locator('.venue-scene-tree').getByRole('button',{name:'会议长桌',exact:true}).click();await openCategory(page,'布置');await page.locator('.venue-asset-drawer').getByRole('button',{name:'椅子',exact:true}).click();
  // 窄屏默认收起属性面板，先通过正常入口展开。
  const inspector=page.getByRole('button',{name:'显示属性面板',exact:true});if(await inspector.isVisible() && await inspector.getAttribute('aria-pressed')!=='true')await inspector.click();
  const settings=page.getByRole('region',{name:'待放置物品属性'});await expect(settings).toBeVisible();await expect(page.getByLabel('名称 / 桌签文字')).toHaveCount(0);
  await settings.getByLabel('待放宽(m)',{exact:true}).fill('.8');await settings.getByLabel('待放深(m)',{exact:true}).fill('.5');await settings.getByLabel('待放离地(m)',{exact:true}).fill('.25');
  const svg=page.locator('.plan-svg');await svg.hover();const point=await svg.evaluate((e:SVGSVGElement)=>{const p=e.createSVGPoint();p.x=7;p.y=6;const q=p.matrixTransform(e.getScreenCTM()!),r=e.getBoundingClientRect();return {x:q.x-r.x,y:q.y-r.y};});await svg.hover({position:point});
  await expect(settings.getByLabel('待放位置')).toContainText('离地 0.25 m');await expect(svg.locator('g[opacity=".65"] rect')).toHaveAttribute('width','0.8');
  await settings.getByRole('button',{name:'取消放置',exact:true}).click();await expect(page.getByLabel('名称 / 桌签文字')).toHaveValue('会议长桌');
  await openCategory(page,'布置');await page.locator('.venue-asset-drawer').getByRole('button',{name:'椅子',exact:true}).click();await svg.hover();await svg.click({position:await svg.evaluate((e:SVGSVGElement)=>{const p=e.createSVGPoint();p.x=7;p.y=6;const q=p.matrixTransform(e.getScreenCTM()!),r=e.getBoundingClientRect();return {x:q.x-r.x,y:q.y-r.y};})});await page.getByLabel('名称 / 桌签文字').fill('联动椅子');await saveLayout(page);
  await expect(page.getByLabel('名称 / 桌签文字')).toHaveValue('联动椅子');await openCategory(page,'已存素材');await expect(page.locator('.venue-scene-tree').getByRole('button',{name:'联动椅子',exact:true})).toHaveAttribute('aria-pressed','true');
  const count=saved().objects.length;await page.getByRole('button',{name:'撤销',exact:true}).click();await expect(page.getByLabel('名称 / 桌签文字')).toHaveValue('椅子');await page.getByRole('button',{name:'撤销',exact:true}).click();await expect(svg.locator('.plan-object')).toHaveCount(count-1);
});

/** 新功能只验证桌面工作流；模板接口保留网络边界，几何和保存文档由真实组件生成。 */
async function editingFixture(page:Page){
  await page.setViewportSize({width:1600,height:1000});const doc=newDocument();doc.name='会场编辑工具';doc.room={width:28,length:20,height:5,grid:.1,estimated:false};
  const outline=[{x:0,y:0},{x:28,y:0},{x:28,y:20},{x:0,y:20}];doc.room.geometry={outline,walls:outline.map((start,i)=>({start,end:outline[(i+1)%4]!,thickness:.2}))};
  doc.objects=[createObject('TABLE',6,5,{label:'基准长桌',width:2,length:1,groupId:'unit-a'}),createObject('CHAIR',6,6.2,{label:'A椅',groupId:'unit-a',rotation:15,bottom:.2}),createObject('TABLE',13,8,{label:'目标长桌',width:2,length:1,groupId:'unit-b'}),createObject('CHAIR',13,9.2,{label:'B椅',groupId:'unit-b',rotation:35}),createObject('CHAIR',19,12,{label:'锁定椅',locked:true}),createObject('SCREEN',14,2,{label:'主屏幕'})];
  const templates:{id:string;name:string;document:VenueDocument;createdAt:string}[]=[];
  await fixture(page,false,async()=>{
    await page.route('**/api/v1/auth/me',r=>r.fulfill({json:envelope({...user,permissions:['resource:read','resource:manage','project:read']})}));
    await page.route('**/api/v1/resources/*/layout',r=>{if(r.request().method()==='PUT')Object.assign(doc,r.request().postDataJSON().document);return r.fulfill({json:envelope({venueId:resource.id,venueName:'组合编辑场地',revision:1,document:doc,templates,activitySnapshot:false})});});
    await page.route('**/api/v1/resources/*/layout/templates',r=>{const input=r.request().postDataJSON();const id='11111111-1111-4111-8111-'+String(templates.length+1).padStart(12,'0');templates.push({id,name:input.name,document:input.document,createdAt:'2026-11-14T00:00:00Z'});return r.fulfill({json:envelope(id)});});
  });
  await openCategory(page,'已存素材');return {doc,templates};
}
async function treeSelect(page:Page,label:string,add=false){await page.locator('.venue-scene-tree').getByRole('button',{name:label,exact:true}).click({modifiers:add?['Shift']:[]});}
/** 延迟真实保存响应，验证进度停在提交阶段；浮层出现时仍能操作画布。 */
test('保存进度等待响应后再完成，进度浮层不拦截编辑',async({page})=>{
  await editingFixture(page);await treeSelect(page,'基准长桌');
  await page.getByLabel('名称 / 桌签文字').fill('进度验证长桌');
  let release!:()=>void;const pending=new Promise<void>(resolve=>release=resolve);
  await page.route('**/api/v1/resources/*/layout',async route=>{if(route.request().method()==='PUT')await pending;await route.fallback();});
  try{
    await page.getByRole('button',{name:'保存方案',exact:true}).click();
    const progress=page.getByRole('status',{name:'场地操作进度'});
    await expect(progress).toContainText('提交方案');await expect(progress.getByRole('progressbar')).toHaveAttribute('aria-valuenow','1');
    await expect(page.locator('.venue-operation-progress')).toHaveCSS('pointer-events','none');
    release();await expect(progress).toContainText('保存版本已确认');await expect(progress.getByRole('progressbar')).toHaveAttribute('aria-valuenow','3');
  }finally{release();}
});
async function moreAction(page:Page,label:string){const toolbar=page.getByRole('toolbar',{name:'选中物品快捷操作'});await toolbar.locator('summary[aria-label="更多物品操作"]').click();await toolbar.getByRole('button',{name:label,exact:true}).click();}
async function planPosition(page:Page,x:number,y:number){const svg=page.locator('.plan-svg');await svg.hover({position:{x:10,y:10}});return svg.evaluate((e:SVGSVGElement,[x,y])=>{const p=e.createSVGPoint();p.x=x!;p.y=y!;const q=p.matrixTransform(e.getScreenCTM()!),r=e.getBoundingClientRect();return {x:q.x-r.x,y:q.y-r.y};},[x,y]);}
// 原生色盘因平台不同而异，直接发送颜色控件的 input 事件，仍经过真实 v-model 与操作按钮。
async function setColor(page:Page,label:string,value:string){await page.getByLabel(label,{exact:true}).focus();await page.getByLabel(label,{exact:true}).evaluate((input:HTMLInputElement,value)=>{input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));},value);}

// 真实指针从桌面内起框，确认跨类型选区写入同一个组，并且重新点选可整组移动。
test('从桌面起框可以把两排桌椅编为同一组',async({page})=>{
  const {doc}=await editingFixture(page);await showPlan(page);
  const start=await planPosition(page,6,5),end=await planPosition(page,14.5,10);
  const rect=(await page.locator('.plan-svg').boundingBox())!;
  await page.mouse.move(rect.x+start.x,rect.y+start.y);await page.keyboard.down('Shift');
  try {
    await page.mouse.down();await page.mouse.move(rect.x+end.x,rect.y+end.y,{steps:8});await page.mouse.up();
  }finally{await page.keyboard.up('Shift');}
  await expect(page.locator('.plan-object.selected')).toHaveCount(4);
  await page.getByRole('button',{name:'编为一组',exact:true}).click();await saveLayout(page);
  const group=doc.objects[0]!.groupId;
  expect(group).toBeTruthy();expect(doc.objects.slice(0,4).map(item=>item.groupId)).toEqual(Array(4).fill(group));
  expect(doc.objects[4]!.groupId).toBe('');
  const svg=page.locator('.plan-svg');
  await svg.click({position:await planPosition(page,24,15)});
  await svg.click({position:await planPosition(page,6,6.2)});
  await expect(page.locator('.plan-object.selected')).toHaveCount(4);
  const previous=doc.objects.slice(0,4).map(item=>item.x);
  await page.keyboard.press('ArrowRight');await saveLayout(page);
  expect(doc.objects.slice(0,4).map(item=>item.x)).toEqual(previous.map(x=>x+.1));
});

test('未分组的桌椅从空白起框一起编组',async({page})=>{
  const {doc}=await editingFixture(page);
  // 模拟刚摆完、尚未分组的一排桌椅，重新载入确保选区来自真实画布。
  doc.objects.slice(0,4).forEach(item=>{item.groupId='';});
  await page.reload();await openCategory(page,'已存素材');await showPlan(page);
  const start=await planPosition(page,4,4),end=await planPosition(page,14.5,10);
  const rect=(await page.locator('.plan-svg').boundingBox())!;
  await page.mouse.move(rect.x+start.x,rect.y+start.y);
  await page.mouse.down();await page.mouse.move(rect.x+end.x,rect.y+end.y,{steps:8});await page.mouse.up();
  await expect(page.locator('.plan-object.selected')).toHaveCount(4);
  await page.getByRole('button',{name:'编为一组',exact:true}).click();await saveLayout(page);
  const group=doc.objects[0]!.groupId;
  expect(group).toBeTruthy();expect(doc.objects.slice(0,4).map(item=>item.groupId)).toEqual(Array(4).fill(group));
});

test('大场景整组拖动实时预览，松手保存最后落点并可一次撤销',async({page})=>{
  test.setTimeout(90000);
  const {doc}=await editingFixture(page);
  doc.objects[4]!.groupId='unit-a';
  doc.objects.push(...Array.from({length:600},(_,i)=>createObject('CHAIR',2+(i%40)*.6,10+Math.floor(i/40)*.62,{
    label:`布置椅 ${i+1}`,groupId:i<30?'unit-a':'',
  })));
  const before=structuredClone(doc.objects);
  await page.reload();await openCategory(page,'已存素材');await showPlan(page);
  const visibility=page.locator('.studio-menu').filter({hasText:'显隐'});
  await visibility.locator('summary').click();
  await visibility.getByLabel('智能吸附',{exact:true}).uncheck();
  await visibility.getByLabel('平面中的三维小窗',{exact:true}).uncheck();
  await visibility.locator('summary').click();
  const svg=page.locator('.plan-svg');
  await expect(svg.locator('.plan-object')).toHaveCount(before.length);
  const pose=async(label:string)=>(await svg.locator('.plan-object').filter({hasText:label}).first().getAttribute('transform'))!;
  const start=await planPosition(page,6,5),preview=await planPosition(page,7.4,5.6);
  const rect=(await svg.boundingBox())!;
  await page.mouse.move(rect.x+start.x,rect.y+start.y);
  await page.mouse.down();
  await page.mouse.move(rect.x+preview.x,rect.y+preview.y);
  await expect.poll(async()=>Number((await pose('基准长桌')).match(/^translate\(([^ ]+)/)?.[1])).toBeCloseTo(7.4,1);
  await expect.poll(async()=>Number((await pose('A椅')).match(/^translate\(([^ ]+)/)?.[1])).toBeCloseTo(7.4,1);
  expect(await pose('锁定椅')).toContain('translate(19 12)');
  await expect(page.locator('.studio-save-state')).toContainText('方案已保存');

  // 最后一条移动和释放在同一浏览器回调内派发，验证还没进入动画帧的落点也会写入。
  await svg.evaluate((el:SVGSVGElement)=>{
    const final=el.createSVGPoint();final.x=9;final.y=8;
    const screen=final.matrixTransform(el.getScreenCTM()!);
    const event={bubbles:true,pointerId:1,pointerType:'mouse',clientX:screen.x,clientY:screen.y};
    el.dispatchEvent(new PointerEvent('pointermove',{...event,buttons:1}));
    el.dispatchEvent(new PointerEvent('pointerup',event));
  });
  await page.mouse.up();
  await saveLayout(page);
  for(const [index,item] of doc.objects.entries()){
    const original=before[index]!;
    if(original.groupId==='unit-a'&&!original.locked){
      expect(item.x-original.x).toBeCloseTo(3,1);
      expect(item.y-original.y).toBeCloseTo(3,1);
    }else expect(item).toEqual(original);
  }
  await page.getByRole('button',{name:'撤销',exact:true}).click();
  await saveLayout(page);
  expect(doc.objects).toEqual(before);
});

// 使用真实属性面板与画布，验证角度、平面出图、保存重载和直屏恢复。
test('弧形屏幕保存在方案中并支持恢复直屏',async({page})=>{
  const {doc}=await editingFixture(page);await showPlan(page);await treeSelect(page,'主屏幕');
  const angle=page.getByLabel('屏幕弧度(°)');
  await expect(angle).toHaveValue('0');
  await angle.fill('60');await angle.press('Tab');
  const screen=page.locator('.plan-object').filter({hasText:'主屏幕'});
  await expect(screen.locator('polygon')).toBeVisible();
  await angle.fill('121');await angle.press('Tab');
  await expect(angle).toHaveValue('60');
  await saveLayout(page);expect(doc.objects.find(item=>item.type==='SCREEN')?.screenCurve).toBe(60);
  await showThree(page);await expect(page.locator('.three-host canvas').first()).toBeVisible();
  await page.reload();await openCategory(page,'已存素材');await showPlan(page);await treeSelect(page,'主屏幕');
  await expect(angle).toHaveValue('60');
  await openExport(page);
  const downloading=page.waitForEvent('download');
  await page.getByRole('button',{name:'导出平面SVG',exact:true}).click();
  const exported=await readFile((await (await downloading).path())!,'utf8');
  expect(exported).toMatch(/translate\(14 2\) rotate\(0\)"><polygon points="/);
  await page.getByRole('button',{name:'返回编辑',exact:true}).click();
  await treeSelect(page,'主屏幕');await angle.fill('0');await angle.press('Tab');
  await expect(screen.locator('polygon')).toHaveCount(0);
  await saveLayout(page);expect(doc.objects.find(item=>item.type==='SCREEN')?.screenCurve).toBeUndefined();
  // 窄屏也能操作属性面板，反向弯曲应写回同一个角度字段。
  await page.setViewportSize({width:412,height:915});
  if(!await angle.isVisible())await page.getByRole('button',{name:'显示属性面板',exact:true}).click();
  await angle.fill('-45');await angle.blur();
  await expect(angle).toHaveValue('-45');
  await saveLayout(page);expect(doc.objects.find(item=>item.type==='SCREEN')?.screenCurve).toBe(-45);
});

test('基准对齐保留整组关系，净距阵列先预览并可撤销',async({page},info)=>{
  const {doc}=await editingFixture(page);await treeSelect(page,'基准长桌');await treeSelect(page,'目标长桌',true);await moreAction(page,'对齐与阵列');
  const panel=page.getByRole('region',{name:'基准对齐与阵列'});await panel.getByLabel('基准物品',{exact:true}).selectOption(doc.objects[0]!.id);await panel.getByRole('button',{name:'左边缘',exact:true}).click();await saveLayout(page);
  expect(doc.objects[0]!.x).toBe(6);expect(doc.objects[2]!.x).toBe(6);expect(doc.objects[3]!.x).toBe(6);expect(doc.objects[3]!.y).toBe(9.2);
  await page.getByRole('button',{name:'撤销',exact:true}).click();await treeSelect(page,'基准长桌');await panel.getByLabel('阵列列数').fill('2');await panel.getByLabel('横向阵列净距(m)').fill('1');const count=doc.objects.length;
  await panel.getByRole('button',{name:'预览阵列',exact:true}).click();await expect(page.locator('.plan-object')).toHaveCount(count+2);expect(doc.objects).toHaveLength(count);await page.locator('#venue-studio').screenshot({path:info.outputPath('venue-reference-array.png')});
  await panel.getByRole('button',{name:'确认阵列',exact:true}).click();await saveLayout(page);expect(doc.objects).toHaveLength(count+2);expect(doc.objects[count]!.x).toBe(9);expect(doc.objects[count+1]!.x).toBe(9);expect(doc.objects[count]!.groupId).not.toBe('unit-a');
  await page.getByRole('button',{name:'撤销',exact:true}).click();await expect(page.locator('.plan-object')).toHaveCount(count);
});

test('临时隐藏和隔离联动二维三维，导出与保存仍包含完整物品',async({page},info)=>{
  const {doc}=await editingFixture(page),count=doc.objects.length;await treeSelect(page,'基准长桌');await moreAction(page,'隐藏选中物品');await expect(page.locator('.plan-object')).toHaveCount(count-2);await expect(page.getByRole('button',{name:'显示基准长桌',exact:true})).toBeVisible();await saveLayout(page);expect(doc.objects).toHaveLength(count);
  await openExport(page);const downloading=page.waitForEvent('download');await page.getByRole('button',{name:'导出平面SVG',exact:true}).click();const content=await readFile((await (await downloading).path())!,'utf8');expect(content).toContain('基准长桌');expect(content).toContain('A椅');
  await page.getByRole('button',{name:'返回编辑',exact:true}).click();await page.getByRole('button',{name:'显示基准长桌',exact:true}).click();await expect(page.locator('.plan-object')).toHaveCount(count);
  await treeSelect(page,'主屏幕');await moreAction(page,'仅显示选中物品');await expect(page.locator('.plan-object')).toHaveCount(1);await showThree(page);await expect(page.locator('.three-host canvas')).toBeVisible();await page.locator('#venue-studio').screenshot({path:info.outputPath('venue-isolated-view.png')});
  await page.getByRole('button',{name:'恢复全部物品',exact:true}).click();await showPlan(page);await expect(page.locator('.plan-object')).toHaveCount(count);
});

test('同类替换和材质同步保留摆放与组合，跳过锁定物品',async({page})=>{
  const {doc}=await editingFixture(page),original=doc.objects.map(o=>({id:o.id,x:o.x,y:o.y,rotation:o.rotation,...(o.bottom!==undefined?{bottom:o.bottom}:{}),groupId:o.groupId}));await treeSelect(page,'A椅');await moreAction(page,'替换同类物品');
  const panel=page.getByRole('region',{name:'同类物品替换'});await panel.getByLabel('基准物品',{exact:true}).selectOption(doc.objects[1]!.id);await panel.getByLabel('替换宽(m)').fill('.6');await panel.getByLabel('替换高(m)').fill('1');await setColor(page,'替换颜色','#882211');await panel.getByLabel('应用范围').selectOption('sameType');await panel.getByRole('button',{name:'应用同类替换',exact:true}).click();await saveLayout(page);
  expect(doc.objects[1]).toMatchObject({...original[1],width:.6,height:1,color:'#882211'});expect(doc.objects[3]).toMatchObject({...original[3],width:.6,color:'#882211'});expect(doc.objects[4]!.width).toBe(.45);
  await page.getByRole('button',{name:'返回物品属性',exact:true}).click();await setColor(page,'颜色','#336699');await moreAction(page,'同步材质');const material=page.getByRole('region',{name:'材质同步'});await material.getByLabel('材质来源').selectOption(doc.objects[1]!.id);await material.getByLabel('应用范围').selectOption('sameType');await material.getByRole('button',{name:'同步材质',exact:true}).click();await saveLayout(page);
  expect(doc.objects[3]).toMatchObject({...original[3],width:.6,color:'#336699'});expect(doc.objects[4]!.color).not.toBe('#336699');await page.getByRole('button',{name:'撤销',exact:true}).click();await saveLayout(page);expect(doc.objects[3]!.color).toBe('#882211');
});

test('组合素材可保存并整组旋转拖入，每次摆放生成独立对象',async({page},info)=>{
  const {doc,templates}=await editingFixture(page),count=doc.objects.length;await treeSelect(page,'基准长桌');await moreAction(page,'保存组合素材');const panel=page.getByRole('region',{name:'保存组合素材'});await panel.getByLabel('组合素材名称').fill('一桌一椅');await panel.getByRole('button',{name:'保存组合到素材库',exact:true}).click();
  const library=page.getByRole('region',{name:'组合素材库'});const asset=library.getByRole('button',{name:/一桌一椅/});await expect(asset).toBeVisible();expect(templates[0]!.document.objects).toHaveLength(2);
  await asset.click();await page.keyboard.press('r');const svg=page.locator('.plan-svg');const p=await planPosition(page,18,9);await svg.hover({position:p});await expect(svg.locator('g[opacity=".65"]>g')).toHaveCount(2);await page.locator('#venue-studio').screenshot({path:info.outputPath('venue-assembly-placement.png')});await svg.click({position:p});await saveLayout(page);
  expect(doc.objects).toHaveLength(count+2);expect(doc.objects[count]!.rotation).toBe(90);expect(doc.objects[count+1]!.rotation).toBe(105);expect(doc.objects[count]!.groupId).toBe(doc.objects[count+1]!.groupId);expect(doc.objects[count]!.id).not.toBe(doc.objects[0]!.id);
  const next=await planPosition(page,23,14);await asset.dragTo(svg,{targetPosition:next});await saveLayout(page);expect(doc.objects).toHaveLength(count+4);expect(doc.objects[count+2]!.groupId).not.toBe(doc.objects[count]!.groupId);expect(new Set(doc.objects.map(o=>o.id)).size).toBe(count+4);
});

/** 观察真实画布倍率：滚轮方向必须单调，反向立即生效，边界与适合画布均可恢复。 */
// 移动模拟按设备像素投递滚轮量，统一输入距离后核对相同倍率和反向行为。
test('三维滚轮连续放大和反向缩小，倍率受限且能找回场地',async({page})=>{
  await editingFixture(page);await showThree(page);
  const slider=page.getByRole('slider',{name:'画布缩放'}),canvas=page.locator('.three-host canvas');
  const scale=async()=>Number(await slider.inputValue());
  await page.getByRole('button',{name:'适合画布',exact:true}).click();await expect.poll(scale).toBe(100);
  await canvas.hover();await page.mouse.wheel(0,-100 * await page.evaluate(()=>devicePixelRatio));await expect.poll(scale).toBeGreaterThan(115);
  let previous=await scale();
  for(let i=0;i<5;i++){await page.mouse.wheel(0,-100 * await page.evaluate(()=>devicePixelRatio));await expect.poll(scale).toBeGreaterThan(previous);previous=await scale();}
  // 同一帧读倍率并派发反向滚轮，避免取样后旧动画继续放大导致错误比较。
  const beforeReverse=await canvas.evaluate(el=>{
    const value=Number(document.querySelector<HTMLInputElement>('.studio-zoom-control input[type=range]')?.value);
    el.dispatchEvent(new WheelEvent('wheel',{deltaY:100*devicePixelRatio,cancelable:true}));
    return value;
  });
  await expect.poll(scale).toBeLessThan(beforeReverse);
  await slider.evaluate(el=>{const input=el as HTMLInputElement;for(const value of [1000,500,1500]){input.value=String(value);input.dispatchEvent(new Event('input',{bubbles:true}));}});
  await expect.poll(scale).toBe(1500);await slider.fill('2000');await expect.poll(scale).toBe(2000);
  await expect(page.getByRole('button',{name:'放大画布',exact:true})).toBeDisabled();await canvas.hover();await page.mouse.wheel(0,-1000);await page.waitForTimeout(300);expect(await scale()).toBe(2000);
  await slider.fill('25');await expect.poll(scale).toBe(25);await expect(page.getByRole('button',{name:'缩小画布',exact:true})).toBeDisabled();
  await page.getByRole('button',{name:'适合画布',exact:true}).click();await expect.poll(scale).toBe(100);
});

/** 二维也取消反向手势前的目标，且建模与摆放共享倍率范围。 */
test('二维滚轮不反复跳动，建模画布保持同样边界',async({page})=>{
  await editingFixture(page);await showPlan(page);const slider=page.getByRole('slider',{name:'画布缩放'});
  const scale=async()=>Number(await slider.inputValue());await page.locator('.plan-svg').hover();
  await page.mouse.wheel(0,-100 * await page.evaluate(()=>devicePixelRatio));await expect.poll(scale).toBeGreaterThan(115);
  await page.mouse.wheel(0,-100 * await page.evaluate(()=>devicePixelRatio));await page.waitForTimeout(40);const before=await scale();await page.mouse.wheel(0,100 * await page.evaluate(()=>devicePixelRatio));await page.waitForTimeout(80);expect(await scale()).toBeLessThan(before);
  await slider.fill('2000');await expect.poll(scale).toBe(2000);await page.getByRole('button',{name:'适合画布',exact:true}).click();await expect.poll(scale).toBe(100);
  await openCategory(page,'场地建模');await page.getByRole('navigation',{name:'建筑工具分类'}).getByRole('button',{name:'墙体',exact:true}).click();await page.getByRole('button',{name:'自由绘制轮廓',exact:true}).click();await slider.fill('2000');await expect.poll(scale).toBe(2000);
  await page.getByRole('button',{name:'适合画布',exact:true}).click();await expect.poll(scale).toBe(100);
});

/** 点击和键盘选择不能产生按米制放大的焦点框；三维实例跨容器切换后仍需重新绘制。 */
test('二维焦点保持细边提示，三维小窗往返切换后持续显示',async({page},info)=>{
  await editingFixture(page);const svg=page.locator('.plan-svg');await svg.click({position:{x:100,y:100}});
  expect(await svg.evaluate(el=>getComputedStyle(el).outlineStyle)).toBe('none');
  const mini=page.locator('.venue-mini-dock');await expect(mini.locator('canvas')).toBeVisible();
  const layout=page.getByRole('navigation',{name:'画布布局'});
  await layout.getByRole('button',{name:/3D/}).click();await layout.getByRole('button',{name:/平面/}).click();
  await enterRender(page);await page.getByRole('button',{name:'返回编辑',exact:true}).click();
  await expect(mini.getByText('3D视图（鸟瞰）',{exact:true})).toBeVisible();await expect(mini.locator('canvas')).toBeVisible();
  await expect.poll(async()=>mini.locator('canvas').evaluate(el=>({width:(el as HTMLCanvasElement).width,height:(el as HTMLCanvasElement).height}))).toEqual(await page.evaluate(()=>({width:230*Math.min(devicePixelRatio,2),height:140*Math.min(devicePixelRatio,2)})));
  await mini.screenshot({path:info.outputPath('mini-after-view-switches.png')});
});
/** 云端只返回阶段，等待动画不能伪装成百分比；扫描和成功需等待新的服务器状态。 */
test('渲染记录按云端、扫描和保存阶段显示进度',async({page})=>{
  await editingFixture(page);let phase='CLOUD',done=false;
  await page.route('**/api/v1/venue-render/status',route=>route.fulfill({json:envelope({available:true,message:''})}));
  await page.route('**/api/v1/venue-render/jobs?*',route=>route.fulfill({json:envelope([{id:'phase-job',status:done?'SUCCEEDED':'RUNNING',createdAt:'2026-11-15T12:00:00Z',message:'',imageAvailable:done,metadata:{phase}}])}));
  await page.getByRole('navigation',{name:'场地编辑工具'}).getByRole('button',{name:'渲染',exact:true}).click();
  const stages=page.locator('.render-job-stages');await expect(stages).toContainText('完成比例暂不可用');await expect(stages.getByRole('progressbar')).not.toHaveAttribute('aria-valuenow');
  phase='SCAN';await page.getByRole('button',{name:'刷新渲染任务',exact:true}).click();await expect(stages.locator('li.active')).toHaveText('扫描图片');
  phase='DONE';done=true;await page.getByRole('button',{name:'刷新渲染任务',exact:true}).click();await expect(stages).toHaveCount(0);await expect(page.locator('.render-job-card')).toContainText('图片已保存');
});

/** 上传接口为隔离替身：这里只验证30MiB文件能发出、超限不发出；扫描与副本由后端定向用例验证。 */
test('主视觉允许30MB文件上传，超过上限在浏览器明确拒绝',async({page})=>{
  test.setTimeout(60000);await editingFixture(page);await treeSelect(page,'主屏幕');let uploads=0;
  await page.route('**/api/v1/venue-layout/visuals?*',async route=>{
    if(route.request().method()!=='POST')return route.fallback();uploads++;expect(route.request().postDataBuffer()!.length).toBeGreaterThan(30*1024*1024);
    await route.fulfill({json:envelope({id:'f0000000-0000-4000-8000-000000000002',url:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a5FoAAAAASUVORK5CYII='})});
  });
  const input=page.getByLabel('上传主视觉（PNG/JPG）');await input.setInputFiles({name:'large-visual.png',mimeType:'image/png',buffer:Buffer.alloc(30*1024*1024)});
  // 真实30MiB请求体经过浏览器与路由传输，不把5秒默认等待误当作业务失败。
  await expect(page.getByRole('status',{name:'场地操作进度'})).toContainText('主视觉已上传',{timeout:30000});expect(uploads).toBe(1);
  await input.setInputFiles({name:'too-large.png',mimeType:'image/png',buffer:Buffer.alloc(30*1024*1024+1)});await expect(page.getByRole('status').filter({hasText:'请选择不超过30MB的PNG或JPG主视觉'})).toBeVisible();expect(uploads).toBe(1);
});

/** 三个入口各自只显示所属资源；已有私有预设仍保留在明确命名的素材入口。 */
test('布置与舞台分类不重复，已存素材说明保存内容',async({page})=>{
  await editingFixture(page);await openCategory(page,'布置');const library=page.locator('.venue-asset-drawer');
  await expect(library.getByRole('button',{name:'椅子',exact:true})).toBeVisible();await expect(library.getByRole('button',{name:'舞台',exact:true})).toHaveCount(0);
  await library.getByRole('searchbox',{name:'搜索物品'}).fill('屏幕');await expect(library.getByRole('button',{name:'屏幕',exact:true})).toHaveCount(0);
  await openCategory(page,'舞台');await expect(library.getByRole('button',{name:'屏幕',exact:true})).toBeVisible();await expect(library.getByRole('button',{name:'椅子',exact:true})).toHaveCount(0);
  await openCategory(page,'已存素材');await expect(page.getByRole('complementary',{name:'已存素材'})).toContainText('物品预设、组合和布局模板');
});

/** 拒绝上传的接口替身验证唯一反馈和原模型保留；真实大小约束另在PostgreSQL验证。 */
test('主视觉上传失败只显示一次错误，保留原屏幕',async({page})=>{
  const {doc}=await editingFixture(page);await treeSelect(page,'主屏幕');const before=JSON.stringify(doc.objects);
  const message='主视觉上传失败，请稍后重试';
  await page.route('**/api/v1/venue-layout/visuals?*',route=>route.fulfill({status:409,json:{code:'RECORD_CONFLICT',message,data:null}}));
  await page.getByLabel('上传主视觉（PNG/JPG）').setInputFiles({name:'visual.png',mimeType:'image/png',buffer:Buffer.from([1,2,3])});
  await expect(page.getByRole('status',{name:'场地操作进度'})).toContainText(message);await expect(page.getByText(message,{exact:true})).toHaveCount(1);expect(JSON.stringify(doc.objects)).toBe(before);
});

/** 矮窗口、窄窗口均能直接提交；多条历史通过真实滚轮滚到末尾，查看图片后回到预览。 */
test('渲染按钮常驻，历史卡片可滚动查看与保存',async({page},info)=>{
  const {doc}=await editingFixture(page);let submissions=0;
  const jobs=Array.from({length:18},(_,i)=>({id:'history-'+i,status:'SUCCEEDED',createdAt:'2026-11-16T00:00:00Z',imageAvailable:true,message:'已保存',metadata:{cameraName:'历史机位 '+(i+1)}}));
  await page.route('**/api/v1/venue-render/status',route=>route.fulfill({json:envelope({available:true,message:'',maxObjects:600})}));
  await page.route('**/api/v1/venue-render/jobs?*',route=>route.fulfill({json:envelope(jobs)}));
  await page.route('**/api/v1/venue-render/jobs',route=>{submissions++;return route.fulfill({json:envelope('new-job')});});
  const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a5FoAAAAASUVORK5CYII=';
  await page.route('**/api/v1/venue-render/jobs/*/image',route=>route.fulfill({json:envelope(image)}));
  await page.setViewportSize({width:1440,height:742});await enterRender(page);
  // 真页面从状态接口取得上限，并在提交旁展示当前可渲染件数。
  await expect(page.locator('.render-scene-summary')).toContainText(doc.objects.filter(item=>item.type!=='NAMEPLATE').length+' / 600 件可渲染物品');
  const submit=page.getByRole('button',{name:'提交云端渲染',exact:true});await expect(submit).toBeInViewport();await expect(submit).toBeEnabled();await submit.click();expect(submissions).toBe(1);
  const result=page.locator('.render-result');await result.hover();await page.mouse.wheel(0,4000);await expect.poll(()=>result.evaluate(el=>el.scrollTop)).toBeGreaterThan(100);
  const last=page.locator('.render-job-card').last();await expect(last.getByRole('heading',{name:'历史机位 18',exact:true})).toBeInViewport();await expect(submit).toBeInViewport();
  await page.locator('#venue-studio .studio-output').screenshot({path:info.outputPath('render-history-cards.png')});
  await last.getByRole('button',{name:'查看已保存图片',exact:true}).click();await expect(page.locator('.render-saved-image img')).toBeInViewport();await expect(page.locator('.render-saved-image').getByRole('button',{name:'保存图片（PNG）',exact:true})).toBeInViewport();
  for(const viewport of [{width:1024,height:600},{width:412,height:851}]){await page.setViewportSize(viewport);await expect(submit).toBeInViewport();}
});

/** 顶栏操作使用真实二维组件，旋转、撤销和重做必须真正改变同一份方案。 */
test('顶栏二维旋转实际生效，手形拖过物品只平移，菜单互斥并支持Esc',async({page})=>{
  const {doc}=await editingFixture(page);await treeSelect(page,'基准长桌');
  const commandbar=page.getByRole('navigation',{name:'场地编辑工具'}),tools=commandbar.locator('details').filter({has:page.locator('summary').filter({hasText:'工具'})});
  const choose=async(name:string)=>{await tools.locator('summary').click();await tools.getByRole('button',{name,exact:true}).click();};
  await choose('旋转90° · R');await expect(tools).not.toHaveAttribute('open','');await saveLayout(page);expect(doc.objects[0]!.rotation).toBe(90);
  await commandbar.getByRole('button',{name:'撤销',exact:true}).click();await saveLayout(page);expect(doc.objects[0]!.rotation).toBe(0);
  await commandbar.getByRole('button',{name:'重做',exact:true}).click();await saveLayout(page);expect(doc.objects[0]!.rotation).toBe(90);
  const before=JSON.stringify(doc.objects),svg=page.locator('.plan-svg');await choose('平移画布');const box=await planPosition(page,doc.objects[0]!.x,doc.objects[0]!.y),view=await svg.getAttribute('viewBox');
  const rect=await svg.boundingBox();await page.mouse.move(rect!.x+box.x,rect!.y+box.y);await page.mouse.down();await page.mouse.move(rect!.x+box.x+70,rect!.y+box.y+40,{steps:6});await page.mouse.up();
  await expect(svg).not.toHaveAttribute('viewBox',view!);await saveLayout(page);expect(JSON.stringify(doc.objects)).toBe(before);
  await page.keyboard.press('Escape');await expect(page.locator('.studio-canvas-instruction')).toHaveCount(0);
  await tools.locator('summary').click();const file=commandbar.locator('.venue-file-menu');await file.locator('summary').click();await expect(tools).not.toHaveAttribute('open','');await expect(file).toHaveAttribute('open','');await page.keyboard.press('Escape');await expect(file).not.toHaveAttribute('open','');
  // 弹窗脱离编辑器DOM，输入R不能旋转模型，Esc只取消当前弹窗。
  await file.locator('summary').click();await file.getByRole('button',{name:'保存为模板',exact:true}).click();const dialog=page.getByRole('dialog');await dialog.locator('input').fill('模板输入');await page.keyboard.press('r');await expect(dialog.locator('input')).toHaveValue('模板输入r');await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);
  await treeSelect(page,'锁定椅 锁定');await tools.locator('summary').click();await expect(tools.getByRole('button',{name:'旋转90° · R',exact:true})).toBeDisabled();
});

/** 只读观察真实Three相机与操纵器；所有模式切换和拖动仍由用户界面触发。 */
test('顶栏三维旋转显示操纵器，平移不旋转视角，测距自动返回二维',async({page})=>{
  await page.route('**/src/components/projects/VenueThreePreview.vue*',async route=>{
    const response=await route.fetch(),body=(await response.text()).replace(/function syncSelection\(\)\s*\{/,match=>match+`globalThis.__venueToolState=()=>({mode:transform?.mode,attached:!!transform?.object,direction:camera.getWorldDirection(new THREE.Vector3()).toArray(),target:controls?.target.toArray()});`);await route.fulfill({response,body});
  });
  const state=()=>page.evaluate(()=>((window as unknown as {__venueToolState:()=>{mode:string;attached:boolean;direction:number[];target:number[]}}).__venueToolState)());
  const {doc}=await editingFixture(page);await treeSelect(page,'主屏幕');await showThree(page);
  const tools=page.getByRole('navigation',{name:'场地编辑工具'}).locator('details').filter({has:page.locator('summary').filter({hasText:'工具'})});
  const choose=async(name:string)=>{await tools.locator('summary').click();await tools.getByRole('button',{name,exact:true}).click();};
  await choose('旋转物品');await expect.poll(async()=>(await state()).mode).toBe('rotate');expect((await state()).attached).toBe(true);await expect(page.locator('.studio-canvas-instruction')).toContainText('旋转环');
  await choose('选择与移动');await expect.poll(async()=>(await state()).mode).toBe('translate');
  await choose('平移画布');expect((await state()).attached).toBe(false);await page.waitForTimeout(300);const before=await state(),canvas=page.locator('.three-host canvas'),rect=await canvas.boundingBox();
  await page.mouse.move(rect!.x+rect!.width*.5,rect!.y+rect!.height*.5);await page.mouse.down();await page.mouse.move(rect!.x+rect!.width*.5+80,rect!.y+rect!.height*.5+40,{steps:8});await page.mouse.up();await page.waitForTimeout(350);
  const after=await state();for(let i=0;i<3;i++)expect(after.direction[i]).toBeCloseTo(before.direction[i]!,3);expect(after.target).not.toEqual(before.target);
  await choose('二维测距');await expect(page.locator('.plan-svg')).toBeVisible();await expect(page.locator('.studio-canvas-instruction')).toContainText('点击两点');
  const svg=page.locator('.plan-svg');await svg.click({position:{x:100,y:100}});await svg.click({position:{x:200,y:140}});await expect(svg.locator('line[stroke="#b44d08"]')).toBeVisible();
  await page.keyboard.press('Escape');await saveLayout(page);expect(doc.objects.at(-1)!.rotation).toBe(0);
});

/** 不人工关闭完成消息，等真实倒计时结束后仍能继续编辑与使用顶栏。 */
test('编辑器成功弹窗自动消失，不要求手动关闭',async({page})=>{
  await editingFixture(page);await saveLayout(page);const progress=page.getByRole('status',{name:'场地操作进度'});await expect(progress).toContainText('保存版本已确认');await expect(progress).toHaveCount(0,{timeout:5000});
  await page.getByRole('navigation',{name:'场地编辑工具'}).getByRole('button',{name:'图纸清单',exact:true}).click();await expect(page.getByRole('region',{name:'导出文件'})).toBeVisible();await page.getByRole('button',{name:'返回编辑',exact:true}).click();
  await page.getByRole('navigation',{name:'场地编辑工具'}).getByRole('button',{name:'渲染',exact:true}).click();await expect(page.getByRole('button',{name:'提交云端渲染',exact:true})).toBeInViewport();
});

/** 捕获真实指针拖动；一次换算起终点，避免拖动过程中根据新视框重算坐标。 */
async function dragBuilding(page:Page,from:[number,number],to:[number,number]){
 const positions=await page.locator('.blueprint-svg').evaluate((el:SVGSVGElement,points)=>points.map(([x,y])=>{const p=el.createSVGPoint();p.x=x!;p.y=y!;const q=p.matrixTransform(el.getScreenCTM()!);return {x:q.x,y:q.y};}),[from,to]);
 await page.mouse.move(positions[0]!.x,positions[0]!.y);await page.mouse.down();await page.mouse.move(positions[1]!.x,positions[1]!.y,{steps:8});await page.mouse.up();
}
/** 新手不描点即可完成大厅、前厅、门窗、柱列；所有提交只到隔离接口，不访问正式场地。 */
test('新手建模按尺寸建大厅接前厅，门窗和柱子可预览定位并保存',async({page},info)=>{
  test.setTimeout(90000);const saved=await fixture(page,true);await openCategory(page,'场地建模');
  const model=page.getByRole('region',{name:'场地建模工作台'}),tabs=model.getByRole('navigation',{name:'建筑工具分类'});
  await expect(page.getByRole('navigation',{name:'场地编辑工具'}).getByRole('button',{name:'户型',exact:true})).toHaveCount(0);
  await model.getByLabel('空间宽(m)',{exact:true}).fill('0');await model.getByRole('button',{name:'建立空间',exact:true}).click();await expect(model.getByLabel('空间宽(m)',{exact:true})).toHaveAttribute('aria-invalid','true');await expect(model.getByRole('alert')).toHaveCount(1);await expect(page.locator('.studio-notices .editor-error')).toHaveCount(0);await model.getByLabel('空间宽(m)',{exact:true}).fill('20');await model.getByLabel('空间深(m)',{exact:true}).fill('12');await model.getByLabel('层高(m)',{exact:true}).fill('4');await model.getByRole('button',{name:'建立空间',exact:true}).click();
  await expect(page.locator('.venue-views')).toHaveAttribute('data-layout',await page.evaluate(()=>matchMedia('(max-width:760px)').matches)?'plan':'both');await expect(page.locator('.blueprint-svg polygon').first()).toHaveAttribute('points','0,0 20,0 20,12 0,12');
  await model.getByRole('button',{name:'添加相连空间',exact:true}).click();await model.getByLabel('连接边界').selectOption('2');await model.getByLabel('距A端(m)').fill('4');await model.getByLabel('连接宽(m)').fill('10');await model.getByLabel('向外深度(m)').fill('5');await model.getByRole('button',{name:'预览相连空间',exact:true}).click();
  await expect(page.getByRole('button',{name:'保存方案',exact:true})).toBeDisabled();await expect(model).toContainText('预览中');await model.getByLabel('向外深度(m)').fill('0');await expect(model.getByLabel('向外深度(m)')).toHaveAttribute('aria-invalid','true');await expect(page.getByRole('button',{name:'保存方案',exact:true})).toBeDisabled();await model.getByLabel('向外深度(m)').fill('5');await model.getByRole('button',{name:'确认添加到场地',exact:true}).click();await saveLayout(page);expect(saved().room.length).toBe(17);
  await tabs.getByRole('button',{name:'门窗',exact:true}).click();await model.getByRole('button',{name:'窗户',exact:true}).click();await pickPlan(page,19.9,4);await expect(model.getByRole('heading',{name:'编辑门窗',exact:true})).toBeVisible();
  await model.getByLabel('门窗宽(m)').fill('2.5');await model.getByLabel('门窗宽(m)').blur();await saveLayout(page);const window=saved().objects.find(o=>o.type==='WINDOW')!;expect(window.width).toBe(2.5);expect(window.opening?.kind).toBe('window');expect(window.bottom).toBe(.9);
  await tabs.getByRole('button',{name:'柱子',exact:true}).click();await model.getByLabel('柱子数量',{exact:true}).fill('4');await model.getByLabel('中心X(m)').fill('2');await model.getByLabel('中心Y(m)').fill('2');await model.getByLabel('中心间距(m)').fill('3');await model.getByRole('button',{name:'预览柱子排布',exact:true}).click();await expect(model).toContainText('预览中');await model.getByRole('button',{name:'确认添加到场地',exact:true}).click();await saveLayout(page);
  const columns=saved().objects.filter(o=>o.type==='OBSTACLE');expect(columns.map(o=>o.x)).toEqual([2,5,8,11]);expect(columns.every(o=>o.role==='structure')).toBe(true);
  await model.getByLabel('距参考墙 1(m)').fill('1.5');await model.getByLabel('距参考墙 1(m)').blur();await expect(model.getByLabel('距参考墙 1(m)')).toHaveValue('1.500');await model.getByLabel('柱旋转(°)').fill('45');await model.getByLabel('柱旋转(°)').blur();await model.getByLabel('构件名称',{exact:true}).fill('A柱');await model.getByLabel('构件名称',{exact:true}).blur();await saveLayout(page);expect(saved().objects.find(o=>o.label==='A柱')!.rotation).toBe(45);
  await tabs.getByRole('button',{name:'检查',exact:true}).click();await expect(model).toContainText('尺寸待核实 · 5 件');
  await tabs.getByRole('button',{name:'柱子',exact:true}).click();await model.getByRole('button',{name:'添加新柱子',exact:true}).click();await model.getByLabel('柱子外形').selectOption('cylinder');await pickPlan(page,16,8);await expect(page.locator('.blueprint-svg g[aria-label="圆柱"] ellipse')).toHaveCount(1);await saveLayout(page);expect(saved().objects.some(o=>o.type==='OBSTACLE'&&o.shape==='cylinder')).toBe(true);
  await expect(page.getByRole('status',{name:'场地操作进度'})).toHaveCount(0,{timeout:5000});await page.locator('#venue-studio').screenshot({path:info.outputPath('manual-building-workspace.png')});
});

/** 点击尺寸编辑保持闭合，门窗跟随宿主墙；错误缩墙不能部分写入，撤销恢复完整结构。 */
test('手工建模点墙改尺寸，门窗跟随且缩墙冲突不修改原模型',async({page})=>{
  const saved=await fixture(page,true);await openCategory(page,'场地建模');const model=page.getByRole('region',{name:'场地建模工作台'});
  await model.getByLabel('空间宽(m)').fill('20');await model.getByLabel('空间深(m)').fill('12');await model.getByLabel('层高(m)',{exact:true}).fill('4');await model.getByRole('button',{name:'建立空间',exact:true}).click();
  await model.getByRole('navigation',{name:'建筑工具分类'}).getByRole('button',{name:'门窗',exact:true}).click();await model.getByRole('button',{name:'窗户',exact:true}).click();await pickPlan(page,19.9,4);
  // 默认仅标注整体尺寸；先点选墙段，再通过局部尺寸进入同一编辑入口。
  await pickPlan(page,10,0);await page.locator('.blueprint-svg').getByRole('button',{name:'墙段1长度20.00米，编辑尺寸',exact:true}).click();await model.getByLabel('墙长(m)',{exact:true}).fill('24');await model.getByRole('button',{name:'更新墙体尺寸',exact:true}).click();await saveLayout(page);
  expect(saved().room.geometry!.outline[1]!.x).toBe(24);expect(saved().objects.find(o=>o.type==='WINDOW')!.x).toBeCloseTo(23.9);
  await model.getByLabel('选择墙段').selectOption('1');await model.getByLabel('墙长(m)',{exact:true}).fill('2');await model.getByRole('button',{name:'更新墙体尺寸',exact:true}).click();await expect(model.getByRole('alert')).toContainText('门窗');await saveLayout(page);expect(saved().room.geometry!.outline[2]!.y).toBe(12);
  await page.getByRole('navigation',{name:'场地编辑工具'}).getByRole('button',{name:'撤销',exact:true}).click();await saveLayout(page);expect(saved().room.geometry!.outline[1]!.x).toBe(20);expect(saved().objects.find(o=>o.type==='WINDOW')!.x).toBeCloseTo(19.9);
  await dragBuilding(page,[20,8],[19,8]);await saveLayout(page);expect(saved().room.geometry!.outline[1]!.x).toBeCloseTo(19);expect(saved().objects.find(o=>o.type==='WINDOW')!.x).toBeCloseTo(18.9);
  // 鼠标受屏幕像素限制，先大致定位，再用距墙角数值精确到米制坐标。
  await dragBuilding(page,[18.9,4],[18.9,6]);await saveLayout(page);expect(Math.abs(saved().objects.find(o=>o.type==='WINDOW')!.y-6)).toBeLessThan(.05);await model.getByLabel('距墙角A(m)').fill('5');await model.getByLabel('距墙角A(m)').blur();await saveLayout(page);expect(saved().objects.find(o=>o.type==='WINDOW')!.y).toBe(6);
});

/** 默认总尺寸与选中尺寸分级显示，细碎墙段按可读空间裁剪；模拟接口防止写入正式场地。 */
test('建模尺寸默认简洁，选中显示局部并按缩放隐藏密集标注',async({page},info)=>{
  test.setTimeout(90000);await page.setViewportSize({width:1440,height:900});
  const doc=newDocument();doc.room={...doc.room,width:54,length:34,height:4,estimated:false,geometry:{outline:[{x:0,y:0},{x:50,y:0},{x:50,y:30},{x:0,y:30}],walls:[...Array.from({length:10},(_,i)=>({start:{x:i*5,y:0},end:{x:(i+1)*5,y:0},thickness:.2})),{start:{x:50,y:0},end:{x:50,y:30},thickness:.2},{start:{x:50,y:30},end:{x:0,y:30},thickness:.2},{start:{x:0,y:30},end:{x:0,y:0},thickness:.2}]}};
  doc.objects=[createObject('OBSTACLE',8,8,{label:'标注测试柱',width:1,length:1,height:4,role:'structure',locked:true})];
  await fixture(page,true,async()=>{await page.route('**/api/v1/resources/*/layout',route=>route.fulfill({json:envelope({venueId:resource.id,venueName:'标注验收场地',revision:1,document:doc,templates:[],activitySnapshot:false})}));});await openCategory(page,'场地建模');
  const canvas=page.locator('.blueprint-svg'),details=page.getByRole('checkbox',{name:'详细尺寸',exact:true});
  await expect(canvas.locator('.blueprint-total-dimension')).toHaveCount(2);await expect(canvas.locator('.blueprint-total-dimension')).toContainText(['总宽 50.00 m','总深 30.00 m']);await expect(canvas.locator('.blueprint-wall-dimension')).toHaveCount(0);await expect(details).not.toBeChecked();
  const checkBounds=async()=>{
    const boxes=await canvas.locator('.blueprint-total-dimension text,.blueprint-wall-dimension text,.blueprint-object-dimension text').evaluateAll(nodes=>nodes.map(node=>{const a=node.getBoundingClientRect(),b=node.closest('svg')!.getBoundingClientRect();return {left:a.left-b.left,top:a.top-b.top,right:b.right-a.right,bottom:b.bottom-a.bottom,width:a.width,height:a.height};}));
    for(const [i,box] of boxes.entries()){
      expect(box.left).toBeGreaterThanOrEqual(0);expect(box.top).toBeGreaterThanOrEqual(0);expect(box.right).toBeGreaterThanOrEqual(0);expect(box.bottom).toBeGreaterThanOrEqual(0);
      for(const other of boxes.slice(i+1))expect(box.left+box.width<=other.left||other.left+other.width<=box.left||box.top+box.height<=other.top||other.top+other.height<=box.top).toBe(true);
    }
  };
  await checkBounds();await page.locator('#venue-studio').screenshot({path:info.outputPath('dimensions-default.png')});
  await pickPlan(page,2.5,0);await expect(canvas.locator('.blueprint-wall-dimension')).toHaveCount(1);await expect(canvas.getByRole('button',{name:'墙段1长度5.00米，编辑尺寸',exact:true})).toBeVisible();await checkBounds();
  await details.check();const expanded=await canvas.locator('.blueprint-wall-dimension').count();expect(expanded).toBeGreaterThan(1);expect(expanded).toBeLessThan(doc.room.geometry!.walls.length);await checkBounds();
  // 缩小到全场远景时，选中墙段保持可读，普通标注随可读空间减少。
  await canvas.hover();for(let i=0;i<7;i++)await page.mouse.wheel(0,1200);await expect.poll(()=>canvas.locator('.blueprint-wall-dimension').count()).toBeLessThan(expanded);await expect(canvas.getByRole('button',{name:'墙段1长度5.00米，编辑尺寸',exact:true})).toBeVisible();await checkBounds();
  await page.getByRole('button',{name:'适合画布',exact:true}).click();await details.uncheck();await canvas.getByRole('button',{name:'标注测试柱',exact:true}).click();await expect(canvas.locator('.blueprint-wall-dimension')).toHaveCount(0);await expect(canvas.locator('.blueprint-object-dimension')).toContainText('宽 1.00 m');await expect(canvas.locator('.blueprint-distance-guide')).toHaveCount(2);await checkBounds();
  await pickPlan(page,25,25);await expect(canvas.locator('.blueprint-object-dimension')).toHaveCount(0);await expect(canvas.locator('.blueprint-wall-dimension')).toHaveCount(0);await page.setViewportSize({width:1024,height:700});await expect(canvas).toBeVisible();await expect(canvas.locator('.blueprint-total-dimension')).toHaveCount(2);await checkBounds();
});

/** 底图保持可选；保留私有导入、手工接管及可调整的半透明参考，不迫使用户重复描点。 */
test('模糊图纸可放弃识别改用尺寸建模，参考图可隐藏和锁定',async({page})=>{
  const saved=await fixture(page,true);await openCategory(page,'场地建模');
  const drawing=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=600;c.height=400;const ctx=c.getContext('2d')!;ctx.fillStyle='white';ctx.fillRect(0,0,600,400);ctx.strokeStyle='black';ctx.lineWidth=5;ctx.strokeRect(50,50,500,300);return c.toDataURL('image/png').split(',')[1]!;});
  await page.getByLabel('导入平面图',{exact:true}).setInputFiles({name:'模糊参考.png',mimeType:'image/png',buffer:Buffer.from(drawing,'base64')});await expect(page.locator('.blueprint-svg image')).toHaveCount(1);
  await page.getByRole('button',{name:'返回场地建模',exact:true}).click();const model=page.getByRole('region',{name:'场地建模工作台'});await expect(model).toContainText('还有未完成的轮廓或识图草稿');await model.getByRole('button',{name:'放弃草稿，手工建模',exact:true}).click();
  await model.getByLabel('空间宽(m)').fill('20');await model.getByLabel('空间深(m)').fill('12');await model.getByRole('button',{name:'建立空间',exact:true}).click();await expect(page.getByRole('button',{name:'保存方案',exact:true})).toBeEnabled();
  await model.locator('.building-reference summary').click();const visible=page.getByRole('checkbox',{name:'显示参考图',exact:true});await visible.uncheck();await expect(page.locator('.blueprint-svg image')).toHaveCount(0);await visible.check();await page.getByRole('slider',{name:'透明度',exact:true}).fill('0.25');await expect(page.locator('.blueprint-svg image')).toHaveAttribute('opacity','0.25');
  await page.getByRole('button',{name:'解锁移动参考图',exact:true}).click();await expect(page.locator('.blueprint-manual-status')).toContainText('拖动参考图对齐');await dragBuilding(page,[5,4],[6,5]);await expect(page.locator('.blueprint-svg image')).toHaveAttribute('x','1');await expect(page.locator('.blueprint-svg image')).toHaveAttribute('y','1');await page.getByRole('button',{name:'锁定参考图',exact:true}).click();await dragBuilding(page,[7,7],[8,8]);await expect(page.locator('.blueprint-svg image')).toHaveAttribute('x','1');
  await page.getByRole('button',{name:'两点校准参考图',exact:true}).click();await pickPlan(page,50,50);await pickPlan(page,550,50);const picked=await page.locator('.blueprint-svg>circle').evaluateAll(els=>els.map(el=>({x:Number(el.getAttribute('cx')),y:Number(el.getAttribute('cy'))})));const span=Math.hypot(picked[1]!.x-picked[0]!.x,picked[1]!.y-picked[0]!.y);await page.getByLabel('参考线实际距离(m)').fill('20');await page.getByRole('button',{name:'仅校准参考图',exact:true}).click();await expect.poll(async()=>Number(await page.locator('.blueprint-svg image').getAttribute('width'))).toBeCloseTo(600*20/span,4);await saveLayout(page);expect(saved().room.width).toBe(20);expect(saved().room.geometry!.outline[1]!.x).toBe(20);
  await page.setViewportSize({width:412,height:851});await model.getByRole('heading',{name:'场地建模',exact:true}).scrollIntoViewIfNeeded();await expect(model.getByRole('heading',{name:'场地建模',exact:true})).toBeInViewport();await expect(page.locator('.blueprint-svg')).toBeAttached();
});

// 展示实际工作台后连续缩放并采样浏览器帧间隔，指标包括软件渲染和自动化驱动开销。
for(const seats of [32,256,768]) test('场地连续缩放采样 '+seats,async({page})=>{
  test.setTimeout(90000);
  const start=Date.now();
  test.skip(process.env.RUNSHANG_PROFILE!=='1','按需执行性能采样');
  await fixture(page,false,undefined,seats);
  const ready=Date.now()-start;
  const plan=page.locator('.plan-svg');
  await plan.hover();
  const sampling=plan.evaluate(()=>new Promise<number[]>(resolve=>{
    const samples:number[]=[]; let last=performance.now();
    function frame(now:number) {
      samples.push(now-last); last=now;
      if(samples.length<90) requestAnimationFrame(frame); else resolve(samples);
    }
    requestAnimationFrame(frame);
  }));
  const scale=page.getByLabel('当前缩放',{exact:true});
  const initial=await scale.textContent();
  await page.mouse.wheel(0,-50);
  await expect(scale).not.toHaveText(initial!);
  for(let i=1;i<24;i++){await page.mouse.wheel(0,i%2?50:-50);await page.waitForTimeout(30);}
  const samples=(await sampling).slice(1).sort((a,b)=>a-b);
  console.log('VENUE_PROFILE',JSON.stringify({seats,ready,p95Frame:samples[Math.ceil(samples.length*.95)-1],maxFrame:samples.at(-1)}));
});