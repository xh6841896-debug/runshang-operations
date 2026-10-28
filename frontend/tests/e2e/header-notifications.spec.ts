import { expect, test } from "../fixtures/isolated-test";

// 浏览器回归只访问模拟业务接口，验证铃铛、消息阅读和焦点，不创建或改动真实用户数据。
test("搜索框显示快捷键提示，铃铛在当前页展开可操作的消息", async ({ page }) => {
  const envelope = (data: unknown) => ({ code: "OK", data });
  await page.route("**/api/v1/**", route => route.fulfill({ status: 404, json: { code: "MOCK_UNDEFINED", message: "测试接口未声明" } }));
  await page.route("**/api/v1/auth/me", route => route.fulfill({ json: envelope({ id: "header-user", username: "header-user", displayName: "测试员工", roles: ["PROJECT_MANAGER"], permissions: ["workspace:view", "project:read", "project:manage", "resource:read", "resource:manage"], passwordChangeRequired: false }) }));
  await page.route("**/api/v1/auth/csrf", route => route.fulfill({ json: envelope({ headerName: "X-XSRF-TOKEN", token: "header-csrf" }) }));
  await page.route("**/api/v1/resources?*", route => route.fulfill({ json: envelope({ items: [], total: 0, page: 0 }) }));
  let read = false;
  await page.route("**/api/v1/projects/notices**", route => {
    if (route.request().method() === "POST") { read = route.request().postDataJSON().read; return route.fulfill({ json: envelope(null) }); }
    return route.fulfill({ json: envelope({ counts: [], todos: { total: 1, page: 0, items: [{ id: "pending-1", projectId: "project-1", projectName: "测试培训项目", name: "请确认项目立项", kind: "CONFIRMATION", risk: "CONFIRMATION", read }] } }) });
  });
  await page.goto("/resources");
  const search = page.getByRole("button", { name: "搜索工作空间", exact: true });
  await expect(search).toBeVisible(); await expect(search.locator("kbd")).toHaveText("Ctrl K");
  const bell = page.getByRole("button", { name: "消息通知", exact: true });
  // 复现滚到正文下方再展开消息：下拉层不能改变页面位置或留下抽屉的滚动锁。
  await page.locator(".workspace-content").evaluate(element => { (element as HTMLElement).style.minHeight = "2000px"; });
  await page.evaluate(() => window.scrollTo(0, 700));
  const before = await page.evaluate(() => scrollY);
  await bell.click();
  const drawer = page.getByRole("dialog", { name: "消息通知", exact: true });
  await expect(drawer.getByRole("link", { name: "请确认项目立项" })).toHaveAttribute("href", "/projects/project-1?tab=overview");
  await expect(page).toHaveURL(/\/resources(?:\?|$)/);
  expect(await page.evaluate(() => scrollY)).toBe(before);
  expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).not.toBe("hidden");
  expect(await drawer.evaluate(element => element.getBoundingClientRect().bottom <= innerHeight)).toBe(true);
  await drawer.getByRole("button", { name: "标为已读", exact: true }).click();
  await expect(drawer.getByRole("button", { name: "标为未读", exact: true })).toBeVisible();
  expect(read).toBe(true);
  await page.keyboard.press("Escape"); await expect(drawer).toBeHidden(); await expect(bell).toBeFocused();
  await bell.click(); await expect(drawer).toBeVisible();
  await page.mouse.click(10, page.viewportSize()!.height - 10); await expect(drawer).toBeHidden();
  expect(await page.evaluate(() => scrollY)).toBe(before);
});
