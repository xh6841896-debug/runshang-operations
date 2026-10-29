import { expect, test, type Page } from "../fixtures/isolated-test";

/** 隔离网络边界检查重排后的公开流程；截图使用测试活动，不读取真实人员信息或绕过真实拼图。 */
const token="u".repeat(43), envelope=(data:unknown)=>({code:"OK",data});
const pixel="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV1kAAAAASUVORK5CYII=";
const activity={name:"福州企业专题培训交流会",startsAt:"2026-10-22T01:00:00Z",endsAt:"2026-10-22T08:30:00Z",region:"福建省 / 福州市 / 鼓楼区",deadline:"2026-10-21T10:00:00Z",accepting:true,wechatEnabled:false,wechatConfigured:false,wechatIdentified:false};
async function loginBoundary(page:Page) {
 await page.route("**/api/v1/auth/me",r=>r.fulfill({status:401,json:{code:"AUTHENTICATION_REQUIRED",message:"请先登录"}}));
 await page.route("**/api/v1/auth/slide",r=>r.fulfill({json:envelope({id:"visual-fixture",background:pixel,piece:pixel,top:40})}));
}
for(const width of [1440,768,390]) {
 test(`taste login composition ${width}px`,async({page},info)=>{
  await page.setViewportSize({width,height:width===390?844:960});await loginBoundary(page);await page.goto("/login");
  await expect(page.getByRole("heading",{name:"登录工作空间",exact:true})).toBeVisible();
  await expect(page.getByRole("button",{name:"登录工作空间",exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  // Art 双栏仅在宽屏显示插画，窄屏把空间交给真实认证表单。
  await expect(page.locator(".business-header .business-brand")).toBeVisible();
  // 登录品牌文案与系统名称一致，窄屏隐藏副标题时仍保留完整的辅助阅读名称。
  await expect(page.locator('.business-brand-product')).toHaveText('培训及会展项目管理系统');
  await expect(page.locator('.business-brand')).toHaveAttribute('aria-label','润商网络 · 培训及会展项目管理系统');
  if(width>900)await expect(page.locator(".art-login-illustration")).toBeVisible();else await expect(page.locator(".business-visual-panel")).not.toBeVisible();
  await expect(page.locator(".business-portal form")).toHaveCount(1);
  await page.screenshot({path:info.outputPath(`taste-login-${width}.png`),fullPage:true});
 });
 test(`taste registration composition ${width}px`,async({page},info)=>{
  await page.setViewportSize({width,height:width===390?844:960});
  await page.route("**/api/v1/public/registrations/*",r=>r.fulfill({json:envelope(activity)}));
  await page.goto(`/registration/${token}`);await expect(page.getByRole("heading",{name:activity.name,exact:true})).toBeVisible();
  await expect(page.getByRole("heading",{name:"填写报名资料",exact:true})).toBeVisible();
  await expect(page.getByLabel("姓名",{exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:info.outputPath(`taste-registration-${width}.png`),fullPage:true});
 });
}
test("registration checks duplicate people and shows a receipt only after confirmed submission",async({page},info)=>{
 await page.route("**/api/v1/auth/csrf",r=>r.fulfill({json:envelope({headerName:"X-XSRF-TOKEN",token:"synthetic-csrf"})}));
 let writes=0;
 await page.route("**/api/v1/public/registrations/*",r=>{
  if(r.request().method()==="GET")return r.fulfill({json:envelope(activity)});
  writes++;return r.fulfill({json:envelope({number:"test-receipt",participants:1,submittedAt:"2026-10-16T04:00:00Z"})});
 });
 await page.goto(`/registration/${token}`);await page.getByLabel("企业名称",{exact:true}).fill("福州测试企业");
 await page.getByLabel("姓名",{exact:true}).fill("林予安");await page.getByLabel("手机号",{exact:true}).fill("13800003001");
 await page.getByRole("button",{name:"添加参会人"}).click();
 await page.getByLabel("姓名",{exact:true}).nth(1).fill("陈知远");await page.getByLabel("手机号",{exact:true}).nth(1).fill("13800003001");
 await page.getByLabel("同意将报名资料用于本次活动").check();await page.getByRole("button",{name:"提交报名",exact:true}).click();
 await expect(page.getByRole("alert")).toContainText("参会人手机号不能重复");expect(writes).toBe(0);
 await expect(page.getByRole("heading",{name:"报名已提交"})).toHaveCount(0);
 await page.getByRole("button",{name:"移除参会人2",exact:true}).click();await page.getByRole("button",{name:"提交报名",exact:true}).click();
 await expect(page.getByRole("heading",{name:"报名已提交",exact:true})).toBeVisible();expect(writes).toBe(1);
 await expect(page.locator(".registration-success")).toBeFocused();
 await expect(page.getByRole("navigation",{name:"报名流程"}).getByText("提交结果",{exact:true})).toHaveAttribute("aria-current","step");
 await page.getByRole("link",{name:"返回活动信息",exact:true}).click();await expect(page.getByRole("heading",{name:activity.name,exact:true})).toBeVisible();
 await page.screenshot({path:info.outputPath("taste-registration-receipt.png"),fullPage:true});
});
test("unavailable public entries expose retry and never present a successful receipt",async({page})=>{
 await page.route("**/api/v1/public/registrations/*",r=>r.fulfill({status:404,json:{code:"ENTRY_INVALID",message:"报名入口已失效"}}));
 await page.goto(`/registration/${token}`);await expect(page.getByRole("heading",{name:"暂时无法报名",exact:true})).toBeVisible();
 await expect(page.getByRole("alert")).toContainText("报名入口已失效");await expect(page.getByRole("button",{name:"重新加载",exact:true})).toBeVisible();
 await expect(page.getByRole("heading",{name:"报名已提交",exact:true})).toHaveCount(0);
 await page.goto("/wechat-error");await expect(page.getByRole("heading",{name:"微信识别失败",exact:true})).toBeVisible();
 await expect(page.getByText("关闭此页后",{exact:false})).toBeVisible();
});
