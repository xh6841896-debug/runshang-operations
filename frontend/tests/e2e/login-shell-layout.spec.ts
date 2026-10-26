import { expect, test, type Page } from "@playwright/test";

// 网络边界只提供隔离的测试身份，验证页面布局与导航；不会登录真实账号或修改业务资料。
const user = { id:"layout-user", username:"layout-test", displayName:"界面验收", departmentId:"layout-dept", roles:["SYSTEM_ADMIN"], permissions:["workspace:view","project:read","project:manage","template:manage","identity:manage","audit:read"], passwordChangeRequired:false };
const envelope = (data:unknown) => ({code:"OK", data});
async function signedIn(page:Page) {
  await page.route("**/api/v1/auth/me", r => r.fulfill({json:envelope(user)}));
  await page.route("**/api/v1/auth/csrf", r => r.fulfill({json:envelope({headerName:"X-XSRF-TOKEN",token:"layout-csrf"})}));
  await page.goto("/account/security");
  await expect(page.locator(".workspace-shell")).toBeVisible();
}

// 退出请求使用隔离夹具控制延迟和失败，验证敏感页面卸载、状态布局与重试跳转。
for (const width of [1440,390]) {
  test("logout status stays centered and retries safely at " + width, async ({page}, info) => {
    await page.setViewportSize({width,height:900});
    let complete!: () => void, attempts=0;
    const pending = new Promise<void>(resolve => { complete=resolve; });
    await page.route("**/api/v1/auth/logout", async route => {
      if (++attempts===1) { await pending; await route.fulfill({status:503,json:{code:"TEMPORARILY_UNAVAILABLE",message:"请稍后重试"}}); }
      else await route.fulfill({json:envelope(null)});
    });
    await signedIn(page);
    await page.getByRole("button",{name:"账号菜单",exact:true}).click();
    await page.getByRole("menuitem",{name:"退出登录",exact:true}).click();
    await expect(page.getByRole("heading",{name:"正在退出登录",exact:true})).toBeVisible();
    await expect(page.getByRole("status")).toHaveAttribute("aria-busy","true");
    await expect(page.locator(".workspace-shell")).toHaveCount(0);
    const card=await page.locator(".logout-card").boundingBox();
    expect(Math.abs(card!.x+card!.width/2-width/2)).toBeLessThan(2);
    expect(Math.abs(card!.y+card!.height/2-450)).toBeLessThan(2);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.screenshot({path:info.outputPath("logout-pending-"+width+".png"),fullPage:true});
    complete();
    await expect(page.getByRole("alert")).toContainText("退出登录未完成");
    await expect(page.locator(".workspace-shell")).toHaveCount(0);
    await page.getByRole("button",{name:"重试退出",exact:true}).click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("button",{name:"登录工作空间",exact:true})).toBeVisible();
    expect(attempts).toBe(2);
  });
}

// 改密成功也使用统一浮层；登录状态说明和字段校验仍由各自表单保留。
test("login password update feedback uses a popup instead of an inline rectangle", async ({page}) => {
  await page.route("**/api/v1/auth/me", r=>r.fulfill({status:401,json:{code:"AUTHENTICATION_REQUIRED",message:"请先登录"}}));
  await page.goto("/login?reason=security-updated");
  await expect(page.locator(".operation-toast")).toContainText("密码已更新，请重新登录。");
  await expect(page.locator(".business-login .business-notice")).toHaveCount(0);
  await expect(page.getByRole("button", {name:"登录工作空间", exact:true})).toBeVisible();
});

// 收展中保持图标坐标、文字行高和节点布局，防止 display:none/居中切换造成突然跳动。
test("sidebar collapse interpolates width without jumping navigation icons", async ({page}) => {
  // 经典外观保留原收展动画；新外观的图标轨道在下面单独验证可达性。
  await page.addInitScript(()=>localStorage.setItem("runshang.appearance.v1:layout-user","classic"));
  await page.setViewportSize({width:1440,height:900}); await signedIn(page);
  await expect(page.locator(".workspace-sidebar")).toHaveCSS("width","216px");
  const icon = page.locator(".sidebar-nav a").first().locator("svg");
  const initial = await icon.boundingBox();
  const samples = await page.locator(".workspace-sidebar").evaluate(async sidebar => {
    const values: {width:number; x:number; labelDisplay:string}[] = [];
    const started=performance.now();
    // 点击和逐帧取样在同一浏览器任务启动，避免跨进程等待错过短动画。
    (sidebar.querySelector(".sidebar-collapse") as HTMLButtonElement).click();
    await new Promise<void>(resolve => {
      const sample=() => {
        values.push({width:sidebar.getBoundingClientRect().width, x:sidebar.querySelector(".sidebar-nav svg")!.getBoundingClientRect().x, labelDisplay:getComputedStyle(sidebar.querySelector(".sidebar-nav a span")!).display});
        // 首次启动浏览器可能延迟第一帧；持续采样到动画到达终点，不能把启动延迟当成整个动画窗口。
        if(values.length<3 || (sidebar.getBoundingClientRect().width>76.1 && performance.now()-started<2000)) requestAnimationFrame(sample); else resolve();
      }; requestAnimationFrame(sample);
    }); return values;
  });
  expect(samples.some(sample=>sample.width>80 && sample.width<210), JSON.stringify(samples)).toBe(true);
  expect(samples.every(sample=>Math.abs(sample.x-initial!.x)<1 && sample.labelDisplay!=="none")).toBe(true);
  await page.getByRole("button", {name:"展开导航", exact:true}).click();
  await expect(page.locator(".workspace-sidebar")).toHaveCSS("width","216px");
  expect((await icon.boundingBox())!.x).toBeCloseTo(initial!.x, 0);
});

for (const viewport of [{width:1440,height:900},{width:768,height:1024},{width:390,height:844},{width:320,height:740}]) {
  test("login content covers viewport at " + viewport.width, async ({page}, info) => {
    await page.setViewportSize(viewport);
    await page.route("**/api/v1/auth/me", r=>r.fulfill({status:401,json:{code:"AUTHENTICATION_REQUIRED",message:"请先登录"}}));
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.goto("/login");
    const portal=page.locator(".business-portal"), background=page.locator(".business-login");
    await expect(portal).toBeVisible();
    const box=await portal.boundingBox(), backdrop=await background.boundingBox();
    // 线上版本使用居中的圆角面板；桌面插画在左，手机压缩到表单上方。
    expect(box!.x).toBeGreaterThan(0);
    expect(box!.width).toBeLessThan(viewport.width);
    expect(Math.abs(box!.x+box!.width/2-viewport.width/2)).toBeLessThan(2);
    await expect(page.locator(".business-visual-panel .login-visual-art")).toBeVisible();
    await expect(portal).toHaveCSS("border-radius",viewport.width>700?"22px":"18px");
    const brand=await page.locator(".business-brand").boundingBox();
    const form=await page.locator(".business-form").boundingBox();
    expect(brand!.y).toBeGreaterThanOrEqual(0);
    expect(brand!.y+brand!.height).toBeLessThan(box!.y);
    expect(form!.y).toBeGreaterThan(brand!.y+brand!.height);
    expect(form!.x).toBeGreaterThan(box!.x);
    expect(form!.x+form!.width).toBeLessThan(box!.x+box!.width);
    const formPanel=await page.locator(".business-form-panel").boundingBox();
    expect(Math.abs(form!.x+form!.width/2-formPanel!.x-formPanel!.width/2)).toBeLessThan(2);
    const visual=await page.locator(".business-visual-panel").boundingBox();
    if(viewport.width>700) expect(visual!.x+visual!.width).toBeCloseTo(formPanel!.x,0);
    else expect(visual!.y+visual!.height).toBeCloseTo(formPanel!.y,0);
    expect(await portal.evaluate(el=>getComputedStyle(el).overflowY)).not.toBe("auto");
    await page.getByRole("button",{name:"登录工作空间",exact:true}).scrollIntoViewIfNeeded();
    const submitBox=await page.getByRole("button",{name:"登录工作空间",exact:true}).boundingBox();
    expect(submitBox!.y+submitBox!.height).toBeLessThanOrEqual(viewport.height);
    expect(backdrop).toMatchObject({x:0,y:0,width:viewport.width,height:viewport.height});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await expect(page.locator(".visual-workspace")).toBeVisible();
    await expect(page.getByRole("button",{name:"登录工作空间",exact:true})).toBeVisible();
    await page.screenshot({path:info.outputPath("login-server-style-"+viewport.width+".png"),fullPage:true});
  });
}

// 新工作区将账号放在目录底部；收起后仍有命名的目的地、状态和足够点击面积。
test("desktop and tablet navigation keeps an accessible compact rail", async ({page}, info) => {
  for (const width of [1440,1024,768]) {
    await page.setViewportSize({width,height:900});await signedIn(page);
    await expect(page.locator(".sidebar-account .account-control")).toBeVisible();
    const sidebar=page.locator(".workspace-sidebar"), expanded=(await sidebar.boundingBox())!.width;
    await page.getByRole("button",{name:"收起导航",exact:true}).click();
    await expect(page.locator(".workspace-shell")).toHaveClass(/sidebar-collapsed/);
    await expect(page.getByRole("button",{name:"展开导航",exact:true})).toHaveAttribute("aria-expanded","false");
    await expect.poll(async()=>(await sidebar.boundingBox())!.width).toBeLessThan(expanded);
    const home=page.locator(".sidebar-nav").getByRole("link",{name:"工作台",exact:true});
    await expect(home).toBeVisible();const target=await home.boundingBox();expect(target!.width).toBeGreaterThanOrEqual(44);expect(target!.height).toBeGreaterThanOrEqual(44);
    await page.getByRole("button",{name:"展开导航",exact:true}).click();
    await expect.poll(async()=>(await sidebar.boundingBox())!.width).toBe(expanded);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
  await page.screenshot({path:info.outputPath("workspace-navigation-tablet.png"),fullPage:true});
});

test("mobile account menu opens below header and is absent from drawer", async ({page}, info) => {
  await page.setViewportSize({width:390,height:844});await signedIn(page);
  const trigger=page.getByRole("button",{name:"账号菜单",exact:true});
  await trigger.click();await expect(page.getByRole("menuitem",{name:"系统设置",exact:true})).toBeVisible();
  const menu=await page.locator(".account-popover:visible").boundingBox(), account=await trigger.boundingBox();
  expect(menu!.y).toBeGreaterThan(account!.y+account!.height);
  await expect(page.locator(".sidebar-nav").getByText("组织与权限",{exact:true})).toHaveCount(0);
  await page.screenshot({path:info.outputPath("mobile-header-account-menu.png"),fullPage:true});
  // Esc 关闭菜单后回到头像触发器，再继续打开移动导航。
  await page.getByRole("menuitem",{name:"系统设置",exact:true}).focus();await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();await expect(trigger).toHaveAttribute("aria-expanded","false");
  await page.getByRole("button",{name:"打开导航",exact:true}).click();
  await expect(page.getByRole("navigation",{name:"移动端导航"})).toBeVisible();
  await expect(page.locator(".mobile-drawer .account-control")).toHaveCount(0);
  await page.getByRole("button",{name:"关闭导航",exact:true}).click();
  await expect(page.getByRole("navigation",{name:"移动端导航"})).toBeHidden();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});


// 短屏和软键盘占据高度时，只滚动外层登录页即可触达提交按钮，不产生卡片内外两套滚动条。
test("short login windows have one scroll surface and reachable submit", async ({page}) => {
  await page.route("**/api/v1/auth/me", r=>r.fulfill({status:401,json:{code:"AUTHENTICATION_REQUIRED",message:"请先登录"}}));
  for (const viewport of [{width:1440,height:500},{width:390,height:560}]) {
    await page.setViewportSize(viewport);await page.goto("/login");
    const submit=page.getByRole("button",{name:"登录工作空间",exact:true});
    await submit.scrollIntoViewIfNeeded();
    const box=await submit.boundingBox();
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.y+box!.height).toBeLessThanOrEqual(viewport.height);
    // 内容可直接放下时不强制滚动；确实超出高度时必须由唯一外层容器承接。
    const scroll=await page.locator(".business-login").evaluate(el=>({overflow:el.scrollHeight>el.clientHeight+1,behavior:getComputedStyle(el).overflowY}));
    if(scroll.overflow)expect(scroll.behavior).toBe("auto");
    const nestedScrollers=await page.locator(".business-login").evaluate(root=>Array.from(root.querySelectorAll("*")).filter(el=>{
      const style=getComputedStyle(el);
      return ["auto","scroll"].includes(style.overflowY) && el.scrollHeight>el.clientHeight+1;
    }).map(el=>el.className));
    expect(nestedScrollers).toEqual([]);
  }
});
