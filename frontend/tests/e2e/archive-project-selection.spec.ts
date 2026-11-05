import { expect, test } from '../fixtures/isolated-test';
import { prepareArtPage } from '../fixtures/art-design-server';
import { project, activity, envelope } from '../fixtures/art-design-data';
import { zipSync } from 'fflate';

// 活动全名与父项目名不同，真实选择器应保留父项目入口；本用例不向正式库归档文件。
test('历史归档父项目不会被活动文件夹名称筛空，已结项项目仍可选择其首场活动',async({page},info)=>{
  await prepareArtPage(page);const folder='第一场出口海外仓政策解读辅导会',name='2025 年万企项目';
  await page.route('**/api/v1/resource-files/policy',route=>route.fulfill({json:envelope({available:true,maxBytes:50*1024**2,extensions:['txt']})}));
  await page.route('**/api/v1/material-categories',route=>route.fulfill({json:envelope([{id:'archive-category',name:'项目方案',status:'ACTIVE'}])}));
  await page.route('**/api/v1/projects**',route=>{
    const url=new URL(route.request().url()),item={...project,name,status:'CLOSED',enabledModules:['roster'],canManage:true};
    if(url.pathname==='/api/v1/projects')return route.fulfill({json:envelope({items:url.searchParams.get('search')?[]:[item],total:1,page:0})});
    if(url.pathname===`/api/v1/projects/${project.id}`)return route.fulfill({json:envelope(item)});
    if(url.pathname===`/api/v1/projects/${project.id}/activities`)return route.fulfill({json:envelope([{...activity,name:folder}])});
    return route.fallback();
  });
  await page.goto('/materials');await page.getByRole('button',{name:'历史批量归档',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'历史材料智能归档',exact:true});
  await dialog.getByLabel('选择上传文件',{exact:true}).setInputFiles({name:`${folder}.zip`,mimeType:'application/zip',buffer:Buffer.from(zipSync({'活动方案.txt':new TextEncoder().encode('活动时间：2025年2月21日\n活动方案')}))});
  await expect(dialog.getByRole('button',{name:'显示可选项目',exact:true})).toBeEnabled();await expect(dialog.locator('.smart-search input')).toHaveValue('');
  await dialog.locator('.smart-search input').fill(folder);await dialog.getByRole('button',{name:'搜索',exact:true}).click();
  await expect(dialog.getByText(/未找到目标项目。请搜索父项目名称或编号/)).toBeVisible();
  await dialog.getByRole('button',{name:'显示可选项目',exact:true}).click();
  await dialog.getByRole('combobox',{name:'目标项目',exact:true}).click();await page.getByRole('option',{name,exact:true}).click();
  await dialog.getByRole('combobox',{name:'活动',exact:true}).click();await page.getByRole('option',{name:folder,exact:true}).click();
  await expect(dialog.locator('.smart-target-fields>label').nth(1).locator('.el-select__placeholder')).toHaveText(folder);
  await expect(dialog.getByRole('button',{name:'一键归档',exact:false})).toBeEnabled();
  await page.screenshot({path:info.outputPath('archive-historical-project-activity.png'),fullPage:true});
});

// 同页建档与后续上传只连接隔离接口；确认实际提交的活动标识，不向正式项目写入。
test('归档改进：直接在归档页建立历史项目活动并完成关联',async({page},info)=>{
 await prepareArtPage(page);let created=false;const submitted:unknown[]=[];
 const target={...project,name:'2025 历史资料项目',enabledModules:['activities'],canManage:true};
 await page.route('**/api/v1/resource-files/policy',route=>route.fulfill({json:envelope({available:true,maxBytes:50*1024**2,extensions:['txt']})}));
 await page.route('**/api/v1/material-categories',route=>route.fulfill({json:envelope([{id:'archive-category',name:'项目方案',status:'ACTIVE'}])}));
 await page.route('**/api/v1/projects**',route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/api/v1/projects/catalog')return route.fulfill({json:envelope({types:[{id:'historical-type',name:'活动',modules:['activities']}],versions:[]})});
  if(path==='/api/v1/projects')return route.fulfill({json:envelope({items:created?[target]:[],total:created?1:0,page:0})});
  if(path===`/api/v1/projects/${project.id}`)return route.fulfill({json:envelope(target)});
  if(path===`/api/v1/projects/${project.id}/activities`)return route.fulfill({json:envelope([{...activity,name:'福州场'}])});
  if(path.endsWith('/historical-materials/check'))return route.fulfill({json:envelope([])});
  if(path.endsWith('/historical-materials')){submitted.push(route.request().postData());return route.fulfill({json:envelope({materialId:'archived-material',duplicate:false})});}
  return route.fallback();
 });
 await page.route('**/api/v1/historical-materials/target',route=>{
  expect(route.request().postDataJSON()).toMatchObject({projectId:null,projectName:target.name,activityName:'福州场',date:'2025-02-21'});
  created=true;return route.fulfill({json:envelope({projectId:project.id,projectName:target.name,activityId:activity.id,activityName:'福州场'})});
 });
 await page.goto('/materials');await page.getByRole('button',{name:'历史批量归档',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'历史材料智能归档',exact:true});
 await dialog.getByLabel('选择上传文件',{exact:true}).setInputFiles({name:'福州场.zip',mimeType:'application/zip',buffer:Buffer.from(zipSync({'活动方案.txt':new TextEncoder().encode('活动时间：2025年2月21日\n历史活动方案')}))});
 await expect(dialog.getByRole('button',{name:'在这里新建历史项目'})).toBeEnabled();
 await dialog.getByRole('button',{name:'在这里新建历史项目'}).click();
 await dialog.getByRole('textbox',{name:'历史项目名称',exact:true}).fill(target.name);
 await dialog.getByRole('textbox',{name:'历史活动名称',exact:true}).fill('福州场');
 // 新建项目也可只收项目材料，切回活动模式时保留已填写名称。
 await dialog.getByRole('button',{name:'仅归入项目级材料',exact:true}).click();
 await expect(dialog.getByRole('textbox',{name:'历史活动名称',exact:true})).toHaveCount(0);
 await expect(dialog.getByRole('button',{name:/一键归档/})).toBeEnabled();
 await dialog.getByRole('button',{name:'同时建立历史活动',exact:true}).click();
 await expect(dialog.getByRole('textbox',{name:'历史活动名称',exact:true})).toHaveValue('福州场');
 await page.screenshot({path:info.outputPath('historical-inline-target.png'),fullPage:true});
 await expect(dialog.getByText(/将归档到/)).toContainText(target.name+' / 福州场');
 await dialog.getByRole('button',{name:/一键归档/}).click();await expect(dialog.getByRole('status').filter({hasText:'本批归档完成'})).toBeVisible();
 expect(submitted).toHaveLength(1);expect(String(submitted[0])).toContain(activity.id);
});
