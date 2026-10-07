import { expect, test } from "@playwright/test";
const image="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV1kAAAAASUVORK5CYII=";
// 仅模拟网络边界；商务蓝登录页先打开真实拼图弹窗，服务端票据返回后才允许提交。
test.beforeEach(async ({page})=>{
 await page.route("**/api/v1/auth/me",r=>r.fulfill({status:401,json:{code:"AUTHENTICATION_REQUIRED",message:"请先登录"}}));
 await page.route("**/api/v1/auth/csrf",r=>r.fulfill({json:{code:"OK",data:{headerName:"X-XSRF-TOKEN",token:"csrf"}}}));
 await page.route("**/api/v1/auth/slide",r=>r.fulfill({json:{code:"OK",data:r.request().method()==="GET"?{id:"challenge",background:image,piece:image,top:40}:{ticket:"ticket"}}}));
});
test("login requires slide verification and protects password",async({page})=>{
 // 最新登录设计要求标题无句号；断言精确文案，避免旧版视觉要求误报。
 await page.goto("/login");await expect(page.getByRole("heading",{name:"欢迎回来",exact:true})).toBeVisible();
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
 await expect(page.getByRole("heading",{name:"欢迎回来",exact:true})).toBeVisible();
 await expect(page).toHaveTitle("润商项目管理系统");
});

// 装饰不能增加焦点、文字或认证动作；在地图区域点击和移动鼠标后输入内容仍须保留。
test("map stays text-free and decorative without pointer glow",async({page})=>{
 await page.goto("/login");await page.getByRole("heading",{name:"欢迎回来",exact:true}).waitFor();
 expect((await page.locator(".business-world-map").innerText()).trim()).toBe("");
 await expect(page.locator(".world-canvas button, .world-canvas [role='tooltip'], .world-node, .world-origin, .world-caption, .business-pointer-glow")).toHaveCount(0);
 await expect(page.locator(".world-canvas")).toHaveAttribute("aria-hidden","true");
 await page.keyboard.press("Tab");await expect(page.locator("#username")).toBeFocused();
 await page.locator("#username").fill("map-test-user");await page.locator("#password").fill("Map-test-password");
 let loginRequests=0;page.on("request",request=>{if(request.url().endsWith("/auth/login"))loginRequests++;});
 const map=await page.locator(".world-canvas").boundingBox();
 await page.mouse.click(map!.x+map!.width*.2,map!.y+map!.height*.5);await page.mouse.move(20,20);
 expect(loginRequests).toBe(0);await expect(page.getByRole("button",{name:"登录工作空间",exact:true})).toBeDisabled();
 await expect(page.locator("#username")).toHaveValue("map-test-user");await expect(page.locator("#password")).toHaveValue("Map-test-password");
 // 桌面与触屏布局都默认扫光，检查实际遮罩移动，避免仅样式名存在却看不到动态。
 const light=page.locator(".world-sweep-light");
 await expect(light).toBeVisible();
 const initial=await light.evaluate(el=>getComputedStyle(el).maskPosition);
 await expect.poll(()=>light.evaluate(el=>getComputedStyle(el).maskPosition)).not.toBe(initial);
});
// 复现内置浏览器的窄侧栏与减少动态偏好，地图仍按用户要求默认循环，不影响安全验证。
test("map sweep defaults on in narrow windows with reduced motion",async({page})=>{
 await page.setViewportSize({width:545,height:790});await page.emulateMedia({reducedMotion:"reduce"});await page.goto("/login");
 await expect(page.locator(".world-pixels").first()).toBeVisible();
 const light=page.locator(".world-sweep-light");
 await expect(light).toBeVisible();await expect(light).toHaveCSS("animation-duration","14s");await expect(light).toHaveCSS("animation-iteration-count","infinite");
 const initial=await light.evaluate(el=>getComputedStyle(el).maskPosition);
 await expect.poll(()=>light.evaluate(el=>getComputedStyle(el).maskPosition)).not.toBe(initial);
 await expect(page.locator("#verification-trigger")).toBeVisible();await expect(page.getByRole("button",{name:"登录工作空间",exact:true})).toBeDisabled();
});
