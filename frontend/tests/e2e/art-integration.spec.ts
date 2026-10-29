import { chooseOption } from '../fixtures/select-option';
import { expect, test, type Page } from '../fixtures/isolated-test';
import { prepareArtPage } from '../fixtures/art-design-server';
import { envelope, project, user } from '../fixtures/art-design-data';

// 全部数据来自隔离夹具；除明确测试的认证请求外，任何业务写入都由夹具拒绝。
async function openPreferences(page:Page){await page.getByRole('button',{name:'系统设置',exact:true}).click();await expect(page.locator('.art-settings-drawer')).toBeVisible();}
async function closePreferences(page:Page){await page.getByRole('button',{name:'关闭系统设置',exact:true}).click();await expect(page.locator('.art-settings-drawer')).not.toBeVisible();}
// 溢出时记录真实边界以定位控件，禁止通过给根节点隐藏滚动条掩盖窄屏问题。
async function noOverflow(page:Page){const geometry=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,overflow:[...document.querySelectorAll('main *')].filter(el=>el.getBoundingClientRect().right>innerWidth+1).map(el=>({tag:el.tagName,class:el.className,right:el.getBoundingClientRect().right})).slice(0,10)}));expect(geometry.scroll,JSON.stringify(geometry)).toBeLessThanOrEqual(geometry.width);}

for(const width of [360,768,1440])test(`Art header, preferences and profile work at ${width}px`,async({page},info)=>{
 test.setTimeout(120000);await page.setViewportSize({width,height:1000});await page.emulateMedia({reducedMotion:'reduce'});const server=await prepareArtPage(page);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/projects');await expect(page.getByRole('heading',{name:'项目管理',exact:true})).toBeVisible();
 await expect(page.locator('.art-header')).toHaveCSS('height','60px');await noOverflow(page);
 if(width>760)await expect(page.locator('.art-sidebar')).toHaveCSS('width','230px');
 await page.keyboard.press('Control+k');await expect(page.getByRole('dialog',{name:'搜索工作空间',exact:true})).toBeVisible();await page.keyboard.press('Escape');
 await openPreferences(page);await expect(page.locator('.art-settings-drawer')).toHaveCSS('width','300px');
 for(const name of ['垂直','水平','混合','双列']){await page.locator('.art-settings-drawer').getByRole('button',{name,exact:true}).click();await expect(page.locator('.art-settings-drawer').getByRole('button',{name,exact:true})).toHaveAttribute('aria-pressed','true');await noOverflow(page);}
 await page.getByRole('button',{name:'垂直',exact:true}).click();await page.getByRole('button',{name:'深色',exact:true}).click();await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
 await page.getByRole('button',{name:'主题色 #B48DF3',exact:true}).click();await page.getByRole('switch',{name:'页面水印',exact:true}).check();await page.getByRole('switch',{name:'界面动效',exact:true}).uncheck();await closePreferences(page);
 await expect(page.locator('.art-watermark')).toContainText(user.displayName);await expect(page.locator('html')).toHaveAttribute('data-motion','off');await page.reload();await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
 await openPreferences(page);await expect(page.getByRole('button',{name:'主题色 #B48DF3',exact:true})).toHaveAttribute('aria-pressed','true');await page.screenshot({path:info.outputPath(`art-settings-dark-${width}.png`),fullPage:true,animations:'disabled'});
 await page.getByRole('button',{name:'重置设置',exact:true}).click();await expect(page.locator('html')).toHaveAttribute('data-theme','light');await closePreferences(page);
 await page.getByRole('button',{name:'账号菜单',exact:true}).click();await page.getByRole('menuitem',{name:'个人中心',exact:true}).click();await expect(page.getByRole('heading',{name:user.displayName,exact:true})).toBeVisible();await noOverflow(page);
 await page.getByRole('navigation',{name:'个人中心分类'}).getByRole('link',{name:'安全设置',exact:true}).click();await expect(page.getByLabel('当前密码',{exact:true})).toBeVisible();
 await page.getByRole('navigation',{name:'个人中心分类'}).getByRole('link',{name:'登录设备',exact:true}).click();await expect(page.getByText('Chromium 测试设备',{exact:true})).toBeVisible();
 await page.getByRole('navigation',{name:'个人中心分类'}).getByRole('link',{name:'基本资料',exact:true}).click();await page.screenshot({path:info.outputPath(`art-profile-${width}.png`),fullPage:true,animations:'disabled'});
 expect(server.unknown).toEqual([]);expect(server.writes).toEqual([]);expect(errors).toEqual([]);
});

test('tabs, quick access, discussion and language use real routes',async({page},info)=>{
 await page.setViewportSize({width:1440,height:1000});await page.emulateMedia({reducedMotion:'reduce'});const server=await prepareArtPage(page);await page.goto('/projects');
 await page.getByRole('button',{name:'快捷入口',exact:true}).click();await page.locator('.art-quick-grid').getByRole('link',{name:'共享资源',exact:true}).click();await expect(page).toHaveURL(/\/resources(?:\?|$)/);
 const tabs=page.getByRole('navigation',{name:'工作区标签页'});await tabs.getByRole('link',{name:'项目管理',exact:true}).click();await expect(page).toHaveURL(/\/projects$/);await page.getByRole('button',{name:'关闭标签页 共享资源',exact:true}).click();await expect(tabs.getByRole('link',{name:'共享资源',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'项目沟通',exact:true}).click();const discussions=page.locator('.art-communication-drawer');await discussions.getByRole('link',{name:new RegExp(project.name)}).click();await expect(page).toHaveURL(/tab=communications/);await expect(page.getByRole('heading',{name:project.name,exact:true})).toBeVisible();
 await page.getByRole('button',{name:'消息通知',exact:true}).click();await expect(page.getByRole('dialog',{name:'消息通知',exact:true})).toContainText('待处理事项');await page.keyboard.press('Escape');
 await page.getByRole('button',{name:'语言',exact:true}).click();await page.getByRole('button',{name:'English',exact:true}).click();await expect(page.locator('html')).toHaveAttribute('lang','en');await expect(page.getByRole('button',{name:'System settings',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'System settings',exact:true}).click();await expect(page.getByRole('heading',{name:'Theme mode',exact:true})).toBeVisible();await page.getByRole('button',{name:'Close system settings',exact:true}).click();
 await page.getByRole('button',{name:'Language',exact:true}).click();await page.getByRole('button',{name:/Simplified Chinese/}).click();await page.screenshot({path:info.outputPath('art-project-discussions.png'),fullPage:true,animations:'disabled'});
 expect(server.unknown).toEqual([]);expect(server.writes).toEqual([]);
});

test('unsaved form cancellation and reduced motion remain effective',async({page})=>{
 await prepareArtPage(page);
 // 草稿保存不可用时必须保留明确的继续填写／放弃选择；成功保存路径由草稿回归单独覆盖。
 await page.route('**/api/v1/form-drafts/*',r=>r.request().method()==='PUT'?r.fulfill({status:503,json:{code:'DRAFT_UNAVAILABLE',message:'测试草稿服务暂不可用'}}):r.fallback());
 await page.goto('/projects');await page.getByRole('button',{name:'新建项目',exact:true}).click();const dialog=page.getByRole('dialog',{name:'新建项目',exact:true});await dialog.getByLabel('项目名称',{exact:true}).fill('尚未保存的项目');
 // 先验证未保存提醒，再验证系统减少动态；不通过脚本触发业务写入。
 await page.keyboard.press('Escape');await page.getByRole('button',{name:'继续填写',exact:true}).click();await expect(dialog.getByLabel('项目名称',{exact:true})).toHaveValue('尚未保存的项目');
 await expect(page.getByRole('button',{name:'继续填写',exact:true})).toHaveCount(0);await page.keyboard.press('Escape');await page.getByRole('button',{name:'放弃修改',exact:true}).click();await page.emulateMedia({reducedMotion:'reduce'});await page.getByRole('button',{name:'切换主题',exact:true}).click();await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
 await expect(page.locator('.art-header .art-icon-button').first()).toHaveCSS('transition-duration','0s');
});

test('tabs reorder without navigating or creating extra copies',async({page})=>{
 // 桌面拖拽行为使用桌面宽度；手机顶栏由尺寸专项回归覆盖。
 await page.setViewportSize({width:1440,height:1000});
 await prepareArtPage(page);await page.goto('/projects');
 await page.getByRole('button',{name:'快捷入口',exact:true}).click();await page.locator('.art-quick-grid').getByRole('link',{name:'共享资源',exact:true}).click();await expect(page).toHaveURL(/\/resources(?:\?|$)/);
 await page.getByRole('button',{name:'快捷入口',exact:true}).click();await page.locator('.art-quick-grid').getByRole('link',{name:'任务中心',exact:true}).click();await expect(page.getByRole('heading',{name:'任务中心',exact:true})).toBeVisible();
 const tabs=page.locator('.art-work-tab');await tabs.filter({hasText:'项目管理'}).dragTo(tabs.filter({hasText:'任务中心'}));
 await expect(page.locator('.art-work-tab>a>span')).toHaveText(['工作台','共享资源','任务中心','项目管理']);await expect(page).toHaveURL(/\/tasks$/);
 await page.getByRole('button',{name:'标签页操作',exact:true}).click();await page.getByRole('button',{name:'固定标签',exact:true}).click();await expect(page.getByRole('button',{name:'关闭标签页 任务中心',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'标签页操作',exact:true}).click();await page.getByRole('button',{name:'全部关闭',exact:true}).click();await expect(page.locator('.art-work-tab>a>span')).toHaveText(['工作台','任务中心']);await expect(page).toHaveURL(/\/tasks$/);
});

test('display controls change their actual targets and copy only preferences',async({page,context})=>{
 await page.setViewportSize({width:1440,height:1000});
 await prepareArtPage(page);await context.grantPermissions(['clipboard-read','clipboard-write']);await page.goto('/projects');await openPreferences(page);
 await page.getByRole('switch',{name:'显示标签页',exact:true}).uncheck();await expect(page.getByRole('navigation',{name:'工作区标签页'})).toHaveCount(0);
 await page.getByRole('switch',{name:'显示搜索',exact:true}).uncheck();await expect(page.locator('.art-search-button')).toHaveCount(0);
 await page.getByRole('switch',{name:'显示消息通知',exact:true}).uncheck();await expect(page.locator('.art-header').getByRole('button',{name:'消息通知'})).toHaveCount(0);
 await page.getByRole('button',{name:'阴影',exact:true}).click();await expect(page.locator('html')).toHaveAttribute('data-box','shadow');
 await chooseOption(page.getByRole('combobox',{name:'圆角大小',exact:true}), '4');await expect(page.locator('.identity-panel')).toHaveCSS('border-radius','4px');
 await page.getByLabel('菜单宽度',{exact:true}).fill('');await expect(page.locator('.art-sidebar')).toHaveCSS('width','230px');
 await page.getByLabel('菜单宽度',{exact:true}).fill('0');await page.getByLabel('菜单宽度',{exact:true}).press('Tab');await expect(page.locator('.art-sidebar')).toHaveCSS('width','180px');
 await page.getByLabel('菜单宽度',{exact:true}).fill('280');await page.getByLabel('菜单宽度',{exact:true}).press('Tab');await expect(page.locator('.art-sidebar')).toHaveCSS('width','280px');
 await page.getByRole('button',{name:'复制配置',exact:true}).click();const copied=JSON.parse(await page.evaluate(()=>navigator.clipboard.readText()));expect(copied.menuWidth).toBe(280);expect(copied.showSearch).toBe(false);expect(copied).not.toHaveProperty('user');expect(copied).not.toHaveProperty('password');expect(copied).not.toHaveProperty('permissions');
 await page.getByRole('button',{name:'重置设置',exact:true}).click();await closePreferences(page);await page.getByRole('button',{name:'全屏',exact:true}).click();await expect(page.getByRole('button',{name:'全屏',exact:true})).toHaveAttribute('aria-pressed','true');await page.getByRole('button',{name:'全屏',exact:true}).click();await expect(page.getByRole('button',{name:'全屏',exact:true})).toHaveAttribute('aria-pressed','false');
});

test('lock ends the server session and preserves the return address',async({page})=>{
 await prepareArtPage(page);let loggedOut=false;await page.route('**/api/v1/auth/logout',route=>{loggedOut=true;return route.fulfill({json:envelope(null)});});await page.route('**/api/v1/auth/slide',route=>route.fulfill({status:503,json:{code:'TEST_LOGIN',message:'认证测试未提供拼图'}}));
 await page.goto('/projects');await page.getByRole('button',{name:'账号菜单',exact:true}).click();await page.getByRole('menuitem',{name:'锁定屏幕',exact:true}).click();await expect(page).toHaveURL(/\/login\?reason=locked&redirect=(%2F|\/)projects/);expect(loggedOut).toBe(true);await expect(page.locator('.art-workspace')).toHaveCount(0);await expect(page.getByText('工作空间已锁定，请重新登录后继续。',{exact:true})).toBeVisible();
});
