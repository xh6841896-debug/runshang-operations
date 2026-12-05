import { expect, test, type Page, type TestInfo } from "../fixtures/isolated-test";

// Art Design Pro 全站验收使用真实生产组件及独立只读夹具；写请求一律拒绝，不接触本地真实员工与项目。
import { stamp, user, modules, projectType, project, work, activity, resource, identity, audit, race, envelope, paged } from "../fixtures/art-design-data";

import { prepareArtPage as prepare } from '../fixtures/art-design-server';

/** 先保存失败现场，再报告越界元素；表格内部滚动允许存在，页面根节点不得横向溢出。 */
async function capture(page: Page, info: TestInfo, name: string) {
  await page.screenshot({ path: info.outputPath(name + ".png"), fullPage: true, animations: "disabled" });
  const metrics = await page.evaluate(() => ({ width: innerWidth, page: document.documentElement.scrollWidth, offenders: [...document.querySelectorAll("body *")].filter(element => { const rect = element.getBoundingClientRect(), style = getComputedStyle(element); return style.position !== "fixed" && rect.width > 0 && rect.right > innerWidth + 1 && !element.closest(".identity-table-scroll,.project-module-strip,.project-group-strip,.project-linear-tabs,.race-engine"); }).slice(0, 12).map(element => ({ tag: element.tagName, class: element.className, text: element.textContent?.trim().slice(0, 45), right: Math.round(element.getBoundingClientRect().right) })) }));
  expect.soft(metrics.page, name + " 页面溢出：" + JSON.stringify(metrics.offenders)).toBeLessThanOrEqual(metrics.width + 1);
}

// 三种设备尺寸按同一数据契约遍历全站；截图由 --output 单独收集，不写入默认 test-results。
for (const width of [1440, 768, 390]) test(`Art Design Pro 全站设计在 ${width}px 的页面与操作覆盖`, async ({ page }, info) => {
  test.setTimeout(180000); page.setDefaultTimeout(12000); await page.setViewportSize({ width, height: 1000 }); await page.emulateMedia({ reducedMotion: "reduce" });
  const server = await prepare(page), errors: string[] = [];
  page.on("pageerror", error => { errors.push(error.message); console.error("页面运行错误：" + page.url() + " " + error.message); });
  const scene = async (path: string, title: string, name: string) => {
    await page.goto(path);
    try { await expect(page.getByRole("heading", { name: title, exact: true }).first()).toBeVisible({timeout:12000}); }
    catch (cause) { await page.screenshot({ path: info.outputPath(name + "-failed-" + width + ".png"), fullPage: true }); throw new Error(path + " 页面未渲染；运行错误：" + errors.join("；") + "；" + String(cause)); }
    await expect(page.locator("html")).toHaveAttribute("data-appearance", "art"); await capture(page, info, name + "-" + width);
  };
  await scene("/", "工作台", "dashboard");
  await expect(page.getByText(work.name, { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "新建项目", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "新建项目", exact: true }).getByLabel("项目名称", { exact: true })).toBeVisible();
  await capture(page, info, "project-create-" + width); await page.keyboard.press("Escape");
  await scene("/projects", "项目管理", "projects");
  await expect(page.locator(".art-business-table")).toBeVisible();
  await page.getByRole("button", { name: "卡片视图", exact: true }).click(); await expect(page.getByRole("button", { name: "卡片视图", exact: true })).toHaveAttribute("aria-pressed", "true");
  await capture(page, info, "projects-cards-" + width);
  await scene("/resources", "企业资源", "resources");
  await page.getByRole("button", { name: resource.name, exact: true }).click();
  await expect(page.getByLabel("企业详情", { exact: true }).getByRole("heading", { name: resource.name, exact: true })).toBeVisible(); await capture(page, info, "resource-detail-" + width); await page.keyboard.press("Escape");
  await scene("/projects/taste-project", project.name, "project-detail");
  await page.getByRole("button", { name: "项目更多操作", exact: true }).click(); await expect(page.getByRole("button", { name: "取消项目", exact: true })).toBeVisible(); await page.keyboard.press("Escape");
  await scene("/projects/taste-project?tab=tasks", project.name, "project-tasks");
  await expect(page.getByText(work.name, { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: work.name+'的更多操作', exact: true }).click();
  await page.getByRole("button", { name: "编辑计划", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();await capture(page,info,"task-edit-"+width);await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "新增任务", exact: true }).click(); await expect(page.getByRole("dialog")).toBeVisible(); await capture(page, info, "task-create-" + width); await page.keyboard.press("Escape");
  await scene("/projects/taste-project?tab=activities", project.name, "project-activities");
  await expect(page.getByText(activity.name, { exact: true }).first()).toBeVisible();
  await scene("/projects/taste-project?tab=materials", project.name, "project-materials");
  await expect(page.getByRole("button", { name: "新增材料项", exact: true })).toBeVisible();
  await scene("/projects/taste-project?tab=members", project.name, "project-members");
  await expect(page.getByRole("button", { name: "批量添加成员", exact: true })).toBeVisible();
  for(const [tab,name] of [["indicators","project-indicators"],["stages","project-stages"],["resources","project-resource-snapshots"],["communications","project-communications"]])await scene("/projects/taste-project?tab="+tab,project.name,name!);
  await scene("/account/profile?tab=preferences", "工作习惯", "personal-preferences");
  // 个人工作习惯归入个人中心，工作台组件仅通过顶栏齿轮设置。
  await expect(page.locator("html")).toHaveAttribute("data-appearance", "art");
  await expect(page.getByRole("combobox", { name: "登录后默认首页", exact: true })).toBeVisible();
  await expect(page.getByRole("radio")).toHaveCount(0);
  await page.getByRole("button",{name:"系统设置",exact:true}).click();
  await expect(page.getByRole("switch", { name: "日程日历", exact: true })).toBeVisible();await capture(page,info,"settings-workspace");await page.getByRole("button",{name:"关闭系统设置"}).click();
  await scene("/account/profile?tab=security", "修改密码", "personal-security");
  await expect(page.getByLabel("当前密码", { exact: true })).toBeVisible();
  await scene("/admin/users", "用户管理", "identity");
  await page.getByRole("button", { name: "新建员工", exact: true }).click(); await expect(page.getByRole("dialog")).toBeVisible(); await capture(page, info, "identity-editor-" + width); await page.keyboard.press("Escape");
  await scene("/templates", "项目类型", "templates");
  await page.getByRole("button", { name: new RegExp("^(编辑类型|编辑" + projectType.name + ")$") }).click(); await expect(page.getByLabel("类型名称", { exact: true })).toHaveValue(projectType.name); await capture(page, info, "type-editor-" + width); await page.keyboard.press("Escape");
  await scene("/audit", "审计记录", "audit");
  await page.getByRole("button", { name: /^查看.*详情$/ }).click(); await expect(page.getByRole("dialog", { name: "操作详情", exact: true })).toBeVisible(); await capture(page, info, "audit-detail-" + width); await page.keyboard.press("Escape");
  await scene("/recycle-bin", "回收站", "recycle-bin"); await page.getByRole("button", { name: "刷新", exact: true }).click(); await expect(page.getByText("已取消的秋季企业走访项目", { exact: true })).toBeVisible();
  await scene("/races", "赛事大屏", "races");
  // 控制台包含独立懒加载模块与首个授权快照，使用与其他页面相同的就绪期限，不用固定睡眠掩盖加载。
  await page.getByRole("link", { name: "进入控制台", exact: true }).click(); await expect(page.getByRole("heading", { name: race.name, exact: true })).toBeVisible({timeout:12000});
  await expect(page.locator(".race-score-row")).toHaveCount(6); await capture(page, info, "race-control-" + width);
  const consoleNav=page.getByRole("navigation",{name:"比赛控制分区"});
  await consoleNav.getByRole("link",{name:"赛前配置",exact:true}).click();
  await page.getByRole("button", { name: /场次资料/ }).click(); await expect(page.getByRole("dialog")).toBeVisible(); await capture(page, info, "race-editor-" + width); await page.keyboard.press("Escape");
  for(const [section,name] of [["屏幕管理","race-display-preview"],["赛前配置","race-backgrounds"],["操作记录","race-history"]]){await consoleNav.getByRole("link",{name:section,exact:true}).click();await capture(page,info,name+"-"+width);}
  for(const [path,title,name] of [["/activities","活动管理","activities-center"],["/tasks","任务中心","tasks-center"],["/materials","材料与文件","materials-center"]])await scene(path!,title!,name!);
  expect(errors, "浏览器运行错误").toEqual([]); expect(server.unknown, "缺少明确 API 夹具").toEqual([]); expect(server.writes, "视觉验收不应写业务接口").toEqual([]);
});

/** 同一业务页真实经历等待、失败、恢复为空，确保改版保留明确状态与可操作重试。 */
for (const width of [1440, 768, 390]) test(`共享等待失败与空状态在 ${width}px 可读可恢复`, async ({ page }, info) => {
  await page.setViewportSize({ width, height: 1000 }); await page.emulateMedia({ reducedMotion: "reduce" }); await prepare(page);
  let release: (() => void) | undefined; const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/v1/admin/identity", async route => { await pending; return route.fulfill({ status: 503, json: { code: "UNAVAILABLE", message: "服务暂时不可用，请重试。" } }); });
  await page.goto("/admin/identity"); await expect(page.getByRole("heading", { name: "正在读取组织信息", exact: true })).toBeVisible(); await capture(page, info, "state-loading-" + width);
  release?.(); await expect(page.getByRole("heading", { name: "加载失败", exact: true })).toBeVisible(); await capture(page, info, "state-error-" + width);
  await page.route("**/api/v1/admin/identity", route => route.fulfill({ json: envelope({ departments: [], employees: [], roles: [], permissions: [] }) }));
  await page.getByRole("button", { name: "重新加载", exact: true }).click(); await expect(page.getByRole("heading", { name: "暂无符合条件的员工", exact: true })).toBeVisible(); await capture(page, info, "state-empty-" + width);
  await expect(page.getByRole("button", { name: "新建员工", exact: true })).toBeEnabled();
});
