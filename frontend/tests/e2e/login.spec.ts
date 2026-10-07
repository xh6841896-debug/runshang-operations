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

// 地图只提供无文字的视觉反馈，不增加按钮或提示，也不抢占登录焦点、提交认证或清空输入。
test("map stays text-free and decorative while responding to hover",async({page})=>{
 await page.goto("/login");await page.getByRole("heading",{name:"欢迎回来",exact:true}).waitFor();
 expect((await page.locator(".business-world-map").innerText()).trim()).toBe("");
 await expect(page.locator(".world-canvas button, .world-canvas [role='tooltip'], .world-origin-label, .world-caption")).toHaveCount(0);
 await expect(page.locator(".world-canvas")).toHaveAttribute("aria-hidden","true");
 await page.keyboard.press("Tab");await expect(page.locator("#username")).toBeFocused();
 await page.locator("#username").fill("map-test-user");await page.locator("#password").fill("Map-test-password");
 await expect(page.locator(".world-node")).toHaveCount(6);
 if(page.viewportSize()!.width<=1024){await expect(page.locator(".world-node").first()).toHaveCSS("pointer-events","none");return;}
 const connection=page.locator(".world-connection").nth(2),node=connection.locator(".world-node"),route=connection.locator(".world-route");
 await node.hover();await expect.poll(()=>route.evaluate(el=>Number(getComputedStyle(el).opacity))).toBeGreaterThan(.8);
 await node.click();await expect(page.getByRole("button",{name:"登录工作空间",exact:true})).toBeDisabled();
 await page.mouse.move(20,20);await expect(route).toHaveCSS("opacity","0.28");
 await expect(page.locator("#username")).toHaveValue("map-test-user");await expect(page.locator("#password")).toHaveValue("Map-test-password");
 // 使用虚拟时间跨过旧轮换周期，验证悬停对象及其路线保持稳定。
 const paths=await page.locator(".world-route").evaluateAll(nodes=>nodes.map(node=>node.getAttribute("d")));
 await page.clock.install();await page.clock.fastForward(17000);
 expect(await page.locator(".world-route").evaluateAll(nodes=>nodes.map(node=>node.getAttribute("d")))).toEqual(paths);
});
// 减少动态效果时连线直接呈现，移动端背景同样不保留绘制动画。
test("map routes respect reduced motion",async({page})=>{
 await page.emulateMedia({reducedMotion:"reduce"});await page.goto("/login");
 await expect(page.locator(".world-route")).toHaveCount(6);
 for(const route of await page.locator(".world-route").all()){
  await expect(route).toHaveCSS("animation-name","none");await expect(route).toHaveCSS("stroke-dashoffset","0px");
 }
 await expect(page.getByRole("button",{name:"登录工作空间",exact:true})).toBeDisabled();
});
