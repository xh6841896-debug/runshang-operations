import { expect, test } from '../fixtures/isolated-test';
import { prepareArtPage } from '../fixtures/art-design-server';
import { envelope, project, work } from '../fixtures/art-design-data';

// 检查真实生产组件的几何与异步反馈；接口仅拦截本测试上下文，所有记录均为合成数据。
for(const width of [390,1440])test(`操作列、勾选筛选和唯一页脚对齐 ${width}`,async({page},info)=>{
 await page.setViewportSize({width,height:1000});await prepareArtPage(page);await page.goto('/tasks');
 await expect(page.getByRole('checkbox',{name:'分配给我',exact:true})).toBeVisible();
 const alignment=await page.locator('.art-business-table').evaluate(element=>{
  const header=Array.from(element.querySelectorAll('thead th')).find(node=>node.textContent?.trim()==='操作')!;
  const action=element.querySelector('tbody .art-table-actions :is(a,button)')!;
  const range=document.createRange();range.selectNodeContents(header.querySelector('.cell')!);
  return {header:range.getBoundingClientRect().left,action:action.getBoundingClientRect().left};
 });
 expect(Math.abs(alignment.header-alignment.action)).toBeLessThanOrEqual(1);
 const control=await page.locator('.workflow-mine').boundingBox();expect(control!.height).toBeGreaterThanOrEqual(38);
 await expect(page.locator('.art-page-footer')).toHaveText('培训及会展项目管理系统');
 await expect(page.locator('.art-sidebar-foot')).toHaveCount(0);
 await page.screenshot({path:info.outputPath('tasks-aligned.png'),fullPage:true,animations:'disabled'});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});

test('筛选保留旧列表等待最新响应，再过渡到新结果；失败可恢复',async({page})=>{
 await page.emulateMedia({reducedMotion:'no-preference'});await prepareArtPage(page);
 let release:(()=>void)|undefined,fail=false;
 await page.route('**/api/v1/workflow/tasks*',async route=>{
  const mine=new URL(route.request().url()).searchParams.get('mine')==='true';
  if(mine)await new Promise<void>(resolve=>{release=resolve;});
  if(fail)return route.fulfill({status:503,json:{code:'TEST_UNAVAILABLE',message:'模拟连接中断'}});
  const row={...work,id:mine?'filtered-task':work.id,name:mine?'筛选后的模拟任务':work.name,projectName:project.name,projectStatus:'ACTIVE',canExecute:true,canManage:true};
  return route.fulfill({json:envelope({items:[row],total:1,page:0,pageSize:25})});
 });
 await page.goto('/tasks');await expect(page.getByText(work.name,{exact:true})).toBeVisible();
 await page.getByRole('checkbox',{name:'分配给我',exact:true}).check();
 await expect(page.locator('.art-filter-progress')).toBeVisible();await expect(page.getByText(work.name,{exact:true})).toBeVisible();
 await expect.poll(()=>!!release).toBe(true);release!();
 await expect(page.getByText('筛选后的模拟任务',{exact:true})).toBeVisible();await expect(page.locator('.art-filter-progress')).toHaveCount(0);
 fail=true;await page.getByRole('checkbox',{name:'分配给我',exact:true}).uncheck();await expect(page.getByRole('alert')).toContainText('模拟连接中断');
 fail=false;await page.getByRole('button',{name:'重试',exact:true}).click();await expect(page.getByText(work.name,{exact:true})).toBeVisible();
 await expect(page.getByRole('alert')).toHaveCount(0);
});

test('斑马纹默认关闭，可切换并持久化，恢复默认有效',async({page})=>{
 await prepareArtPage(page);await page.goto('/tasks');const table=page.locator('.art-business-table');await expect(table).not.toHaveClass(/el-table--striped/);
 await page.getByRole('button',{name:'显示设置',exact:true}).click();await page.getByRole('checkbox',{name:'斑马纹',exact:true}).check();await expect(table).toHaveClass(/el-table--striped/);
 await page.getByRole('checkbox',{name:'单元格边框',exact:true}).check();await expect(table).toHaveClass(/el-table--border/);
 await page.reload();await expect(table).toHaveClass(/el-table--striped/);await page.getByRole('button',{name:'显示设置',exact:true}).click();
 await page.getByRole('button',{name:'恢复默认',exact:true}).click();await expect(table).not.toHaveClass(/el-table--striped/);
});
