import { test, expect, type Page } from "@playwright/test";

// 使用正式页面与隔离接口数据验证精简流程；文件生成、扫描和权限边界由后端集成测试覆盖。
const envelope = (data: unknown) => ({ code: "OK", data });
const projectId = "project-flow";
const definition = { modules: ["activities", "roster", "attendance"], stages: [], milestones: [], tasks: [], indicators: [], materials: [], executionTypes: [], confirmationRole: "SYSTEM_ADMIN" };
const project = {
  id: projectId, code: "PRJ-TEST", name: "企业培训体验项目", typeId: "type-training", departmentId: "dept-1", departmentName: "项目部", managerId: "manager-1", managerName: "项目负责人",
  status: "ACTIVE", revision: 0, canManage: true, executionInitialized: true, enabledModules: definition.modules, members: [],
  snapshot: { source: "TYPE", typeId: "type-training", typeCode: "TRAINING", typeName: "企业培训", templateName: "企业培训", version: 1, definition },
};
const activities = [
  { id: "activity-first", name: "筹备会议", status: "PLANNED" },
  { id: "activity-done", name: "企业实务培训", status: "COMPLETED" },
].map(item => ({ ...item, kind: "集中培训", delivery_mode: "OFFLINE", starts_at: "2026-10-08T01:00:00Z", ends_at: "2026-10-08T04:00:00Z", region: "福建省", capacity: null, roster_deadline: null, venue_id: null, venue_details: "", logistics: "", meeting_url: "", result: "", revision: 0 }));

async function prepare(page: Page) {
  await page.route("**/api/v1/auth/me", route => route.fulfill({ json: envelope({ id: "manager-1", username: "manager", displayName: "项目负责人", departmentId: "dept-1", roles: ["SYSTEM_ADMIN"], permissions: ["workspace:view", "project:read", "project:manage"], passwordChangeRequired: false }) }));
  await page.route("**/api/v1/auth/csrf", route => route.fulfill({ json: envelope({ headerName: "X-XSRF-TOKEN", token: "activity-flow-csrf" }) }));
  await page.route(`**/api/v1/projects/${projectId}**`, route => {
    const path = new URL(route.request().url()).pathname;
    if (path === `/api/v1/projects/${projectId}`) return route.fulfill({ json: envelope(project) });
    if (path.endsWith("/confirmation")) return route.fulfill({ json: envelope({ canConfirm: false, confirmers: [] }) });
    if (path.endsWith("/closure")) return route.fulfill({ json: envelope({ canConfirm: false, confirmers: [], risks: [] }) });
    if (path.endsWith("/activities")) return route.fulfill({ json: envelope(activities) });
    if (path.endsWith("/roster")) return route.fulfill({ json: envelope({ items: [{ id: "person-1", name: "张三", phone: "", enterprise_id: null, enterprise_name: "润商网络", position: "", source: "内部邀请", status: "FORMAL", revision: 0 }], total: 1, page: 0 }) });
    if (path.endsWith("/attendance")) return route.fulfill({ json: envelope({ nodes: [{ id: "node-morning", name: "上午入场", occurs_at: "2026-10-08T01:00:00Z" }, { id: "node-afternoon", name: "下午入场", occurs_at: "2026-10-08T06:00:00Z" }], counts: [] }) });
    if (path.endsWith("/records")) return route.fulfill({ json: envelope([{ roster_id: "person-1", status: "PRESENT", reason: "", updated_at: "2026-10-08T01:00:00Z" }]) });
    if (path.endsWith("/materials")) return route.fulfill({ json: envelope({ items: [], total: 0, page: 0 }) });
    return route.fulfill({ status: 404, json: { code: "TEST_ROUTE_MISSING", message: "测试未配置此接口" } });
  });
}

test("活动仅填必要资料即可保存自定义类型、默认线下和不限人数", async ({ page }) => {
  await prepare(page);
  let saved: Record<string, unknown> | undefined;
  await page.route(`**/api/v1/projects/${projectId}/activities`, route => {
    if (route.request().method() !== "POST") return route.fallback();
    saved = route.request().postDataJSON();
    expect(route.request().headers()["x-xsrf-token"]).toBe("activity-flow-csrf");
    return route.fulfill({ json: envelope("activity-new") });
  });
  await page.goto(`/projects/${projectId}?tab=activities`);
  await page.getByRole("button", { name: "新建活动", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "新建活动", exact: true });
  await dialog.getByLabel("活动名称", { exact: true }).fill("企业实务交流会");
  await dialog.getByLabel("活动类型", { exact: true }).fill("企业现场实操");
  await expect(dialog.getByRole("combobox", { name: "举办方式", exact: true })).toHaveValue("OFFLINE");
  await dialog.getByLabel("开始时间", { exact: true }).fill("2026-10-08T09:00");
  await dialog.getByLabel("结束时间", { exact: true }).fill("2026-10-08T12:00");
  await dialog.getByText("更多选项", { exact: true }).click();
  await expect(dialog.getByLabel("人数上限（选填）", { exact: true })).toHaveValue("");
  await expect(dialog.getByLabel(/操作原因|食宿|停车保障|临时场地/)).toHaveCount(0);
  await dialog.getByPlaceholder("请选择地区", { exact: true }).fill("鼓楼区");
  await page.getByText("福建省 / 福州市 / 鼓楼区", { exact: true }).click();
  await dialog.getByRole("button", { name: "保存活动", exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(saved).toMatchObject({ name: "企业实务交流会", kind: "企业现场实操", deliveryMode: "OFFLINE", capacity: null, region: "福建省 / 福州市 / 鼓楼区", venueId: null, venueDetails: "", logistics: "", rosterDeadline: null });
});

// 归档必须使用用户当前选定的活动、签到节点与筛选，完成活动仍允许生成历史材料。
for (const attendance of [false, true]) test(`${attendance ? "签到表" : "名单"}可将已完成活动的当前筛选直接归档`, async ({ page }) => {
  await prepare(page);
  let archived: Record<string, unknown> | undefined;
  await page.route(`**/api/v1/projects/${projectId}/generated-materials`, route => {
    archived = route.request().postDataJSON();
    expect(route.request().method()).toBe("POST");
    expect(route.request().headers()["x-xsrf-token"]).toBe("activity-flow-csrf");
    return route.fulfill({ json: envelope({ materialId: "material-generated", versionId: "version-generated" }) });
  });
  await page.goto(`/projects/${projectId}?tab=${attendance ? "attendance" : "roster"}`);
  await page.getByRole("combobox", { name: "活动", exact: true }).selectOption("activity-done");
  await page.getByLabel("姓名 / 手机号", { exact: true }).fill("张三");
  await page.getByRole("combobox", { name: "名单状态", exact: true }).selectOption("FORMAL");
  await page.getByRole("button", { name: "查询", exact: true }).click();
  if (attendance) await page.getByRole("combobox", { name: "签到节点", exact: true }).selectOption("node-afternoon");
  const archiveButton = page.getByRole("button", { name: "归档到项目材料", exact: true });
  await expect(archiveButton).toBeEnabled();
  await archiveButton.click();
  const dialog = page.getByRole("dialog", { name: "归档到项目材料", exact: true });
  await expect(dialog.getByRole("combobox", { name: "归档到", exact: true })).toHaveValue("");
  await dialog.getByLabel("材料名称", { exact: true }).fill(attendance ? "培训下午签到归档" : "培训正式名单归档");
  await dialog.getByRole("button", { name: "生成并归档", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("status").filter({ hasText: "已归档到项目材料。" })).toBeVisible();
  expect(archived).toEqual({ kind: attendance ? "ATTENDANCE" : "ROSTER", activityId: "activity-done", subjectId: attendance ? "node-afternoon" : null, search: "张三", status: "FORMAL", name: attendance ? "培训下午签到归档" : "培训正式名单归档", materialId: null, revision: null });
});
