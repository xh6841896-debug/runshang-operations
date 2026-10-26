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

/** 旧黑白偏好不再生效，菜单只切换正文，不产生文档请求或重建设置卡片。 */
for (const width of [320,768,1440]) test(`settings navigation stays mounted at ${width}px`, async({page},info)=>{
  await prepare(page);await page.setViewportSize({width,height:960});
  await page.addInitScript(id=>localStorage.setItem(`runshang.appearance.v1:${id}`,'linear'),baseUser.id);
  await page.goto('/projects');await page.getByRole('button',{name:'账号菜单',exact:true}).click();await page.getByRole('menuitem',{name:'系统设置',exact:true}).click();
  await expect(page.locator('html')).toHaveAttribute('data-appearance','classic');
  await expect(page.getByRole('radio')).toHaveCount(0);
  await page.locator('.settings-card').evaluate(el=>el.setAttribute('data-stable-card','yes'));
  const documents:string[]=[];page.on('request',req=>{if(req.resourceType()==='document')documents.push(req.url());});
  const nav=page.getByRole('navigation',{name:'设置分类'});
  for(const name of ['账号与密码','工作台','通知偏好','工作习惯']) {
    await nav.getByRole('link',{name,exact:true}).click();
    await expect(page.locator('.settings-card')).toHaveAttribute('data-stable-card','yes');
    await expect(page.locator('.settings-section-heading').getByRole('heading',{name,exact:true})).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
  await page.getByLabel('默认每页条数',{exact:true}).selectOption('25');await page.getByLabel('表格信息密度',{exact:true}).selectOption('compact');
  await expect(page.locator('html')).toHaveAttribute('data-density','compact');
  expect(documents).toEqual([]);
  // 手动刷新单独验证保存；上面已确认菜单切换不会重新请求 HTML。
  await page.reload();await expect(page.getByLabel('默认每页条数',{exact:true})).toHaveValue('25');
  await page.screenshot({path:info.outputPath(`settings-classic-${width}.png`),fullPage:true,animations:'disabled'});
  await page.getByRole('link',{name:'关闭设置',exact:true}).click();await expect(page).toHaveURL(/\/projects$/);
});

test('ordinary employees cannot obtain management access through settings',async({page})=>{
  await prepare(page);const calls:string[]=[];page.on('request',req=>{if(req.url().includes('/api/v1/admin/'))calls.push(req.url());});
  for(const section of ['identity','audit','management']){await page.goto('/settings?section='+section);await expect(page.getByText('当前账号没有可管理的系统配置，请从左侧选择可用设置。',{exact:true})).toBeVisible();}
  expect(calls).toEqual([]);await page.goto('/admin/identity');await expect(page).toHaveURL(/\/forbidden$/);
});

test('administrator pages remain inside the settings card',async({page},info)=>{
  await prepare(page,()=>({...baseUser,roles:['SYSTEM_ADMIN'],permissions:[...baseUser.permissions,'identity:manage','project:manage','audit:read']}));
  await page.route('**/api/v1/admin/identity',route=>route.fulfill({json:envelope({departments:[],employees:[],roles:[],permissions:[]})}));
  await page.route('**/api/v1/admin/identity/audit?*',route=>route.fulfill({json:envelope([])}));
  await page.route('**/api/v1/recycle-bin?*',route=>route.fulfill({json:envelope(emptyPage)}));
  await page.goto('/settings?returnTo=%2Fprojects');const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  for(const width of [1440,768,320]){await page.setViewportSize({width,height:960});for(const name of ['组织与权限','回收站','审计记录']){
    await page.getByRole('navigation',{name:'设置分类'}).getByRole('link',{name,exact:true}).click();
    await expect(page.locator('.settings-content').getByRole('heading',{name,exact:true})).toHaveCount(1);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }}
  expect(errors).toEqual([]);await page.screenshot({path:info.outputPath('settings-management-mobile.png'),fullPage:true,animations:'disabled'});
});

/** 传送到 body 的创建弹窗仍应用原系统样式，业务字段与 CSRF 契约保持原样。 */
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
  await expect(page.locator("html")).toHaveAttribute("data-appearance", "classic");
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
