import { expect, test } from '../fixtures/isolated-test';
import { prepareArtPage } from '../fixtures/art-design-server';
import { envelope } from '../fixtures/art-design-data';

// 登录与退出边界只使用测试身份；布局验收不读取真实账号、密码或业务资料。
for(const width of [1440,390])test('logout hides records and retries safely at '+width,async({page})=>{
 await page.setViewportSize({width,height:900});await prepareArtPage(page);let release!:()=>void,attempts=0;const pending=new Promise<void>(resolve=>{release=resolve;});
 await page.route('**/api/v1/auth/logout',async route=>{if(++attempts===1){await pending;await route.fulfill({status:503,json:{code:'TEST_OFFLINE',message:'请稍后重试'}});}else await route.fulfill({json:envelope(null)});});
 await page.route('**/api/v1/auth/slide',route=>route.fulfill({status:503,json:{code:'TEST_SLIDE'}}));
 await page.goto('/account/security');await page.getByRole('button',{name:'账号菜单',exact:true}).click();await page.getByRole('menuitem',{name:'退出登录',exact:true}).click();
 await expect(page.getByRole('status')).toHaveAttribute('aria-busy','true');await expect(page.locator('.art-workspace')).toHaveCount(0);
 const state=await page.getByRole('status').boundingBox();expect(Math.abs(state!.x+state!.width/2-width/2)).toBeLessThan(2);
 release();await expect(page.getByRole('alert')).toContainText('退出登录未完成');await expect(page.locator('.art-workspace')).toHaveCount(0);
 await page.getByRole('button',{name:'重试退出',exact:true}).click();await expect(page).toHaveURL(/\/login$/);expect(attempts).toBe(2);
});

test('sidebar collapse keeps named destinations reachable',async({page})=>{
 await prepareArtPage(page);await page.setViewportSize({width:1440,height:900});await page.goto('/account/security');const sidebar=page.locator('.art-sidebar');
 await expect(sidebar).toHaveCSS('width','230px');await page.getByRole('button',{name:'收起导航',exact:true}).click();
 await expect(sidebar).toHaveCSS('width','65px');await expect(page.getByRole('button',{name:'展开导航',exact:true})).toHaveAttribute('aria-expanded','false');
 const home=sidebar.getByRole('link',{name:'工作台',exact:true});await expect(home).toBeVisible();await expect(home).toHaveAttribute('href','/');
 await page.getByRole('button',{name:'展开导航',exact:true}).click();await expect(sidebar).toHaveCSS('width','230px');
});

for(const width of [1440,768,390,320])test('Art login is usable at '+width,async({page},info)=>{
 await page.setViewportSize({width,height:900});await page.route('**/api/v1/auth/me',r=>r.fulfill({status:401,json:{code:'TEST_SIGNED_OUT'}}));await page.route('**/api/v1/auth/slide',r=>r.fulfill({status:503,json:{code:'TEST_SLIDE'}}));
 await page.emulateMedia({reducedMotion:'reduce'});await page.goto('/login');await expect(page.getByRole('heading',{name:'登录工作空间',exact:true})).toBeVisible();
 const portal=await page.locator('.business-portal').boundingBox();expect(portal!.x).toBe(0);expect(portal!.width).toBe(width);
 if(width>900)await expect(page.locator('.art-login-illustration')).toBeVisible();else await expect(page.locator('.business-visual-panel')).not.toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
 await expect(page.locator('#password')).toHaveAttribute('type','password');await page.screenshot({path:info.outputPath('art-login-'+width+'.png'),fullPage:true,animations:'disabled'});
});

test('mobile account and menu drawers return keyboard focus',async({page})=>{
 await prepareArtPage(page);await page.setViewportSize({width:390,height:844});await page.goto('/account/security');const trigger=page.getByRole('button',{name:'账号菜单',exact:true});
 await trigger.click();await expect(page.getByRole('menuitem',{name:'个人中心',exact:true})).toBeVisible();await page.getByRole('menuitem',{name:'个人中心',exact:true}).focus();await page.keyboard.press('Escape');await expect(trigger).toBeFocused();
 await page.getByRole('button',{name:'打开导航',exact:true}).click();await expect(page.getByRole('navigation',{name:'移动端导航'})).toBeVisible();
 await page.getByRole('button',{name:'关闭导航',exact:true}).click();await expect(page.getByRole('navigation',{name:'移动端导航'})).toBeHidden();
 await expect(page.getByRole('button',{name:'打开导航',exact:true})).toBeFocused();
});

test('short login windows use one scroll surface with a reachable submit',async({page})=>{
 await page.route('**/api/v1/auth/me',r=>r.fulfill({status:401,json:{code:'TEST_SIGNED_OUT'}}));await page.route('**/api/v1/auth/slide',r=>r.fulfill({status:503,json:{code:'TEST_SLIDE'}}));
 for(const viewport of [{width:1440,height:500},{width:390,height:560}]){
  await page.setViewportSize(viewport);await page.goto('/login');const submit=page.getByRole('button',{name:'登录工作空间',exact:true});await submit.scrollIntoViewIfNeeded();const box=await submit.boundingBox();
  expect(box!.y).toBeGreaterThanOrEqual(0);expect(box!.y+box!.height).toBeLessThanOrEqual(viewport.height);
  const scrollers=await page.locator('.business-login').evaluate(root=>Array.from(root.querySelectorAll('*')).filter(el=>['auto','scroll'].includes(getComputedStyle(el).overflowY)&&el.scrollHeight>el.clientHeight+1).map(el=>el.className));
  expect(scrollers).toEqual([]);
 }
});
