import { test, expect, type Page } from "../fixtures/isolated-test";

// 浏览器仅操作隔离接口夹具；真实后端的授权、迁移与引用关系由专用集成测试覆盖。
const envelope = (data: unknown) => ({ code: "OK", data });
const modules = ["activities", "lecturers", "roster", "attendance"];
const activity = { id: "a", name: "专题培训", kind: "集中培训", delivery_mode: "OFFLINE", starts_at: "2030-01-01T01:00:00Z", ends_at: "2030-01-01T03:00:00Z", roster_deadline: null, capacity: null, region: "福州", status: "PLANNED", result: "", revision: 0 };
const project = { id: "p", name: "培训项目", code: "TEST-P", typeId: "type", departmentId: "d", managerId: "operator", departmentName: "运营部", managerName: "测试运营", status: "ACTIVE", enabledModules: modules, canManage: true, members: [], revision: 0, executionInitialized: true, snapshot: { typeName: "培训", definition: { modules, stages: [], milestones: [], tasks: [], materials: [], indicators: [] } } };
const task = (id: string) => ({ id, projectId: "p", projectName: "培训项目", projectStatus: "ACTIVE", kind: "TASK", name: id === "t1" ? "准备会场" : "整理材料", status: "IN_PROGRESS", progress: 20, result: "已开始", revision: 3, canExecute: true, canManage: true });
async function fixture(page: Page) {
  const drafts = new Map<string, { content: unknown; revision: number; updatedAt: string }>();
  const writes: string[] = [];
  await page.route("**/api/v1/**", async route => {
    const request = route.request(), path = new URL(request.url()).pathname.replace("/api/v1", "");
    let data: unknown = [];
    if (path === "/auth/me") data = { id: "operator", username: "test-operator", displayName: "测试运营", departmentId: "d", roles: ["SYSTEM_ADMIN"], permissions: ["project:read", "project:manage", "resource:read", "race:read"], passwordChangeRequired: false };
    else if (path === "/auth/csrf") data = { headerName: "X-XSRF-TOKEN", token: "fixture-csrf" };
    else if (path.startsWith('/common-text/')) data={items:[],canShare:false};
    else if (path.startsWith("/form-drafts/")) {
      if (request.method() === "PUT") {
        const payload = request.postDataJSON();
        drafts.set(path, { content: payload.content, revision: payload.revision + 1, updatedAt: new Date().toISOString() });
      } else if (request.method() === "DELETE") drafts.delete(path);
      data = drafts.get(path) || { content: null, revision: 0, updatedAt: null };
    } else if (path === "/workflow/activities") data = { items: [{ ...activity, startsAt: activity.starts_at, endsAt: activity.ends_at, projectId: "p", projectName: project.name, projectStatus: "ACTIVE", canManage: true, enabledModules: modules }], total: 1, page: 0 };
    else if (path === "/workflow/tasks") data = { items: [task("t1"), task("t2")], total: 2, page: 0 };
    else if (path === "/projects/p") data = project;
    else if (path === "/projects/p/activities") data = [activity];
    else if (path === "/projects/p/activities/a") data = { agenda: [], resources: [], materials: [] };
    // 完整记录与摘要故意不同，确保打开弹窗确实读取正式接口的最新字段。
    else if (path === "/projects/p/work") data = { items: [{ ...task("t1"), progress: 55, result: "从完整记录读取的结果", revision: 4 }], total: 1, page: 0 };
    else if (path === "/projects/p/work/t1/progress" || path === "/projects/p/work/t2/progress") {
      writes.push(path);
      expect(request.postDataJSON()).toMatchObject({ revision: 3, status: "COMPLETED", progress: 100, result: "已开始" });
      if (path.includes("t2")) return route.fulfill({ status: 409, json: { code: "REVISION_CONFLICT", message: "记录已被其他人更新" } });
    } else if (path.endsWith("/roster") || path.endsWith("/materials")) data = { items: [], total: 0, page: 0 };
    else if (path.endsWith("/work-options")) data = { stages: [], executions: [], members: [] };
    else if (path.endsWith("/notices")) data = { counts: [], todos: { items: [], total: 0 } };
    else if (path.endsWith("/resource-options")) data = { items: [], total: 0 };
    return route.fulfill({ json: envelope(data) });
  });
  return { drafts, writes };
}

test("活动模块切换保留场次、返回筛选和编辑器地址", async ({ page }, info) => {
  await fixture(page);
  const errors: string[] = []; page.on("pageerror", error => errors.push(error.message));
  await page.goto("/activities?status=PLANNED&search=培训");
  await page.getByRole("link", { name: "专题培训", exact: true }).click();
  await expect(page.locator(".activity-workspace-heading")).toContainText("专题培训");
  // 手机页头按设计隐藏面包屑，但仍核对同一业务路径及抽屉中的活动入口。
  await expect(page.locator(".workspace-breadcrumbs")).toContainText("专题培训");
  const mobile = page.viewportSize()!.width <= 760;
  if (mobile) await page.getByRole('button', { name: '打开导航', exact: true }).click();
  const navigation = page.getByRole('navigation', { name: mobile ? '移动端导航' : '工作空间导航' });
  await expect(navigation.getByRole('link', { name: '活动管理', exact: true })).toHaveAttribute('aria-current', 'page');
  if (mobile) await page.getByRole('button', { name: '关闭导航', exact: true }).click();
  await expect(page.getByRole("link", { name: "报名设计", exact: true })).toHaveAttribute("href", /\/activities\/p\/a\/registration-design/);
  await expect(page.getByRole("link", { name: "编辑本场布置", exact: true })).toHaveAttribute("href", /\/activities\/p\/a\/venue-layout/);
  for (const label of ["报名与名单", "本场材料", "议程安排"]) {
    await page.locator(".activity-section-nav").getByRole("link", { name: label, exact: true }).click();
    await expect(page).toHaveURL(/\/activities\/p\/a\?/);
    await expect(page.locator(".activity-section-nav a.selected")).toHaveText(label);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("activity-module.png"), fullPage: true });
  await page.getByRole("link", { name: "返回活动管理", exact: true }).click();
  await expect(page).toHaveURL(/\/activities\?status=PLANNED&search=/);
  expect(errors).toEqual([]);
});

test("任务批量完成显示部分失败且只提交所选修订号", async ({ page }, info) => {
  const { writes } = await fixture(page);
  await page.goto("/tasks");
  await page.getByRole("checkbox", { name: "选择本页全部记录" }).check();
  await page.getByRole("button", { name: "标记完成 2 项", exact: true }).click();
  await page.getByRole("button", { name: "确认完成", exact: true }).click();
  await expect(page.locator(".business-batch-outcomes")).toContainText("已完成 1 项");
  await expect(page.locator(".business-batch-outcomes")).toContainText("1 项未完成");
  expect(writes).toEqual(["/projects/p/work/t1/progress", "/projects/p/work/t2/progress"]);
  await page.screenshot({ path: info.outputPath("task-batch-result.png"), fullPage: true });
});

test("活动草稿关闭后可在同一员工重新进入时明确恢复", async ({ page }) => {
  const { drafts } = await fixture(page);
  // 当前新建入口位于项目内部，刷新后从同一真实入口重新打开，验证账号隔离草稿恢复。
  await page.goto("/projects/p?tab=activities");await page.getByRole('button',{name:'新建活动',exact:true}).click();
  const dialog = page.getByRole("dialog", { name: "新建活动", exact: true });
  await dialog.locator("input[name=name]").fill("尚未提交的培训计划");
  await expect(dialog.getByText("草稿已保存", { exact: false })).toBeVisible();
  await dialog.getByRole("button", { name: "取消", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(drafts.size).toBe(1);
  await page.reload();
  await page.getByRole('button',{name:'新建活动',exact:true}).click();
  const reopened = page.getByRole("dialog", { name: "新建活动", exact: true });
  await reopened.getByRole("button", { name: "恢复填写", exact: true }).click();
  await expect(reopened.locator("input[name=name]")).toHaveValue("尚未提交的培训计划");
});

test("任务进度弹窗读取完整记录而非列表摘要", async ({ page }) => {
  await fixture(page);
  await page.goto("/tasks");
  await page.getByRole("button", { name: "更新进度", exact: true }).first().click();
  const dialog = page.getByRole("dialog", { name: "更新执行进度", exact: true });
  await expect(dialog.locator("textarea[name=result]")).toHaveValue("从完整记录读取的结果");
  await expect(dialog.locator("input[name=progress]")).toHaveValue("55");
});

test("任务和活动中心兼容每页 100 条的偏好及旧链接，材料保留 100 条", async ({ page }) => {
  await fixture(page);
  await page.addInitScript(() => localStorage.setItem("runshang.user-preferences.v1:operator", JSON.stringify({ pageSize: 100 })));
  const sizes: Array<[string, number]> = [];
  await page.route(/\/api\/v1\/workflow\/(tasks|activities)\?/, async route => {
    const url = new URL(route.request().url()), size = Number(url.searchParams.get("pageSize"));
    const kind = url.pathname.split("/").at(-1)!;
    sizes.push([kind, size]);
    // 复用真实服务的查询限制，超限必定返回同样的 400。
    if (size > 50) return route.fulfill({ status: 400, json: { code: "INVALID_PAGE", message: "查询条件或页码超出范围" } });
    return route.fallback();
  });
  await page.goto("/tasks");
  await expect(page.getByRole("link", { name: "准备会场", exact: true })).toBeVisible();
  const size = page.getByRole("combobox", { name: "每页显示条数", exact: true });
  await size.click();
  await expect(page.getByRole("option", { name: "50 条", exact: true })).toBeVisible();
  await expect(page.getByRole("option", { name: "100 条", exact: true })).toHaveCount(0);
  await page.goto("/activities?pageSize=100");
  await expect(page.getByRole("link", { name: "专题培训", exact: true })).toBeVisible();
  expect(sizes).toEqual([["tasks", 50], ["activities", 50]]);
  const requested=page.waitForRequest(request=>new URL(request.url()).pathname==="/api/v1/workflow/materials");
  await page.goto("/materials");
  expect(new URL((await requested).url()).searchParams.get("pageSize")).toBe("100");
  await page.getByRole("combobox",{name:"每页显示条数",exact:true}).click();
  await expect(page.getByRole("option",{name:"100 条",exact:true})).toBeVisible();
});
