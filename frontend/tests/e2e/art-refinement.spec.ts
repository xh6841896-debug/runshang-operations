import { chooseOption } from '../fixtures/select-option';
import { expect, test, type Page, type Locator } from '../fixtures/isolated-test';
import { prepareArtPage } from '../fixtures/art-design-server';
import { envelope, project, resource, user } from '../fixtures/art-design-data';
import { newDocument } from '../../src/venue/layout';

// 使用真实生产组件与隔离接口，既检查外观，也检查写入条件、权限、草稿和焦点行为。
async function noOverflow(page:Page){expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(()=>innerWidth));}
async function oneInputFrame(group:Locator){
 await expect(group).toBeVisible();const input=group.locator('input').first();await input.focus();
 await expect(input).toHaveCSS('border-top-width','0px');await expect(input).toHaveCSS('outline-style','none');await expect(group).toHaveCSS('border-top-width','1px');
 const inner=await input.boundingBox(),outer=await group.boundingBox();expect(inner!.x).toBeGreaterThanOrEqual(outer!.x);expect(inner!.x+inner!.width).toBeLessThanOrEqual(outer!.x+outer!.width+1);
 await expect(group).toHaveCSS('box-shadow','none');await expect(group).toHaveCSS('border-top-color','rgb(93, 135, 255)');
}
for(const width of [390,768,1440])test(`Art content and composite fields keep a single frame at ${width}`,async({page},info)=>{
 test.setTimeout(120000);await page.setViewportSize({width,height:1000});await page.emulateMedia({reducedMotion:'reduce'});const server=await prepareArtPage(page);await page.goto('/projects');
 await oneInputFrame(page.locator('.project-search .art-input-group'));await page.keyboard.press('Control+k');await oneInputFrame(page.locator('.workspace-search-dialog .art-input-group'));await page.screenshot({path:info.outputPath('workspace-search.png'),fullPage:true});await page.keyboard.press('Escape');
 for(const [url,selector] of [['/resources','.resource-search-field'],['/templates','.type-search'],['/admin/identity','.org-search .art-input-group']]){
  await page.goto(url!);await oneInputFrame(page.locator(selector!));await noOverflow(page);
 }
 await page.goto('/projects');await page.getByRole('button',{name:'新建项目',exact:true}).click();await expect(page.getByRole('dialog',{name:'新建项目',exact:true})).toBeVisible();await page.getByRole('dialog',{name:'新建项目',exact:true}).getByLabel('项目名称',{exact:true}).fill('表单布局检查');await page.screenshot({path:info.outputPath('project-form.png'),fullPage:true});await noOverflow(page);
 expect(server.unknown).toEqual([]);expect(server.writes).toEqual([]);
});

test('Art header uses source hover parameters and respects reduced motion',async({page})=>{
 await page.setViewportSize({width:1440,height:1000});await page.emulateMedia({reducedMotion:'no-preference'});await prepareArtPage(page);await page.goto('/projects');
 for(const [selector,name] of [['.art-settings-control','art-rotate180'],['.notifications-control','art-shake'],['.art-chat-control','art-shake'],['.art-refresh-control','art-rotate180'],['.art-language-control','art-move-up'],['.art-fullscreen-control','art-expand']]){
  await page.locator(selector!).hover();await expect(page.locator(selector!+' > .art-icon')).toHaveCSS('animation-name',name!);
 }
 await page.emulateMedia({reducedMotion:'reduce'});await expect(page.locator('.art-fullscreen-control > .art-icon')).toHaveCSS('animation-name','none');
 await page.emulateMedia({reducedMotion:'no-preference'});await page.getByRole('button',{name:'系统设置',exact:true}).click();await page.getByRole('switch',{name:'界面动效',exact:true}).uncheck();await page.getByRole('button',{name:'关闭系统设置'}).click();await page.locator('.art-settings-control').hover();await expect(page.locator('.art-settings-control > .art-icon')).toHaveCSS('animation-name','none');
});

test('settings have one home and sidebar uses permission filtered secondary menus',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});const server=await prepareArtPage(page);await page.goto('/projects');
 await expect(page.locator('.art-header')).toBeVisible();
 const mobile=await page.getByRole('button',{name:'打开导航',exact:true}).isVisible();if(mobile)await page.getByRole('button',{name:'打开导航',exact:true}).click();
 const nav=page.getByRole('navigation',{name:mobile?'移动端导航':'工作空间导航'});await expect(nav.getByRole('link',{name:'系统设置',exact:true})).toHaveCount(0);
 await nav.getByRole('button',{name:'执行协作子菜单'}).click();await nav.getByRole('link',{name:'任务中心',exact:true}).click();await expect(page).toHaveURL(/\/tasks$/);
 if(mobile)await page.getByRole('button',{name:'打开导航',exact:true}).click();
 await nav.getByRole('button',{name:'共享资源子菜单'}).click();await nav.getByRole('link',{name:'共享场地',exact:true}).click();await expect(page).toHaveURL(/kind=VENUE/);
 await page.getByRole('button',{name:'账号菜单',exact:true}).click();await expect(page.getByRole('menuitem',{name:'系统设置',exact:true})).toHaveCount(0);await page.getByRole('menuitem',{name:'个人中心',exact:true}).click();
 const profile=page.getByRole('navigation',{name:'个人中心分类'});await profile.getByRole('link',{name:'工作习惯',exact:true}).click();await chooseOption(page.getByRole('combobox',{name:'默认每页条数',exact:true}), '50');await profile.getByRole('link',{name:'通知偏好',exact:true}).click();await expect(page.getByText('显示的事项类型',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'系统设置',exact:true}).click();await page.getByRole('switch',{name:'日程日历',exact:true}).uncheck();await chooseOption(page.getByRole('combobox',{name:'表格信息密度',exact:true}), 'compact');await expect(page.locator('html')).toHaveAttribute('data-density','compact');await page.getByRole('button',{name:'关闭系统设置'}).click();
 await page.goto('/settings/security');await expect(page).toHaveURL(/account\/profile\?tab=security$/);await expect(page.getByLabel('当前密码',{exact:true})).toBeVisible();await oneInputFrame(page.locator('.account-input').first());
 expect(server.writes).toEqual([]);expect(server.unknown).toEqual([]);
});

for(const width of [390,1440])test(`Art dashboard has balanced real-data cards at ${width}`,async({page},info)=>{
 await page.setViewportSize({width,height:1080});await page.emulateMedia({reducedMotion:'reduce'});const server=await prepareArtPage(page);await page.goto('/');
 await expect(page.getByRole('heading',{name:'项目进展',exact:true})).toBeVisible();await expect(page.locator('.dashboard-tile[data-widget="todos"]')).toBeVisible();await expect(page.locator('.dashboard-tile[data-widget="calendar"]')).toBeVisible();
 await expect(page.locator('.dashboard-metric')).toHaveCount(0);await expect(page.locator('.dashboard-project-row')).toHaveCount(1);
 const main=await page.locator('.dashboard-column').first().boundingBox(),aside=await page.locator('.dashboard-column').last().boundingBox();
 if(width===1440){expect(Math.abs(main!.y-aside!.y)).toBeLessThan(2);expect(aside!.x).toBeGreaterThan(main!.x);}else expect(aside!.y).toBeGreaterThan(main!.y);
 await noOverflow(page);await page.screenshot({path:info.outputPath('dashboard.png'),fullPage:true});expect(server.unknown).toEqual([]);
});

test('venue stacks 2D above 3D and theme changes keep the draft and view',async({page},info)=>{
 test.setTimeout(90000);await page.setViewportSize({width:1440,height:1080});await page.emulateMedia({reducedMotion:'reduce'});const server=await prepareArtPage(page);const document=newDocument();
 await page.route('**/api/v1/resources/venue-refine/layout',route=>route.fulfill({json:envelope({venueId:'venue-refine',venueName:'隔离场地',revision:1,document,activitySnapshot:false,templates:[]})}));
 // 通过接口响应与组件共同定位读取卡住的问题，不能用等待掩盖未模拟的请求。
 const layoutResponse=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/resources/venue-refine/layout');
 await page.goto('/resources/venue-refine/layout');await expect.poll(async()=>(await layoutResponse).status()).toBe(200);await expect(page.locator('.venue-plan')).toBeVisible();await expect(page.locator('.venue-three')).toBeVisible();
 await page.getByLabel('方案名称',{exact:true}).fill('未保存的场地方案');await page.getByRole('button',{name:'系统设置',exact:true}).click();await page.getByRole('button',{name:'深色',exact:true}).click();await page.getByRole('button',{name:'关闭系统设置'}).click();
 await expect(page.getByLabel('方案名称',{exact:true})).toHaveValue('未保存的场地方案');await expect(page.locator('.venue-toolbar')).toHaveCSS('background-color','rgb(22, 22, 24)');await expect(page.locator('.plan-svg > rect').first()).toHaveCSS('fill','rgb(32, 34, 38)');
 const plan=await page.locator('.venue-plan').boundingBox(),three=await page.locator('.venue-three').boundingBox();expect(three!.y).toBeGreaterThanOrEqual(plan!.y+plan!.height-1);expect(Math.abs(three!.x-plan!.x)).toBeLessThan(2);await expect(page.getByRole('button',{name:'分屏',exact:true})).toHaveCount(0);
 await noOverflow(page);await page.screenshot({path:info.outputPath('venue-dark.png'),fullPage:true});
 await page.getByRole('link',{name:'← 返回共享场地',exact:true}).click();await page.getByRole('button',{name:'继续编辑',exact:true}).click();await expect(page).toHaveURL(/venue-refine\/layout$/);expect(server.writes).toEqual([]);expect(server.unknown).toEqual([]);
});

for(const reduced of [false,true])test(`closure fireworks follow confirmed success, reduced motion=${reduced}`,async({page},info)=>{
 await page.setViewportSize({width:1440,height:1000});await page.emulateMedia({reducedMotion:reduced?'reduce':'no-preference'});await prepareArtPage(page);let closed=false,fail=true;const sent:unknown[]=[];
 await page.route('**/api/v1/projects/'+project.id,route=>route.fulfill({json:envelope({...project,status:closed?'CLOSED':'PENDING_CLOSE'})}));
 await page.route('**/api/v1/projects/'+project.id+'/closure',route=>{
  if(route.request().method()==='POST'){sent.push(route.request().postDataJSON());if(fail)return route.fulfill({status:409,json:{code:'REVISION_CONFLICT',message:'测试：请重新核对'}});closed=true;return route.fulfill({json:envelope(null)});}
  return route.fulfill({json:envelope({canConfirm:true,risks:[],confirmers:[{id:user.id,displayName:user.displayName}]})});
 });
 await page.goto('/projects/'+project.id);await page.getByRole('button',{name:'确认结项',exact:true}).click();const dialog=page.getByRole('dialog',{name:'确认结项',exact:true});await dialog.getByRole('checkbox').check();await dialog.getByRole('button',{name:'确认结项',exact:true}).click();await expect(dialog.getByRole('alert')).toContainText('测试：请重新核对');await expect(page.locator('.art-fireworks')).toHaveCount(0);
 fail=false;await dialog.getByRole('button',{name:'确认结项',exact:true}).click();await expect(dialog).not.toBeVisible();
 if(reduced)await expect(page.locator('.art-fireworks')).toHaveCount(0);else{await expect(page.locator('.art-fireworks')).toBeVisible();await expect(page.locator('.art-fireworks')).toHaveCSS('pointer-events','none');await page.screenshot({path:info.outputPath('closure-fireworks.png')});await expect(page.locator('.art-fireworks')).toHaveCount(0,{timeout:7000});}
 expect(sent).toHaveLength(2);expect(sent[1]).toMatchObject({action:'CONFIRM',revision:project.revision,acknowledged:true});await page.reload();await expect(page.locator('.art-fireworks')).toHaveCount(0);
});

test('login account and password use one wrapper focus without exposing credentials',async({page},info)=>{
 await page.route('**/api/v1/auth/me',route=>route.fulfill({status:401,json:{code:'AUTHENTICATION_REQUIRED'}}));await page.goto('/login');await oneInputFrame(page.locator('.business-input').first());await oneInputFrame(page.locator('.business-input').nth(1));await expect(page.locator('#password')).toHaveAttribute('type','password');await page.screenshot({path:info.outputPath('login-inputs.png'),fullPage:true});
});
