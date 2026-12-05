/** 本机真实服务验收：完成既有账号拼图登录，仅读取业务数据、切换布局和检查未提交的表单。 */
const { chromium, expect } = require("../frontend/node_modules/@playwright/test");
const fs = require("node:fs"), path = require("node:path");
const output = path.resolve(__dirname, "../../local-runtime-4916cb8/qa");
// 试用凭据优先取自当前应用目录，也可读取迁移前或源码副本所在工作区的配置。
const credentialPaths = [
  "../.tools/trial/credentials.json",
  "../../04_开发代码/.tools/trial/credentials.json",
  "../../../app/.tools/trial/credentials.json",
  "../../../04_开发代码/.tools/trial/credentials.json",
];
const credentialPath = credentialPaths.map(relative => path.resolve(__dirname, relative)).find(file => fs.existsSync(file));
if (!credentialPath) throw new Error("找不到本机试用配置，请先按本地运行文档准备试用环境");
const credentials = JSON.parse(fs.readFileSync(credentialPath, "utf8").replace(/^\uFEFF/, ""));
fs.mkdirSync(output, { recursive: true });
const browserPath = path.join(process.env.LOCALAPPDATA, "ms-playwright/chromium-1234/chrome-win64/chrome.exe");
const base = "http://127.0.0.1:5173";

// 挑战图像与提交坐标沿用服务端实际画布，脚本不替换认证接口或把凭据写进报告。
async function solve(page) {
  await page.locator("#verification-trigger").click();
  await page.locator(".business-puzzle-piece").waitFor();
  const target = await page.evaluate(async () => {
    const background = document.querySelector(".business-puzzle-background"), piece = document.querySelector(".business-puzzle-piece");
    await Promise.all([background.decode(), piece.decode()]);
    const top = Math.round(parseFloat(piece.style.top) * 140 / 100), canvas = document.createElement("canvas");
    canvas.width = 320; canvas.height = 140;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(background, 0, 0); const bg = ctx.getImageData(0, 0, 320, 140).data;
    ctx.clearRect(0, 0, 320, 140); ctx.drawImage(piece, 0, 0); const patch = ctx.getImageData(0, 0, 320, 140).data;
    let winner = 0, minimum = Infinity;
    for (let x = 80; x <= 260; x++) {
      let error = 0;
      for (let y = 16; y < 36; y++) for (let u = 10; u < 28; u++) {
        const p = (y * 320 + u) * 4, b = ((top + y) * 320 + x + u) * 4;
        for (let c = 0; c < 3; c++) error += Math.abs(bg[b + c] - patch[p + c] * 140 / 255);
      }
      if (error < minimum) { minimum = error; winner = x; }
    }
    return winner;
  });
  const slider = page.locator("#login-slide"), box = await slider.boundingBox();
  await page.mouse.move(box.x + 21, box.y + box.height / 2); await page.mouse.down();
  await page.mouse.move(box.x + 21 + (box.width - 42) * target / 274, box.y + box.height / 2, { steps: 16 }); await page.mouse.up();
  await expect(page.locator("#verification-trigger")).toContainText("验证通过");
}
// 等待真实组件状态结束后截图；空数据与零进度允许显示，接口错误与横向整页溢出必须暴露。
async function settle(page) {
  await page.locator("h1").first().waitFor({ timeout: 30000 });
  await expect(page.locator(".page-state.is-loading,.report-loading,[aria-busy='true'].project-stages-timeline")).toHaveCount(0, { timeout: 30000 });
  await expect(page.getByText(/^正在读取日程|^正在读取动态/)).toHaveCount(0, { timeout: 30000 });
  await expect(page.locator(".page-state.is-error,.identity-error,.stage-error")).toHaveCount(0);
  await page.waitForTimeout(500); // 只等待入场动画落定，避免截图停在半透明帧。
}
async function noOverflow(page, name) {
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) throw Error(name + " page overflows horizontally");
}
async function capture(page, name) {
  await settle(page); await noOverflow(page, name);
  // 浮层截图保持真实视口尺寸，避免 fullPage 临时扩大 100dvh，掩盖矮屏布局问题。
  const floating = await page.locator(".el-dialog:visible,.el-drawer:visible").count();
  await page.screenshot({ path: path.join(output, name + ".png"), fullPage: floating === 0 });
}
// 真实数据只用于打开未提交表单；低屏检查标题/操作区和唯一正文滚动，不创建员工或项目。
async function singleDialog(page, dialog, actionName) {
  await expect(dialog).toBeVisible(); await page.waitForTimeout(300);
  const action = dialog.getByRole("button", { name: actionName, exact: true });
  const check = async () => {
    const box = await action.boundingBox(), viewport = page.viewportSize();
    if (!box || box.y < 0 || box.y + box.height > viewport.height) throw Error(actionName + " leaves the viewport");
    const sizes = await dialog.evaluate(element => {
      const overlay = element.closest(".el-overlay-dialog");
      return { dialog: element.scrollHeight - element.clientHeight, overlay: overlay.scrollHeight - overlay.clientHeight, lock: getComputedStyle(document.documentElement).overflow };
    });
    if (sizes.dialog > 1 || sizes.overlay > 1 || sizes.lock !== "hidden") throw Error("nested dialog scrolling or unlocked background");
  };
  await check();
  await dialog.locator(".el-dialog__body").evaluate(element => { element.scrollTop = element.scrollHeight; });
  await check();
}
async function splitLogin(page) {
  await expect(page.locator(".business-portal")).toBeVisible();
  const background = await page.locator(".business-login").boundingBox(), viewport = page.viewportSize();
  if (background.x !== 0 || background.y !== 0 || background.width !== viewport.width || background.height !== viewport.height) throw Error("login background does not cover viewport");
  await page.waitForTimeout(550);
  const box = await page.locator(".business-portal").boundingBox(), size = page.viewportSize();
  if (Math.abs(box.x + box.width / 2 - size.width / 2) > 2 || Math.abs(box.y + box.height / 2 - size.height / 2) > 2) throw Error("login split panel is not centered");
  await expect(page.locator(".business-login")).toHaveAttribute("data-motion", "on");
  const motion = await page.locator(".visual-workspace").evaluate(element => { const style = getComputedStyle(element); return { name: style.animationName, duration: parseFloat(style.animationDuration) }; });
  if (motion.name === "none" || motion.duration <= 0) throw Error("default login motion disabled");
}
(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: browserPath });
  const errors = [], checks = [], skipped = [], facts = {};
  let page, failure;
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    page = await context.newPage();
    page.on("pageerror", error => errors.push(error.message));
    page.on("response", response => { if (response.url().includes("/api/") && response.status() >= 500) errors.push(response.status() + " " + new URL(response.url()).pathname); });
    await page.goto(base + "/login");
    await expect(page.getByRole("heading", { name: "登录工作空间", exact: true })).toBeVisible();
    await splitLogin(page); await capture(page, "login-1440"); checks.push("full-screen split login and default motion");
    await page.emulateMedia({ reducedMotion: "reduce" }); await splitLogin(page); checks.push("login motion remains enabled under system motion preference");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.setViewportSize({ width: 390, height: 844 }); await splitLogin(page); await capture(page, "login-390"); checks.push("responsive split mobile login");
    await page.setViewportSize({ width: 1440, height: 1000 });
    await solve(page); await page.locator("#username").fill(credentials.username); await page.locator("#password").fill(credentials.password);
    await page.getByRole("button", { name: "登录工作空间", exact: true }).click(); await page.waitForURL(base + "/", { timeout: 60000 });
    await expect(page.locator(".dashboard-grid")).toBeVisible(); await settle(page); checks.push("real puzzle and password login");

    const routes = [["dashboard", "/"], ["projects", "/projects"], ["resources", "/resources"], ["types", "/templates"], ["organization", "/admin/identity"], ["audit", "/audit"], ["account", "/account/security"]];
    for (const [name, route] of routes) {
      await page.goto(base + route); await page.locator("h1").first().waitFor(); await capture(page, name + "-1440"); checks.push(name + " desktop");
    }
    await page.goto(base + "/"); await settle(page);
    await expect(page.locator(".report-hero .metric-label .app-icon")).toHaveCount(4);
    await expect(page.locator(".todo-panel-heading h2 .app-icon")).toBeVisible();
    await expect(page.locator(".recent-projects .widget-heading h2 .app-icon")).toBeVisible();
    const recentCount = await page.locator(".recent-projects tbody tr").count();
    if (recentCount) {
      await expect(page.locator(".recent-projects tbody .recent-project-icon")).toHaveCount(recentCount);
      await expect(page.locator(".recent-projects tbody .project-status-tag")).toHaveCount(recentCount);
      await expect(page.locator(".recent-projects tbody .owner-badge")).toHaveCount(recentCount);
    }
    checks.push("dashboard metric, todo and project icons, status badges and owners");

    await page.locator(".header-account").getByRole("button", { name: "账号菜单", exact: true }).click();
    for (const name of ["组织与权限", "审计记录", "账号与密码"]) await expect(page.getByRole("link", { name, exact: true })).toBeVisible();
    if (await page.locator(".sidebar-nav").getByText(/组织与权限|审计记录|账号与密码/).count()) throw Error("governance leaked into primary navigation");
    if (await page.locator(".workspace-sidebar").getByRole("button", { name: "账号菜单", exact: true }).count()) throw Error("account menu still in sidebar");
    await page.keyboard.press("Escape"); checks.push("top-right account menu with governance outside primary navigation");
    const expanded = (await page.locator(".workspace-sidebar").boundingBox()).width;
    await page.getByRole("button", { name: "收起导航", exact: true }).click(); await expect(page.locator(".workspace-shell")).toHaveClass(/sidebar-collapsed/);
    await page.waitForTimeout(300);
    if ((await page.locator(".workspace-sidebar").boundingBox()).width >= expanded) throw Error("navigation did not collapse");
    await page.getByRole("button", { name: "展开导航", exact: true }).click(); checks.push("collapsible desktop navigation");

    await page.goto(base + "/admin/identity"); await settle(page);
    for (const size of [{width:1280,height:480},{width:390,height:600}]) {
      await page.setViewportSize(size);
      await page.getByRole("button", {name:"新建员工",exact:true}).click();
      const employeeDialog = page.getByRole("dialog", {name:"新建员工",exact:true});
      await singleDialog(page, employeeDialog, "检查并保存");
      await page.screenshot({path:path.join(output,"employee-short-" + size.width + ".png"),fullPage:false});
      await page.keyboard.press("Escape"); await expect(employeeDialog).toBeHidden();
      await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).overflow)).not.toBe("hidden");
    }
    checks.push("real employee editor has one scroll area and visible actions on short desktop/mobile");
    await page.setViewportSize({width:1440,height:1000});
    await page.getByRole("button", {name:/角色权限/}).click();
    await expect(page.locator(".org-role-detail")).toBeVisible();
    await capture(page,"organization-roles-1440");
    checks.push("real department tree, employee views and role permission details");

    await page.goto(base + "/projects"); await settle(page);
    const rows = page.locator(".project-table tbody tr"), projectCount = await rows.count();
    facts.projects = projectCount;
    if (projectCount) {
      await expect(page.locator(".project-table .project-symbol .app-icon")).toHaveCount(projectCount);
      await expect(page.locator(".project-table .project-status-tag")).toHaveCount(projectCount);
      await expect(page.locator(".project-table .project-region")).toHaveCount(projectCount);
      await expect(page.locator(".project-table .owner-badge")).toHaveCount(projectCount);
      for (const badge of await page.locator(".project-table .owner-badge").all()) {
        const fullName = (await badge.locator(":scope > span:last-child").textContent()).trim();
        const avatar = (await badge.locator(".owner-avatar").textContent()).trim();
        if (fullName !== "未指定" && avatar !== Array.from(fullName)[0]) throw Error("owner avatar does not use the first character");
      }
      facts.progressBars = await page.locator(".project-table [role='progressbar']").count();
      const empty = await page.locator(".project-table .project-progress-empty").count();
      if (facts.progressBars + empty !== projectCount) throw Error("project progress presentation missing");
      const names = await page.locator(".project-name-cell strong").allTextContents();
      await page.getByRole("button", { name: "卡片视图", exact: true }).click(); await expect(page.locator(".project-preview-card")).toHaveCount(projectCount);
      if (JSON.stringify(await page.locator(".project-preview-card h2").allTextContents()) !== JSON.stringify(names)) throw Error("view switch changed projects");
      await capture(page, "projects-grid-1440"); await page.getByRole("button", { name: "列表视图", exact: true }).click();
      checks.push("project list/card switch, region, icon, owner, status and honest progress");
    } else skipped.push("project rows and detail: no authorized projects");

    await page.getByRole("button", { name: "新建项目", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "新建项目", exact: true });
    await expect(dialog.getByLabel("项目编号", { exact: true })).toBeVisible();
    await expect(dialog.getByLabel("项目编号", { exact: true })).toHaveAttribute("placeholder", /^RS-\d{4}-001/);
    await dialog.getByLabel("项目编号", { exact: true }).fill("RS-UI-CHECK");
    await expect(dialog.getByLabel("项目编号", { exact: true })).toHaveValue("RS-UI-CHECK");
    await expect(dialog.getByLabel("委托或服务单位", { exact: true })).toBeVisible();
    await expect(dialog.getByLabel("项目目标", { exact: true })).toBeVisible();
    if (await dialog.locator("details").count() || await dialog.getByText(/补充资料|已发布模板/).count()) throw Error("obsolete folded or template-only creation");
    await page.setViewportSize({width:1280,height:480});
    await singleDialog(page, dialog, "创建项目");
    await dialog.getByPlaceholder("请选择地区",{exact:true}).fill("鼓楼区");
    const region = page.getByRole("dialog",{name:"选择地区",exact:true});
    await expect(region).toBeVisible();
    await region.getByRole("button",{name:"福建省 / 福州市 / 鼓楼区",exact:true}).click();
    await expect(dialog.getByPlaceholder("请选择地区",{exact:true})).toHaveValue("福建省 / 福州市 / 鼓楼区");
    await capture(page, "project-create"); await page.keyboard.press("Escape"); await expect(dialog).toHaveCount(0);
    await page.setViewportSize({width:1440,height:1000});
    checks.push("real project editor short-screen actions and precise region search without saving");
    checks.push("direct project fields and manual/automatic code entry without business submission");

    if (projectCount) {
      await page.locator(".project-table tbody a").first().click(); await page.locator(".project-groups").waitFor(); await settle(page);
      await expect(page.locator(".project-groups")).toHaveCSS("position", "sticky");
      await expect(page.locator(".project-group-strip").getByRole("button", {name:"项目概览",exact:true})).toHaveAttribute("aria-pressed","true");
      if ((await page.locator(".project-groups").boundingBox()).height > 130) throw Error("project navigation is too tall");
      await expect(page.locator(".project-detail-summary .detail-meta .app-icon")).toHaveCount(4);
      await expect(page.getByRole("heading", { name: "项目进展", exact: true })).toBeVisible();
      await expect(page.getByRole("heading", { name: "基本信息", exact: true })).toBeVisible();
      await expect(page.getByRole("heading", { name: "我的待办", exact: true })).toBeVisible();
      await expect(page.locator(".project-introduction")).toBeVisible();
      await expect(page.locator(".project-basic-panel details")).toHaveCount(0);
      await capture(page, "project-detail-1440");
      // 在真实长概览上确认粘性导航可切到末尾模块；不依赖页面底部的纵向入口。
      const detailUrl = page.url();
      await page.setViewportSize({width:1280,height:480});
      await page.evaluate(() => window.scrollBy(0,700));
      const projectNav = page.getByRole("navigation",{name:"项目工作分组",exact:true});
      await projectNav.getByRole("button",{name:"项目协作",exact:true}).click();
      await projectNav.getByRole("link",{name:"日志",exact:true}).click();
      await expect(page.getByRole("heading",{name:"项目操作日志",exact:true})).toBeVisible();
      // 新内容必须随切换进入视口，检查平滑定位而不把 DOM 存在误当作可直接阅读。
      await expect(page.getByRole("heading",{name:"项目操作日志",exact:true})).toBeInViewport();
      await page.waitForTimeout(400);
      const navBounds = await projectNav.boundingBox();
      if (navBounds.y < 63 || navBounds.y + navBounds.height > 481) throw Error("project module navigation leaves short viewport");
      await page.screenshot({path:path.join(output,"project-navigation-short.png"),fullPage:false});
      await projectNav.getByRole("button",{name:"项目概览",exact:true}).click();
      await page.setViewportSize({width:1440,height:1000});
      checks.push("real compact project groups remain usable while scrolled on short screens");
       await page.setViewportSize({ width: 390, height: 844 }); await capture(page, "project-detail-390"); await page.setViewportSize({ width: 1440, height: 1000 });
      facts.detailRoute = new URL(detailUrl).pathname; checks.push("project compact sticky navigation, progress, introduction, basic fields and scoped todos");
    }

    await page.goto(base + "/resources"); await settle(page);
    await page.goto(base + "/resources?kind=VENUE"); await settle(page);
    await page.getByRole("button",{name:"新增场地",exact:true}).click();
    const venueEditor = page.getByRole("dialog",{name:"维护场地",exact:true});
    await expect(venueEditor.getByText("业务介绍与补充信息（选填）",{exact:true})).toHaveCount(0);
    await expect(venueEditor.getByRole("button",{name:/围桌式/})).toBeVisible();
    await page.keyboard.press("Escape"); await expect(venueEditor).toBeHidden();
    checks.push("venue editor omits empty business introduction section and retains layout controls");
    await page.goto(base + "/resources"); await settle(page);
    const resourceCount = await page.locator(".resource-card").count();
    facts.resources = resourceCount;
    if (resourceCount) {
      const trigger = page.locator(".resource-card").first().getByRole("button", { name: /^查看.+详情$/ });
      await trigger.click(); const drawer = page.locator(".resource-detail-drawer");
      await expect(drawer).toBeVisible(); await expect(drawer).toHaveClass(/rtl/); await page.waitForTimeout(400);
      const bounds = await drawer.boundingBox(), viewport = page.viewportSize();
      if (Math.abs(bounds.x + bounds.width - viewport.width) > 2) throw Error("resource drawer is not anchored right");
      await capture(page, "resource-drawer-1440"); await page.getByRole("button", { name: "关闭详情", exact: true }).click(); await expect(drawer).toHaveCount(0); await expect(trigger).toBeFocused();
      checks.push("resource right-side detail drawer and restored focus");
    } else skipped.push("resource live drawer: no resources in current local database; fixture E2E covers drawer");

    await page.goto(base + "/"); await page.getByRole("button", { name: "搜索工作空间", exact: true }).click();
    await page.getByRole("textbox", { name: "项目名称、编号或资源名称" }).fill(""); await page.getByRole("button", { name: "搜索", exact: true }).click();
    await expect(page.locator(".workspace-search-results a").first()).toBeVisible(); await capture(page, "workspace-search"); await page.keyboard.press("Escape"); checks.push("authorized workspace search");
    await page.setViewportSize({ width: 390, height: 844 });
    for (const [name, route] of routes) {
      await page.goto(base + route); await page.locator("h1").first().waitFor(); await capture(page, name + "-390"); checks.push(name + " mobile");
    }
    await page.goto(base + "/"); await page.getByRole("button", { name: "打开导航", exact: true }).click();
    await expect(page.getByRole("link", { name: "项目类型", exact: true }).last()).toBeVisible(); checks.push("mobile navigation");
    if (errors.length) throw Error(errors.join("; "));
    console.log(JSON.stringify({ passed: checks.length, skipped, facts, errors, screenshots: output }));
  } catch (error) {
    failure = error.message;
    if (page) await page.screenshot({ path: path.join(output, "live-smoke-failure.png"), fullPage: true }).catch(() => {});
    throw error;
  } finally {
    fs.writeFileSync(path.join(output, "live-smoke.json"), JSON.stringify({ checks, skipped, facts, errors, failure, date: new Date().toISOString() }, null, 2));
    await browser.close();
  }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
