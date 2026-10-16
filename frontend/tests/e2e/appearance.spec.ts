import { expect, test, type Page } from "@playwright/test";

// 所有员工、项目与请求均使用隔离夹具，外观验收不读取或变更本机真实业务数据。
const baseUser = { id: "appearance-employee-a", username: "appearance-test", displayName: "外观验收", departmentId: "appearance-dept", roles: ["PROJECT_MEMBER"], permissions: ["workspace:view", "project:read"], passwordChangeRequired: false };
const projectType = { id: "appearance-type", code: "APPEARANCE", name: "外观验收项目类型", description: "浏览器隔离测试", modules: [] };
const definition = { modules: [], stages: [], milestones: [], tasks: [], indicators: [], materials: [], executionTypes: [], confirmationRole: "DEPARTMENT_MANAGER" };
const project = { id: "appearance-project", code: "TEST-APPEARANCE", typeId: projectType.id, name: "外观切换后的项目", departmentId: baseUser.departmentId, departmentName: "验收部门", managerId: baseUser.id, managerName: baseUser.displayName, serviceUnit: "", region: "", targetAudience: "", objective: "", startDate: null, endDate: null, status: "DRAFT", revision: 0, executionInitialized: false, enabledModules: [], canManage: true, members: [], confirmerId: null, confirmerName: null, confirmedBy: null, confirmedAt: null, createdAt: "2026-10-16T01:00:00Z", updatedAt: "2026-10-16T01:00:00Z", snapshot: { source: "TYPE", typeId: projectType.id, typeCode: projectType.code, typeName: projectType.name, description: "", definition } };
const envelope = (data: unknown) => ({ code: "OK", message: "成功", data, requestId: "appearance-browser-test" });
const emptyPage = { items: [], page: 0, total: 0 };

async function prepare(page: Page, account: () => typeof baseUser = () => baseUser) {
  await page.route("**/api/v1/**", route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/v1/auth/me") return route.fulfill({ json: envelope(account()) });
    if (path === "/api/v1/auth/csrf") return route.fulfill({ json: envelope({ headerName: "X-XSRF-TOKEN", parameterName: "_csrf", token: "appearance-test-csrf" }) });
    if (path.endsWith("/projects/catalog")) return route.fulfill({ json: envelope({ types: [projectType], versions: [] }) });
    if (path.endsWith("/projects/options")) return route.fulfill({ json: envelope({ employees: [{ id: baseUser.id, displayName: baseUser.displayName, departmentId: baseUser.departmentId, canManage: true }], departments: [{ id: baseUser.departmentId, name: "验收部门" }], administrator: false, employeeId: baseUser.id, departmentId: baseUser.departmentId }) });
    if (path.endsWith("/notices")) return route.fulfill({ json: envelope({ counts: [], todos: emptyPage }) });
    if (path.endsWith("/reports")) return route.fulfill({ json: envelope({ summary: {}, groups: [] }) });
    if (path.endsWith("/execution-overview")) return route.fulfill({ json: envelope({ counts: [], risks: emptyPage }) });
    if (path.endsWith("/confirmation")) return route.fulfill({ json: envelope({ canConfirm: false, confirmers: [] }) });
    if (path.endsWith("/projects/appearance-project")) return route.fulfill({ json: envelope(project) });
    if (path === "/api/v1/projects" || path.endsWith("/work")) return route.fulfill({ json: envelope(emptyPage) });
    return route.fulfill({ status: 404, json: { code: "TEST_ROUTE_MISSING" } });
  });
}

async function chooseAppearance(page: Page, name: "简约外观" | "经典外观") {
  await page.getByRole("radio", { name, exact: true }).check();
  await expect(page.getByRole("status").filter({ hasText: "当前使用" })).toContainText(name.slice(0, 2));
}

/** 验证用户可见的即时变化、刷新及账号往返，而非只检查本地存储写入。 */
test("appearance switches immediately persists per employee and supports keyboard controls", async ({ page }) => {
  let account = baseUser;
  await prepare(page, () => account);
  const writes: string[] = [];
  page.on("request", request => { if (request.url().includes("/api/v1/") && !["GET", "HEAD", "OPTIONS"].includes(request.method())) writes.push(request.url()); });
  await page.goto("/settings");
  await expect(page.locator("html")).toHaveAttribute("data-appearance", "linear");
  const linear = page.getByRole("radio", { name: "简约外观", exact: true });
  const classic = page.getByRole("radio", { name: "经典外观", exact: true });
  await expect(linear).toBeChecked();
  const currentSection = page.getByRole("navigation", { name: "设置分类" }).getByRole("link", { name: "外观", exact: true });
  const linearColor = await currentSection.evaluate(element => getComputedStyle(element).color);
  await linear.focus(); await page.keyboard.press("ArrowRight");
  await expect(classic).toBeFocused(); await expect(classic).toBeChecked();
  await expect(page.locator("html")).toHaveAttribute("data-appearance", "classic");
  await expect.poll(() => currentSection.evaluate(element => getComputedStyle(element).color)).not.toBe(linearColor);
  await page.keyboard.press("ArrowLeft"); await expect(linear).toBeFocused(); await expect(linear).toBeChecked();
  await chooseAppearance(page, "经典外观");
  await page.reload(); await expect(classic).toBeChecked();
  account = { ...baseUser, id: "appearance-employee-b" };
  await page.reload(); await expect(linear).toBeChecked();
  account = baseUser; await page.reload(); await expect(classic).toBeChecked();
  // 普通员工可设置自己的外观，但不能通过设置中心获得系统管理入口。
  const settingsNav = page.getByRole("navigation", { name: "设置分类" });
  for (const name of ["组织与权限", "项目类型", "审计记录", "回收站"]) await expect(settingsNav.getByRole("link", { name, exact: true })).toHaveCount(0);
  await expect(settingsNav.getByRole("link", { name: "账号与密码", exact: true })).toBeVisible();
  expect(writes).toEqual([]);
});

// 同一次页面访问分别切换两种外观，检查真实页面边界及导航可达性，避免只测主题标记。
for (const width of [320, 768, 1024, 1440]) test(`both appearances and settings navigation fit ${width}px`, async ({ page }, info) => {
  await page.setViewportSize({ width, height: 960 }); await prepare(page);
  const errors: string[] = []; page.on("pageerror", error => errors.push(error.message));
  await page.goto("/projects");
  if (width <= 760) {
    await page.getByRole("button", { name: "打开导航", exact: true }).click();
    await page.getByRole("navigation", { name: "移动端导航" }).getByRole("link", { name: "系统设置", exact: true }).click();
  } else await page.locator(".sidebar-system").getByRole("link", { name: "系统设置", exact: true }).click();
  await expect(page).toHaveURL(/\/settings$/);
  for (const name of ["简约外观", "经典外观"] as const) {
    await chooseAppearance(page, name);
    await expect(page.getByRole("heading", { name: "外观", exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath(`settings-${width}-${name === "简约外观" ? "linear" : "classic"}.png`), fullPage: true, animations: "disabled" });
  }
  expect(errors).toEqual([]);
});

/** 传送到 body 的创建弹窗应跟随个人外观，业务字段与 CSRF 契约保持原样。 */
for (const name of ["简约外观", "经典外观"] as const) test(`project creation uses ${name} without altering payload or CSRF`, async ({ page }, info) => {
  await prepare(page, () => ({ ...baseUser, permissions: [...baseUser.permissions, "project:manage"] }));
  const sent: { data: unknown; csrf: string | undefined }[] = [];
  await page.route("**/api/v1/projects", route => {
    if (route.request().method() !== "POST") return route.fallback();
    sent.push({ data: route.request().postDataJSON(), csrf: route.request().headers()["x-xsrf-token"] });
    return route.fulfill({ json: envelope(project.id) });
  });
  await page.goto("/settings"); await chooseAppearance(page, name);
  await page.goto("/projects"); await page.getByRole("button", { name: "新建项目", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "新建项目", exact: true });
  await expect(dialog).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-appearance", name === "简约外观" ? "linear" : "classic");
  // 弹窗经由 body 传送后仍保留可读标题与完整输入，视觉细节由全站截图审阅。
  await expect(dialog.locator(".el-dialog__title")).toHaveText("新建项目");
  await dialog.getByRole("button", { name: projectType.name, exact: true }).click();
  await dialog.getByLabel("项目名称", { exact: true }).fill(project.name);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath(`creation-${name === "简约外观" ? "linear" : "classic"}.png`), fullPage: true, animations: "disabled" });
  await dialog.getByRole("button", { name: "创建项目", exact: true }).click();
  await expect(page).toHaveURL(/\/projects\/appearance-project/);
  expect(sent).toEqual([{ csrf: "appearance-test-csrf", data: { code: "", typeId: projectType.id, details: { name: project.name, departmentId: baseUser.departmentId, managerId: baseUser.id, serviceUnit: "", region: "", targetAudience: "", objective: "", startDate: null, endDate: null } } }]);
  await expect(page.getByRole("heading", { name: project.name, exact: true })).toBeVisible();
});


// 个人主题不改变公众报名和独立赛事播放，返回员工设置时仍恢复原选择。
test("public pages keep their own design without overwriting the employee appearance",async({page})=>{
  await prepare(page,()=>({...baseUser,permissions:[...baseUser.permissions,"race:read"]}));
  await page.goto("/settings");await chooseAppearance(page,"简约外观");
  for(const path of ["/registration/appearance-public","/race-display/appearance-screen"]){
    await page.goto(path);await expect(page.locator("html")).toHaveAttribute("data-appearance","classic");
    await expect(page.locator(".workspace-shell")).toHaveCount(0);
    expect(await page.locator("body").evaluate(el=>getComputedStyle(el).getPropertyValue("--rs-primary").trim())).toBe("#1267a7");
  }
  await page.goto("/settings");await expect(page.getByRole("radio",{name:"简约外观",exact:true})).toBeChecked();
});
