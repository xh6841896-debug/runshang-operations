import { test, expect, type Page } from "@playwright/test";

// 页面测试使用明确的临时数据验证交互；权限和快照隔离另由真实容器集成测试覆盖。
const definition = { modules: [], stages: [{ code: "PREP", name: "项目准备", description: "核对委托依据" }], milestones: [], tasks: [{ name: "整理需求", stageCode: "PREP", description: "形成需求清单" }], indicators: [{ name: "服务企业数", unit: "家", target: 10, calculation: "按服务记录去重" }], materials: [{ name: "项目方案", required: true, description: "经确认版本" }], executionTypes: [], confirmationRole: "DEPARTMENT_MANAGER" };
const type = { id: "type-1", code: "SERVICE", name: "服务项目", description: "内部项目测试类型", status: "ACTIVE", sortOrder: 0, revision: 0 };
const template = { id: "template-1", typeId: type.id, code: "GENERAL", name: "通用服务模板", description: "预设计划和材料要求", status: "ACTIVE", definition, publishedVersion: 1, revision: 1 };
const snapshot = { typeId: type.id, typeCode: type.code, typeName: type.name, templateId: template.id, templateCode: template.code, templateName: template.name, description: template.description, version: 1, definition };
const version = { id: "version-1", typeId: type.id, version: 1, snapshot, publishedAt: "2026-09-08T09:00:00Z" };
const owner = { id: "user-1", displayName: "林项目经理", departmentId: "dept-1", canManage: true };
const colleague = { id: "user-2", displayName: "陈协作员", departmentId: "dept-2", canManage: false };
const options = { employees: [owner, colleague], departments: [{ id: "dept-1", name: "项目运营部" }, { id: "dept-2", name: "企业服务部" }], administrator: true, employeeId: owner.id, departmentId: owner.departmentId };
const member = { id: "membership-1", employeeId: owner.id, displayName: owner.displayName, departmentName: "项目运营部", employeeStatus: "ACTIVE", responsibility: "MANAGER", duties: "项目负责人", joinedAt: "2026-09-08T09:00:00Z", leftAt: null };
const project = { enabledModules: [], executionInitialized: false, id: "project-1", code: "PRJ-00000001", name: "企业服务准备项目", typeId: type.id, departmentId: "dept-1", departmentName: "项目运营部", managerId: owner.id, managerName: owner.displayName, serviceUnit: "测试委托单位", region: "宁德", targetAudience: "企业", objective: "建立服务项目计划", startDate: "2026-09-09", endDate: "2026-10-09", status: "DRAFT", revision: 0, snapshot, createdAt: "2026-09-08T09:00:00Z", updatedAt: "2026-09-08T09:00:00Z", canManage: true, members: [member] };
const user = { id: owner.id, username: "test-manager", displayName: owner.displayName, departmentId: owner.departmentId, roles: ["SYSTEM_ADMIN"], permissions: ["workspace:view", "project:read", "project:manage", "template:manage"], mfaRequired: true, passwordChangeRequired: false };
const envelope = (data: unknown, code = "OK", message = "成功") => ({ code, message, data, requestId: "project-browser-test", timestamp: new Date().toISOString() });
async function prepare(page: Page, readOnly = false) {
  await page.route("**/api/v1/material-categories", r => r.fulfill({json:envelope([])}));
  await page.route("**/api/v1/auth/me", r => r.fulfill({ json: envelope(readOnly ? { ...user, roles: ["PROJECT_MEMBER"], permissions: ["workspace:view", "project:read"] } : user) }));
  await page.route("**/api/v1/auth/csrf", r => r.fulfill({ json: envelope({ headerName: "X-XSRF-TOKEN", parameterName: "_csrf", token: "project-test-csrf" }) }));
  await page.route("**/api/v1/projects**", r => {
    const path = new URL(r.request().url()).pathname;
    if (path.endsWith("/reports")) return r.fulfill({json:envelope({summary:{},groups:[]})});
    if (path.endsWith("/confirmation")) return r.fulfill({json:envelope({canConfirm:false,confirmers:[]})});
    if (path.endsWith("/catalog")) return r.fulfill({ json: envelope({ types: [type], versions: [version] }) });
    if (path.endsWith("/options")) return r.fulfill({ json: envelope(options) });
    if (path.endsWith("/audit")) return r.fulfill({ json: envelope({ items: [{ id: "log-1", action: "PROJECT_CREATE", reason: "核对后创建", occurredAt: "2026-09-08T09:00:00Z", actorName: owner.displayName, beforeData: null, afterData: project }], total: 1, page: 0 }) });
    if (path.endsWith("/project-1")) return r.fulfill({ json: envelope({ ...project, canManage: !readOnly }) });
    return r.fulfill({ json: envelope({ items: [project], total: 1, page: 0 }) });
  });
  await page.route("**/api/v1/admin/project-templates", r => r.fulfill({ json: envelope({ types: [type], templates: [template] }) }));
  await page.route("**/api/v1/admin/project-templates/templates/*/versions", r => r.fulfill({ json: envelope([version]) }));
}
async function wizard(page: Page) {
  await page.goto("/projects"); await page.getByRole("button", { name: "新建项目", exact: true }).click();
  const dialog = page.getByRole("dialog"); await dialog.getByRole("button", { name: /服务项目/ }).click();
  await dialog.getByRole("button", { name: /通用服务模板/ }).click();
  for(const [label,value] of Object.entries({"委托或服务单位":"测试单位","服务地区":"测试地区","计划开始日期":"2026-10-01","计划结束日期":"2026-10-31","服务对象":"企业","项目目标":"测试立项"})) await dialog.getByLabel(label,{exact:true}).fill(value);
  return dialog;
}

/** 使用真实浏览器和正式表单验证新增关联在桌面、移动端的选择、回显及 CSRF 提交。 */
test("task business links can be selected saved and reopened", async ({ page }, info) => {
  await prepare(page); let saved: Record<string, unknown> | undefined;
  await page.route("**/api/v1/projects/project-1", r => r.fulfill({ json: envelope({ ...project, status: "ACTIVE", executionInitialized: true, enabledModules: ["activities"] }) }));
  await page.route("**/api/v1/projects/project-1/work-options", r => r.fulfill({ json: envelope({ stages: [], executions: [], activities: [{ id: "activity-1", name: "测试培训" }], materials: [{ id: "material-1", name: "活动总结" }] }) }));
  await page.route("**/api/v1/resources?**", r => r.fulfill({ json: envelope({ items: [{ id: "enterprise-1", name: "关联测试企业", region: "测试地区", status: "ACTIVE" }], page: 0, total: 1 }) }));
  await page.route("**/api/v1/projects/project-1/work**", r => {
    if (new URL(r.request().url()).pathname.endsWith("work-options")) return r.fallback();
    if (r.request().method() === "POST") { saved = r.request().postDataJSON(); expect(r.request().headers()["x-xsrf-token"]).toBe("project-test-csrf"); return r.fulfill({ json: envelope("task-1") }); }
    return r.fulfill({ json: envelope({ items: saved ? [{ ...saved, id: "task-1", revision: 0, status: "NOT_STARTED", progress: 0, result: "", canExecute: true, activityName: "测试培训", enterpriseName: "关联测试企业", materialName: "活动总结" }] : [], total: saved ? 1 : 0, page: 0 }) });
  });
  await page.goto("/projects/project-1?tab=tasks"); await page.getByRole("button", { name: "新增任务", exact: true }).click();
  const dialog = page.getByRole("dialog"); await dialog.getByLabel("名称", { exact: true }).fill("核对活动成果");
  await dialog.getByRole("combobox", { name: "关联活动", exact: true }).selectOption("activity-1"); await dialog.getByRole("combobox", { name: "关联材料项", exact: true }).selectOption("material-1");
  await dialog.getByLabel("搜索企业", { exact: true }).fill("测试企业"); await dialog.getByRole("button", { name: "搜索", exact: true }).click();
  await dialog.getByRole("combobox", { name: "搜索结果", exact: true }).selectOption("enterprise-1");
  // 原因留空仍可保存关联任务，名称与业务关联字段继续按正式表单提交。
  await expect(dialog.getByLabel("变更原因（选填）", { exact: true })).toHaveValue("");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("task-relations.png"), fullPage: true });
  await dialog.getByRole("button", { name: "保存计划", exact: true }).click(); await expect(dialog).toBeHidden();
  expect(saved).toMatchObject({ activityId: "activity-1", enterpriseId: "enterprise-1", materialId: "material-1", reason: "" });
  await expect(page.getByText("关联企业：关联测试企业", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "编辑计划", exact: true }).click(); await expect(dialog.getByRole("combobox", { name: "关联活动", exact: true })).toHaveValue("activity-1");
  await expect(dialog.getByRole("combobox", { name: "关联材料项", exact: true })).toHaveValue("material-1"); await expect(dialog.getByRole("combobox", { name: "搜索结果", exact: true })).toHaveValue("enterprise-1");
});

// 匿名与名单关联分别覆盖；跨项目伪造标识另由真实后端集成测试拒绝。
for (const linked of [false, true]) test(`evaluation submits ${linked ? "selected roster" : "anonymous"} response`, async ({ page }, info) => {
  await prepare(page); let saved: Record<string, unknown> | undefined;
  const modules = linked ? ["activities", "evaluation", "roster"] : ["activities", "evaluation"];
  await page.route("**/api/v1/projects/project-1", r => r.fulfill({ json: envelope({ ...project, status: "ACTIVE", enabledModules: modules }) }));
  await page.route("**/api/v1/projects/project-1/activities", r => r.fulfill({ json: envelope([{ id: "activity-1", name: "测试培训" }]) }));
  await page.route("**/api/v1/projects/project-1/activities/activity-1", r => r.fulfill({ json: envelope({ agenda: [] }) }));
  await page.route("**/api/v1/projects/project-1/activities/activity-1/surveys**", r => {
    if (r.request().method() === "POST") { saved = r.request().postDataJSON(); return r.fulfill({ json: envelope("response-1") }); }
    return r.fulfill({ json: envelope({ items: [{ id: "survey-1", name: "满意度问卷", enabled: true, questions: [{ code: "score", title: "满意度", type: "SCORE", required: true, options: [] }] }] }) });
  });
  await page.route("**/api/v1/projects/project-1/activities/activity-1/roster?**", r => r.fulfill({ json: envelope({ items: new URL(r.request().url()).searchParams.get("page") === "1" ? [{ id: "person-2", name: "名单乙", enterprise_name: "乙企业", position: "" }] : [{ id: "person-1", name: "名单甲", enterprise_name: "甲企业", position: "" }], page: 0, total: 26 }) }));
  await page.goto("/projects/project-1?tab=evaluation"); await page.getByRole("button", { name: "录入一份评价", exact: true }).click();
  const dialog = page.getByRole("dialog");
  if (linked) {
    await dialog.getByRole("button", { name: "搜索名单", exact: true }).click(); await dialog.getByRole("combobox", { name: "名单人员", exact: true }).selectOption("person-1");
    await dialog.getByRole("button", { name: "下一页", exact: true }).click(); await expect(dialog.getByRole("combobox", { name: "名单人员", exact: true })).toHaveValue("person-1");
  } else await expect(dialog.getByText("对应名单人员（可空）", { exact: true })).toHaveCount(0);
  await dialog.getByLabel("评分", { exact: true }).fill("5"); await dialog.getByLabel("录入说明（选填）", { exact: true }).fill("核对线下答卷");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath(`evaluation-${linked ? "linked" : "anonymous"}.png`), fullPage: true });
  await dialog.getByRole("button", { name: "保存评价明细", exact: true }).click(); await expect(dialog).toBeHidden();
  expect(saved).toMatchObject({ rosterId: linked ? "person-1" : null, respondentName: "", phone: "", answers: { score: 5 } });
});

// 四种宽度检查列表、向导、模板编辑器与键盘焦点，不使用真实业务或员工资料。
for (const width of [320, 768, 1024, 1440]) {
  test(`project and template interfaces fit ${width}px with keyboard focus`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 960 }); await prepare(page);
    const errors: string[] = []; page.on("pageerror", e => errors.push(e.message));
    await page.goto("/projects"); await expect(page.getByRole("link", { name: project.name })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath(`projects-${width}.png`), fullPage: true, animations: "disabled" });
    await page.getByRole("button", { name: "新建项目", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("button", { name: "创建项目" })).toBeDisabled();
    await dialog.getByRole("button", { name: /服务项目/ }).click();
      await expect(dialog.getByRole("button", { name: "创建项目" })).toBeDisabled();
    expect(await dialog.evaluate(el => el.getBoundingClientRect().width <= innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath(`wizard-${width}.png`), fullPage: true, animations: "disabled" });
    await page.keyboard.press("Escape"); await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: "新建项目", exact: true })).toBeFocused();
    await page.goto("/templates"); await page.getByRole("button", { name: "编辑草稿" }).click();
    await expect(dialog.getByLabel("模板名称", { exact: true })).toHaveValue(template.name);
    await dialog.getByLabel("模板名称", { exact: true }).focus(); await page.keyboard.press("Tab");
    await expect(dialog.getByLabel(/^模板编码/)).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath(`template-editor-${width}.png`), fullPage: true, animations: "disabled" });
    expect(errors).toEqual([]);
  });
}

test("creation requires active selection and preserves exact version with CSRF", async ({ page }) => {
  await prepare(page); const sent: { data: Record<string,unknown>; csrf: string | undefined }[] = [];
  await page.route("**/api/v1/projects", r => { sent.push({ data: r.request().postDataJSON(), csrf: r.request().headers()["x-xsrf-token"] }); return r.fulfill({ json: envelope(project.id) }); });
  const dialog = await wizard(page);
  await dialog.getByLabel("项目名称", { exact: true }).fill("正式测试项目");
  await expect(dialog.getByRole("button", { name: "创建项目" })).toBeEnabled();
  await dialog.getByRole("button", { name: "创建项目" }).click();
  await expect(page).toHaveURL(/\/projects\/project-1/);
  expect(sent).toHaveLength(1); expect(sent[0]?.csrf).toBe("project-test-csrf");
  expect(sent[0]?.data).toMatchObject({ typeId: type.id, templateVersionId: version.id, details: { name: "正式测试项目", departmentId: owner.departmentId, managerId: owner.id, startDate: "2026-10-01", endDate: "2026-10-31" } });
});

test("template version conflict preserves draft input and requires new selection", async ({ page }) => {
  await prepare(page);
  await page.route("**/api/v1/projects", r => r.fulfill({ status: 409, json: envelope(null, "TEMPLATE_UNAVAILABLE", "模板已更新，请重新选择") }));
  const dialog = await wizard(page); await dialog.getByLabel("项目名称", { exact: true }).fill("保留填写内容");
  await dialog.getByRole("button", { name: "创建项目" }).click();
  await expect(dialog.getByRole("alert")).toContainText("模板已更新");
  await expect(dialog.getByRole("button", { name: "创建项目" })).toBeDisabled();
  await dialog.getByRole("button", { name: /通用服务模板/ }).click();
  await expect(dialog.getByLabel("项目名称", { exact: true })).toHaveValue("保留填写内容");
  await expect(dialog.getByRole("button", { name: "创建项目" })).toBeEnabled();
});

test("template drafts stay separate from explicit publication and published history is readable", async ({ page }) => {
  await prepare(page); let publications = 0;
  await page.route("**/api/v1/admin/project-templates/templates/template-1/publish", r => { publications++; expect(r.request().postDataJSON()).toEqual({ revision: 1, reason: "已确认本版模板" }); return r.fulfill({ json: envelope("version-2") }); });
  await page.goto("/templates"); await page.getByRole("button", { name: "发布版本" }).click();
  const dialog = page.getByRole("dialog"); await expect(dialog).toContainText("V2");
  await expect(dialog.getByRole("button", { name: "确认发布" })).toBeDisabled(); expect(publications).toBe(0);
  await dialog.getByLabel("发布说明（选填）").fill("已确认本版模板"); await dialog.getByRole("checkbox", { name: /已核对版本/ }).check();
  await dialog.getByRole("button", { name: "确认发布" }).click(); await expect(dialog).toBeHidden(); expect(publications).toBe(1);
  await page.getByRole("button", { name: "版本记录" }).click(); await expect(dialog.getByRole("heading", { name: /通用服务模板/ })).toBeVisible();
  await expect(dialog.getByText("服务企业数 · 目标 10 家")).toBeVisible();
});

test("template editor enforces module dependencies and keeps stale edits visible", async ({ page }) => {
  await prepare(page);
  await page.route("**/api/v1/admin/project-templates/templates/template-1", r => r.fulfill({ status: 409, json: envelope(null, "REVISION_CONFLICT", "记录已被其他人修改，请刷新后核对") }));
  await page.goto("/templates"); await page.getByRole("button", { name: "编辑草稿" }).click();
  const dialog = page.getByRole("dialog"); await dialog.getByRole("checkbox", { name: "签到", exact: true }).check();
  await expect(dialog.getByRole("checkbox", { name: "活动", exact: true })).toBeChecked(); await expect(dialog.getByRole("checkbox", { name: "名单", exact: true })).toBeChecked();
  await dialog.getByRole("checkbox", { name: "活动", exact: true }).uncheck();
  await expect(dialog.getByRole("checkbox", { name: "签到", exact: true })).not.toBeChecked();
  await dialog.getByLabel("模板名称", { exact: true }).fill("保留的新名称"); await dialog.getByLabel("操作原因（选填）").fill("调整模板说明");
  await dialog.getByRole("checkbox", { name: /已核对模板预设/ }).check(); await dialog.getByRole("button", { name: "保存模板草稿" }).click();
  await expect(dialog.getByRole("alert")).toContainText("记录已被其他人修改"); await expect(dialog.getByLabel("模板名称", { exact: true })).toHaveValue("保留的新名称");
});

test("project details group common tabs and reject disabled optional routes", async ({ page }) => {
  await prepare(page, true); await page.goto("/projects/project-1");
  const navigation = page.getByRole("navigation", { name: "项目工作分组" }); await expect(navigation.getByRole("link")).toHaveCount(4);
  await expect(page.getByRole("button", { name: "编辑项目" })).toHaveCount(0);
  await page.goto("/projects/project-1?tab=members"); await expect(page.getByRole("button", { name: "添加内部成员" })).toHaveCount(0);
  await page.goto("/projects/project-1?tab=attendance"); await expect(page.getByRole("heading", { name: "此项目未启用该模块" })).toBeVisible();
});

test("cross department member authorization submits chosen employee with confirmation", async ({ page }) => {
  await prepare(page); let submitted: unknown;
  await page.route("**/api/v1/projects/project-1/members", r => { submitted = r.request().postDataJSON(); return r.fulfill({ json: envelope(null) }); });
  await page.goto("/projects/project-1?tab=members"); await page.getByRole("button", { name: "添加内部成员" }).click();
  const dialog = page.getByRole("dialog"); await dialog.getByRole("combobox", { name: "内部员工" }).selectOption(colleague.id);
  await expect(dialog.getByRole("option", { name: /授权管理者/ })).toHaveJSProperty("disabled", true);
  await dialog.getByLabel("职责说明").fill("跨部门协作"); await dialog.getByLabel("操作原因（选填）").fill("已确认加入本项目");
  await dialog.getByRole("checkbox", { name: /已核对员工身份/ }).check(); await dialog.getByRole("button", { name: "确认授权" }).click();
  await expect(dialog).toBeHidden(); expect(submitted).toMatchObject({ employeeId: colleague.id, responsibility: "MEMBER", duties: "跨部门协作", revision: 0 });
});

test("project list supports loading retry empty state and backend scope denial", async ({ page }) => {
  await prepare(page); let attempts = 0;
  await page.route("**/api/v1/projects?*", async r => {
    attempts++; if (attempts === 1) { await new Promise(resolve => setTimeout(resolve, 250)); return r.fulfill({ status: 503, json: envelope(null, "UNAVAILABLE", "服务暂时不可用") }); }
    return r.fulfill({ json: envelope({ items: [], total: 0, page: 0 }) });
  });
  await page.goto("/projects"); await expect(page.getByRole("heading", { name: "正在读取项目" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "项目加载失败" })).toBeVisible(); await page.getByRole("button", { name: "重试", exact: true }).click();
  await expect(page.getByRole("heading", { name: "暂无可访问项目" })).toBeVisible();
  await page.route("**/api/v1/projects/project-1", r => r.fulfill({ status: 404, json: envelope(null, "PROJECT_NOT_FOUND", "项目不存在或无权访问") }));
  await page.goto("/projects/project-1"); await expect(page.getByRole("heading", { name: "项目不存在或无权访问" })).toBeVisible();
});

test("project audit shows business changes without raw credentials or database fields", async ({ page }) => {
  await prepare(page); await page.goto("/projects/project-1?tab=audit"); await page.getByRole("button", { name: "查看变更" }).click();
  const dialog = page.getByRole("dialog"); await expect(dialog.getByText(project.name, { exact: true })).toBeVisible();
  await expect(dialog.getByText("委托或服务单位", { exact: true })).toBeVisible();
  await expect(dialog).not.toContainText("template_snapshot"); await expect(dialog).not.toContainText("password_hash");
});
