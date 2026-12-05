import { test, expect, type Page } from "../fixtures/isolated-test";

// 临时项目和场次只用于验证导航与范围，所有请求都由独立夹具接管，不改真实业务数据。
const modules = ["activities", "lecturers", "roster", "attendance", "evaluation"];
const activity = (id: string, name: string) => ({ id, name, kind: "集中培训", delivery_mode: "OFFLINE", starts_at: "2026-10-16T01:00:00Z", ends_at: "2026-10-16T09:00:00Z", region: "福州", capacity: null, roster_deadline: null, venue_id: null, venue_details: "", logistics: "", meeting_url: "", status: "PLANNED", result: "", revision: 0 });
const project = { id: "activity-project", name: "活动流程测试项目", code: "ACT-2026", status: "ACTIVE", revision: 1, canManage: true, executionInitialized: true, departmentId: "department", departmentName: "运营部", managerId: "manager", managerName: "测试负责人", region: "福州", startDate: "2026-10-16", endDate: "2026-10-30", members: [], enabledModules: modules, snapshot: { typeName: "培训项目", definition: { modules, stages: [], tasks: [], milestones: [], indicators: [], materials: [], evaluationQuestions: [], confirmationRole: "SYSTEM_ADMIN" } } };
const envelope = (data: unknown) => ({ code: "OK", message: "成功", data, requestId: "activity-center-test", timestamp: new Date().toISOString() });
async function prepare(page: Page, enabledModules = modules, copyAttempts?: Array<{ id: string | null; body: unknown }>) {
  const rows = [activity("activity-a", "第一场培训"), activity("activity-b", "第二场培训")];
  const seen: string[] = [];
  await page.route("**/api/v1/**", async r => {
    const path = new URL(r.request().url()).pathname;
    if(path.endsWith("/partners"))return r.fulfill({json:envelope([])});
    seen.push(path);
    if (path.endsWith("/auth/me")) return r.fulfill({ json: envelope({ id: "manager", username: "activity-test", displayName: "测试负责人", roles: ["SYSTEM_ADMIN"], permissions: ["workspace:view", "project:read", "project:manage"], passwordChangeRequired: false, mfaRequired: false }) });
    if (path.endsWith("/auth/csrf")) return r.fulfill({ json: envelope({ headerName: "X-XSRF-TOKEN", token: "activity-test-csrf" }) });
    if (path.endsWith("/activity-project")) return r.fulfill({ json: envelope({ ...project, enabledModules }) });
    if (path.endsWith("/confirmation")) return r.fulfill({ json: envelope({ canConfirm: false, confirmers: [], eligibleEmployees: [] }) });
    if (path.endsWith("/closure")) return r.fulfill({ json: envelope({ risks: [], canConfirm: false, confirmers: [] }) });
    if (copyAttempts && path.endsWith("/activity-a/copy") && r.request().method() === "POST") {
      const body=r.request().postDataJSON();
      copyAttempts.push({id:new URL(r.request().url()).searchParams.get("copyRequestId"),body});
      // 首次服务端已保存，浏览器只丢失响应；重试领回旧结果。
      if(copyAttempts.length===1) {
        rows.push(activity("activity-copied",body.name));
        return r.abort("connectionreset");
      }
      return r.fulfill({json:envelope("activity-copied")});
    }
    if (path.endsWith("/activities")) {
      if (r.request().method() === "POST") { rows.push(activity("activity-new", r.request().postDataJSON().name)); return r.fulfill({ json: envelope("activity-new") }); }
      return r.fulfill({ json: envelope(rows) });
    }
    if (/\/activities\/[^/]+$/.test(path)) return r.fulfill({ json: envelope({ agenda: [], resources: [], materials: [] }) });
    if (path.endsWith("/roster")) return r.fulfill({ json: envelope({ items: [{ id: "person", name: path.includes("activity-b") ? "第二场学员" : "第一场学员", phone: "", enterprise_name: "", status: "FORMAL", revision: 0 }], total: 1, page: 0 }) });
    if (path.endsWith("/attendance")) return r.fulfill({ json: envelope({ nodes: [], counts: [] }) });
    if (path.endsWith("/surveys")) return r.fulfill({ json: envelope({ items: [] }) });
    if (path.endsWith("/work-options")) return r.fulfill({ json: envelope({ stages: [], executions: [], activities: rows, materials: [] }) });
    if (path.endsWith("/enterprise-services")) return r.fulfill({ json: envelope({ items: [], total: 0, page: 0 }) });
    if (path.endsWith("/material-categories")) return r.fulfill({ json: envelope([]) });
    if (path.endsWith("/notices")) return r.fulfill({ json: envelope({ counts: [], todos: { items: [], total: 0, page: 0 } }) });
    if (path.endsWith("/reports")) return r.fulfill({ json: envelope({ summary: {}, groups: [] }) });
    if (path.endsWith("/execution-overview")) return r.fulfill({ json: envelope({ counts: [], risks: { items: [], total: 0, page: 0 } }) });
    return r.fulfill({ json: envelope({ items: [], total: 0, page: 0 }) });
  });
  return seen;
}

test("复制活动断线后沿用同一次提交并进入已生成的副本",async({page})=>{
  const attempts: Array<{id:string|null;body:unknown}>=[];
  await prepare(page,modules,attempts);
  await page.goto("/activities/activity-project/activity-a?activityTab=agenda");
  await page.getByRole("button",{name:"活动更多操作",exact:true}).click();
  await page.getByRole("button",{name:"复制活动计划",exact:true}).click();
  const dialog=page.getByRole("dialog",{name:"复制活动计划",exact:true});
  const save=dialog.getByRole("button",{name:"保存并安排议程",exact:true});
  await save.click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await save.click();
  await expect(page).toHaveURL(/\/activities\/activity-project\/activity-copied\?activityTab=agenda/);
  expect(attempts).toHaveLength(2);
  expect(attempts[0]?.id).toMatch(/^[\da-f-]{36}$/);
  expect(attempts[1]).toEqual(attempts[0]);
});

test("活动只有一个项目入口，选定第二场后各业务分区保持同一范围", async ({ page }, info) => {
  const seen = await prepare(page);
  await page.goto("/projects/activity-project?tab=activities");
  const projectNav = page.getByRole("navigation", { name: "项目分区", exact: true });
  await expect(projectNav.getByRole("link", { name: "活动", exact: true })).toBeVisible();
  await expect(projectNav.getByRole("link", { name: /^(名单|签到|评价|讲师)$/ })).toHaveCount(0);
  // 摘要页进入完整场次列表后再验证分区和返回范围。
  await page.getByRole("link",{name:"管理本项目活动",exact:true}).click();
  await expect(page.locator(".activity-list tbody tr")).toHaveCount(2);
  await expect(page.locator(".activity-list tbody tr").last().getByRole("button", { name: "议程与讲师", exact: true })).toHaveCount(0);
  await page.locator(".activity-list tbody tr").last().getByRole("button", { name: "进入活动", exact: true }).click();
  await expect(page).toHaveURL(/\/activities\/activity-project\/activity-b/);
  await expect(page.getByRole("heading", { name: "第二场培训", exact: true })).toBeVisible();
  const activityNav = page.getByRole("navigation", { name: "当前活动分区", exact: true });
  await activityNav.getByRole("link", { name: "报名与名单", exact: true }).click();
  await expect(page.getByText("第二场学员", { exact: true })).toBeVisible();
  await expect(page.locator('select[name="activity"]')).toHaveCount(0);
  await activityNav.getByRole("link", { name: "现场签到", exact: true }).click();
  await expect(page.getByText("第二场学员", { exact: true })).toBeVisible();
  await activityNav.getByRole("link", { name: "活动评价", exact: true }).click();
  await expect(page.getByText("暂无问卷", { exact: true })).toBeVisible();
  expect(seen.some(path => path.endsWith("/activity-b/attendance"))).toBe(true);
  expect(seen.some(path => path.endsWith("/activity-b/surveys"))).toBe(true);
  expect(seen.some(path => path.endsWith("/activity-a/roster"))).toBe(false);
  await page.goBack(); await expect(page).toHaveURL(/activityTab=attendance/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("activity-workspace.png"), fullPage: true });
});

test("旧直链缺少活动时明确选场，带活动时恢复原分区且尊重模块禁用", async ({ page }) => {
  await prepare(page);
  await page.goto("/projects/activity-project?tab=evaluation&returnToClosure=1");
  await expect(page.getByText("请先选择一场活动，再查看活动评价。", { exact: true })).toBeVisible();
  await page.locator(".activity-list tbody tr").last().getByRole("button", { name: "进入活动", exact: true }).click();
  await expect(page).toHaveURL(/returnToClosure=1/);
  await expect(page.getByRole("link", { name: "活动评价", exact: true })).toHaveAttribute("aria-current", "page");
  await page.goto("/projects/activity-project?tab=attendance&activity=activity-b");
  await expect(page.getByText("第二场学员", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/activityTab=attendance/);
  await page.getByRole("link", { name: "返回项目", exact: true }).click();
  await expect(page).not.toHaveURL(/\/activities\/activity-project\/activity-b/);
});

test("新建后进入该活动议程，归档材料后有本场返回出口", async ({ page }) => {
  await prepare(page);
  await page.goto("/projects/activity-project?tab=activities");
  await page.getByRole("button", { name: "新建活动", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "新建活动", exact: true });
  await dialog.getByLabel("活动名称", { exact: true }).fill("新增场次");
  await dialog.getByLabel("开始时间", { exact: true }).fill("2026-10-17 09:00");await dialog.getByLabel("开始时间", { exact: true }).press("Enter");
  await dialog.getByLabel("结束时间", { exact: true }).fill("2026-10-17 17:00");await dialog.getByLabel("结束时间", { exact: true }).press("Enter");
  await dialog.getByRole("button", { name: "保存并安排议程", exact: true }).click();
  await expect(page).toHaveURL(/\/activities\/activity-project\/activity-new\?activityTab=agenda/);
  await expect(page.getByRole("heading", { name: "新增场次", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "活动更多操作", exact: true }).click();
  await page.getByRole("link", { name: "归档本场材料", exact: true }).click();
  await expect(page).toHaveURL(/activityTab=materials/);
  await page.getByRole("navigation", { name: "当前活动分区" }).getByRole("link", { name: "议程安排", exact: true }).click();
  await expect(page).toHaveURL(/\/activities\/activity-project\/activity-new\?activityTab=agenda/);
  await expect(page.getByRole("heading", { name: "新增场次", exact: true })).toBeVisible();
});

test("未启用评价的项目拒绝旧评价直链", async ({ page }) => {
  await prepare(page, ["activities", "roster"]);
  await page.goto("/projects/activity-project?tab=evaluation&activity=activity-b");
  await expect(page.getByText("此项目未启用该模块", { exact: true })).toBeVisible();
  await page.goto("/projects/activity-project?tab=activities&activity=activity-b&activityTab=evaluation");
  await expect(page.getByText("此项目未启用该活动分区", { exact: true })).toBeVisible();
});
