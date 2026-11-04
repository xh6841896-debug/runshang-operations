import { test,expect } from '../fixtures/isolated-test';
import { prepareArtPage } from '../fixtures/art-design-server';
import { project,activity,envelope } from '../fixtures/art-design-data';
import { zipSync } from 'fflate';

// 使用真实表单与目录控件；业务写入、文件传输均在单个浏览器上下文隔离。
test('项目类型可配置资料模块，项目按稳定编号展示资料入口',async({page})=>{
 await prepareArtPage(page);
 let saved:Record<string,unknown>|undefined;
 await page.route('**/api/v1/admin/project-templates/types',route=>{saved=route.request().postDataJSON();return route.fulfill({json:envelope('new-type')});});
 await page.goto('/templates');await page.getByRole('button',{name:'新建项目类型',exact:true}).click();
 await page.getByLabel('类型名称',{exact:true}).fill('展览活动');
 await page.getByRole('button',{name:'新增资料模块',exact:true}).click();
 await page.getByLabel('模块名称',{exact:true}).fill('宣传资料');await page.getByLabel('模块说明',{exact:true}).fill('活动海报和新闻稿');
 await page.getByRole('button',{name:'保存类型',exact:true}).click();
 await expect.poll(()=>saved?.customModules).toEqual([expect.objectContaining({name:'宣传资料',description:'活动海报和新闻稿'})]);
 const module=(saved!.customModules as {id:string}[])[0]!;
 await page.route(`**/api/v1/projects/${project.id}`,route=>route.fulfill({json:envelope({...project,customModules:[{...module,name:'宣传资料',description:'活动海报和新闻稿'}]})}));
 await page.goto(`/projects/${project.id}?tab=custom:${module.id}`);
 await expect(page.getByRole('heading',{name:'宣传资料',exact:true})).toBeVisible();
 await expect(page.getByText('活动海报和新闻稿',{exact:true})).toBeVisible();
});

test('议程类型可直接输入保存，也可点选课程预设',async({page})=>{
 await prepareArtPage(page);const submitted:string[]=[];
 await page.route(`**/api/v1/projects/${project.id}/activities/${activity.id}/agenda`,route=>{submitted.push(route.request().postDataJSON().kind);return route.fulfill({json:envelope('new-agenda')});});
 await page.goto(`/projects/${project.id}?tab=activities&activity=${activity.id}&activityTab=agenda`);
 for(const custom of [true,false]){
  await page.getByRole('button',{name:'添加议程',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'维护议程',exact:true});
  await dialog.getByLabel('名称',{exact:true}).fill(custom?'专家圆桌':'主题课程');
  const input=dialog.locator('input[name="kind"]');await input.fill(custom?'圆桌论坛':'');
  if(!custom)await page.getByRole('option',{name:'课程',exact:true}).click();
  await dialog.getByRole('button',{name:'保存议程',exact:true}).click();await expect(dialog).toBeHidden();
 }
 expect(submitted).toEqual(['圆桌论坛','COURSE']);
});

test('目录下载显示准备状态、支持取消与重试，成功接收真实 ZIP',async({page})=>{
 await prepareArtPage(page);
 await page.route('**/api/v1/files/browse?**',route=>route.fulfill({json:envelope({items:[{id:'PROJECT/test1',name:'test1',canDownload:true,count:11,sizeBytes:4487770}],total:1,page:0,pageSize:10,folders:true,breadcrumbs:[{id:'',name:'全部文件'}]})}));
 let unblock:()=>void=()=>{};let attempt=0;
 const body=Buffer.from(zipSync({'说明.txt':new TextEncoder().encode('目录下载验证')}));
 await page.route('**/api/v1/files/archive',async route=>{
  if(++attempt===1){await new Promise<void>(resolve=>unblock=resolve);try{await route.abort();}catch{}return;}
  await route.fulfill({body,headers:{'Content-Type':'application/zip','Content-Length':String(body.length)}});
 });
 await page.goto('/files');const download=page.getByRole('button',{name:'下载test1',exact:true});
 await download.click();await expect(page.getByText('正在准备…',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'取消操作',exact:true}).click();unblock();await expect(download).toBeEnabled();
 const event=page.waitForEvent('download');await download.click();const result=await event;
 expect(result.suggestedFilename()).toBe('归档材料.zip');expect(await result.failure()).toBeNull();
 await expect(page.getByText('已交给浏览器，请查看下载列表。',{exact:true})).toBeVisible();
});
