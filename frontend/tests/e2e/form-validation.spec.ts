import { expect, test, type Page } from "@playwright/test";

/** 在真实浏览器里提交隔离表单，验证红框、字段旁提示、折叠展开与焦点；不访问真实业务资料。 */
async function prepare(page: Page) {
  await page.route("**/api/v1/auth/me", route => route.fulfill({ json: { data: { id: "form-admin", username: "form-admin", displayName: "表单测试", roles: ["SYSTEM_ADMIN"], permissions: ["workspace:view", "project:read", "resource:read", "resource:manage"], passwordChangeRequired: false } } }));
  await page.route("**/api/v1/auth/csrf", route => route.fulfill({ json: { data: { headerName: "X-XSRF-TOKEN", token: "form-validation-csrf" } } }));
  await page.route("**/api/v1/resources?*", route => route.fulfill({ json: { data: { items: [], total: 0 } } }));
}

test("原生必填校验就地提示，修正时不跳到另一个字段", async ({ page }) => {
  await prepare(page);
  await page.goto("/resources?kind=VENUE");
  await page.getByRole("button", { name: "新增场地", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "维护场地", exact: true });
  await dialog.getByRole("button", { name: "保存资源", exact: true }).click();
  const name = dialog.locator('input[name="name"]');
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await expect(dialog.locator('input[name="profile.address"]')).toHaveAttribute("aria-invalid", "true");
  await expect(name).toBeFocused();
  await expect(name.locator("+ .field-error-message")).toHaveText("请填写此项");
  await name.fill("测试场地");
  await expect(name).not.toHaveAttribute("aria-invalid", "true");
  await expect(name).toBeFocused();
});

test("服务端错误展开对应折叠区并显示在字段下，修正后可保存", async ({ page }) => {
  await prepare(page);
  let attempts = 0;
  await page.route("**/api/v1/resources", route => {
    attempts++;
    return route.fulfill(attempts === 1
      ? { status: 400, json: { code: "VALIDATION_FAILED", message: "请检查输入内容", data: { "profile.businessStatus": "请检查经营状态内容" } } }
      : { json: { data: "new-test-resource" } });
  });
  await page.goto("/resources?kind=ENTERPRISE");
  await page.getByRole("button", { name: "新增企业", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "维护企业", exact: true });
  await dialog.getByLabel("名称", { exact: true }).fill("隔离测试企业");
  await dialog.getByRole("checkbox", { name: "已核对相似名称和地区，确认保留此企业", exact: true }).check();
  await dialog.getByRole("button", { name: "保存资源", exact: true }).click();
  const field = dialog.locator('textarea[name="profile.businessStatus"]');
  await expect(field.locator("xpath=ancestor::details")).toHaveAttribute("open", "");
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await expect(field).toBeFocused();
  await expect(field.locator("+ .field-error-message")).toHaveText("请检查经营状态内容");
  await expect(dialog.locator(".identity-error")).toHaveCount(0);
  await field.fill("正常经营");
  await expect(field.locator("+ .field-error-message")).toHaveCount(0);
  await dialog.getByRole("button", { name: "保存资源", exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(attempts).toBe(2);
});
