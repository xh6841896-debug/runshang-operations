import { expect, test } from "@playwright/test";
const image="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV1kAAAAASUVORK5CYII=";
// 仅模拟网络边界；登录页先打开真实拼图弹窗，服务端票据返回后才允许提交。
test.beforeEach(async ({page})=>{
 await page.route("**/api/v1/auth/me",r=>r.fulfill({status:401,json:{code:"AUTHENTICATION_REQUIRED",message:"请先登录"}}));
 await page.route("**/api/v1/auth/csrf",r=>r.fulfill({json:{code:"OK",data:{headerName:"X-XSRF-TOKEN",token:"csrf"}}}));
 await page.route("**/api/v1/auth/slide",r=>r.fulfill({json:{code:"OK",data:r.request().method()==="GET"?{id:"challenge",background:image,piece:image,top:40}:{ticket:"ticket"}}}));
});
test("login requires slide verification and protects password",async({page})=>{
 // 标题使用实际操作名称；断言新版文案，保持认证旅程与正式页面一致。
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
 await expect(page).toHaveTitle("润商项目管理系统");
 await expect(page.getByRole("heading",{name:"404 · 页面不存在",exact:true})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.getByRole("link",{name:"返回工作台",exact:true}).click();
 await expect(page).toHaveURL(/\/login\?redirect=\/$/);
 await expect(page.getByRole("heading",{name:"登录工作空间",exact:true})).toBeVisible();
 await expect(page).toHaveTitle("润商项目管理系统");
});

// 本地矢量装饰不增加文字、焦点或认证动作；输入内容不因视觉区域点击而变化。
test("animated illustration stays decorative and preserves authentication input",async({page})=>{
 await page.goto("/login");await page.getByRole("heading",{name:"登录工作空间",exact:true}).waitFor();
 const visual=page.locator(".login-visual");
 expect((await visual.innerText()).trim()).toBe("");
 await expect(visual).toHaveAttribute("aria-hidden","true");
 await expect(visual.locator("button,input,a,[tabindex],[role='tooltip']")).toHaveCount(0);
 await expect(page.locator(".world-canvas,.business-world-map,.business-pointer-glow")).toHaveCount(0);
 await page.keyboard.press("Tab");await expect(page.locator("#username")).toBeFocused();
 await page.locator("#username").fill("visual-test-user");await page.locator("#password").fill("Visual-test-password");
 let loginRequests=0;page.on("request",request=>{if(request.url().endsWith("/auth/login"))loginRequests++;});
 const box=await visual.boundingBox();
 await page.mouse.click(box!.x+box!.width*.2,box!.y+box!.height*.5);await page.mouse.move(20,20);
 expect(loginRequests).toBe(0);await expect(page.getByRole("button",{name:"登录工作空间",exact:true})).toBeDisabled();
 await expect(page.locator("#username")).toHaveValue("visual-test-user");await expect(page.locator("#password")).toHaveValue("Visual-test-password");
 const workspace=page.locator(".visual-workspace");
 const initial=await workspace.evaluate(el=>getComputedStyle(el).transform);
 await expect.poll(()=>workspace.evaluate(el=>getComputedStyle(el).transform)).not.toBe(initial);
});
// 系统减少动态偏好不覆盖产品默认动效；窄屏中的矢量画面仍持续运行，登录始终需要真实服务端票据。
test("illustration defaults on in narrow windows with reduced motion",async({page})=>{
 await page.setViewportSize({width:545,height:790});await page.emulateMedia({reducedMotion:"reduce"});await page.goto("/login");
 const workspace=page.locator(".visual-workspace");
 await expect(workspace).toBeVisible();await expect(workspace).toHaveCSS("animation-duration","7s");await expect(workspace).toHaveCSS("animation-iteration-count","infinite");
 const initial=await workspace.evaluate(el=>getComputedStyle(el).transform);
 await expect.poll(()=>workspace.evaluate(el=>getComputedStyle(el).transform)).not.toBe(initial);
 await expect(page.locator("#verification-trigger")).toBeVisible();await expect(page.getByRole("button",{name:"登录工作空间",exact:true})).toBeDisabled();
});
