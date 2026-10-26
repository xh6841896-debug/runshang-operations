import { expect, test } from "@playwright/test";
const image="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV1kAAAAASUVORK5CYII=";
// 仅模拟网络边界；登录页先打开真实拼图弹窗，服务端票据返回后才允许提交。
test.beforeEach(async ({page})=>{
 await page.route("**/api/v1/auth/me",r=>r.fulfill({status:401,json:{code:"AUTHENTICATION_REQUIRED",message:"请先登录"}}));
 await page.route("**/api/v1/auth/csrf",r=>r.fulfill({json:{code:"OK",data:{headerName:"X-XSRF-TOKEN",token:"csrf"}}}));
 await page.route("**/api/v1/auth/slide",r=>r.fulfill({json:{code:"OK",data:r.request().method()==="GET"?{id:"challenge",background:image,piece:image,top:40}:{ticket:"ticket"}}}));
});
test("login requires slide verification and protects password",async({page})=>{
 // 恢复线上登录外观后，仍以服务端拼图票据作为提交前提。
 await page.goto("/login");await expect(page.getByRole("heading",{name:"登录工作空间",exact:true})).toBeVisible();
 await expect(page.getByRole("button",{name:"登录工作空间",exact:true})).toBeDisabled();
 await page.locator("#verification-trigger").click();
 await page.locator("#login-slide").focus();await page.locator("#login-slide").press("End");await page.locator("#login-slide").press("Enter");
 await expect(page.locator("#verification-trigger")).toContainText("验证通过");
 await expect(page.getByRole("button",{name:"登录工作空间",exact:true})).toBeEnabled();
 await expect(page.locator("#password")).toHaveAttribute("type","password");
 await expect(page.getByText("填入演示账号")).toHaveCount(0);
});
test("mobile login remains within viewport",async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto("/login");
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await expect(page.getByRole("button",{name:"登录工作空间",exact:true})).toBeVisible();
});
// 失效链接应保留地址并给出返回入口；初始 HTML 和路由后的标签页均只显示产品名称。
test("unknown pages show 404 and return through the login guard",async({page})=>{
 await page.goto("/missing-page");
 await expect(page).toHaveURL(/\/missing-page$/);
 await expect(page).toHaveTitle("培训及会展项目管理系统");
 await expect(page.getByRole("heading",{name:"404 · 页面不存在",exact:true})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.getByRole("link",{name:"返回工作台",exact:true}).click();
 await expect(page).toHaveURL(/\/login\?redirect=\/$/);
 await expect(page.getByRole("heading",{name:"登录工作空间",exact:true})).toBeVisible();
 await expect(page).toHaveTitle("培训及会展项目管理系统");
});

// 线上品牌、渐变背景与立体插画独立于认证；装饰不占用键盘顺序，也不能提前提交。
test("login branding preserves authentication input and keyboard order",async({page})=>{
 await page.setViewportSize({width:1440,height:900});await page.goto("/login");await page.getByRole("heading",{name:"登录工作空间",exact:true}).waitFor();
 const brand=page.locator(".business-brand");
 await expect(brand).toHaveAttribute("aria-label","润商网络项目管理系统");
 // 完整原版标识必须保留图形、中文和域名的横向比例，不能再被方形图标尺寸压缩。
 const logo=brand.locator(".business-brand-mark");
 await expect(logo).toHaveAttribute("src",/company-logo/);
 await expect(logo).toHaveJSProperty('complete',true);
 const size=await logo.evaluate(el=>{const image=el as HTMLImageElement,r=el.getBoundingClientRect();return {natural:image.naturalWidth/image.naturalHeight,actual:r.width/r.height,width:r.width};});
 expect(size.width).toBeGreaterThan(150);expect(size.actual).toBeCloseTo(size.natural,2);
 await expect(brand.locator("button,input,a,[tabindex]")).toHaveCount(0);
 await expect(page.locator(".business-visual-panel .visual-workspace")).toBeVisible();
 await expect(page.locator(".business-portal")).toHaveCSS("border-radius","22px");
 await expect(page.locator(".business-backdrop")).toHaveCSS("background-image",/linear-gradient\(130deg/);
 await page.keyboard.press("Tab");await expect(page.locator("#username")).toBeFocused();
 await page.locator("#username").fill("visual-test-user");await page.locator("#password").fill("Visual-test-password");
 let loginRequests=0;page.on("request",request=>{if(request.url().endsWith("/auth/login"))loginRequests++;});
 await brand.click({position:{x:20,y:20}});
 expect(loginRequests).toBe(0);await expect(page.getByRole("button",{name:"登录工作空间",exact:true})).toBeDisabled();
 await expect(page.locator("#username")).toHaveValue("visual-test-user");await expect(page.locator("#password")).toHaveValue("Visual-test-password");
});
// 减少动态时认证流程不变；成功反馈仍有文字和足够阅读时间，不依赖装饰动画。
test("reduced motion keeps the focused login form static and usable",async({page})=>{
 await page.setViewportSize({width:545,height:790});await page.emulateMedia({reducedMotion:"reduce"});await page.goto("/login");
 await expect(page.locator(".business-submit")).toHaveCSS("animation-name","none");
 await expect(page.locator("#verification-trigger")).toBeVisible();await expect(page.getByRole("button",{name:"登录工作空间",exact:true})).toBeDisabled();
 await page.locator("#verification-trigger").click();await expect(page.locator("#puzzle-dialog")).toBeVisible();
 await page.locator("#login-slide").press("Enter");await expect(page.locator(".business-puzzle-success")).toBeVisible();
 await expect(page.locator(".business-success-mark")).toHaveCSS("animation-name","none");
 await expect(page.locator("#puzzle-dialog")).toBeHidden({timeout:3000});
 await expect(page.locator("#verification-trigger")).toBeFocused();
});
