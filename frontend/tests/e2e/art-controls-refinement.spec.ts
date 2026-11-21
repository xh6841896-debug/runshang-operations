import { expect,test,type Locator } from '../fixtures/isolated-test';
import { prepareArtPage } from '../fixtures/art-design-server';
import { activity,envelope,project,projectType,race,user } from '../fixtures/art-design-data';

// 所有接口只在浏览器上下文内使用合成资料，测试真实页面及控件，不向本机业务库写入。
async function choose(control:Locator,label:string){await control.click();await control.page().getByRole('option',{name:label,exact:true}).click();}
for(const width of [390,1440]){
 test(`连续列表、下拉与每页条数 ${width}`,async({page},info)=>{
  await page.setViewportSize({width,height:1000});await prepareArtPage(page);const calls:{page:number;size:number}[]=[];
  await page.route('**/api/v1/workflow/activities*',route=>{const url=new URL(route.request().url()),size=Number(url.searchParams.get('pageSize'))||25,index=Number(url.searchParams.get('page'))||0;calls.push({page:index,size});return route.fulfill({json:envelope({items:Array.from({length:size},(_,i)=>({...activity,id:'activity-'+(index*size+i),name:'合成活动 '+(index*size+i),projectId:project.id,projectName:project.name,status:'PLANNED',startsAt:activity.starts_at,canManage:true,enabledModules:[]})),total:137,page:index,pageSize:size})});});
  await page.goto('/activities');await expect(page.locator('.art-business-table tbody tr')).toHaveCount(10);
  await choose(page.locator('.pagination-size').getByRole('combobox'),'20 条');await expect(page.locator('.art-business-table tbody tr')).toHaveCount(20);await choose(page.locator('.pagination-size').getByRole('combobox'),'10 条');await expect(page.locator('.art-business-table tbody tr')).toHaveCount(10);expect(calls.at(-1)).toEqual({page:0,size:10});
  await page.getByRole('button',{name:'下一页',exact:true}).click();await expect.poll(()=>calls.at(-1)).toEqual({page:1,size:10});
  await choose(page.locator('.pagination-size').getByRole('combobox'),'50 条');await expect.poll(()=>calls.at(-1)).toEqual({page:0,size:50});
  await expect(page.locator('.pagination-size')).toHaveCSS('white-space','nowrap');await expect(page.locator('.pagination-size .el-select__placeholder')).toHaveText('50 条');expect((await page.locator('.pagination-size>.art-select').boundingBox())!.width).toBeGreaterThanOrEqual(90);
  await expect(page.locator('.art-search-form')).toHaveCSS('border-top-width','0px');await expect(page.locator('.art-list-panel')).toHaveCount(1);
  await page.locator('.art-search-form .art-select').first().getByRole('combobox').click();await expect(page.getByRole('listbox')).toBeVisible();await expect(page.locator('.el-popper.art-select-dropdown').filter({visible:true})).toHaveCSS('border-top-left-radius','10px');await page.screenshot({path:info.outputPath('select-dropdown.png'),fullPage:true,animations:'disabled'});await page.keyboard.press('Escape');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);await page.screenshot({path:info.outputPath('continuous-list.png'),fullPage:true,animations:'disabled'});
 });
 test(`归档分区、上传与表格边线 ${width}`,async({page},info)=>{
  await page.setViewportSize({width,height:1000});await prepareArtPage(page);await page.route('**/api/v1/resource-files/policy',route=>route.fulfill({json:envelope({available:true,maxBytes:52428800,extensions:['pdf','png','zip','txt']})}));
  await page.goto('/materials');await page.getByRole('button',{name:'历史批量归档',exact:true}).click();const dialog=page.getByRole('dialog',{name:'历史材料智能归档',exact:true});
  await expect(dialog.getByRole('button',{name:'选择整个文件夹',exact:true})).toBeVisible();const input=dialog.getByLabel('选择上传文件',{exact:true});await expect(input).toHaveCSS('opacity','0');await expect(input).toHaveCSS('width','1px');
  await input.setInputFiles({name:'合成归档.txt',mimeType:'text/plain',buffer:Buffer.from('活动时间：2025年2月21日\n合成归档')});await expect(dialog.getByText('已自动整理。确认整批归属后即可一键归档，不需要逐个勾选文件。',{exact:true})).toBeVisible({timeout:30000});
  const button=await dialog.getByRole('button',{name:'搜索',exact:true}).boundingBox(),field=await dialog.locator('.smart-search').boundingBox();if(width>800)expect(button!.width).toBeLessThan(field!.width/2);
  await dialog.getByRole('button',{name:'查看处理明细与少量待确认项',exact:true}).click();await expect(dialog.getByText('合成归档.txt',{exact:true})).toBeVisible();await expect(dialog.getByRole('button',{name:/一键归档/})).toBeDisabled();
  await page.screenshot({path:info.outputPath('archive-layout.png'),fullPage:true,animations:'disabled'});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  await dialog.locator('.el-dialog__headerbtn').click();await page.goto('/templates');await expect(page.locator('.identity-table-scroll')).toHaveCSS('border-top-width','0px');await expect(page.locator('.art-native-table')).toHaveCSS('border-top-width','0px');
 });
}
test('日历单击查看、双击新增，四种事件颜色保存后保留',async({page})=>{
 await prepareArtPage(page);let items:Record<string,unknown>[]=[];
 await page.route('**/api/v1/workspace/calendar-events*',async route=>{if(route.request().method()==='POST'){const body=route.request().postDataJSON();const event={...body,id:'event-'+items.length,revision:1};items.push(event);return route.fulfill({json:envelope(event)});}return route.fulfill({json:envelope({items,hasMore:false})});});
 await page.goto('/');const day=page.locator('.calendar-day').filter({has:page.locator('span')}).first();await day.click();await expect(page.getByRole('dialog',{name:'新增事件',exact:true})).toHaveCount(0);
 for(const [label,color] of [['红色','danger'],['绿色','success'],['橙色','warning'],['蓝色','primary']]){
  await day.dblclick();const dialog=page.getByRole('dialog',{name:'新增事件',exact:true});await dialog.getByLabel('事件标题',{exact:true}).fill(label+'事项');await dialog.getByRole('radio',{name:label,exact:true}).check();await dialog.getByRole('button',{name:'保存事件',exact:true}).click();await expect(dialog).not.toBeVisible();
  const mark=page.locator('.calendar-personal-event').filter({hasText:label+'事项'}).locator('.calendar-event-mark');await expect(mark).toHaveAttribute('data-color',color!);const expected=await page.evaluate(key=>{const node=document.createElement('i');node.style.color='var(--rs-'+key+')';document.body.append(node);const value=getComputedStyle(node).color;node.remove();return value;},color==='primary'?'primary':color!);await expect(mark).toHaveCSS('background-color',expected);
 }
 expect(items).toHaveLength(4);
});
test('项目类型与成员表按所选条数显示，筛选与换页保持正确',async({page})=>{
 await prepareArtPage(page);
 await page.route('**/api/v1/admin/project-templates',route=>route.fulfill({json:envelope({types:Array.from({length:35},(_,i)=>({...projectType,id:'type-'+i,name:'分页类型'+i})),templates:[]})}));
 await page.goto('/templates');await expect(page.locator('.art-native-table tbody tr')).toHaveCount(10);await choose(page.locator('.pagination-size').getByRole('combobox'),'20 条');await expect(page.locator('.art-native-table tbody tr')).toHaveCount(20);await page.getByRole('button',{name:'下一页',exact:true}).click();await expect(page.locator('.art-native-table tbody tr')).toHaveCount(15);
 await page.getByLabel('查找项目类型',{exact:true}).fill('分页类型34');await expect(page.locator('.art-native-table tbody tr')).toHaveCount(1);await expect(page.getByRole('button',{name:'上一页',exact:true})).toBeDisabled();
 await page.route('**/api/v1/projects/'+project.id,route=>route.fulfill({json:envelope({...project,members:Array.from({length:35},(_,i)=>({id:'member-'+i,employeeId:'employee-'+i,displayName:'合成成员'+i,departmentName:'测试部门',employeeStatus:'ACTIVE',responsibility:'MEMBER',joinedAt:'2026-10-01T00:00:00Z',leftAt:null}))})}));
 await page.goto('/projects/'+project.id+'?tab=members');await expect(page.getByRole('heading',{name:'项目成员',exact:true})).toBeVisible();const table=page.locator('.project-module .art-native-table').filter({visible:true});await expect(table.locator('tbody tr')).toHaveCount(10);const pagination=page.locator('.project-module .identity-pagination').filter({visible:true});await choose(pagination.getByRole('combobox'),'20 条');await expect(table.locator('tbody tr')).toHaveCount(20);await pagination.getByRole('button',{name:'下一页',exact:true}).click();await expect(table.locator('tbody tr')).toHaveCount(15);
});
test('赛事列表每页条数发送给服务器且改变条数后回到首页',async({page})=>{
 await prepareArtPage(page);const calls:{page:number;size:number}[]=[];
 await page.route('**/api/v1/races?*',route=>{const q=new URL(route.request().url()).searchParams,size=Number(q.get('pageSize'))||25,index=Number(q.get('page'))||0;calls.push({page:index,size});return route.fulfill({json:envelope({items:Array.from({length:size},(_,i)=>({...race,id:'race-'+(index*size+i),name:'合成赛事'+i})),total:63,page:index,pageSize:size})});});
 await page.goto('/races');await expect(page.locator('.art-native-table tbody tr')).toHaveCount(10);await page.getByRole('button',{name:'下一页',exact:true}).click();await expect.poll(()=>calls.at(-1)).toEqual({page:1,size:10});await choose(page.locator('.pagination-size').getByRole('combobox'),'20 条');await expect.poll(()=>calls.at(-1)).toEqual({page:0,size:20});await expect(page.locator('.art-native-table tbody tr')).toHaveCount(20);
});
test('手风琴高度过渡与全局滚动条保持主题',async({page})=>{
 await prepareArtPage(page);await page.emulateMedia({reducedMotion:'no-preference'});await page.addInitScript(id=>localStorage.setItem('runshang.art-preferences.v1:'+id,JSON.stringify({accordion:true})),user.id);await page.goto('/projects');
 const mobile=page.viewportSize()!.width<=760;if(mobile)await page.getByRole('button',{name:'打开导航',exact:true}).click();const nav=page.getByRole('navigation',{name:mobile?'移动端导航':'工作空间导航',exact:true});await nav.getByRole('button',{name:'执行协作子菜单',exact:true}).click();const transition=page.locator('.art-submenu-collapse.art-submenu-enter-active');await expect(transition).toHaveCSS('transition-property','grid-template-rows, opacity');await expect(nav.getByRole('link',{name:'任务中心',exact:true})).toBeVisible();
 await expect(page.locator('html')).toHaveCSS('scrollbar-width','thin');const color=await page.locator('html').evaluate(node=>getComputedStyle(node).scrollbarColor);expect(color).not.toBe('auto');
 await page.emulateMedia({reducedMotion:'reduce'});await nav.getByRole('button',{name:'项目管理子菜单',exact:true}).click();await expect(nav.getByRole('link',{name:'项目列表',exact:true})).toBeVisible();
});
test('深色下拉与个人日程颜色跟随主题，归档浮层不出现白色块',async({page},info)=>{
 await prepareArtPage(page);const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'});
 await page.route('**/api/v1/workspace/calendar-events*',route=>route.fulfill({json:envelope({items:[{id:'dark-event',title:'红色等级事件',startDate:today,endDate:today,color:'danger',revision:1}],hasMore:false})}));
 await page.route('**/api/v1/resource-files/policy',route=>route.fulfill({json:envelope({available:true,maxBytes:52428800,extensions:['pdf']})}));
 await page.goto('/');await page.getByRole('button',{name:'切换主题',exact:true}).click();await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
 const expected=await page.evaluate(()=>{const node=document.createElement('i');node.style.color='var(--rs-danger)';document.body.append(node);const color=getComputedStyle(node).color;node.remove();return color;});
 await expect(page.locator('.calendar-event-mark[data-color=danger]')).toHaveCSS('background-color',expected);
 await page.goto('/materials');await page.getByRole('button',{name:'历史批量归档',exact:true}).click();const dialog=page.getByRole('dialog',{name:'历史材料智能归档',exact:true});await dialog.getByLabel('选择上传文件',{exact:true}).setInputFiles({name:'合成归档.txt',mimeType:'text/plain',buffer:Buffer.from('活动时间：2025年2月21日')});await expect(dialog.getByText('已自动整理。确认整批归属后即可一键归档，不需要逐个勾选文件。',{exact:true})).toBeVisible({timeout:30000});await dialog.getByRole('combobox',{name:'目标项目',exact:true}).click();
 const surface=await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--rs-surface').trim());await expect(page.locator('.el-popper.art-select-dropdown').filter({visible:true})).toHaveCSS('background-color',surface.startsWith('#')?'rgb(22, 22, 24)':surface);
 await page.screenshot({path:info.outputPath('archive-dark.png'),fullPage:true,animations:'disabled'});
});
