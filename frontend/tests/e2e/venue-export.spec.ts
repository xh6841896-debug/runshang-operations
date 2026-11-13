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
  await page.route('**/api/v1/venue-layout/visuals?*',route=>route.fulfill({json:envelope({id:'f0000000-0000-4000-8000-000000000001',url:''})}));
  await configure?.();
  const loaded=page.waitForResponse(response=>new URL(response.url()).pathname===`/api/v1/resources/${resource.id}/layout`);
  await page.goto(`/resources/${resource.id}/layout`);expect((await loaded).status()).toBe(200);await expect(page.locator('.plan-svg')).toBeAttached();
  await expect(page.locator('.three-host canvas')).toBeAttached({timeout:20000});
  return () => document;
}
/** 用真实描图完成最小矩形；后续步骤必须经过确认和保存，不能直接点击未来阶段。 */
async function pickPlan(page:Page,x:number,y:number){
 const svg=page.locator('svg.blueprint-svg');await svg.scrollIntoViewIfNeeded();
 const p=await svg.evaluate((e:SVGSVGElement,[x,y])=>{const p=e.createSVGPoint();p.x=x!;p.y=y!;const c=p.matrixTransform(e.getScreenCTM()!);return {x:c.x,y:c.y};},[x,y]);await page.mouse.click(p.x,p.y);
}
async function confirmRectangle(page:Page){
 await page.locator('.venue-workflow').getByRole('button',{name:/建模/}).click();
 for(const [x,y] of [[.5,.5],[11.5,.5],[11.5,8.5],[.5,8.5]])await pickPlan(page,x!,y!);
 await page.getByRole('button',{name:'闭合轮廓',exact:true}).click();await page.getByRole('button',{name:'确认轮廓 → 校准尺寸',exact:true}).click();
 await page.getByRole('button',{name:'尺寸已核对 → 校对结构',exact:true}).click();
 await page.getByRole('button',{name:'确认模型并保存 → 摆放',exact:true}).click();await expect(page.getByRole('button',{name:'保存摆放 → 渲染',exact:true})).toBeVisible();
}
async function enterRender(page:Page){await page.getByRole('button',{name:'保存摆放 → 渲染',exact:true}).click();}

/** 工作台使用真实组件和隔离API，验证新增物品、净距修改与全屏返回都保留当前方案。 */
test('专业工作台可以点选放置、输入净距并全屏编辑',async({page},info)=>{
  test.setTimeout(90000);
  await fixture(page,true);await confirmRectangle(page);
  const studio=page.locator('#venue-studio');
  await page.getByRole('button',{name:'＋添加物品',exact:true}).click();
  const library=page.locator('.venue-asset-drawer');await expect(library).toBeVisible();
  await library.getByRole('button',{name:'椅子',exact:true}).click();await expect(library).toHaveCount(0);
  const svg=page.locator('svg.plan-svg');
  const point=await svg.evaluate((e:SVGSVGElement)=>{const p=e.createSVGPoint();p.x=6;p.y=5;const q=p.matrixTransform(e.getScreenCTM()!);return {x:q.x,y:q.y};});
  await page.mouse.click(point.x,point.y);
  await expect(page.getByLabel('名称 / 桌签文字')).toHaveValue('椅子');
  const dimension=svg.locator('.distance-guide [role=button]').first();await expect(dimension).toBeVisible();await dimension.click();
  const prompt=page.getByRole('dialog');await prompt.locator('input').fill('1.25');await prompt.getByRole('button',{name:'应用',exact:true}).click();
  await expect(svg.locator('.distance-guide').filter({hasText:'1.25 m'})).toHaveCount(1);
  await page.getByRole('button',{name:'全屏二维',exact:true}).click();await expect(studio).toHaveClass(/venue-focus/);
  await expect(page.locator('.venue-view-three')).toBeHidden();
  await page.getByRole('button',{name:'退出全屏',exact:true}).click();await expect(studio).not.toHaveClass(/venue-focus/);
  await page.getByRole('button',{name:'左右对照',exact:true}).click();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.getByRole('button',{name:'专注工作台',exact:true}).click();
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
  await page.getByRole('button',{name:'＋添加物品',exact:true}).click();const library=page.locator('.venue-asset-drawer');await library.getByRole('button',{name:'舞台设备',exact:true}).click();await library.getByRole('button',{name:'屏幕',exact:true}).click();
  const point=await page.locator('svg.plan-svg').evaluate((e:SVGSVGElement)=>{const p=e.createSVGPoint();p.x=6;p.y=6;const q=p.matrixTransform(e.getScreenCTM()!);return {x:q.x,y:q.y};});await page.mouse.click(point.x,point.y);
  await page.getByLabel('上传主视觉（PNG/JPG）').setInputFiles({name:'visual.png',mimeType:'image/png',buffer:Buffer.from(visual.split(',')[1]!,'base64')});await expect(page.getByAltText('物品主视觉预览')).toBeVisible();
  await enterRender(page);await page.getByText('精确坐标',{exact:true}).click();for(const [name,value] of [['镜头X(m)','6'],['镜头Y(m)','1'],['目标X(m)','6'],['目标Y(m)','6']])await page.getByLabel(name!).fill(value!);await page.getByLabel('机位名称').fill('舞台正面');await page.getByRole('button',{name:'保存机位到方案',exact:true}).click();
  await expect(page.getByLabel('已保存机位')).toHaveValue(/v_/);
  await expect(page.locator('.venue-draft-status')).toContainText('草稿已保存');
  page.on('dialog',dialog=>dialog.accept());await page.reload();await expect(page.locator('.form-draft-notice')).toContainText('有未提交的草稿');await page.getByRole('button',{name:'恢复填写',exact:true}).click();
  await page.getByRole('button',{name:'使用已有底图摆放',exact:true}).click();await enterRender(page);await expect(page.getByLabel('已保存机位').getByRole('option',{name:'舞台正面'})).toHaveCount(1);
  await page.getByLabel('已保存机位').selectOption({label:'舞台正面'});await expect(page.getByText('正在加载主视觉…',{exact:true})).toHaveCount(0);await page.getByRole('button',{name:'专注工作台',exact:true}).click();await page.locator('#venue-studio').screenshot({path:info.outputPath('venue-studio-render.png')});
});

test('建模可直接安装窗户并编辑固定构件，活动物料排除建筑',async({page})=>{
  test.setTimeout(90000);const saved=await fixture(page,true);await confirmRectangle(page);
  await page.locator('.venue-workflow').getByRole('button',{name:/建模/}).click();await page.getByRole('button',{name:'添加门窗与柱子',exact:true}).click();
  await page.locator('.venue-asset-drawer').getByRole('button',{name:'窗户',exact:true}).click();await pickPlan(page,6,.5);
  await expect(page.getByLabel('名称 / 桌签文字')).toHaveValue('窗户');await expect(page.getByLabel('离地高度(m)')).toHaveValue('0.9');
  await page.getByLabel('宽(m)',{exact:true}).last().fill('2.5');const savedResponse=page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/layout'));await page.getByRole('button',{name:'确认模型并保存 → 摆放',exact:true}).click();await savedResponse;await expect(page.getByRole('button',{name:'保存摆放 → 渲染',exact:true})).toBeVisible();
  expect(saved().objects.find(o=>o.type==='WINDOW')).toMatchObject({width:2.5,opening:{kind:'window'},bottom:.9,role:'structure'});
  await enterRender(page);await page.getByRole('button',{name:'检查导出（可跳过渲染）',exact:true}).click();
  const download=page.waitForEvent('download');await page.getByRole('button',{name:'导出物料CSV',exact:true}).click();const file=await download;const content=await readFile((await file.path())!,'utf8');
  expect(content).toContain('长桌');expect(content).not.toContain('窗户');
});
// 窄屏在原位置切换视图，保持真实 Three.js 实例和建模草稿，不恢复上下堆叠。
async function showThree(page:Page){if(!await page.locator('.three-host canvas').isVisible())await page.getByRole('navigation',{name:'画布布局'}).getByRole('button',{name:'三维查看',exact:true}).click();}
async function showPlan(page:Page){if(!await page.locator('.plan-svg').isVisible()&&!await page.locator('.blueprint-svg').isVisible())await page.getByRole('navigation',{name:'画布布局'}).getByRole('button',{name:'二维编辑',exact:true}).click();}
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
  await page.locator('.venue-workflow').getByRole('button',{name:/建模/}).click();
  recoveredDrawing=await page.evaluate(async source=>{const image=new Image();image.src=source;await image.decode();const c=document.createElement('canvas');c.width=image.width;c.height=image.height;c.getContext('2d')!.drawImage(image,0,0);return c.toDataURL('image/jpeg',.88);},drawing);
  await page.getByLabel('导入平面图',{exact:true}).setInputFiles({name:'恢复用底图.png',mimeType:'image/png',buffer:Buffer.from(drawing.split(',')[1]!,'base64')});
  await expect(page.getByRole('button',{name:'轮廓不对，重新描绘',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'轮廓不对，重新描绘',exact:true}).click();
  for(const [x,y] of [[1,1],[8,1],[8,4]])await pickPlan(page,x!,y!);
  await expect(page.locator('.blueprint-svg>circle')).toHaveCount(3);
  await expect(page.getByRole('button',{name:'保存场地底图',exact:true})).toBeDisabled();
  await expect(page.locator('.venue-draft-status')).toContainText('草稿已保存');
  page.on('dialog',dialog=>dialog.accept());await page.reload();await page.getByRole('button',{name:'恢复填写',exact:true}).click();
  await expect(page.locator('.blueprint-svg image')).toHaveCount(1);await expect(page.locator('.blueprint-svg>circle')).toHaveCount(3);
  await expect(page.locator('.model-steps [aria-current=step]')).toContainText('确认轮廓');
  await expect(page.getByRole('button',{name:'闭合轮廓',exact:true})).toBeEnabled();
  await expect(page.getByRole('button',{name:'保存场地底图',exact:true})).toBeDisabled();
  // 私有底图使用JPEG压缩，恢复后再次识图必须发送PNG真实字节，而非只改文件名。
  const sent=page.waitForResponse(r=>r.request().method()==='POST'&&r.url().includes('/venue-layout/deepseek?'));await page.getByRole('button',{name:'DeepSeek 辅助读图',exact:true}).click();await sent;expect(recognizedAsPng).toBe(true);
});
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
  const apply=editor.getByRole('button',{name:'采用草稿并细调'});
  const confirmOutline=editor.getByRole('button',{name:'确认轮廓 → 校准尺寸'});
  await file.setInputFiles({name:'矢量图纸.pdf',mimeType:'application/pdf',buffer:planPdf()});
  await expect(editor.getByText('矢量图纸.pdf')).toBeVisible();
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
  const calibrate=editor.getByRole('button',{name:'校准比例并继续'});
  await expect(metres).toBeVisible();
  await expect(calibrate).toBeDisabled();
  await metres.fill('10');
  await calibrate.click();
  await expect(editor.locator('.model-steps [aria-current=step]')).toContainText('校对结构');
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
  await page.getByRole('button',{name:'使用已有底图摆放',exact:true}).click();await enterRender(page);await page.getByRole('button',{name:'检查导出（可跳过渲染）',exact:true}).click();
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

test('DeepSeek 辅助读图保留本机凹形轮廓，尺寸仍需手动校准',async({page})=>{
 test.setTimeout(90000);let uploads=0;
 const result={geometry:{outline:[{x:5,y:10},{x:95,y:10},{x:95,y:90},{x:5,y:90}],walls:[]},dimensions:[{start:{x:5,y:5},end:{x:95,y:5},metres:54,text:'54米',scope:'主体总跨度'},{start:{x:98,y:10},end:{x:98,y:90},metres:36,text:'36米',scope:'主体进深'}],height:{metres:8.9,text:'层高8.9米'},columns:[{center:{x:20,y:40},width:1,length:1.5}],uncertain:[{start:{x:80,y:10},end:{x:80,y:80},label:'待核对墙线'}]};
 const saved=await fixture(page,true,async()=>{await page.route('**/api/v1/venue-layout/deepseek*',route=>{if(route.request().method()==='GET')return route.fulfill({json:envelope(true)});uploads++;return route.fulfill({json:envelope(result)});});});
 await page.locator('.venue-workflow').getByRole('button',{name:/建模/}).click();const editor=page.getByRole('region',{name:'图纸建模'});
 await editor.getByLabel('导入平面图').setInputFiles({name:'验收图纸.pdf',mimeType:'application/pdf',buffer:planPdf()});
 await expect(editor.getByRole('button',{name:'确认轮廓 → 校准尺寸'})).toBeEnabled({timeout:30000});expect(uploads).toBe(0);
 const outline=editor.locator('svg.blueprint-svg>polygon');await expect(outline).toBeAttached();const count=(await outline.getAttribute('points'))!.split(' ').length;expect(count).toBe(6);
 await editor.getByRole('button',{name:'DeepSeek 辅助读图',exact:true}).click();await expect.poll(()=>uploads).toBe(1);await expect(editor.locator('.blueprint-review')).toBeAttached();
 expect((await outline.getAttribute('points'))!.split(' ').length).toBe(count);expect(saved().room.geometry).toBeUndefined();
 await editor.getByRole('button',{name:'确认轮廓 → 校准尺寸'}).click();await pickPlan(page,200,200);await pickPlan(page,2200,200);await editor.getByLabel('两点实际距离（米）').fill('10');await editor.getByRole('button',{name:'校准比例并继续'}).click();
 // 模型百分比标注叠到本机像素几何上，确认墙段必须落在同一米制位置。
 await editor.locator('.blueprint-review>summary').click();await editor.getByRole('button',{name:'1. 待核对墙线',exact:true}).click();await editor.getByRole('button',{name:'确认是墙，加入模型',exact:true}).click();
 await editor.getByRole('button',{name:'结构已校对 → 确认模型'}).click();await page.getByRole('button',{name:'确认模型并保存 → 摆放'}).click();await expect(page.getByRole('button',{name:'保存摆放 → 渲染',exact:true})).toBeVisible();
 expect(saved().room.geometry?.outline).toHaveLength(count);expect(saved().room.height).toBe(8.9);expect(saved().room.estimated).toBe(false);expect(saved().objects.some(o=>o.definitionName==='图纸识别固定柱')).toBe(false);
 const added=saved().room.geometry!.walls.at(-1)!;expect(added.start.x).toBeCloseTo(9.6,1);expect(added.end.y).toBeCloseTo(7.2,1);
 await page.locator('.venue-workflow').getByRole('button',{name:/建模/}).click();await editor.getByRole('button',{name:'重新校对',exact:true}).click();
 const appliedPoints=await outline.getAttribute('points');await editor.getByRole('button',{name:'DeepSeek 辅助读图',exact:true}).click();await expect.poll(()=>uploads).toBe(2);await expect(editor.getByRole('button',{name:'DeepSeek 辅助读图',exact:true})).toBeEnabled();
 expect(await outline.getAttribute('points')).toBe(appliedPoints);await expect(editor.getByRole('button',{name:'采用草稿并细调',exact:true})).toHaveCount(0);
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
  await expect(page.getByRole('button',{name:'确认轮廓 → 校准尺寸',exact:true})).toBeDisabled();
  await expect(flow.getByRole('button',{name:/摆放/})).toBeDisabled();
  if(!mobile){
    const plan=await page.locator('.venue-view-plan').boundingBox(),three=await page.locator('.venue-view-three').boundingBox();
    expect(three!.x).toBeGreaterThanOrEqual(plan!.x+plan!.width-1);expect(Math.abs(three!.y-plan!.y)).toBeLessThan(2);
  }
  await confirmRectangle(page);
  await page.getByRole('button',{name:'＋添加物品',exact:true}).click();await page.locator('.venue-asset-drawer').getByRole('button',{name:'长桌',exact:true}).click();const point=await page.locator('svg.plan-svg').evaluate((e:SVGSVGElement)=>{const p=e.createSVGPoint();p.x=6;p.y=6;const q=p.matrixTransform(e.getScreenCTM()!);return {x:q.x,y:q.y};});await page.mouse.click(point.x,point.y);
  await expect(page.getByLabel('名称 / 桌签文字')).toHaveValue('长桌');
  if(mobile){await showThree(page);await expect(page.locator('.three-host canvas')).toBeVisible();await expect(page.locator('.plan-svg')).toBeHidden();await showPlan(page);await expect(page.locator('.plan-svg')).toBeVisible();}
  else {const canvas=await page.locator('.three-host canvas').boundingBox();expect(canvas!.y+canvas!.height).toBeLessThanOrEqual(page.viewportSize()!.height);await page.screenshot({path:info.outputPath('venue-workflow-desktop.png'),fullPage:false});}
  await enterRender(page);
  await expect(page.getByRole('button',{name:'提交云端渲染',exact:true})).toBeVisible();
  await expect(page.locator('.venue-render .three-host canvas')).toBeVisible();
  await expect(page.locator('.plan-svg')).toBeHidden();
  if(!mobile)await page.screenshot({path:info.outputPath('venue-render-desktop.png'),fullPage:false});
  await expect(page.getByRole('button',{name:'提交云端渲染',exact:true})).toBeDisabled();
  await expect(page.getByText('云端渲染已暂停，请管理员核对实际用量后开放任务额度。',{exact:true}).first()).toBeVisible();
  await page.getByRole('button',{name:'检查导出（可跳过渲染）',exact:true}).click();
  await expect(page.getByRole('button',{name:'导出平面SVG',exact:true})).toBeVisible();
  await expect(page.getByRole('region',{name:'检查与物料'}).getByRole('table')).toBeVisible();
  if(!mobile)await page.screenshot({path:info.outputPath('venue-export-desktop.png'),fullPage:false});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});


/** 已付费返回的图只重扫保存，真实页面点击也不会创建第二个渲染任务。 */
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
 await page.locator('.venue-workflow').getByRole('button',{name:/渲染/}).click();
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
