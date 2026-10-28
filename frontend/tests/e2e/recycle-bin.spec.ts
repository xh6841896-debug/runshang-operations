import { chooseOption } from '../fixtures/select-option';
import { expect, test } from "../fixtures/isolated-test";

// 浏览器只使用隔离网络夹具，验证真实账号菜单、分页及恢复交互，不操作线上业务数据。
const user = { id: "recycle-test", username: "recycle-test", displayName: "回收验收", departmentId: "test-dept", roles: ["SYSTEM_ADMIN"], permissions: ["workspace:view", "project:read", "project:manage", "resource:read", "resource:manage", "template:manage"], passwordChangeRequired: false };
const rows = Array.from({ length: 12 }, (_, index) => ({ id: "project-" + index, name: "回收项目" + index, code: "RS-2026-" + index, status: "CANCELLED", revision: 2, deletedAt: "2026-10-12T01:00:00Z", deletedBy: "测试管理员" }));
test("settings retain recycle bin access and server pagination follows page size", async ({ page }) => {
  let active = [...rows];
  await page.route("**/api/v1/**", async route => {
    const url = new URL(route.request().url()), path = url.pathname;
    const reply = (data: unknown) => route.fulfill({ json: { code: "OK", data } });
    if (path.endsWith("/auth/me")) return reply(user);
    if (path.endsWith("/auth/csrf")) return reply({ headerName: "X-XSRF-TOKEN", token: "test-csrf" });
    if (path.endsWith("/recycle-bin")) {
      const size = Number(url.searchParams.get("pageSize")), current = Number(url.searchParams.get("page"));
      return reply({ items: active.slice(current * size, (current + 1) * size), total: active.length, page: current });
    }
    if (path.endsWith("/restore")) {
      expect(route.request().postDataJSON()).toEqual({ revision: 2 });
      active = active.filter(item => !path.includes("/" + item.id + "/")); return reply(null);
    }
    return reply({ counts: [], todos: { items: [], total: 0 }, items: [], total: 0 });
  });
  await page.goto("/recycle-bin");
  await expect(page.getByRole("heading", { name: "回收站", exact: true })).toBeVisible();
  await expect(page.locator("tbody tr")).toHaveCount(10);
  await page.getByRole("button", { name: "下一页", exact: true }).click(); await expect(page.locator("tbody tr")).toHaveCount(2);
  await chooseOption(page.getByRole('combobox',{name:"每页显示条数",exact:true}), "20"); await expect(page.locator("tbody tr")).toHaveCount(12);
  await page.getByRole("button", { name: "恢复回收项目0", exact: true }).click(); await expect(page.locator("tbody tr")).toHaveCount(11);
  // 恢复结果同时验证列表更新及全局成功反馈，提示不再占据表格正文。
  await expect(page.locator(".operation-toast")).toContainText("已恢复");
  // 回收站归入系统管理二级菜单，不再通过账号菜单重复提供系统设置。
  const mobile=await page.getByRole('button',{name:'打开导航',exact:true}).isVisible();if(mobile)await page.getByRole('button',{name:'打开导航',exact:true}).click();
  const nav=page.getByRole('navigation',{name:mobile?'移动端导航':'工作空间导航'});
  const group=nav.getByRole('button',{name:'系统管理子菜单',exact:true});if(await group.getAttribute('aria-expanded')!=='true')await group.click();
  await expect(nav.getByRole('link',{name:'回收站',exact:true})).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
