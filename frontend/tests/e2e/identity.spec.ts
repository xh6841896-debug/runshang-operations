import { chooseOption } from '../fixtures/select-option';
import { expect, test, type Page } from "../fixtures/isolated-test";

// 固定数据只用于浏览器交互验证；真实授权、事务和滑动凭证重放由后端容器测试覆盖。
const department = { id: "dept-1", code: "OPS", name: "项目运营部", parentId: null, managerEmployeeId: null, status: "ACTIVE", sortOrder: 0, revision: 1 };
const permissions = [{ id: "permission-1", code: "workspace:view", description: "访问内部工作空间" }, { id: "permission-2", code: "identity:manage", description: "管理员工、角色与授权" }];
const roles = [{ id: "role-admin", code: "SYSTEM_ADMIN", name: "系统管理员", description: "内部组织与身份管理", systemRole: true, importantRole: true, status: "ACTIVE", revision: 1, permissionIds: ["permission-1", "permission-2"] }, { id: "role-member", code: "PROJECT_MEMBER", name: "项目成员", description: "参与项目工作", systemRole: true, importantRole: false, status: "ACTIVE", revision: 1, permissionIds: ["permission-1"] }];
const employee = { id: "employee-admin", username: "internal-admin", displayName: "林管理员", departmentId: "dept-1", roleIds: ["role-admin"], status: "ACTIVE", revision: 1, passwordChangeRequired: false, mfaEnrolled: true };
const user = { id: "employee-admin", username: "internal-admin", displayName: "林管理员", departmentId: "dept-1", roles: ["SYSTEM_ADMIN"], permissions: ["workspace:view", "identity:manage"], mfaRequired: true, passwordChangeRequired: false };
const overview = { departments: [department], employees: [employee], roles, permissions };
const envelope = (data: unknown, code = "OK", message = "操作成功") => ({ code, message, data, requestId: "browser-test-request", timestamp: new Date().toISOString() });

async function prepare(page: Page, options: { forcedPassword?: boolean; permissions?: string[] } = {}) {
  await page.route("**/api/v1/auth/me", route => route.fulfill({ json: envelope({ ...user, ...options, passwordChangeRequired: options.forcedPassword ?? false }) }));
  await page.route("**/api/v1/auth/csrf", route => route.fulfill({ json: envelope({ headerName: "X-XSRF-TOKEN", parameterName: "_csrf", token: "browser-csrf" }) }));
  await page.route("**/api/v1/admin/identity", route => route.fulfill({ json: envelope(overview) }));
  // 权限调整必须先经过服务端预览，夹具只隔离传输，不能跳过确认前的真实请求。
  await page.route("**/api/v1/admin/identity/permission-preview", route => route.fulfill({json:envelope({readableProjects:0,manageableProjects:0,roles:[],projects:[],operations:[]})}));
}

// 四种要求宽度均校验页面与表单；只保存无真实员工数据的测试截图。
for (const width of [320, 768, 1024, 1440]) {
  test(`identity layout and editor remain accessible at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 960 }); await prepare(page);
    const errors: string[] = []; page.on("pageerror", error => errors.push(error.message));
    await page.goto("/admin/identity");
    await expect(page.getByRole("heading", { name: "用户管理", exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`identity-${width}.png`), fullPage: true, animations: "disabled" });
    await page.getByRole("button", { name: "新建员工", exact: true }).click();
    const dialog = page.getByRole("dialog"); await expect(dialog).toBeVisible();
    await dialog.getByLabel("姓名", { exact: true }).fill("陈新员工");
    await page.keyboard.press("Tab");
    await expect(dialog.getByLabel(/^内部账号/)).toBeFocused();
    expect(await dialog.evaluate(element => element.getBoundingClientRect().width <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`identity-editor-${width}.png`), fullPage: true, animations: "disabled" });
    await page.keyboard.press("Escape"); await page.getByRole("button",{name:"放弃修改",exact:true}).click(); await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: "新建员工", exact: true })).toBeFocused();
    expect(errors).toEqual([]);
  });
}

test("employee creation requires confirmation and submits precise fields with CSRF", async ({ page }) => {
  await prepare(page); let submitted: Record<string, unknown> | undefined;
  await page.route("**/api/v1/admin/identity/employees", async route => {
    submitted = route.request().postDataJSON() as Record<string, unknown>;
    expect(route.request().headers()["x-xsrf-token"]).toBe("browser-csrf");
    await route.fulfill({ json: envelope("new-employee") });
  });
  await page.goto("/admin/identity"); await page.getByRole("button", { name: "新建员工", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("姓名", { exact: true }).fill("陈新员工");
  await dialog.getByLabel(/^内部账号/).fill("employee-new");
  await chooseOption(dialog.getByRole("combobox", { name: "所属部门", exact: true }), "dept-1");
  // 八字符密码可提交，强度按组合实时变化，不给弱密码额外增加提交限制。
  await expect(dialog.getByLabel(/^临时密码/)).toHaveAttribute("minlength", "8");
  await dialog.getByLabel(/^临时密码/).fill("12345678");
  await expect(dialog.getByRole("status")).toHaveText("强度：弱");
  await dialog.getByLabel(/^临时密码/).fill("Abcdef12");
  await expect(dialog.getByRole("status")).toHaveText("强度：中");
  await dialog.getByLabel(/^临时密码/).fill("Abcdef1!");
  await expect(dialog.getByRole("status")).toHaveText("强度：强");
  await dialog.getByLabel("项目成员", { exact: true }).check();
  await dialog.getByRole("button", { name: "检查并保存" }).click(); expect(submitted).toBeUndefined();
  await dialog.getByRole("button", { name: "确认保存" }).click();
  await expect(dialog).toBeHidden();
  expect(submitted).toMatchObject({ username: "employee-new", displayName: "陈新员工", departmentId: "dept-1", roleIds: ["role-member"], reason: "", status: "ACTIVE" });
  expect(submitted).not.toHaveProperty("permissionIds");
  // 成功反馈已统一移到全局浮层；仍验证提交后的可见反馈，避免依赖旧的页内状态节点。
  await expect(page.locator(".operation-toast")).toContainText("已保存。");
});

test("stale department edit preserves form and displays a conflict", async ({ page }) => {
  await prepare(page);
  await page.route("**/api/v1/admin/identity/departments/dept-1", route => route.fulfill({ status: 409, json: envelope(null, "STALE_REVISION", "记录已被更新，请刷新后重新编辑") }));
  await page.goto("/admin/identity"); await page.goto("/admin/departments");
  await page.getByRole("button", { name: "编辑项目运营部" }).click();
  const dialog = page.getByRole("dialog"); await dialog.getByLabel("部门名称", { exact: true }).fill("新部门名称");
  await dialog.getByRole("button", { name: "检查并保存" }).click(); await dialog.getByRole("button", { name: "确认保存" }).click();
  await expect(dialog.locator('p[role="alert"]')).toHaveText("记录已被更新，请刷新后重新编辑");
  await expect(dialog.locator('p[role="alert"]')).toBeFocused();
  await expect(dialog.getByLabel("部门名称", { exact: true })).toHaveValue("新部门名称");
});

test("identity supports loading, retry, empty results and backend denial", async ({ page }) => {
  await prepare(page); let finish: (() => void) | undefined;
  const blocked = new Promise<void>(resolve => { finish = resolve; });
  await page.route("**/api/v1/admin/identity", async route => { await blocked; await route.fulfill({ status: 503, json: envelope(null, "UNAVAILABLE", "服务暂不可用") }); });
  await page.goto("/admin/identity"); await expect(page.getByRole("heading", { name: "正在读取组织信息" })).toBeVisible();
  finish?.(); await expect(page.getByRole("heading", { name: "加载失败", exact: true })).toBeVisible();
  await page.route("**/api/v1/admin/identity", route => route.fulfill({ json: envelope(overview) }));
  await page.getByRole("button", { name: "重新加载" }).click();
  await page.getByLabel("查找员工", { exact: true }).fill("不存在的员工");
  await expect(page.getByRole("heading", { name: "暂无符合条件的员工" })).toBeVisible();
  await page.route("**/api/v1/admin/identity", route => route.fulfill({ status: 403, json: envelope(null, "ACCESS_DENIED", "当前账号无权执行此操作") }));
  await page.getByRole("button", { name: "刷新", exact: true }).click();
  await expect(page.getByRole("heading", { name: "无身份管理权限" })).toBeVisible();
});

test("temporary password redirects directly to personal security", async ({ page }) => {
  await prepare(page, { forcedPassword: true }); await page.goto("/admin/identity");
  await expect(page).toHaveURL(/\/account\/security$/);
  await expect(page.getByRole("status")).toContainText("请先更换临时密码");
  await page.getByLabel("当前密码", { exact: true }).fill("Temporary-test-password-2026");
  await page.getByLabel(/^新密码/).fill("Personal-password-2026");
  await page.getByLabel("确认新密码", { exact: true }).fill("Different-password-2026");
  await page.getByRole("button", { name: "保存并重新登录" }).click();
  await expect(page.locator('.field-error-message[role="alert"]')).toHaveText("两次输入的新密码不一致。");
});

// 高风险动作仍核对员工与影响；密码与日常原因不会重复出现在确认页面。
test("employee security action keeps confirmation while allowing an empty reason", async ({ page }) => {
  await prepare(page);
  const member = { ...employee, id: "employee-member", username: "internal-member", displayName: "陈成员", roleIds: ["role-member"], revision: 7 };
  await page.route("**/api/v1/admin/identity", route => route.fulfill({ json: envelope({ ...overview, employees: [employee, member] }) }));
  let submitted: unknown;
  await page.route("**/api/v1/admin/identity/employees/employee-member/sessions/revoke", route => { submitted = route.request().postDataJSON(); return route.fulfill({ json: envelope(null) }); });
  await page.goto("/admin/identity"); await page.locator(".employee-row").filter({ hasText: "陈成员" }).getByRole("button", { name: "陈成员的账号操作" }).click(); await page.getByRole("button", { name: "撤销登录会话",exact:true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("陈成员（internal-member）");
  await expect(dialog.getByRole("button", { name: "确认撤销会话" })).toBeDisabled();
  await expect(dialog.getByLabel("操作原因（选填）", { exact: true })).toHaveCount(0);
  await dialog.getByLabel("我已核对员工身份及本次操作的影响").check();
  await dialog.getByRole("button", { name: "确认撤销会话" }).click();
  await expect(dialog).toBeHidden();
  expect(submitted).toEqual({ revision: 7, reason: "" });
});

test("batch employee creation parses pasted rows without changing passwords", async ({ page }) => {
  await prepare(page); let submitted: { employees: { initialPassword: string }[] } | undefined;
  await page.route("**/api/v1/admin/identity/employees/batch", route => { submitted = route.request().postDataJSON(); return route.fulfill({ json: envelope(["employee-one", "employee-two"]) }); });
  await page.goto("/admin/identity"); await page.getByRole("button", { name: "批量创建", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await chooseOption(dialog.getByRole("combobox", { name: "统一所属部门" }), "dept-1");
  await chooseOption(dialog.getByRole("combobox", { name: "初始角色" }), "role-member");
  await dialog.getByLabel("员工数据", { exact: true }).fill("employee-one\t陈一\tTemporary-test-password-1\nemployee-two\t陈二\t Temporary-test-password-2 ");
  await dialog.getByLabel("已核对名单均为内部员工、部门及初始角色正确").check();
  await dialog.getByRole("button", { name: "确认批量创建" }).click(); await expect(dialog).toBeHidden();
  expect(submitted?.employees).toHaveLength(2);
  expect(submitted?.employees[1]?.initialPassword).toBe(" Temporary-test-password-2 ");
});

test("custom role editor excludes identity administration and submits chosen permissions", async ({ page }) => {
  await prepare(page); let submitted: unknown;
  await page.route("**/api/v1/admin/identity/roles", route => { submitted = route.request().postDataJSON(); return route.fulfill({ json: envelope("custom-role") }); });
  await page.goto("/admin/identity"); await page.goto("/admin/roles"); await page.getByRole("button", { name: "新建角色", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("管理员工、角色与授权")).toHaveCount(0);
  await dialog.getByLabel("角色名称", { exact: true }).fill("业务协调员");
  await dialog.getByRole('button',{name:'调整具体操作',exact:true}).click();
  await dialog.getByLabel(/^角色编码/).fill("BUSINESS_COORDINATOR");
  await dialog.getByLabel("访问内部工作空间", { exact: true }).check();
  await dialog.getByRole("button", { name: "检查并保存" }).click(); await dialog.getByRole("button", { name: "确认保存" }).click();
  await expect(dialog).toBeHidden(); expect(submitted).toMatchObject({ code: "BUSINESS_COORDINATOR", permissionIds: ["permission-1"], status: "ACTIVE" });
});

// 任意业务接口确认旧会话失效后应统一退出，而不是继续保留管理员菜单。
test("revoked sessions redirect to login on protected API failure", async ({ page }) => {
  await prepare(page); await page.goto("/admin/identity");
  await expect(page.getByRole("heading", { name: "用户管理", exact: true })).toBeVisible();
  await page.route("**/api/v1/admin/identity/audit?page=0", route => route.fulfill({ status: 401, json: envelope(null, "SESSION_REVOKED", "账号安全状态已变化，请重新登录") }));
  await page.goto("/admin/logs");
  await expect(page).toHaveURL(/\/login\?reason=expired&redirect=\/admin\/logs$/);
  await expect(page.getByRole("status")).toContainText("登录已过期");
});


// 部门筛选按设计稿包含下级；两种名单视图共用同一组筛选结果，不能造成管理对象遗漏。
test("organization tree includes descendants and employee table and cards preserve filters", async ({ page }, testInfo) => {
  await prepare(page);
  const child = { ...department, id: "dept-child", name: "培训服务组", code: "TRAINING", parentId: department.id, sortOrder: 1 };
  const member = { ...employee, id: "employee-child", username: "training-member", displayName: "陈培训", departmentId: child.id, roleIds: ["role-member"], status: "DISABLED" };
  await page.route("**/api/v1/admin/identity", route => route.fulfill({ json: envelope({ ...overview, departments: [department, child], employees: [employee, member] }) }));
  await page.goto("/admin/identity");
  const tree = page.getByRole("navigation", { name: "部门层级" });
  await tree.getByRole("button", { name: /^项目运营部/ }).click();
  await expect(page.locator(".employee-row")).toHaveCount(2);
  await chooseOption(page.getByRole("combobox", { name: "账号状态", exact: true }), "DISABLED");
  await expect(page.locator(".employee-row")).toHaveCount(1);
  await expect(page.locator(".employee-row")).toContainText("陈培训");
  await page.getByRole("button", { name: "卡片视图", exact: true }).click();
  await expect(page.locator(".team-card")).toHaveCount(1);
  await expect(page.locator(".team-card")).toContainText("停用");
  await page.getByRole("button", { name: "表格视图", exact: true }).click();
  await expect(page.locator(".org-employee-table")).toBeVisible();
  await page.getByRole("button", { name: "清除", exact: true }).click();
  await expect(page.locator(".employee-row")).toHaveCount(2);
  await page.screenshot({ path: testInfo.outputPath("organization-table.png"), fullPage: true, animations: "disabled" });
  await page.goto("/admin/departments");
  await expect(page.getByRole("region", { name: "部门层级，可横向滚动" })).toContainText("上级：项目运营部");
  await page.screenshot({ path: testInfo.outputPath("organization-departments.png"), fullPage: true, animations: "disabled" });
});

// 权限面板展示真实授权；预设角色可编辑权限，稳定编码保持只读以免改变服务端角色身份。
test("organization role detail displays actual grants and allows predefined role permission editing", async ({ page }, testInfo) => {
  await prepare(page);
  const custom = { ...roles[1], id: "role-custom", code: "OBSERVER", name: "业务观察员", systemRole: false };
  await page.route("**/api/v1/admin/identity", route => route.fulfill({ json: envelope({ ...overview, roles: [...roles, custom] }) }));
  await page.goto("/admin/identity");
  await page.goto("/admin/roles");
  const detail = page.locator(".org-role-detail");
  await page.locator('.org-role-list').getByRole('button',{name:/^业务观察员/}).click();
  await expect(detail.getByRole("heading", { name: "业务观察员", exact: true })).toBeVisible();
  await expect(detail.locator(".org-permission-row").filter({ hasText: "访问内部工作空间" })).toContainText("已授予");
  await expect(detail.locator(".org-permission-row").filter({ hasText: "管理员工、角色与授权" })).toContainText("未授予");
  await expect(detail.getByRole("button", { name: "编辑业务观察员", exact: true })).toBeVisible();
  await page.locator(".org-role-list").getByRole("button", { name: /^系统管理员/ }).click();
  await expect(detail.getByRole("heading", { name: "系统管理员", exact: true })).toBeVisible();
  await expect(detail).not.toContainText("预设保护");
  await expect(detail.getByRole("button", { name: "编辑系统管理员" })).toBeVisible();
  await expect(detail.locator(".org-permission-row").filter({ hasText: "管理员工、角色与授权" })).toContainText("已授予");
  await page.screenshot({ path: testInfo.outputPath("organization-role-permissions.png"), fullPage: true, animations: "disabled" });
  await detail.getByRole("button", { name: "编辑系统管理员" }).click();
  const dialog=page.getByRole("dialog");
  await dialog.getByRole('button',{name:'调整具体操作',exact:true}).click();
  await expect(dialog.getByRole("checkbox", { name: "管理员工、角色与授权" })).toBeChecked();
  await expect(dialog.getByLabel(/^角色编码/)).toBeDisabled();
});
