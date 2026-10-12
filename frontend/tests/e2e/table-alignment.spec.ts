import { expect, test, type Locator, type Page } from "@playwright/test";

// 用真实浏览器几何验证复合单元格与列起点；接口夹具仅限测试页面，不触碰服务器业务数据。
const envelope = (data: unknown) => ({ code: "OK", data });
const definition = { modules: [], stages: [], milestones: [], tasks: [], indicators: [], materials: [], executionTypes: [], confirmationRole: "SYSTEM_ADMIN" };
const project = { id: "project-alignment", code: "RS-2026-001", name: "欧盟CBAM碳关税企业合规应对专题辅导", departmentId: "dept-1", departmentName: "互联会展部", managerId: "employee-1", managerName: "陈建洪", status: "ACTIVE", revision: 0, region: "福建省 / 福州市 / 鼓楼区", startDate: "2026-10-10T09:00", endDate: "2026-10-10T17:30", progress: 35, canManage: true, executionInitialized: true, enabledModules: [], members: [], snapshot: { source: "TYPE", typeId: "type-1", typeCode: "SERVICE", typeName: "助力万企成长", templateName: "", version: 1, definition } };
async function prepare(page: Page) {
  await page.route("**/api/v1/auth/me", route => route.fulfill({ json: envelope({ id: "employee-1", username: "alignment-admin", displayName: "陈建洪", roles: ["SYSTEM_ADMIN"], permissions: ["workspace:view", "project:read", "project:manage", "identity:manage"], passwordChangeRequired: false }) }));
  await page.route("**/api/v1/auth/csrf", route => route.fulfill({ json: envelope({ headerName: "X-XSRF-TOKEN", token: "alignment-csrf" }) }));
  await page.route("**/api/v1/projects**", route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/catalog")) return route.fulfill({ json: envelope({ types: [], versions: [] }) });
    if (path.endsWith("/confirmation")) return route.fulfill({ json: envelope({ canConfirm: false, confirmers: [] }) });
    if (path.endsWith("/closure")) return route.fulfill({ json: envelope({ canConfirm: false, confirmers: [], risks: [] }) });
    if (path.endsWith("/project-alignment")) return route.fulfill({ json: envelope(project) });
    return route.fulfill({ json: envelope({ items: [project, { ...project, id: "project-long", name: "企业数字化转型与经营管理实践辅导".repeat(3), managerName: "本地管理员" }], total: 2, page: 0 }) });
  });
}
async function expectColumnStarts(table: Locator) {
  const columns = await table.evaluate(element => {
    const headers = Array.from(element.querySelectorAll("thead tr:first-child th"));
    const cells = Array.from(element.querySelectorAll("tbody tr:first-child td"));
    const start = (cell: Element) => cell.getBoundingClientRect().left + Number.parseFloat(getComputedStyle(cell).paddingLeft);
    return headers.map((header, index) => ({ header: start(header), cell: start(cells[index]!), align: getComputedStyle(cells[index]!).verticalAlign }));
  });
  for (const column of columns) {
    expect(Math.abs(column.header - column.cell)).toBeLessThanOrEqual(1);
    expect(column.align).toBe("middle");
  }
}
async function expectLocalScroll(page: Page, table: Locator) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  const region = table.locator("..");
  await expect(region).toHaveCSS("overflow-x", "auto");
  if (page.viewportSize()!.width < 720) {
    expect(await region.evaluate(element => element.scrollWidth > element.clientWidth)).toBe(true);
    await region.evaluate(element => { element.scrollLeft = element.scrollWidth; });
    await expectColumnStarts(table);
    await region.evaluate(element => { element.scrollLeft = 0; });
  }
}
async function center(locator: Locator) { const box = (await locator.boundingBox())!; return box.y + box.height / 2; }

test("项目主副文本共用起点且图标头像居中整个资料组", async ({ page }, info) => {
  await page.setViewportSize({ width: info.project.name === "chromium" ? 1440 : 390, height: 900 });
  await prepare(page); await page.goto("/projects");
  const table = page.getByRole("table", { name: "项目管理列表", exact: true });
  await expect(table.getByRole("link", { name: project.name, exact: true })).toBeVisible();
  await expectColumnStarts(table);
  // 验证可见标题文字而非仅验证 th/td 内边距，防止图标槽让正文文字看起来歪斜。
  const headingPairs = [[".project-name-heading", ".project-name-link"], [".project-region-heading", ".project-region>span"], [".project-owner-heading", ".owner-badge>span:last-child"]];
  for (const [heading, content] of headingPairs) expect(Math.abs((await table.locator(heading!).boundingBox())!.x - (await table.locator("tbody tr").first().locator(content!).boundingBox())!.x)).toBeLessThanOrEqual(1);
  for (const row of await table.locator("tbody tr").all()) {
    const copy = row.locator(".project-name-copy"), link = copy.locator("a"), code = copy.locator("small");
    expect(Math.abs((await link.boundingBox())!.x - (await code.boundingBox())!.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(await center(row.locator(".project-symbol")) - await center(copy))).toBeLessThanOrEqual(1);
    const owner = row.locator(".project-owner-cell"), name = owner.locator(".owner-badge > span:last-child"), department = owner.locator(".project-department");
    expect(Math.abs((await name.boundingBox())!.x - (await department.boundingBox())!.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(await center(owner.locator(".owner-avatar")) - await center(owner))).toBeLessThanOrEqual(1);
    expect(Math.abs(await center(copy) - await center(owner))).toBeLessThanOrEqual(1);
  }
  const first = table.locator("tbody tr").first();
  // 长标题限制两行以稳定行高；完整名称仍保留在链接标题和可访问名称中。
  for (const link of await table.locator(".project-name-link").all()) {
    expect((await link.boundingBox())!.height).toBeLessThanOrEqual(48);
    expect(await link.getAttribute("title")).toBe(await link.textContent());
  }
  await expect(first.locator(".project-date-cell")).toHaveCSS("white-space", "nowrap");
  await expectLocalScroll(page, table);
  await page.screenshot({ path: info.outputPath("project-table-aligned.png"), fullPage: true });
  // 名称仍是独立键盘链接；布局调整不牺牲正式详情入口与可见焦点。
  const link = first.getByRole("link", { name: project.name, exact: true }); await link.focus(); await expect(link).toBeFocused();
  await link.press("Enter"); await expect(page).toHaveURL(/\/projects\/project-alignment$/);
});

test("员工表格的头像资料与行内操作保持对应列起点", async ({ page }) => {
  await prepare(page);
  await page.route("**/api/v1/admin/identity", route => route.fulfill({ json: envelope({ departments: [{ id: "dept-1", code: "OPERATIONS", name: "互联会展部", parentId: null, managerEmployeeId: "employee-1", status: "ACTIVE", sortOrder: 0, revision: 0 }], employees: [{ id: "employee-1", username: "alignment-admin", displayName: "陈建洪", departmentId: "dept-1", roleIds: ["role-1"], status: "ACTIVE", revision: 0, passwordChangeRequired: false, mfaEnrolled: true }], roles: [{ id: "role-1", code: "SYSTEM_ADMIN", name: "系统管理员", description: "", systemRole: true, importantRole: true, status: "ACTIVE", revision: 0, permissionIds: [] }], permissions: [] }) }));
  await page.goto("/admin/identity");
  const table = page.locator(".org-employee-table"); await expect(table).toBeVisible();
  await expectColumnStarts(table);
  const person = table.locator(".org-person");
  // 同一帧读取头像与资料组，避免入场过渡期间跨两次浏览器调用比较不同时间的位置。
  const avatarOffset = await person.evaluate(element => {
    const avatar = element.querySelector(".team-avatar")!.getBoundingClientRect(), group = element.getBoundingClientRect();
    return Math.abs(avatar.y + avatar.height / 2 - group.y - group.height / 2);
  });
  expect(avatarOffset).toBeLessThanOrEqual(1);
  expect(Math.abs((await person.locator("strong").boundingBox())!.x - (await person.locator("small").boundingBox())!.x)).toBeLessThanOrEqual(1);
  const action = table.locator("tbody td:last-child .identity-row-actions > button").first();
  const left = await table.locator("thead th:last-child").evaluate(element => element.getBoundingClientRect().left + Number.parseFloat(getComputedStyle(element).paddingLeft));
  expect(Math.abs((await action.boundingBox())!.x - left)).toBeLessThanOrEqual(1);
  await expectLocalScroll(page, table);
});

test("项目执行列表的负责人附属信息和操作不额外错位", async ({ page }) => {
  await prepare(page);
  await page.route("**/api/v1/projects/project-alignment/work?*", route => route.fulfill({ json: envelope({ items: [{ id: "work-1", kind: "TASK", name: "核对企业资料", description: "", ownerName: "陈建洪", collaboratorNames: "本地管理员", startDate: "2026-10-10", dueDate: "2026-10-12", priority: "NORMAL", status: "IN_PROGRESS", progress: 35, result: "", collaborators: [], revision: 0, canExecute: true }], total: 1, page: 0 }) }));
  await page.goto("/projects/project-alignment?tab=tasks");
  const table = page.locator(".project-module .identity-table"); await expect(table).toBeVisible();
  await expectColumnStarts(table);
  const ownerCell = table.locator("tbody td").nth(1);
  const name = ownerCell.locator(".owner-badge > span:last-child");
  for (const secondary of await ownerCell.locator(":scope > small").all()) expect(Math.abs((await name.boundingBox())!.x - (await secondary.boundingBox())!.x)).toBeLessThanOrEqual(1);
  await expectLocalScroll(page, table);
});
