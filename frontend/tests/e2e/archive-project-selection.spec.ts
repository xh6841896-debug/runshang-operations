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
