import { expect, test, type Page } from "@playwright/test";

// 所有员工、项目与请求均使用隔离夹具，外观验收不读取或变更本机真实业务数据。
const baseUser = { id: "appearance-employee-a", username: "appearance-test", displayName: "外观验收", departmentId: "appearance-dept", roles: ["PROJECT_MEMBER"], permissions: ["workspace:view", "project:read"], passwordChangeRequired: false };
const projectType = { id: "appearance-type", code: "APPEARANCE", name: "外观验收项目类型", description: "浏览器隔离测试", modules: [] };
const definition = { modules: [], stages: [], milestones: [], tasks: [], indicators: [], materials: [], executionTypes: [], confirmationRole: "DEPARTMENT_MANAGER" };
const project = { id: "appearance-project", code: "TEST-APPEARANCE", typeId: projectType.id, name: "统一外观下的项目", departmentId: baseUser.departmentId, departmentName: "验收部门", managerId: baseUser.id, managerName: baseUser.displayName, serviceUnit: "", region: "", targetAudience: "", objective: "", startDate: null, endDate: null, status: "DRAFT", revision: 0, executionInitialized: false, enabledModules: [], canManage: true, members: [], confirmerId: null, confirmerName: null, confirmedBy: null, confirmedAt: null, createdAt: "2026-10-16T01:00:00Z", updatedAt: "2026-10-16T01:00:00Z", snapshot: { source: "TYPE", typeId: projectType.id, typeCode: projectType.code, typeName: projectType.name, description: "", definition } };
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

/** 两种外观按账号持久化；刷新、账号往返和手填设置地址均保持原授权边界。 */
test("appearance switches persist per employee without expanding permissions", async ({ page }) => {
  let account = baseUser;
  await prepare(page, () => account);
  await page.addInitScript(id => {
    const key = `runshang.appearance.v1:${id}`;
    if (!localStorage.getItem(key)) localStorage.setItem(key, "classic");
  }, baseUser.id);
  const writes: string[] = [];
  page.on("request", request => { if (request.url().includes("/api/v1/") && !["GET", "HEAD", "OPTIONS"].includes(request.method())) writes.push(request.url()); });
  await page.goto("/settings");
  await expect(page.locator("html")).toHaveAttribute("data-appearance", "classic");
  await expect(page.locator('.appearance-preview[data-preview="vercel"]')).toBeVisible();
  await expect(page.getByRole("radio")).toHaveCount(2);
  await expect(page.getByRole("radio", { name: "原系统", exact: true })).toBeChecked();
  await page.getByRole("radio", { name: "简约黑白", exact: true }).check();
  await expect(page.locator("html")).toHaveAttribute("data-appearance", "vercel");
  await page.reload(); await expect(page.locator("html")).toHaveAttribute("data-appearance", "vercel");
  await page.getByRole("radio", { name: "原系统", exact: true }).check();
  await page.reload(); await expect(page.locator("html")).toHaveAttribute("data-appearance", "classic");
  account = { ...baseUser, id: "appearance-employee-b" };
  await page.reload(); await expect(page.locator("html")).toHaveAttribute("data-appearance", "vercel");
  account = baseUser; await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-appearance", "classic");
  // 切换个人外观不会新增管理入口，也不会让普通员工访问组织管理路由。
  const settingsNav = page.getByRole("navigation", { name: "设置分类" });
  for (const name of ["系统管理", "组织与权限", "项目类型", "审计记录", "回收站"]) await expect(settingsNav.getByRole("link", { name, exact: true })).toHaveCount(0);
  await expect(settingsNav.getByRole("link", { name: "账号与密码", exact: true })).toBeVisible();
  await page.goto("/settings?section=management");
  await expect(page.getByText("当前账号没有可管理的系统配置。", { exact: true })).toBeVisible();
  await expect(page.locator(".settings-management a")).toHaveCount(0);
  await page.goto("/admin/identity"); await expect(page).toHaveURL(/\/forbidden$/);
  expect(writes).toEqual([]);
});

// 只验证手机和桌面两个边界：从工作区进入设置、切换分类后仍有返回出口。
for (const width of [320, 1440]) test(`unified settings navigation fits ${width}px`, async ({ page }, info) => {
  await page.setViewportSize({ width, height: 960 }); await prepare(page);
  const errors: string[] = []; page.on("pageerror", error => errors.push(error.message));
  await page.goto("/projects");
  // 桌面和移动端统一从账号菜单进入设置，导航目录不再重复放置个人入口。
  await page.getByRole("button", { name: "账号菜单", exact: true }).click();
  await page.getByRole("menuitem", { name: "系统设置", exact: true }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.locator("html")).toHaveAttribute("data-appearance", "vercel");
  await expect(page.getByRole("heading", { name: "外观", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath(`settings-vercel-${width}.png`), fullPage: true, animations: "disabled" });
  const settingsNav = page.getByRole("navigation", { name: "设置分类" });
  await settingsNav.getByRole("link", { name: "账号与密码", exact: true }).click();
  await expect(page).toHaveURL(/\/settings\/security$/);
  await expect(page.getByRole("heading", { name: "账号与密码", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("link", { name: "返回外观设置", exact: true }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(settingsNav.getByRole("link", { name: "外观", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("link", { name: "返回工作空间", exact: true })).toHaveAttribute("href", "/");
  expect(errors).toEqual([]);
});

/** 传送到 body 的创建弹窗仍应用统一外观，业务字段与 CSRF 契约保持原样。 */
test("project creation uses unified appearance without altering payload or CSRF", async ({ page }, info) => {
  await prepare(page, () => ({ ...baseUser, permissions: [...baseUser.permissions, "project:manage"] }));
  const sent: { data: unknown; csrf: string | undefined }[] = [];
  await page.route("**/api/v1/projects", route => {
    if (route.request().method() !== "POST") return route.fallback();
    sent.push({ data: route.request().postDataJSON(), csrf: route.request().headers()["x-xsrf-token"] });
    return route.fulfill({ json: envelope(project.id) });
  });
  await page.goto("/projects"); await page.getByRole("button", { name: "新建项目", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "新建项目", exact: true });
  await expect(dialog).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-appearance", "vercel");
  // 弹窗经由 body 传送后仍保留可读标题与完整输入，视觉细节由全站截图审阅。
  await expect(dialog.locator(".el-dialog__title")).toHaveText("新建项目");
  await dialog.getByRole("button", { name: projectType.name, exact: true }).click();
  await dialog.getByLabel("项目名称", { exact: true }).fill(project.name);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("creation-vercel.png"), fullPage: true, animations: "disabled" });
  await dialog.getByRole("button", { name: "创建项目", exact: true }).click();
  await expect(page).toHaveURL(/\/projects\/appearance-project/);
  expect(sent).toEqual([{ csrf: "appearance-test-csrf", data: { code: "", typeId: projectType.id, details: { name: project.name, departmentId: baseUser.departmentId, managerId: baseUser.id, serviceUnit: "", region: "", targetAudience: "", objective: "", startDate: null, endDate: null } } }]);
  await expect(page.getByRole("heading", { name: project.name, exact: true })).toBeVisible();
});


// 公开报名统一改版，只有独立播放页保留原舞台；往返页面不得将经典标记泄漏回管理端。
test("public registration uses unified appearance while the independent race stage stays classic", async ({ page }) => {
  await prepare(page, () => ({ ...baseUser, permissions: [...baseUser.permissions, "race:read"] }));
  await page.route("**/api/v1/public/registrations/appearance-public", route => route.fulfill({ json: envelope({ name: "外观验收活动", startsAt: "2026-10-20T01:00:00Z", endsAt: "2026-10-20T04:00:00Z", region: "验收地区", deadline: "2026-10-19T12:00:00Z", accepting: true, wechatEnabled: false, wechatConfigured: false, wechatIdentified: false }) }));
  await page.route("**/api/v1/races/appearance-screen", route => route.fulfill({ json: envelope({ id: "appearance-screen", name: "外观验收赛事", revision: 0, canManage: false, state: { phase: "ROUND2", teams: [], finalists: [], finishers: [], leftBackground: null, rightBackground: null, reducedMotion: false } }) }));
  await page.goto("/registration/appearance-public");
  await expect(page.getByRole("heading", { name: "外观验收活动", exact: true })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-appearance", "vercel");
  await expect(page.locator(".workspace-shell")).toHaveCount(0);
  await page.goto("/race-display/appearance-screen");
  await expect(page.getByRole("button", { name: "全屏播放", exact: true })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-appearance", "classic");
  await expect(page.locator(".workspace-shell")).toHaveCount(0);
  await page.goto("/settings");
  await expect(page.locator("html")).toHaveAttribute("data-appearance", "vercel");
  await expect(page.getByRole("radio", { name: "简约黑白", exact: true })).toBeChecked();
});
