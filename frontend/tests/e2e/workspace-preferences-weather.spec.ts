import { expect, test, type Page } from "../fixtures/isolated-test";

const baseUser = { id: "workspace-preference-a", username: "workspace-test", displayName: "设置验收", departmentId: "workspace-dept", roles: ["PROJECT_MEMBER"], permissions: ["workspace:view", "project:read"], passwordChangeRequired: false };
const envelope = (data: unknown) => ({ code: "OK", data });
async function prepare(page: Page, account: () => typeof baseUser = () => baseUser) {
  // 全部业务请求使用隔离夹具，定位和天气也由浏览器模拟，不读取或修改真实账号资料。
  await page.route("**/api/v1/**", route => route.fulfill({ status: 404, json: { code: "TEST_ROUTE_MISSING" } }));
  await page.route("**/api/v1/auth/me", route => route.fulfill({ json: envelope(account()) }));
  await page.route("**/api/v1/auth/csrf", route => route.fulfill({ json: envelope({ headerName: "X-XSRF-TOKEN", token: "workspace-csrf" }) }));
  await page.route("**/api/v1/projects?**", route => route.fulfill({ json: envelope({ items: [], page: 0, total: 0 }) }));
  await page.route("**/api/v1/projects/notices?**", route => route.fulfill({ json: envelope({ counts: [], todos: { items: [], page: 0, total: 0 } }) }));
  await page.route("**/api/v1/projects/reports", route => route.fulfill({ json: envelope({ summary: {} }) }));
  await page.route("https://api.bigdatacloud.net/data/reverse-geocode-client?**", route => route.fulfill({json:{city:"福州市",locality:"鼓楼区"}}));
}
async function settings(page: Page) {
  await page.getByRole('button',{name:'系统设置',exact:true}).click();
  return page.locator('.art-settings-drawer');
}

/** 账号菜单统一进入设置分类，路由往返及整页刷新均不重置三个工作台偏好。 */
test("account settings survive navigation reload and stay isolated by employee", async ({ page, context }) => {
  let account = baseUser; await prepare(page, () => account);
  await context.grantPermissions(["geolocation"]); await context.setGeolocation({ latitude: 26.075653, longitude: 119.3063 });
  await page.route("https://api.open-meteo.com/v1/forecast?**", route => route.fulfill({ json: { current: { temperature_2m: 25, weather_code: 2 } } }));
  await page.goto("/"); await expect(page.getByRole("heading", { name: "日程日历", exact: true })).toBeVisible();
  await expect(page.locator(".dashboard-heading").getByRole("button", { name: "工作台设置" })).toHaveCount(0);
  const preferences = await settings(page); await preferences.getByRole("switch", { name: "天气", exact: true }).uncheck(); await preferences.getByRole("switch", { name: "日程日历", exact: true }).uncheck(); await preferences.getByRole("switch", { name: "项目动态", exact: true }).uncheck();
  await page.goto("/");
  await expect(page.locator(".weather-widget")).toHaveCount(0); await expect(page.locator(".dashboard-tile[data-widget=calendar],.dashboard-tile[data-widget=updates]")).toHaveCount(0);
  await page.goto("/account/security"); const settingsContent = await settings(page); await expect(settingsContent.getByRole("switch", { name: "天气", exact: true })).not.toBeChecked();
  await page.goto("/"); await page.reload(); await expect(page.locator(".dashboard-tile[data-widget=calendar],.dashboard-tile[data-widget=updates]")).toHaveCount(0);
  const saved = await page.evaluate(id => JSON.parse(localStorage.getItem("runshang.workspace-widgets.v1:" + id)!), baseUser.id); expect(saved).toEqual({ weather: false, calendar: false, updates: false });
  account = { ...baseUser, id: "workspace-preference-b" }; await page.reload(); await expect(page.getByRole("heading", { name: "日程日历", exact: true })).toBeVisible();
  account = baseUser; await page.reload(); await expect(page.locator(".dashboard-tile[data-widget=calendar],.dashboard-tile[data-widget=updates]")).toHaveCount(0);
});

/** 真实浏览器授权定位后仅请求对应网格天气，无城市选择框或固定城市回退。 */
test("weather automatically requests current geolocation without a city selector", async ({ page, context }) => {
  await prepare(page);
  await page.addInitScript(id=>localStorage.setItem("runshang.workspace-widgets.v1:"+id,JSON.stringify({weather:true,calendar:true,updates:false})),baseUser.id);
  await context.grantPermissions(["geolocation"]); await context.setGeolocation({ latitude: 26.075653, longitude: 119.3063 });
  let query: URLSearchParams | undefined;
  await page.route("https://api.open-meteo.com/v1/forecast?**", route => { query = new URL(route.request().url()).searchParams; return route.fulfill({ json: { current: { temperature_2m: 24.6, weather_code: 2 } } }); });
  await page.goto("/"); await expect(page.locator(".weather-widget")).toContainText("25°"); expect(query?.get("latitude")).toBe("26.08"); expect(query?.get("longitude")).toBe("119.31");
  await expect(page.locator(".weather-widget select")).toHaveCount(0); await expect(page.locator(".weather-widget")).toContainText("福州"); await expect(page.locator(".weather-widget")).not.toContainText("当前位置"); await expect(page.locator(".weather-widget")).not.toContainText("Open-Meteo");
});

test("denied geolocation shows retry and never requests a fallback city", async ({ page }) => {
  await prepare(page);let weatherRequests = 0;
  await page.addInitScript(id=>localStorage.setItem("runshang.workspace-widgets.v1:"+id,JSON.stringify({weather:true,calendar:true,updates:false})),baseUser.id);
  await page.addInitScript(() => Object.defineProperty(navigator, "geolocation", { configurable: true, value: { getCurrentPosition(_success: unknown, failure: (error: { code: number }) => void) { failure({ code: 1 }); } } }));
  await page.route("https://api.open-meteo.com/v1/forecast?**", route => { weatherRequests++; return route.abort(); });
  await page.goto("/"); await expect(page.locator(".weather-widget")).toContainText("定位未获授权"); await page.getByRole("button", { name: "重新定位", exact: true }).click();
  await expect(page.locator(".weather-widget")).toContainText("定位未获授权"); expect(weatherRequests).toBe(0);
});
