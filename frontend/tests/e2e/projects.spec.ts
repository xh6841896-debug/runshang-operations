import { chooseOption, expectSelection } from '../fixtures/select-option';
import { test, expect, type Page } from "../fixtures/isolated-test";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

// 页面测试使用明确的临时数据验证交互；权限和快照隔离另由真实容器集成测试覆盖。
const definition = { modules: [], stages: [{ code: "PREP", name: "项目准备", description: "核对委托依据" }], milestones: [], tasks: [{ name: "整理需求", stageCode: "PREP", description: "形成需求清单" }], indicators: [{ name: "服务企业数", unit: "家", target: 10, calculation: "按服务记录去重" }], materials: [{ name: "项目方案", required: true, description: "经确认版本" }], executionTypes: [], confirmationRole: "DEPARTMENT_MANAGER" };
const type = { id: "type-1", code: "SERVICE", name: "服务项目", description: "内部项目测试类型", status: "ACTIVE", sortOrder: 0, revision: 0, modules: [], confirmationRole: "SYSTEM_ADMIN" };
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
    if(path.endsWith("/partners"))return r.fulfill({json:envelope([])});
    // 概览使用真实结构的待办和阶段分页，避免通用项目列表桩掩盖组件数据契约问题。
    if (path.endsWith("/notices")) return r.fulfill({json:envelope({counts:[],todos:{items:[],total:0,page:0}})});
    if (path.endsWith("/work")) return r.fulfill({json:envelope({items:[],total:0,page:0})});
    if (path.endsWith("/reports")) return r.fulfill({json:envelope({summary:{},groups:[]})});
    // 风险看板使用正式结构，切回概览时仍须能读取计数和分页，避免错误夹具掩盖页面异常。
    if (path.endsWith("/execution-overview")) return r.fulfill({json:envelope({counts:[],risks:{items:[],total:0,page:0}})});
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
  return dialog;
}

/** 使用真实浏览器和正式表单验证新增关联在桌面、移动端的选择、回显及 CSRF 提交。 */
test("task business links can be selected saved and reopened", async ({ page }, info) => {
  await prepare(page); let saved: Record<string, unknown> | undefined;
  await page.route("**/api/v1/projects/project-1", r => r.fulfill({ json: envelope({ ...project, status: "ACTIVE", executionInitialized: true, enabledModules: ["activities"] }) }));
  await page.route("**/api/v1/projects/project-1/work-options", r => r.fulfill({ json: envelope({ stages: [], executions: [], activities: [{ id: "activity-1", name: "测试培训" }], materials: [{ id: "material-1", name: "活动总结" }] }) }));
  await page.route("**/api/v1/projects/project-1/resource-options?**", r => r.fulfill({ json: envelope({ items: [{ id: "enterprise-1", name: "关联测试企业", region: "测试地区", status: "ACTIVE" }], page: 0, total: 1 }) }));
  await page.route("**/api/v1/projects/project-1/work**", r => {
    if (new URL(r.request().url()).pathname.endsWith("work-options")) return r.fallback();
    if (r.request().method() === "POST") { saved = r.request().postDataJSON(); expect(r.request().headers()["x-xsrf-token"]).toBe("project-test-csrf"); return r.fulfill({ json: envelope("task-1") }); }
    return r.fulfill({ json: envelope({ items: saved ? [{ ...saved, id: "task-1", revision: 0, status: "NOT_STARTED", progress: 0, result: "", canExecute: true, activityName: "测试培训", enterpriseName: "关联测试企业", materialName: "活动总结" }] : [], total: saved ? 1 : 0, page: 0 }) });
  });
  await page.goto("/projects/project-1?tab=tasks"); await page.getByRole("button", { name: "新增任务", exact: true }).click();
  const dialog = page.getByRole("dialog"); await dialog.getByLabel("名称", { exact: true }).fill("核对活动成果");
  await expect(dialog.locator("details")).toHaveCount(0);
  await expect(dialog.getByRole("button",{name:"新建企业",exact:true})).toHaveCount(0);
  await chooseOption(dialog.getByRole("combobox", { name: "关联活动", exact: true }), "activity-1"); await chooseOption(dialog.getByRole("combobox", { name: "关联材料项", exact: true }), "material-1");
  await dialog.getByRole("combobox", { name: "关联企业", exact: true }).fill("测试企业");
  await page.getByRole("option", { name: "关联测试企业 · 测试地区", exact: true }).click();
  const inner=dialog.locator('.el-select__input').first();
  await expect(inner).toHaveCSS('border-top-width','0px');await expect(inner).toHaveCSS('box-shadow','none');
  await expect(dialog.locator('.el-select__wrapper').first()).not.toHaveCSS('box-shadow','none');
  expect((await dialog.locator('.el-select__wrapper').first().boundingBox())!.height).toBeLessThanOrEqual(44);
  // 原因留空仍可保存关联任务，名称与业务关联字段继续按正式表单提交。
  await expect(dialog.getByLabel("变更原因（选填）", { exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("task-relations.png"), fullPage: true });
  await dialog.getByRole("button", { name: "保存计划", exact: true }).click(); await expect(dialog).toBeHidden();
  expect(saved).toMatchObject({ activityId: "activity-1", enterpriseId: "enterprise-1", materialId: "material-1", reason: "" });
  await expect(page.getByText("关联企业：关联测试企业", { exact: true })).toBeVisible();
  await page.getByRole("button",{name:"核对活动成果的更多操作",exact:true}).click();
  await page.locator('.record-action-popover:visible').getByRole("button", { name: "编辑计划", exact: true }).click(); await expectSelection(dialog.getByRole("combobox", { name: "关联活动", exact: true }),"activity-1");
  await expectSelection(dialog.getByRole("combobox", { name: "关联材料项", exact: true }),"material-1"); await expect(dialog.getByText("关联测试企业", {exact:true})).toBeVisible();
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
  await page.goto("/projects/project-1?tab=activities&activity=activity-1&activityTab=evaluation"); await page.getByRole("button", { name: "录入一份评价", exact: true }).click();
  const dialog = page.getByRole("dialog");
  if (linked) {
    await dialog.getByRole("button", { name: "搜索名单", exact: true }).click(); await chooseOption(dialog.getByRole("combobox", { name: "名单人员", exact: true }), "person-1");
    await dialog.getByRole("button", { name: "下一页", exact: true }).click(); await expectSelection(dialog.getByRole("combobox", { name: "名单人员", exact: true }),"person-1");
  } else await expect(dialog.getByText("对应名单人员（可空）", { exact: true })).toHaveCount(0);
  await dialog.getByLabel("评分", { exact: true }).fill("5");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath(`evaluation-${linked ? "linked" : "anonymous"}.png`), fullPage: true });
  await dialog.getByRole("button", { name: "保存评价明细", exact: true }).click(); await expect(dialog).toBeHidden();
  expect(saved).toMatchObject({ rosterId: linked ? "person-1" : null, respondentName: "", phone: "", answers: { score: 5 } });
});

// 四种宽度检查列表、简化创建表单、类型编辑器与键盘焦点，不使用真实业务或员工资料。
for (const width of [320, 768, 1024, 1440]) {
  test(`project and type interfaces fit ${width}px with keyboard focus`, async ({ page }, info) => {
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
    // 已成功保存草稿可以直接关闭，再次打开的恢复能力由草稿专项用例覆盖。
    await page.keyboard.press("Escape"); await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: "新建项目", exact: true })).toBeFocused();
    await page.goto("/templates"); await page.getByRole("button", { name: "编辑类型" }).click();
    await expect(dialog.getByLabel("类型名称", { exact: true })).toHaveValue(type.name);
    await dialog.getByLabel("类型名称", { exact: true }).focus(); await page.keyboard.press("Tab");
    await expect(dialog.getByRole("checkbox", { name: "活动", exact: true })).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath(`template-editor-${width}.png`), fullPage: true, animations: "disabled" });
    expect(errors).toEqual([]);
  });
}

test("creation only requires name and type and sends CSRF without a template", async ({ page }) => {
  await prepare(page); const sent: { data: Record<string,unknown>; csrf: string | undefined }[] = [];
  await page.route("**/api/v1/projects", r => { sent.push({ data: r.request().postDataJSON(), csrf: r.request().headers()["x-xsrf-token"] }); return r.fulfill({ json: envelope(project.id) }); });
  const dialog = await wizard(page);
  await dialog.getByLabel("项目名称", { exact: true }).fill("正式测试项目");
  await expect(dialog.getByRole("button", { name: "创建项目" })).toBeEnabled();
  await dialog.getByRole("button", { name: "创建项目" }).click();
  await expect(page).toHaveURL(/\/projects\/project-1/);
  expect(sent).toHaveLength(1); expect(sent[0]?.csrf).toBe("project-test-csrf");
  expect(sent[0]?.data).toMatchObject({ typeId: type.id, details: { name: "正式测试项目", departmentId: owner.departmentId, managerId: owner.id, objective: "", startDate: null, endDate: null } });
  expect(sent[0]?.data).not.toHaveProperty("templateVersionId");
  await expect(page.getByRole("region", { name: "项目下一步" })).toHaveCount(0);
  await expect(page.locator(".operation-toast")).toContainText("项目已创建。");
});

test("disabled type conflict preserves draft input and allows a fresh selection", async ({ page }) => {
  await prepare(page);
  await page.route("**/api/v1/projects", r => r.fulfill({ status: 409, json: envelope(null, "PROJECT_TYPE_UNAVAILABLE", "项目类型已停用，请重新选择") }));
  const dialog = await wizard(page); await dialog.getByLabel("项目名称", { exact: true }).fill("保留填写内容");
  await dialog.getByRole("button", { name: "创建项目" }).click();
  await expect(dialog.getByRole("alert")).toContainText("项目类型已停用");
  await expect(dialog.getByRole("button", { name: "创建项目" })).toBeDisabled();
  await dialog.getByRole("button", { name: /服务项目/ }).click();
  await expect(dialog.getByLabel("项目名称", { exact: true })).toHaveValue("保留填写内容");
  await expect(dialog.getByRole("button", { name: "创建项目" })).toBeEnabled();
});

/** 类型保存直接可用，不发送发布请求；名称保留及依赖联动覆盖真实表单行为。 */
test("type creation generates code on the server and needs no publication", async ({ page }) => {
  await prepare(page); let saved: Record<string, unknown> | undefined;
  await page.route("**/api/v1/admin/project-templates/types", r => { saved = r.request().postDataJSON(); return r.fulfill({ json: envelope("type-new") }); });
  await page.goto("/templates");
  await expect(page.getByRole("button", { name: "发布版本" })).toHaveCount(0);
  await page.getByRole("button", { name: "新建项目类型" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("类型编码", { exact: true })).toHaveCount(0);
  await dialog.getByLabel("类型名称", { exact: true }).fill("企业培训");
  await dialog.getByRole("checkbox", { name: "签到", exact: true }).check();
  await expect(dialog.getByRole("checkbox", { name: "活动", exact: true })).toBeChecked();
  await expect(dialog.getByRole("checkbox", { name: "名单", exact: true })).toBeChecked();
  await dialog.getByRole("button", { name: "保存类型", exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(saved).toMatchObject({ name: "企业培训", code: "", confirmationRole: "SYSTEM_ADMIN" });
  expect(saved?.modules).toEqual(expect.arrayContaining(["activities", "roster", "attendance"]));
});

test("type editor keeps stale edits visible without unnecessary reason fields", async ({ page }) => {
  await prepare(page);
  await page.route("**/api/v1/admin/project-templates/types/type-1", r => r.fulfill({ status: 409, json: envelope(null, "REVISION_CONFLICT", "记录已被其他人修改，请刷新后核对") }));
  await page.goto("/templates"); await page.getByRole("button", { name: "编辑类型" }).click();
  const dialog = page.getByRole("dialog"); await dialog.getByRole("checkbox", { name: "签到", exact: true }).check();
  await expect(dialog.getByRole("checkbox", { name: "活动", exact: true })).toBeChecked(); await expect(dialog.getByRole("checkbox", { name: "名单", exact: true })).toBeChecked();
  await dialog.getByRole("checkbox", { name: "活动", exact: true }).uncheck();
  await expect(dialog.getByRole("checkbox", { name: "签到", exact: true })).not.toBeChecked();
  await dialog.getByLabel("类型名称", { exact: true }).fill("保留的新名称");
  await expect(dialog.getByLabel("操作原因（选填）")).toHaveCount(0);
  await dialog.getByRole("button", { name: "保存类型" }).click();
  await expect(dialog.locator('p[role="alert"]')).toContainText("记录已被其他人修改"); await expect(dialog.getByLabel("类型名称", { exact: true })).toHaveValue("保留的新名称");
});

/** 桌面和手机均验证编辑、删除之间的实际距离，两个按钮打开各自弹窗。 */
test("type row actions have separate hit areas and open the matching dialog", async ({ page }) => {
  await prepare(page); await page.goto("/templates");
  const edit = page.getByRole("button", { name: "编辑类型", exact: true });
  const remove = page.getByRole("button", { name: "删除类型", exact: true });
  const left = await edit.boundingBox(), right = await remove.boundingBox();
  expect(left).toBeTruthy(); expect(right).toBeTruthy();
  expect(right!.x - left!.x - left!.width).toBeGreaterThanOrEqual(16);
  await edit.click(); await expect(page.getByRole("dialog")).toContainText("编辑项目类型");
  await page.keyboard.press("Escape");
  await remove.click(); await expect(page.getByRole("dialog")).toContainText("服务项目");
  await expect(page.getByRole("dialog").getByRole("button", { name: "确认移入", exact: true })).toBeVisible();
});

// 创建反馈作为浮层显示，旧 created 地址也不再产生下一步引导或占用内容高度。
test("created project shows a transient popup without next-step guidance", async ({ page }) => {
  await prepare(page);
  await page.goto("/projects/project-1?created=1");
  await expect(page.getByRole("heading", {name: project.name, exact: true})).toBeVisible();
  await expect(page.getByRole("region", {name: "项目下一步"})).toHaveCount(0);
  await expect(page.locator(".operation-toast")).toContainText("项目已创建。");
  await expect(page.locator(".project-page > .identity-notice")).toHaveCount(0);
  await expect(page.locator(".operation-toast")).toHaveCount(0, {timeout: 6000});
});

// 员工待办直达材料后可以上传；界面能力来自服务端，上传不夹带清单分类写入。
test("assigned employee uploads a folder with individual retry and compact file rows", async ({ page },info) => {
  await prepare(page, true); let classificationWrites=0,failedSecond=false;
  const versions: {id:string;version:number;filename:string;sizeBytes:number;uploadedAt:string;uploadedBy:string;originalPath:string}[]=[];
  await page.route("**/api/v1/resource-files/policy",r=>r.fulfill({json:envelope({available:true,maxBytes:52428800,extensions:["pdf"]})}));
  const item = { id: "material-1", name: "项目方案", required: true, description: "", status: "MISSING", revision: 0, ownerId: owner.id, ownerName: owner.displayName, directoryName: "项目材料", categoryId: null, categoryName: null, workId: null, workName: null, activityId: null, serviceId: null, supplementary: false, canUpload: true };
  await page.route("**/api/v1/projects/project-1", r => r.fulfill({json: envelope({...project, status: "ACTIVE", canManage: false, executionInitialized: true})}));
  await page.route("**/api/v1/projects/project-1/work-options", r => r.fulfill({json: envelope({stages: [], executions: [], activities: [], materials: []})}));
  await page.route("**/api/v1/projects/project-1/materials**", r => {
    const path = new URL(r.request().url()).pathname;
    if(path.endsWith("/partners"))return r.fulfill({json:envelope([])});
    if (r.request().method() === "PUT") { classificationWrites++; return r.fulfill({json: envelope(null)}); }
    if (path.endsWith("/files")) {
      if (r.request().method() === "POST") {
        expect(r.request().headers()["x-xsrf-token"]).toBe("project-test-csrf");
        const body=r.request().postDataBuffer()!.toString("utf8");
        expect(body.match(/name="revision"\r\n\r\n(\d+)/)?.[1]).toBe(String(versions.length));
        const originalPath=body.match(/name="originalPath"\r\n\r\n([^\r\n]+)/)?.[1]||"";
        const filename=originalPath.split("/").at(-1)!;
        // 只让其中一份首次扫描失败，已经保存的附件仍进入正式列表，且不会再传一遍。
        if(filename==="方案二.pdf"&&!failedSecond){failedSecond=true;return r.fulfill({status:422,json:{code:"FILE_REJECTED",message:"这一份未通过扫描"}});}
        const version=versions.length+1,id="version-"+version;
        versions.push({id,version,filename,sizeBytes:4783921,uploadedAt:"2026-10-12T03:00:00Z",uploadedBy:owner.displayName,originalPath});
        return r.fulfill({json:envelope(id)});
      }
      return r.fulfill({json:envelope({uploadEnabled:true,canUpload:true,material:{revision:versions.length},versions:[...versions].reverse()})});
    }
    return r.fulfill({json: envelope({items: [{...item,status:versions.length?"COMPLETED":"MISSING"}], total: 1, page: 0})});
  });
  await page.goto("/projects/project-1?tab=materials");
  await expect(page.getByRole("button", {name: "上传与文件", exact: true})).toBeVisible();
  const summary = await page.locator(".project-detail-summary").boundingBox(), nav = await page.locator(".project-feature-nav").boundingBox();
  expect(nav!.y - summary!.y - summary!.height).toBeGreaterThanOrEqual(12);
  expect(nav!.y - summary!.y - summary!.height).toBeLessThanOrEqual(32);
  await expect(page.getByRole("button", {name:"查看文件",exact:true})).toHaveCount(0);
  await expect(page.locator(".identity-table").getByText("只读", {exact: true})).toHaveCount(0);
  await page.getByRole("button", {name: "上传与文件", exact: true}).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", {name: "保存分类"})).toHaveCount(0);
  const folder=info.outputPath("过程材料"),nested=path.join(folder,"设计");
  await mkdir(nested,{recursive:true});
  await writeFile(path.join(nested,"方案.pdf"),"%PDF-fixture-one");
  await writeFile(path.join(nested,"方案二.pdf"),"%PDF-fixture-two");
  await dialog.getByLabel("选择上传文件夹",{exact:true}).setInputFiles(folder);
  await dialog.getByRole("button", {name: "开始保存"}).click();
  const saved=dialog.getByRole("region",{name:"已收集文件",exact:true});
  await saved.getByRole("button",{name:"过程材料",exact:true}).click();
  await saved.getByRole("button",{name:"设计",exact:true}).click();
  await expect(saved.getByText("方案.pdf",{exact:true})).toBeVisible();
  await expect(saved.getByText("V1",{exact:true})).toBeVisible();
  await expect(saved.getByText(/4\.6 MB/)).toBeVisible();
  await expect(dialog.getByText(/线下送审|将此版定稿/)).toHaveCount(0);
  await expect(dialog.getByText("这一份未通过扫描",{exact:true})).toBeVisible();
  await dialog.getByRole("button",{name:"重试",exact:true}).click();
  await expect(saved.getByText("V2",{exact:true})).toBeVisible();
  await expect(saved.getByText("过程材料/设计/方案二.pdf",{exact:true})).toBeVisible();
  expect(versions.map(file=>file.filename)).toEqual(["方案.pdf","方案二.pdf"]);
  expect(classificationWrites).toBe(0);
  if(info.project.name==="chromium")await dialog.screenshot({path:info.outputPath("material-files.png")});
  await page.keyboard.press("Escape");
  await expect(page.locator(".identity-table").getByText("已收集",{exact:true})).toBeVisible();
});

// 同一正式接口覆盖弹窗保存和列表完成，均不要求执行结果或普通确认勾选。
for (const mode of ["更新进度", "标记完成"]) test(`task ${mode} accepts an empty result without reason input`, async ({ page }) => {
  await prepare(page); let submitted: Record<string, unknown> | undefined;
  await page.route("**/api/v1/projects/project-1", r => r.fulfill({ json: envelope({ ...project, status: "ACTIVE", executionInitialized: true }) }));
  const work = { id: "work-1", projectId: project.id, revision: 0, kind: "TASK", name: "整理培训资料", description: "", ownerId: owner.id, ownerName: owner.displayName, collaborators: [], status: "NOT_STARTED", progress: 0, result: "", priority: "NORMAL", canExecute: true };
  await page.route("**/api/v1/projects/project-1/work?**", r => r.fulfill({ json: envelope({ items: [work], total: 1, page: 0 }) }));
  await page.route("**/api/v1/projects/project-1/work/work-1/progress", r => { submitted = r.request().postDataJSON(); return r.fulfill({ json: envelope(null) }); });
  await page.goto("/projects/project-1?tab=tasks");
  await page.getByRole("button", { name: mode, exact: true }).click();
  if (mode === "更新进度") {
    const dialog = page.getByRole("dialog");
    await chooseOption(dialog.getByRole("combobox", { name: "执行状态", exact: true }), "COMPLETED");
    await expect(dialog.getByRole("checkbox")).toHaveCount(0);
    await expect(dialog.getByLabel("操作原因（选填）")).toHaveCount(0);
    await dialog.getByRole("button", { name: "保存进度", exact: true }).click();
    await expect(dialog).toBeHidden();
  }
  await expect.poll(() => submitted).toBeDefined();
  expect(submitted).toMatchObject({ status: "COMPLETED", progress: 100, result: "", reason: "" });
});

test("project details keep common entries and reject disabled optional routes", async ({ page }) => {
  await prepare(page, true); await page.goto("/projects/project-1");
  const navigation = page.getByRole("navigation", { name: "项目分区", exact: true });
  // 单层导航按现行规则显示常用模块，低频入口仍须可达。
  await expect(navigation.getByRole("link")).toHaveText(['概览','材料','任务','问题']);
  await expect(navigation.getByRole("link", { name: "概览", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(navigation.getByRole("link", { name: "活动", exact: true })).toHaveCount(0);
  await page.locator(".project-feature-more").click();await page.locator(".project-feature-menu").getByRole("link",{name:"成员",exact:true}).click();
  await expect(page.locator(".project-feature-more.selected")).toContainText("成员");
  await expect(page.getByRole("button", { name: "编辑项目" })).toHaveCount(0);
  await page.goto("/projects/project-1?tab=members"); await expect(page.getByRole("button", { name: "批量添加成员" })).toHaveCount(0);
  await page.goto("/projects/project-1?tab=attendance"); await expect(page.getByRole("heading", { name: "此项目未启用该模块" })).toBeVisible();
});

test("cross department member authorization submits chosen employee with confirmation", async ({ page }) => {
  await prepare(page); let submitted: unknown;
  await page.route("**/api/v1/projects/project-1/members/batch", r => { submitted = r.request().postDataJSON(); return r.fulfill({ json: envelope(null) }); });
  await page.goto("/projects/project-1?tab=members"); await page.getByRole("button", { name: "批量添加成员" }).click();
  const dialog = page.getByRole("dialog"); await dialog.getByRole("checkbox", { name: new RegExp(colleague.displayName) }).check();
  await expect(dialog.locator('select[name="responsibility"] option[value="MANAGER"]')).toHaveJSProperty("disabled", true);
  await dialog.getByLabel("职责说明").fill('协助整理资料'); await expect(dialog.getByLabel("操作原因（选填）")).toHaveCount(0);
  await dialog.getByRole("checkbox", { name: /已核对员工身份/ }).check(); await dialog.getByRole("button", { name: "添加所选 1 人" }).click();
  await expect(dialog).toBeHidden(); expect(submitted).toMatchObject({ employeeIds: [colleague.id], responsibility: "MEMBER", duties: "协助整理资料", revision: 0 });
});

test("project list supports loading retry empty state and backend scope denial", async ({ page }) => {
  await prepare(page); let attempts = 0;
  // 明确观察加载状态后才释放首次响应，避免慢机器在页面导航期间错过固定的250毫秒窗口。
  let releaseLoading!: () => void;
  const loadingGate = new Promise<void>(resolve => { releaseLoading = resolve; });
  await page.route("**/api/v1/projects?*", async r => {
    attempts++; if (attempts === 1) { await loadingGate; return r.fulfill({ status: 503, json: envelope(null, "UNAVAILABLE", "服务暂时不可用") }); }
    return r.fulfill({ json: envelope({ items: [], total: 0, page: 0 }) });
  });
  await page.goto("/projects"); await expect(page.getByRole("heading", { name: "正在读取项目" })).toBeVisible(); releaseLoading();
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


/** 真实界面使用服务端完成率；排列切换保留区域、状态、图标和详情入口，无任务不显示虚构百分比。 */
test("project list and cards retain task progress region and owner", async ({ page }) => {
  await prepare(page);
  await page.route("**/api/v1/projects?*", r => r.fulfill({ json: envelope({ items: [{ ...project, taskTotal: 5, taskCompleted: 2, progress: 40 }, { ...project, id: "empty-project", name: "尚无任务项目", taskTotal: 0, taskCompleted: 0, progress: null, status: "ACTIVE" }], total: 2, page: 0 }) }));
  await page.goto("/projects");
  const list=page.locator('.art-business-table');
  await expect(list.getByRole("columnheader", { name: /^所属区域/ })).toBeVisible();
  // 两个项目位于同一区域，分别核对两行，避免同名文本产生严格模式歧义。
  await expect(list.getByText("宁德", { exact: true })).toHaveCount(2);
  await expect(list.getByRole("row").nth(1).getByText("宁德", { exact: true })).toBeVisible();
  await expect(list.getByRole("row").nth(2).getByText("宁德", { exact: true })).toBeVisible();
  await expect(list.getByRole("progressbar", { name: "任务完成率" })).toHaveAttribute("aria-valuenow","40");
  await expect(list.locator(".el-table__body-wrapper").getByText("暂无任务", { exact: true })).toBeVisible();
  // Art 表格将主副文本直接放在单元格中，继续检查两行真实编号和负责人。
  await expect(list.locator(".el-table__body-wrapper .business-record-code")).toHaveCount(2);
  await expect(list.locator(".el-table__body-wrapper tbody").getByText(owner.displayName,{exact:true})).toHaveCount(2);
  await page.getByRole("button", { name: "卡片视图", exact: true }).click();
  await expect(page.getByRole("button", { name: "卡片视图", exact: true })).toHaveAttribute("aria-pressed","true");
  await expect(page.locator(".project-preview-card")).toHaveCount(2);
  await expect(page.getByRole("progressbar", { name: "任务完成率" })).toHaveAttribute("aria-valuenow","40");
  await expect(page.getByText("暂无任务", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "列表视图", exact: true }).click();
  await expect(list).toBeVisible();
});

/** 项目编号由后台统一分配，不再增加自定义编号输入及冲突处理步骤。 */
test("project creation uses automatic numbering without redundant input",async({page})=>{
  await prepare(page);let submitted:Record<string,unknown>|undefined;
  await page.route('**/api/v1/projects',r=>{submitted=r.request().postDataJSON();return r.fulfill({json:envelope(project.id)});});
  const dialog=await wizard(page);await expect(dialog.getByLabel('项目编号',{exact:true})).toHaveCount(0);
  await expect(dialog.getByLabel('服务对象',{exact:true})).toHaveCount(0);
  await dialog.getByLabel('项目名称',{exact:true}).fill('自动编号项目');await dialog.getByRole('button',{name:'创建项目',exact:true}).click();
  await expect(page).toHaveURL(/projects\/project-1/);expect(submitted).not.toHaveProperty('code');
});


// 所有启用模块仍使用原有tab地址；隔离数据让低屏导航检查不依赖真实业务记录或后台写入。
const allModules = ["activities", "lecturers", "roster", "attendance", "enterpriseService", "evaluation"];
const stageRow = { id: "stage-1", kind: "STAGE", name: "保留阶段计划", description: "", ownerName: owner.displayName, status: "NOT_STARTED", priority: "NORMAL", progress: 0, result: "", revision: 0, canExecute: false };
async function prepareAllModules(page: Page) {
  await prepare(page);
  await page.route("**/api/v1/projects/project-1**", route => {
    const url = new URL(route.request().url()), path = url.pathname;
    if (path.endsWith("/project-1")) return route.fulfill({ json: envelope({ ...project, status: "ACTIVE", executionInitialized: true, enabledModules: allModules, snapshot: { ...snapshot, source: "TYPE" } }) });
    if (["/activities", "/enterprise-services", "/communications", "/resource-usages"].some(suffix => path.endsWith(suffix))) return route.fulfill({ json: envelope([]) });
    if (path.endsWith("/work-options")) return route.fulfill({ json: envelope({ stages: [], executions: [], activities: [], materials: [] }) });
    if (path.endsWith("/work")) {
      const items = url.searchParams.get("kind") === "TASK" ? Array.from({ length: 25 }, (_, index) => ({ ...stageRow, id: "task-nav-" + index, kind: "TASK", name: "导航可达性任务 " + (index + 1) })) : [stageRow];
      return route.fulfill({ json: envelope({ items, total: items.length, page: 0 }) });
    }
    if (path.endsWith("/materials") || path.endsWith("/indicators")) return route.fulfill({ json: envelope({ items: [], total: 0, page: 0 }) });
    if (path.endsWith("/closure")) return route.fulfill({ json: envelope({ canConfirm: false, confirmers: [], risks: [] }) });
    return route.fallback();
  });
}

// 手机只常驻四个业务入口，靠后的协作功能从更多菜单进入，不横向铺满所有模块。
for (const width of [390, 393]) test(`phone project navigation stays compact at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 480 }); await prepareAllModules(page);
  await page.goto("/projects/project-1?tab=activities");
  const navigation = page.getByRole("navigation", { name: "项目分区", exact: true });
  await expect(navigation.getByRole("link")).toHaveText(["概览","材料","活动","任务","问题"]);
  await expect.poll(async () => (await navigation.boundingBox())!.height).toBeLessThanOrEqual(130);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator(".project-feature-more").click();await page.locator(".project-feature-menu").getByRole("link",{name:"日志",exact:true}).click();
  await expect(page).toHaveURL(/tab=audit$/);
  await expect(page.locator(".project-feature-more.selected")).toContainText("日志");
});

test("project common entries and more features stay reachable on a short screen", async ({ page }, testInfo) => {
  const errors: string[] = []; page.on("pageerror", error => errors.push(error.message));
  await prepareAllModules(page);
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 480 });
  await page.goto("/projects/project-1?tab=tasks");
  // 长列表导航场景显式选择25条，默认10条分页由分页回归单独核对。
  await chooseOption(page.getByRole("combobox", { name: "每页显示条数", exact: true }), "25");
  const navigation = page.getByRole("navigation", { name: "项目分区", exact: true });
  await expect(page.getByText("导航可达性任务 25", { exact: true })).toBeVisible();
  // 先离开页面顶部，再从常驻导航展开更多，不能要求用户滚到长任务列表底部寻找入口。
  await page.evaluate(() => window.scrollBy(0, 700));
  await expect(navigation.getByRole("link")).toHaveText(["概览","材料","活动","任务","问题"]);
  const box = (await navigation.boundingBox())!;
  expect(box.height).toBeLessThanOrEqual(130); expect(box.y).toBeGreaterThanOrEqual(63); expect(box.y + box.height).toBeLessThanOrEqual(481);
  // 低频功能统一位于同层更多菜单，验证滚动后仍可操作且进入原授权模块。
  for(const name of ['阶段','指标','执行记录','企业服务','成员','资源快照','沟通','日志']){
    await page.locator('.project-feature-more').click();
    await expect(page.locator('.project-feature-menu').getByRole('link',{name,exact:true})).toBeVisible();
    await page.locator('.project-feature-menu').getByRole('link',{name,exact:true}).click();
    await expect(page.locator('.project-feature-more.selected')).toContainText(name);
  }
  // 入口可选中还不足以证明内容可用，继续保留标题进入视口及页面无异常的原检查。
  await expect(page.getByRole('heading',{name:'项目操作日志',exact:true})).toBeInViewport();
  expect(errors).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath("compact-project-navigation.png") });
});

/** 复核截图中的实际新建执行事项，并覆盖共用弹窗的任务和问题，长页面开窗不能移动常驻导航。 */
test("new work dialogs at a scrolled position preserve the sticky shell",async({page})=>{
  await prepareAllModules(page); await page.setViewportSize({width:1440,height:900});
  for(const [tab,name] of [["tasks","新增任务"],["executions","新增执行记录"],["issues","新增问题"]]) {
    await page.goto("/projects/project-1?tab="+tab);
    const trigger=page.getByRole("button",{name,exact:true}); await expect(trigger).toBeVisible();
    // 保持业务按钮真实存在，仅增加其前方留白以稳定得到页面底部的已滚动场景。
    await page.locator(".project-module").first().evaluate(el=>{(el as HTMLElement).style.marginTop="1800px";});
    await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight)); await trigger.click();
    const dialog=page.getByRole("dialog",{name,exact:true}); await expect(dialog).toBeVisible();
    const scroll=await page.evaluate(()=>scrollY); expect(scroll).toBeGreaterThan(1000);
    // 页面到底时浏览器可产生不足一个像素的取整差异，不能把该差异误判为导航位移。
    expect(Math.abs((await page.locator(".art-sidebar").boundingBox())!.y)).toBeLessThan(1); expect(Math.abs((await page.locator(".art-header").boundingBox())!.y)).toBeLessThan(1);
    await dialog.getByRole("button",{name:"取消",exact:true}).click(); await expect(dialog).toBeHidden();
    await expect(page.locator("body")).not.toHaveClass(/el-popup-parent--hidden/);
    expect(await page.evaluate(()=>scrollY)).toBe(scroll);
  }
});

test("project more features follow direct links and keep the current module", async ({ page }) => {
  await prepareAllModules(page);
  await page.goto("/projects/project-1?tab=audit");
  const navigation = page.getByRole("navigation", { name: "项目分区", exact: true });
  await expect(page.locator(".project-feature-more.selected")).toContainText("日志");
  await page.locator(".project-feature-more").click();
  const current = page.locator(".project-feature-menu").getByRole("link",{name:"日志",exact:true});
  await expect(current).toHaveClass(/selected/);
  await expect(page.getByRole("heading", { name: "项目操作日志", exact: true })).toBeVisible();
  const before = await page.evaluate(() => window.history.length);
  await current.click();
  await expect(page).toHaveURL(/tab=audit$/);
  expect(await page.evaluate(() => window.history.length)).toBe(before);
  await navigation.getByRole("link", { name: "任务", exact: true }).click();
  await expect(page).toHaveURL(/tab=tasks$/);
  await page.goBack();
  await expect(page.locator(".project-feature-more.selected")).toContainText("日志");
});

// 历史模板项目仍保留阶段和原始数据，只停止请求、呈现独立里程碑页面及里程碑预设。
for (const initialized of [false, true]) test("historical project hides milestones while retaining " + (initialized ? "active stages" : "stage presets"), async ({ page }) => {
  await prepare(page);
  const requestedKinds: string[] = [];
  await page.route("**/api/v1/projects/project-1", route => route.fulfill({ json: envelope({ ...project, status: initialized ? "ACTIVE" : "DRAFT", executionInitialized: initialized, snapshot: { ...snapshot, source: "TEMPLATE", definition: { ...definition, milestones: [{ name: "旧里程碑", stageCode: "PREP", description: "历史预设" }] } } }) }));
  await page.route("**/api/v1/projects/project-1/work?*", route => {
    requestedKinds.push(new URL(route.request().url()).searchParams.get("kind") || "");
    return route.fulfill({ json: envelope({ items: [stageRow], total: 1, page: 0 }) });
  });
  await page.goto("/projects/project-1?tab=stages");
  if (initialized) {
    await expect(page.getByText("保留阶段计划", { exact: true })).toBeVisible();
    expect(requestedKinds).toContain("STAGE");
  } else {
    await expect(page.getByRole("heading", { name: "阶段预设", exact: true })).toBeVisible();
    await expect(page.getByText("PREP · 项目准备", { exact: true })).toBeVisible();
  }
  await expect(page.getByRole("heading", { name: /里程碑/ })).toHaveCount(0);
  await expect(page.getByText("旧里程碑", { exact: true })).toHaveCount(0);
  expect(requestedKinds).not.toContain("MILESTONE");
});


/** 双重身份的实际页面只保留一个退回入口，提交仍使用确认人的原动作与版本号。 */
test("pending initiation uses one return-to-draft entry for a manager who can confirm", async ({ page }) => {
  await prepare(page); let submitted: Record<string, unknown> | undefined;
  await page.route("**/api/v1/projects/project-1", r => r.fulfill({ json: envelope({ ...project, status: "PENDING_CONFIRMATION" }) }));
  await page.route("**/api/v1/projects/project-1/confirmation", r => r.fulfill({ json: envelope({ confirmers: [owner], canConfirm: true }) }));
  await page.route("**/api/v1/projects/project-1/transition", r => { submitted = r.request().postDataJSON(); return r.fulfill({ json: envelope(null) }); });
  await page.goto("/projects/project-1");
  await expect(page.getByRole("button", { name: "撤回提交", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "项目更多操作", exact: true }).click();
  await expect(page.getByRole("button", { name: "退回草稿", exact: true })).toHaveCount(1);
  await page.getByRole("button", { name: "退回草稿", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "退回草稿", exact: true });
  await dialog.getByRole("button", { name: "退回草稿", exact: true }).click(); await expect(dialog).toBeHidden();
  expect(submitted).toMatchObject({ action: "RETURN", revision: 0, reason: "" });
});

/** 下一步直接打开同一立项弹窗；默认管理员角色的项目也能明确指定普通员工。 */
test("initiation adds eligible confirmer and submits with refreshed revision", async ({ page }) => {
  await prepare(page); let added = false, submitted: Record<string, unknown> | undefined;
  const director = { id: "employee-1", displayName: "测试员工", departmentId: "dept-1", departmentName: "项目运营部" };
  await page.route("**/api/v1/projects/project-1", r => r.fulfill({ json: envelope({ ...project, revision: added ? 1 : 0, snapshot: { ...snapshot, definition: { ...definition, confirmationRole: "SYSTEM_ADMIN" } } }) }));
  await page.route("**/api/v1/projects/project-1/confirmation", r => r.fulfill({ json: envelope({ confirmers: added ? [director] : [], canConfirm: false, eligibleEmployees: [director] }) }));
  await page.route("**/api/v1/projects/project-1/confirmers", r => { expect(r.request().postDataJSON()).toMatchObject({ employeeId: director.id, revision: 0 }); added = true; return r.fulfill({ json: envelope(null) }); });
  await page.route("**/api/v1/projects/project-1/transition", r => { submitted = r.request().postDataJSON(); return r.fulfill({ json: envelope(null) }); });
  await page.goto("/projects/project-1?created=1&tab=members");
  const originalUrl = page.url();
  await page.getByRole("region", { name: "项目状态操作" }).getByRole("button", { name: "提交立项", exact: true }).click();
  await expect(page).toHaveURL(originalUrl);
  const dialog = page.getByRole("dialog"); await dialog.getByRole("button", { name: "添加确认人", exact: true }).click();
  await chooseOption(dialog.getByRole("combobox", { name: "选择员工" }), director.id);
  await dialog.getByRole("button", { name: "添加并选中", exact: true }).click();
  await expectSelection(dialog.getByRole("combobox", { name: "指定立项确认人" }),director.id);
  await dialog.getByRole("button", { name: "提交立项", exact: true }).click();
  await expect(dialog).toBeHidden(); expect(submitted).toMatchObject({ action: "SUBMIT", revision: 1, confirmerId: director.id });
});

/** 项目周期到分钟直接提交并回显，不经过 UTC 时区转换，也不截断为日期。 */
test("project creation preserves planned start and end minutes", async ({ page }) => {
  await prepare(page); let sent: Record<string, unknown> | undefined;
  await page.route("**/api/v1/projects", r => { sent = r.request().postDataJSON(); return r.fulfill({ json: envelope(project.id) }); });
  const dialog = await wizard(page); await dialog.getByLabel("项目名称", { exact: true }).fill("分钟计划项目");
  // 简化后周期字段直接可见，仍核对提交精度。
  await dialog.getByLabel("计划开始时间", { exact: true }).fill("2026-10-11T09:35"); await dialog.getByLabel("计划结束时间", { exact: true }).fill("2026-10-11T17:45");
  await dialog.getByRole("button", { name: "创建项目", exact: true }).click(); await expect(page).toHaveURL(/projects\/project-1/);
  expect(sent).toMatchObject({ details: { startDate: "2026-10-11T09:35", endDate: "2026-10-11T17:45" } });
});

// 创建流程在同一窗口维护类型时保留已填信息，并用服务端返回标识自动选择新类型。
test("inline type creation preserves form and creates project with returned type", async ({ page }, info) => {
  await prepare(page); let created = false; let sent: Record<string, unknown> | undefined;
  const newType = { ...type, id: "inline-type", name: "会展项目" };
  await page.route("**/api/v1/projects/catalog", r => r.fulfill({ json: envelope({ types: created ? [type, newType] : [type], versions: [] }) }));
  await page.route("**/api/v1/admin/project-templates/types", r => { created = true; return r.fulfill({ json: envelope(newType.id) }); });
  await page.route("**/api/v1/projects", r => { sent = r.request().postDataJSON(); return r.fulfill({ json: envelope(project.id) }); });
  const dialog = await wizard(page);
  await dialog.getByLabel("项目名称", { exact: true }).fill("会展流程验证");
  await dialog.getByRole("button", { name: "新建类型", exact: true }).click();
  const editor = page.getByRole("dialog", { name: "新建项目类型", exact: true });
  await editor.getByLabel("类型名称", { exact: true }).fill(newType.name);
  await editor.getByRole("button", { name: "保存类型", exact: true }).click();
  const create = page.getByRole("dialog", { name: "新建项目", exact: true });
  await expect(editor).toBeHidden();
  await expect(create.getByRole("button", { name: newType.name, exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(create.getByLabel("项目名称", { exact: true })).toHaveValue("会展流程验证");
  await page.screenshot({ path: info.outputPath("inline-type-created.png"), fullPage: true });
  await create.getByRole("button", { name: "创建项目", exact: true }).click();
  await expect(page).toHaveURL(/projects\/project-1/);
  expect(sent).toMatchObject({ typeId: newType.id, details: { name: "会展流程验证" } });
});

// 内嵌管理复用原版本校验和停用规则，返回时旧选择失效但项目草稿保留。
test("inline type management clears disabled selection and keeps project input", async ({ page }) => {
  await prepare(page); let disabled = false;
  await page.route("**/api/v1/projects/catalog", r => r.fulfill({ json: envelope({ types: disabled ? [] : [type], versions: [] }) }));
  await page.route("**/api/v1/admin/project-templates/types/type-1", r => { disabled = true; expect(r.request().postDataJSON()).toMatchObject({status:"DISABLED", revision:0}); return r.fulfill({json:envelope(type.id)}); });
  await wizard(page);
  const create = page.getByRole("dialog", { name: "新建项目", exact: true });
  await create.getByLabel("项目名称", { exact: true }).fill("保留草稿");
  await create.getByRole("button", { name: "管理类型", exact: true }).click();
  const manager = page.getByRole("dialog", { name: "管理项目类型", exact: true });
  await manager.getByRole("button", { name: "编辑类型", exact: true }).click();
  const editor = manager;
  await expect(page.getByRole("dialog")).toHaveCount(1);
  // 类型使用状态已经直接展开。
  await chooseOption(editor.getByRole("combobox", { name:"使用状态", exact:true }), "DISABLED");
  await editor.getByRole("button", { name: "保存类型", exact: true }).click();
  await expect(manager.getByRole("button", {name:"编辑类型",exact:true})).toBeVisible();
  await manager.getByRole("button", { name: "返回新建项目", exact: true }).click();
  await expect(create.getByLabel("项目名称", { exact: true })).toHaveValue("保留草稿");
  await expect(create.getByRole("button", { name: "创建项目", exact: true })).toBeDisabled();
});

// 仅有项目创建权限的员工不能看到类型维护入口，也不会请求管理员目录。
test("project creator without type permission can only choose existing types", async ({ page }) => {
  await prepare(page);
  await page.route("**/api/v1/auth/me", r => r.fulfill({ json: envelope({ ...user, roles: ["PROJECT_MANAGER"], permissions: ["workspace:view", "project:read", "project:manage"] }) }));
  const dialog = await wizard(page);
  await expect(dialog.getByRole("button", { name: "新建类型", exact: true })).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "管理类型", exact: true })).toHaveCount(0);
  await dialog.getByLabel("项目名称", { exact: true }).fill("已有类型项目");
  await expect(dialog.getByRole("button", { name: "创建项目", exact: true })).toBeEnabled();
});


// 状态按钮同处摘要操作区；不同状态和窄屏不能重新生成独立操作行。
for (const status of ["DRAFT", "ACTIVE"]) test(`workflow header consolidates ${status} actions`, async ({page},info)=>{
  await prepare(page);
  await page.route("**/api/v1/projects/project-1",r=>r.fulfill({json:envelope({...project,status,executionInitialized:status==="ACTIVE"})}));
  await page.route("**/api/v1/projects/project-1/closure",r=>r.fulfill({json:envelope({risks:[],confirmers:[],canConfirm:false})}));
  await page.goto("/projects/project-1");
  const header=page.locator(".project-detail-summary");
  await expect(header.getByRole("button",{name:status==="DRAFT"?"提交立项":"检查并提交结项",exact:true})).toBeVisible();
  await header.getByRole("button",{name:"项目更多操作",exact:true}).click();
  await expect(page.locator(".project-action-menu:visible").getByRole("button",{name:"取消项目",exact:true})).toBeVisible();
  await expect(page.locator(".project-page > .execution-lifecycle")).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:info.outputPath(`workflow-${status}.png`),fullPage:true});
});

// 取消已修改草稿会保留继续填写的选择，空白草稿则直接退出。
test("workflow dirty form preserves input until explicit discard",async({page})=>{
  await prepare(page);// 强制草稿保存失败，验证未持久化编辑的退出确认。
  await page.route("**/api/v1/form-drafts/*",r=>r.request().method()==="PUT"?r.fulfill({status:503,json:{code:"DRAFT_UNAVAILABLE",message:"测试草稿保存失败"}}):r.fallback());
  const dialog=await wizard(page);
  await dialog.getByLabel("项目名称",{exact:true}).fill("暂未保存的项目");
  await dialog.getByRole("button",{name:"取消",exact:true}).click();
  await page.getByRole("button",{name:"继续填写",exact:true}).click();
  await expect(dialog.getByLabel("项目名称",{exact:true})).toHaveValue("暂未保存的项目");
  await dialog.getByRole("button",{name:"取消",exact:true}).click();
  await page.getByRole("button",{name:"放弃修改",exact:true}).click();
  await expect(dialog).toBeHidden();
});

// 活动标识由地址传递，第二场的名单、签到和评价不能静默切回第一场。
test("workflow keeps activity across roster attendance and evaluation",async({page})=>{
  await prepare(page);const activities=[{id:"a1",name:"第一场",status:"PLANNED"},{id:"a2",name:"第二场",status:"PLANNED"}];
  await page.route("**/api/v1/projects/project-1",r=>r.fulfill({json:envelope({...project,status:"ACTIVE",enabledModules:["activities","roster","attendance","evaluation"]})}));
  await page.route("**/api/v1/projects/project-1/activities**",r=>{
    const path=new URL(r.request().url()).pathname;
    if(path.endsWith("/activities"))return r.fulfill({json:envelope(activities)});
    if(path.endsWith("/attendance"))return r.fulfill({json:envelope({nodes:[],counts:[]})});
    if(path.endsWith("/roster")||path.endsWith("/surveys"))return r.fulfill({json:envelope({items:[],total:0,page:0})});
    return r.fulfill({json:envelope({agenda:[]})});
  });
  await page.goto("/projects/project-1?tab=activities&activity=a2&activityTab=roster");
  await expect(page).toHaveURL(/\/activities\/project-1\/a2\?/);
  for(const name of ["现场签到","活动评价","报名与名单"]){
    await page.getByRole("navigation",{name:"当前活动分区",exact:true}).getByRole("link",{name,exact:true}).click();
    await expect(page).toHaveURL(/\/activities\/project-1\/a2\?/);
  }
});

// 风险记录位于第二个服务端页，直接跳到记录后返回必须重新读取结项检查。
test("workflow closure locates paginated risk and refreshes on return",async({page})=>{
  await prepare(page);let checks=0;
  await page.route("**/api/v1/projects/project-1",r=>r.fulfill({json:envelope({...project,status:"ACTIVE",executionInitialized:true})}));
  await page.route("**/api/v1/projects/project-1/closure",r=>{checks++;return r.fulfill({json:envelope({risks:[{id:"task-26",name:"需要处理的任务",kind:"TASK",risk:"未完成"}],confirmers:[],canConfirm:false})});});
  const tasks=Array.from({length:26},(_,i)=>({id:`task-${i+1}`,name:i===25?"需要处理的任务":`其他任务${i}`,kind:"TASK",status:"NOT_STARTED",progress:0,collaborators:[],priority:"NORMAL",canExecute:true}));
  await page.route("**/api/v1/projects/project-1/work?**",r=>{const pageIndex=Number(new URL(r.request().url()).searchParams.get("page"));return r.fulfill({json:envelope({items:tasks.slice(pageIndex*25,(pageIndex+1)*25),total:26,page:pageIndex})});});
  await page.goto("/projects/project-1");await page.getByRole("button",{name:"检查并提交结项",exact:true}).click();
  await page.getByRole("dialog").getByRole("button",{name:"去处理",exact:true}).click();
  await expect(page.locator("#record-task-26")).toBeVisible();
  await expect(page.locator("#record-task-26")).toHaveClass(/focused-record/);
  // 具体任务使用独立工作页；先走其真实返回项目入口，再重新读取结项检查。
  await expect(page).toHaveURL(/\/tasks\/project-1\/task-26\?/);
  const before=checks;await page.getByRole('link',{name:'返回项目',exact:true}).click();
  await page.locator(".project-summary-actions").getByRole("button",{name:"返回结项检查",exact:true}).click();
  await expect(page.getByRole("dialog",{name:"提交结项",exact:true})).toBeVisible();expect(checks).toBeGreaterThan(before);
});

// 材料只有一个归属入口，沿用当前活动，保存清单后继续到同一材料的文件窗口。
test("workflow material saves affiliation and continues to files",async({page})=>{
  await prepare(page);let saved:Record<string,unknown>|undefined;
  await page.route("**/api/v1/projects/project-1",r=>r.fulfill({json:envelope({...project,status:"ACTIVE",executionInitialized:true,enabledModules:["activities"]})}));
  await page.route("**/api/v1/projects/project-1/activities",r=>r.fulfill({json:envelope([{id:"a2",name:"第二场"}])}));
  await page.route("**/api/v1/projects/project-1/work-options",r=>r.fulfill({json:envelope({stages:[],executions:[],activities:[],materials:[]})}));
  await page.route("**/api/v1/projects/project-1/materials**",r=>{
    if(r.request().method()==="POST"){saved=r.request().postDataJSON();return r.fulfill({json:envelope("new-material")});}
    if(new URL(r.request().url()).pathname.endsWith("/files"))return r.fulfill({json:envelope({uploadEnabled:false,canUpload:true,material:{name:"第二场成果",revision:0,directory_name:"项目材料"},versions:[],reviews:[]})});
    return r.fulfill({json:envelope({items:saved?[{...saved,id:"new-material",status:"MISSING",canUpload:true}]:[],total:saved?1:0,page:0})});
  });
  await page.goto("/projects/project-1?tab=materials&activity=a2");await page.getByRole("button",{name:"新增材料项",exact:true}).click();
  const dialog=page.getByRole("dialog");await dialog.getByLabel("材料名称",{exact:true}).fill("第二场成果");
  await expectSelection(dialog.getByRole("combobox",{name:"材料归属",exact:true}),"activity:a2");
  await dialog.getByRole("button",{name:"保存并上传文件",exact:true}).click();
  await expect(page.getByRole("dialog")).toContainText("第二场成果");
  expect(saved).toMatchObject({activityId:"a2",workId:null,serviceId:null});
  await expect(page.getByRole("button",{name:"上传与文件",exact:true})).toHaveCount(1);
});


// 企业选择继续使用项目授权目录，搜索失败保留宿主草稿，恢复后仅提交真实选项标识。
test("workflow resource lookup failure preserves task input and recovers",async({page})=>{
  await prepare(page);let available=false,saved:Record<string,unknown>|undefined;
  await page.route("**/api/v1/projects/project-1",r=>r.fulfill({json:envelope({...project,status:"ACTIVE",executionInitialized:true})}));
  await page.route("**/api/v1/projects/project-1/work-options",r=>r.fulfill({json:envelope({stages:[],executions:[],activities:[],materials:[]})}));
  await page.route("**/api/v1/projects/project-1/resource-options?**",r=>{
    return !available?r.fulfill({status:503,json:envelope(null,"TEMPORARY","资源读取失败，请重试")}):r.fulfill({json:envelope({items:[{id:"chosen-enterprise",name:"流程内企业",region:"测试地区",status:"ACTIVE"}],total:1,page:0})});
  });
  await page.route("**/api/v1/projects/project-1/work",r=>{saved=r.request().postDataJSON();return r.fulfill({json:envelope("new-task")});});
  await page.goto("/projects/project-1?tab=tasks");await page.getByRole("button",{name:"新增任务",exact:true}).click();
  const host=page.getByRole("dialog",{name:"新增任务",exact:true});await host.getByLabel("名称",{exact:true}).fill("等待资源的任务");
  const picker=host.getByRole("combobox",{name:"关联企业",exact:true});await picker.fill("流程内企业");
  await expect(host.getByRole('alert')).toContainText('资源读取失败');await expect(host.getByLabel("名称",{exact:true})).toHaveValue("等待资源的任务");
  available=true;await host.getByRole("button",{name:"重试",exact:true}).click();await picker.click();await page.getByRole("option",{name:"流程内企业 · 测试地区",exact:true}).click();
  await host.getByRole('button',{name:'保存计划',exact:true}).click();await expect(host).toBeHidden();
  expect(saved).toMatchObject({name:"等待资源的任务",enterpriseId:"chosen-enterprise"});
});


// 具备独立资源维护权限时仍可在任务内新建企业；拒绝保存不能清空宿主，成功后直接选用新标识。
test("workflow creates resource in flow and preserves host on server rejection",async({page})=>{
  await prepare(page);let attempts=0,input:Record<string,unknown>|undefined;
  await page.route("**/api/v1/auth/me",r=>r.fulfill({json:envelope({...user,permissions:[...user.permissions,"resource:read","resource:manage"]})}));
  await page.route("**/api/v1/projects/project-1",r=>r.fulfill({json:envelope({...project,status:"ACTIVE",executionInitialized:true})}));
  await page.route("**/api/v1/projects/project-1/work-options",r=>r.fulfill({json:envelope({stages:[],executions:[],activities:[],materials:[]})}));
  await page.route("**/api/v1/resources",r=>{attempts++;input=r.request().postDataJSON();return attempts===1?r.fulfill({status:409,json:envelope(null,"RESOURCE_DUPLICATE","请核对重复企业")}):r.fulfill({json:envelope("new-enterprise")});});
  await page.goto("/projects/project-1?tab=tasks");await page.getByRole("button",{name:"新增任务",exact:true}).click();
  const host=page.getByRole("dialog",{name:"新增任务",exact:true});await host.getByLabel("名称",{exact:true}).fill("等待资源的任务");
  await host.getByRole("button",{name:"新建企业",exact:true}).click();
  const resource=page.getByRole("dialog",{name:"新建企业",exact:true});await resource.getByLabel("名称",{exact:true}).fill("流程内企业");await resource.getByLabel("联系人",{exact:true}).fill("测试联系人");
  await resource.getByRole("button",{name:"保存并选用",exact:true}).click();await expect(resource.locator('p[role="alert"]')).toContainText("请核对重复企业");
  await expect(host.getByLabel("名称",{exact:true})).toHaveValue("等待资源的任务");await expect(resource.getByLabel("联系人",{exact:true})).toHaveValue("测试联系人");
  await resource.getByRole("checkbox").check();await resource.getByRole("button",{name:"保存并选用",exact:true}).click();
  await expect(resource).toBeHidden();await expect(host.getByText("流程内企业",{exact:true})).toBeVisible();
  expect(input).toMatchObject({kind:"ENTERPRISE",name:"流程内企业",duplicateReviewed:true,profile:{contact:"测试联系人"}});
});
