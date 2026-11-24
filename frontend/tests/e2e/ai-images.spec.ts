import { expect, test } from "../fixtures/isolated-test";

/** 真实页面在隔离接口夹具下验证侧栏、提交、恢复和窄屏，测试不调用 GPU 或发布业务文件。 */
test("员工在赛事大屏下进入图片工作台并提交分层任务", async ({ page }, testInfo) => {
  const success = (data: unknown) => ({ code: "OK", data });
  const existing = {
    id: "1763d063-5de4-4cef-8ba8-739f355038b3", kind: "GENERATE", format: "LANDSCAPE",
    prompt: "培训会主视觉", status: "SUCCEEDED", psd: false, createdAt: "2026-11-24T12:00:00Z",
  };
  let jobs: unknown[] = [];
  let rejected = true;
  await page.route("**/api/v1/**", route => route.fulfill({ status: 404, json: { code: "TEST_ROUTE_MISSING" } }));
  await page.route("**/api/v1/auth/me", route => route.fulfill({ json: success({
    id: "test-employee", username: "employee", displayName: "验收员工", roles: ["PROJECT_MEMBER"],
    permissions: ["workspace:view", "race:read"], passwordChangeRequired: false,
  }) }));
  await page.route("**/api/v1/auth/csrf", route => route.fulfill({
    json: success({ headerName: "X-XSRF-TOKEN", token: "image-csrf" }),
  }));
  await page.route("**/api/v1/ai-images/status", route => route.fulfill({ json: success({ enabled: true, online: false }) }));
  await page.route("**/api/v1/ai-images/jobs", route => {
    if (route.request().method() === "GET") return route.fulfill({ json: success(jobs) });
    expect(route.request().headers()["x-xsrf-token"]).toBe("image-csrf");
    const body = route.request().postData() ?? "";
    if (body.includes("name=\"from\"")) {
      expect(body).toContain(existing.id);
      jobs = [{ ...existing, status: "SUCCEEDED", psd: true, kind: "SPLIT", prompt: "" }];
    } else if (rejected) {
      rejected = false;
      return route.fulfill({ status: 503, json: { code: "TEST_OFFLINE", message: "暂时无法提交" } });
    } else {
      expect(body).toContain("LANDSCAPE");
      jobs = [existing];
    }
    return route.fulfill({ status: 202, json: success(existing.id) });
  });
  await page.goto("/ai-images");
  await expect(page.getByRole("heading", { name: "AI 生图与分层" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "工作机离线" })).toBeVisible();
  await expect(page.getByText("提交任务后，可以在这里查看进度和下载结果。")).toBeVisible();
  if (testInfo.project.name === "chromium") {
    const race = page.getByRole("link", { name: "赛事大屏", exact: true });
    await expect(race).toBeVisible();
    await expect(race.locator("../..").locator("xpath=following-sibling::*[1]").getByRole("link")).toHaveText("AI 生图与分层");
  }
  await page.getByLabel("图片描述").fill("培训会主视觉");
  const submit = page.locator("form button[type=submit]");
  await submit.click();
  await expect(page.getByRole("alert")).toHaveText("暂时无法提交");
  await submit.click();
  await expect(page.getByRole("button", { name: "下载 PNG" })).toBeVisible();
  await page.getByRole("button", { name: "拆分此图" }).click();
  await expect(page.getByLabel("或从我的成图选择")).toHaveValue(existing.id);
  await submit.click();
  await expect(page.getByRole("button", { name: "下载 PSD" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
