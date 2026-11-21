import { expect, test, type Page } from "../fixtures/isolated-test";

// 通过真实表单提交验证入口精简与历史字段保留，使用隔离接口数据，不修改当前服务器资料。
const envelope = (data: unknown) => ({ code: "OK", data });
const profile = { contact: "", phone: "", address: "", industry: "", businessStatus: "", expertise: "", organization: "", resourceType: "", capacity: 0, facilities: "", logistics: "", notes: "" };
async function prepare(page: Page, resource?: Record<string, unknown>) {
  await page.route("**/api/v1/auth/me", route => route.fulfill({ json: envelope({ id: "admin", username: "admin", displayName: "管理员", roles: ["SYSTEM_ADMIN"], permissions: ["workspace:view", "project:read", "project:manage", "resource:read", "resource:manage"], passwordChangeRequired: false }) }));
  await page.route("**/api/v1/auth/csrf", route => route.fulfill({ json: envelope({ headerName: "X-XSRF-TOKEN", token: "form-refinement-csrf" }) }));
  await page.route("**/api/v1/resources?*", route => route.fulfill({ json: envelope({ items: resource ? [resource] : [], total: resource ? 1 : 0 }) }));
  await page.route("**/api/v1/resources/resource-old/files", route => route.fulfill({ json: envelope([]) }));
  await page.route("**/api/v1/resources/resource-old/history", route => route.fulfill({ json: envelope([]) }));
}

test("新增企业只填写一个分类且不要求信用代码", async ({ page }) => {
  await prepare(page);
  let saved: Record<string, any> | undefined;
  await page.route("**/api/v1/resources", route => { saved = route.request().postDataJSON(); return route.fulfill({ json: envelope("enterprise-new") }); });
  await page.goto("/resources?kind=ENTERPRISE");
  await page.getByRole("button", { name: "新增企业", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "新增企业", exact: true });
  await expect(dialog.getByLabel("统一社会信用代码", { exact: true })).toHaveCount(0);
  await expect(dialog.getByLabel("资源类型", { exact: true })).toHaveCount(0);
  await expect(dialog.getByLabel("行业", { exact: true })).toHaveCount(0);
  // 必要资料直接填写，冗余资料不再通过折叠保留录入。
  await expect(dialog.locator("details")).toHaveCount(0);
  await expect(dialog.getByLabel("联系人", { exact: true })).toBeVisible();
  await expect(dialog.getByLabel("联系电话", { exact: true })).toBeVisible();
  await expect(dialog.getByRole('combobox',{name:'使用状态',exact:true})).toBeVisible();
  const inner=dialog.locator('.region-picker input').first();
  await expect(inner).toHaveCSS('border-top-width','0px');
  await expect(inner).toHaveCSS('box-shadow','none');
  await expect(dialog.locator('.region-picker').first()).toHaveCSS('border-top-width','1px');
  await dialog.getByLabel("名称", { exact: true }).fill("测试技术服务企业");
  await dialog.getByLabel("行业 / 资源类型", { exact: true }).fill("信息技术服务");
  await dialog.getByRole("checkbox", { name: "已核对相似名称和地区，确认保留此企业", exact: true }).check();
  await dialog.getByRole("button", { name: "保存资料", exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(saved).toMatchObject({ kind: "ENTERPRISE", creditCode: "", profile: { industry: "信息技术服务", resourceType: "" } });
});

test("企业分类兼容旧类型且普通编辑保留已有信用代码", async ({ page }) => {
  const resource = { id: "resource-old", kind: "ENTERPRISE", name: "历史企业", region: "福建省", creditCode: "91350100TEST000001", profile: { ...profile, resourceType: "数字化服务", address: "历史地址", businessStatus: "正常经营", notes: "原有备注" }, status: "ACTIVE", revision: 2 };
  await prepare(page, resource);
  let saved: Record<string, any> | undefined;
  await page.route("**/api/v1/resources/resource-old", route => { saved = route.request().postDataJSON(); return route.fulfill({ json: envelope(resource.id) }); });
  await page.goto("/resources?kind=ENTERPRISE");
  await page.getByRole("button", { name: "历史企业", exact: true }).click();
  const drawer = page.getByRole("dialog", { name: "企业详情", exact: true });
  await expect(drawer.locator("dt").filter({ hasText: "行业 / 资源类型" })).toHaveCount(1);
  await expect(drawer.locator("dt").filter({ hasText: /^行业$/ })).toHaveCount(0);
  await drawer.getByRole("button", { name: "编辑资料", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "编辑企业", exact: true });
  await expect(dialog.getByLabel("行业 / 资源类型", { exact: true })).toHaveValue("数字化服务");
  await dialog.getByLabel("行业 / 资源类型", { exact: true }).fill("企业管理咨询");
  await dialog.getByRole("button", { name: "保存资料", exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(saved).toMatchObject({ creditCode: resource.creditCode, revision: 2, profile: { industry: "企业管理咨询", resourceType: "数字化服务", address: "历史地址", businessStatus: "正常经营", notes: "原有备注" } });
});

test("讲师表单取消所属机构并保留原有机构资料", async ({ page }) => {
  await prepare(page, { id: "resource-old", kind: "LECTURER", name: "历史讲师", region: "福建省", creditCode: null, profile: { ...profile, resourceType: "个人", organization: "历史培训机构" }, status: "ACTIVE", revision: 1 });
  let saved: Record<string, any> | undefined;
  await page.route("**/api/v1/resources/resource-old", route => { saved = route.request().postDataJSON(); return route.fulfill({ json: envelope("resource-old") }); });
  await page.goto("/resources?kind=LECTURER");
  await page.getByRole("button", { name: "历史讲师", exact: true }).click();
  await page.getByRole("dialog", { name: "讲师详情", exact: true }).getByRole("button", { name: "编辑资料", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "编辑讲师", exact: true });
  await expect(dialog.getByLabel("所属机构", { exact: true })).toHaveCount(0);
  await dialog.getByLabel("助理 / 机构联系人", { exact: true }).fill("李老师");
  await dialog.getByRole("button", { name: "保存资料", exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(saved).toMatchObject({ profile: { organization: "历史培训机构", resourceType: "个人", contact: "李老师" } });
});

// 检查浏览器计算样式，防止仅设置 border-style 时再次出现默认的 3px 深色边框。
test("活动空态使用浅色细实线并保留操作按钮", async ({ page }) => {
  await prepare(page);
  const definition = { modules: ["activities"], stages: [], milestones: [], tasks: [], indicators: [], materials: [], executionTypes: [], confirmationRole: "SYSTEM_ADMIN" };
  await page.route("**/api/v1/projects/project-empty**", route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/activities")) return route.fulfill({ json: envelope([]) });
    if (path.endsWith("/confirmation")) return route.fulfill({ json: envelope({ canConfirm: false, confirmers: [] }) });
    if (path.endsWith("/closure")) return route.fulfill({ json: envelope({ canConfirm: false, confirmers: [], risks: [] }) });
    return route.fulfill({ json: envelope({ id: "project-empty", code: "RS-2026-001", name: "空活动项目", departmentId: "dept-1", departmentName: "项目部", managerId: "admin", managerName: "管理员", status: "ACTIVE", revision: 0, canManage: true, executionInitialized: true, enabledModules: definition.modules, members: [], snapshot: { source: "TYPE", typeId: "type-1", typeCode: "TRAINING", typeName: "企业培训", templateName: "企业培训", version: 1, definition } }) });
  });
  await page.goto("/projects/project-empty?tab=activities");
  await page.getByRole("link",{name:"管理本项目活动",exact:true}).click();
  const state = page.locator(".activity-center > .page-state");
  await expect(state.getByRole("heading", { name: "尚无活动", exact: true })).toBeVisible();
  await expect(state).toHaveCSS("border-top-style", "solid");
  await expect(state).toHaveCSS("border-top-width", "1px");
  await expect(state).toHaveCSS("border-radius", "8px");
  await expect(page.getByRole("button", { name: "新建活动", exact: true })).toBeVisible();
});
