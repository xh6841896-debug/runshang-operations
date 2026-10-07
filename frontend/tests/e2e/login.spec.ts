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

// 地图只辅助呈现；键盘先进入登录表单，地点提示可查看和收起，不提交认证或清空输入。
test("map markers support hover and keyboard without interrupting login",async({page})=>{
 await page.goto("/login");await page.getByRole("heading",{name:"欢迎回来",exact:true}).waitFor();
 await page.keyboard.press("Tab");await expect(page.locator("#username")).toBeFocused();
 await page.locator("#username").fill("map-test-user");await page.locator("#password").fill("Map-test-password");
 if(page.viewportSize()!.width<=1024){
  await expect(page.locator(".world-node")).toHaveCount(6);
  for(const node of await page.locator(".world-node").all())await expect(node).toBeHidden();
  await expect(page.locator(".world-caption")).toBeHidden();return;
 }
 const marker=page.getByRole("button",{name:"纽约地理标记",exact:true});
 const label=page.locator("#map-city-new-york");
 await page.getByRole("button",{name:"新加坡地理标记",exact:true}).hover();await expect(page.locator("#map-city-singapore")).toBeVisible();
 const singaporeBox=await page.locator("#map-city-singapore").boundingBox(),originBox=await page.locator(".world-origin-label").boundingBox();expect(singaporeBox!.y).toBeGreaterThan(originBox!.y+originBox!.height);
 await marker.hover();await expect(label).toBeVisible();await expect(label).toContainText("美国");
 await expect.poll(()=>marker.locator("..").locator(".world-route").evaluate(el=>Number(getComputedStyle(el).opacity))).toBeGreaterThan(.8);
 const labelBox=await label.boundingBox(),formBox=await page.locator(".business-portal").boundingBox();expect(labelBox!.x+labelBox!.width).toBeLessThan(formBox!.x);
 await page.keyboard.press("Escape");await expect(label).toBeHidden();
 await page.mouse.move(20,20);await marker.hover();await expect(label).toBeVisible();
 await marker.click();await page.mouse.move(20,20);await expect(label).toBeVisible();
 await marker.press("Escape");await expect(label).toBeHidden();await expect(marker).toBeFocused();
 await marker.press("Tab");await expect(page.getByRole("button",{name:"悉尼地理标记",exact:true})).toBeFocused();await expect(page.locator("#map-city-sydney")).toBeVisible();
 await page.locator("#username").click();await expect(page.locator("#map-city-sydney")).toBeHidden();
 await expect(page.locator("#username")).toHaveValue("map-test-user");await expect(page.locator("#password")).toHaveValue("Map-test-password");
 // 使用虚拟时间跨过旧轮换周期，确认节点不会在查看过程中整组重建。
 const names=await page.locator(".world-node").evaluateAll(nodes=>nodes.map(node=>node.getAttribute("aria-label")));
 await page.clock.install();await page.clock.fastForward(17000);
 expect(await page.locator(".world-node").evaluateAll(nodes=>nodes.map(node=>node.getAttribute("aria-label")))).toEqual(names);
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
