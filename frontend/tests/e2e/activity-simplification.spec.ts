import { chooseOption } from '../fixtures/select-option';
import { test, expect, type Page } from "../fixtures/isolated-test";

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
    if(path.endsWith("/partners"))return route.fulfill({json:envelope([])});
    if (path === `/api/v1/projects/${projectId}`) return route.fulfill({ json: envelope(project) });
    if (path.endsWith("/confirmation")) return route.fulfill({ json: envelope({ canConfirm: false, confirmers: [] }) });
    if (path.endsWith("/closure")) return route.fulfill({ json: envelope({ canConfirm: false, confirmers: [], risks: [] }) });
    if (/\/activities\/[^/]+$/.test(path)) return route.fulfill({json:envelope({agenda:[],resources:[],materials:[]})});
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
  await expect(dialog.locator('select[name="deliveryMode"]')).toHaveValue("OFFLINE");
  await dialog.getByLabel("开始时间", { exact: true }).fill("2026-10-08T09:00");
  await dialog.getByLabel("结束时间", { exact: true }).fill("2026-10-08T12:00");
  await expect(dialog.locator("details")).toHaveCount(0);
  await expect(dialog.getByLabel("人数上限", { exact: true })).toHaveValue("");
  await expect(dialog.getByLabel(/操作原因|食宿|停车保障|临时场地/)).toHaveCount(0);
  await dialog.getByPlaceholder("请选择地区", { exact: true }).fill("鼓楼区");
  await page.getByText("福建省 / 福州市 / 鼓楼区", { exact: true }).click();
  await dialog.getByRole("button", { name: "保存并安排议程", exact: true }).click();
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
  await page.goto(`/projects/${projectId}?tab=activities&activity=activity-done&activityTab=${attendance ? "attendance" : "roster"}`);
  await page.getByLabel("姓名 / 手机号", { exact: true }).fill("张三");
  await chooseOption(page.getByRole("combobox", { name: "名单状态", exact: true }), "FORMAL");
  await page.getByRole("button", { name: "查询", exact: true }).click();
  // 未提交的搜索不得污染归档范围。
  await page.getByLabel("姓名 / 手机号", { exact: true }).fill("尚未查询");
  if (attendance) await chooseOption(page.getByRole("combobox", { name: "签到节点", exact: true }), "node-afternoon");
  await page.getByRole("button",{name:"名单与签到更多工具"}).click();
  const archiveButton = page.getByRole("button", { name: "归档到项目材料", exact: true });
  await expect(archiveButton).toBeEnabled();
  await archiveButton.click();
  const dialog = page.getByRole("dialog", { name: "归档到项目材料", exact: true });
  await expect(dialog.getByRole("combobox", { name: "归档到", exact: true })).toHaveValue("");
  await dialog.getByLabel("材料名称", { exact: true }).fill(attendance ? "培训下午签到归档" : "培训正式名单归档");
  await dialog.getByRole("button", { name: "生成并归档", exact: true }).click();
  await expect(dialog).toBeHidden();
  // 对话框关闭后反馈在全局浮层，归档范围与请求内容继续精确校验。
  await expect(page.locator(".operation-toast")).toContainText("已归档到项目材料。");
  expect(archived).toEqual({ kind: attendance ? "ATTENDANCE" : "ROSTER", activityId: "activity-done", subjectId: attendance ? "node-afternoon" : null, search: "张三", status: "FORMAL", name: attendance ? "培训下午签到归档" : "培训正式名单归档", materialId: null, revision: null });
});

// 名单与签到的视觉重排必须保留筛选和节点操作，并在窄屏把横向滚动限制在数据表内。
for (const attendance of [false, true]) test(attendance ? "签到模块统一布局保留节点和人员选择" : "名单模块统一布局保留筛选和分页", async ({ page }, testInfo) => {
  await prepare(page);
  await page.goto(`/projects/${projectId}?tab=activities&activity=activity-first&activityTab=${attendance?"attendance":"roster"}`);
  const module = page.locator(".activity-workspace-content .project-module").first();
  await expect(page.getByRole("navigation",{name:"当前活动分区"})).toBeVisible();
  await expect(module.getByRole("cell", { name: "张三 未填写手机号", exact: true })).toBeVisible();
  await expect(module.getByRole("button",{name:"配置表格模板",exact:true})).toBeVisible();
  await expect(module.locator(".project-module-filters").getByRole("combobox", { name: "活动", exact: true })).toHaveCount(0);
  await expect(module.getByRole("navigation", { name: attendance ? "签到名单分页" : "活动名单分页", exact: true })).toBeVisible();
  if (attendance) {
    await expect(module.locator('select[name="node"]')).toHaveValue("node-morning");
    await module.getByRole("checkbox", { name: "选择张三", exact: true }).check();
    await expect(module.getByRole("button", { name: "登记选中 1 人", exact: true })).toBeEnabled();
  }
  // 多个操作换行排列，手机端按钮不得被等分挤成多行中文。
  for (const button of await module.locator(".project-module-heading button").all()) {
    await expect(button).toHaveCSS("white-space", "nowrap");
    expect((await button.boundingBox())!.height).toBeLessThanOrEqual(48);
  }
  const bounds = await module.locator(".project-module-filters").evaluate(element => {
    const rect = element.getBoundingClientRect();
    return { left: rect.left, right: rect.right, width: window.innerWidth, pageWidth: document.documentElement.scrollWidth };
  });
  expect(bounds.left).toBeGreaterThanOrEqual(0);
  expect(bounds.right).toBeLessThanOrEqual(bounds.width + 1);
  expect(bounds.pageWidth).toBeLessThanOrEqual(bounds.width + 1);
  await module.screenshot({ path: testInfo.outputPath(attendance ? "attendance-module.png" : "roster-module.png") });
});

test("没有活动时使用统一空态并避免无意义分页", async ({ page }) => {
  await prepare(page);
  await page.route("**/api/v1/projects/" + projectId + "/activities", route => route.fulfill({ json: envelope([]) }));
  await page.goto("/projects/" + projectId + "?tab=roster");
  const module = page.locator(".activity-center");
  await expect(module.getByRole("heading", { name: "尚无活动", exact: true })).toBeVisible();
  await expect(module.getByRole("button", { name: "导出当前筛选", exact: true })).toHaveCount(0);
  await expect(module.locator(".identity-pagination")).toHaveCount(0);
});


test("活动议程和组织单位沿用模块标题空态与真实安排", async ({ page }, testInfo) => {
  await prepare(page);
  await page.route("**/api/v1/projects/" + projectId + "/activities/activity-first", route => route.fulfill({ json: envelope({
    agenda: [{ id: "agenda-1", name: "企业实务课程", kind: "COURSE", sort_order: 1, starts_at: "2026-10-08T01:00:00Z", ends_at: "2026-10-08T02:00:00Z", lecturer_id: null, description: "业务实践", revision: 0, confirmed_at: null, cancelled: false, cancellation_reason: "" }],
    materials: [], resources: []
  }) }));
  await page.route("**/api/v1/projects/" + projectId + "/activities/activity-first/partners", route => route.fulfill({ json: envelope([]) }));
  await page.goto("/projects/" + projectId + "?tab=activities");
  await page.getByRole("link",{name:"筹备会议",exact:true}).click();
  await expect(page.getByRole("heading", { name: "组织单位", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "尚未关联组织单位", exact: true })).toBeVisible();
  const agenda = page.locator(".project-module-subsection").filter({ has: page.getByRole("heading", { name: "议程安排", exact: true }) }).first();
  await expect(agenda.locator(".module-record-list").getByText("企业实务课程", { exact: true })).toBeVisible();
  await expect(agenda.getByRole("button", { name: "编辑议程", exact: true })).toBeVisible();
  await agenda.screenshot({ path: testInfo.outputPath("activity-agenda-module.png") });
});

test("线上签到记录保留原始参与时长和人工匹配操作", async ({ page }, testInfo) => {
  await prepare(page);
  await page.route("**/api/v1/projects/" + projectId + "/activities", route => route.fulfill({ json: envelope(activities.map(item => ({ ...item, delivery_mode: "ONLINE" }))) }));
  await page.route("**/api/v1/projects/" + projectId + "/activities/activity-first/online?*", route => route.fulfill({ json: envelope({
    items: [{ id: "online-1", name: "李四", phone: "", enterprise_name: "测试企业", meeting_account: "参会账号", entered_at: "2026-10-08T01:00:00Z", left_at: "2026-10-08T02:00:00Z", minutes: 60, matched_name: null, revision: 0 }],
    total: 1, page: 0, matchedFormal: 0
  }) }));
  await page.goto(`/projects/${projectId}?tab=activities&activity=activity-first&activityTab=attendance`);
  const online = page.locator(".project-module-subsection").filter({ has: page.getByRole("heading", { name: "线上参与记录", exact: true }) });
  await expect(online.getByRole("cell", { name: "60 分钟", exact: true })).toBeVisible();
  await expect(online.getByRole("cell", { name: "未匹配", exact: true })).toBeVisible();
  await expect(online.getByRole("button", { name: "人工匹配 / 修正", exact: true })).toBeVisible();
  await online.screenshot({ path: testInfo.outputPath("online-participation-module.png") });
});

// 复现20场活动全挤在一页的问题：上一页、下一页和每页条数都必须改变真实显示范围。
test("20个活动默认分两页，修改每页条数后回到首页", async ({ page }) => {
  await prepare(page);
  const rows = Array.from({ length: 20 }, (_, index) => ({ ...activities[0], id: `activity-${index}`, name: `分页活动${index + 1}` }));
  await page.route(`**/api/v1/projects/${projectId}/activities`, route => route.fulfill({ json: envelope(rows) }));
  await page.goto(`/projects/${projectId}?tab=activities`);
  await page.getByRole("link",{name:"管理本项目活动",exact:true}).click();
  const module = page.locator(".activity-center");
  await expect(module.locator("tbody tr")).toHaveCount(10);
  await expect(module.getByRole("button", { name: "上一页", exact: true })).toBeDisabled();
  await module.getByRole("button", { name: "下一页", exact: true }).click();
  await expect(module.locator("tbody tr").first()).toContainText("分页活动11");
  await expect(module.getByRole("button", { name: "下一页", exact: true })).toBeDisabled();
  await module.getByRole("button", { name: "上一页", exact: true }).click();
  await expect(module.locator("tbody tr").first()).toContainText("分页活动1");
  await chooseOption(module.getByRole("combobox", { name: "每页显示条数", exact: true }), "20");
  await expect(module.locator("tbody tr")).toHaveCount(20);
  await expect(module.getByRole("button", { name: "下一页", exact: true })).toBeDisabled();
});

test('名单表格模板可调整列名顺序和显示并再次复用',async({page},info)=>{
  await prepare(page);
  let profile={revision:0,fields:['姓名','手机号','企业名称'],required:['姓名'],configuration:{rowHeight:30,headerHeight:34,columns:[{key:'姓名',label:'姓名',width:28,enabled:true},{key:'手机号',label:'手机号',width:24,enabled:true},{key:'企业名称',label:'企业名称',width:32,enabled:true}]}};
  await page.route('**/api/v1/spreadsheet-layouts/ROSTER',r=>{if(r.request().method()==='PUT'){const input=r.request().postDataJSON();expect(input.revision).toBe(profile.revision);profile={...profile,...input,revision:profile.revision+1};}return r.fulfill({json:envelope(profile)});});
  await page.goto(`/projects/${projectId}?tab=activities&activity=activity-first&activityTab=roster`);
  await page.getByRole('button',{name:'配置表格模板',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'导入与导出模板'});
  await expect(dialog.getByRole('checkbox',{name:'显示姓名',exact:true})).toBeDisabled();
  await dialog.getByLabel('手机号列标题',{exact:true}).fill('联系电话');
  await dialog.getByRole('checkbox',{name:'显示企业名称',exact:true}).uncheck();
  await dialog.locator('tbody tr').nth(1).getByRole('button',{name:'上移',exact:true}).click();
  await dialog.getByLabel('正文行高（磅）',{exact:true}).fill('36');
  await dialog.screenshot({path:info.outputPath('spreadsheet-template-editor.png')});
  await dialog.getByRole('button',{name:'保存模板',exact:true}).click();await expect(dialog).toBeHidden();
  expect(profile.configuration.columns[0]?.key).toBe('手机号');expect(profile.configuration.columns[0]?.label).toBe('联系电话');expect(profile.configuration.columns[2]?.enabled).toBe(false);expect(profile.configuration.rowHeight).toBe(36);
  await page.getByRole('button',{name:'配置表格模板',exact:true}).click();
  await expect(dialog.getByLabel('手机号列标题',{exact:true})).toHaveValue('联系电话');
  await expect(dialog.getByRole('checkbox',{name:'显示企业名称',exact:true})).not.toBeChecked();
});
