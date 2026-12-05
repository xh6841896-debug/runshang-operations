
import { test, expect } from "../fixtures/isolated-test";
import { prepareArtPage } from "../fixtures/art-design-server";
import { project, activity, envelope } from "../fixtures/art-design-data";
import { zipSync } from "fflate";

// 浏览器只验证真实页面的选择和下载请求，Word 内容由服务端集成用例验证。
test("活动文档与时间卡片使用本场数据，材料栏目排在最后", async ({ page }) => {
  await prepareArtPage(page);
  const base = "/activities/"+project.id+"/"+activity.id+"?activityTab=";
  const api = "**/api/v1/projects/"+project.id+"/activities/"+activity.id;
  const row = { id: "early", name: "节能核算实务", kind: "COURSE", sort_order: 2, starts_at: "2026-10-22T01:00:00Z",
    ends_at: "2026-10-22T02:00:00Z", lecturer_id: "teacher", description: "园区案例说明", revision: 0, confirmed_at: null, cancelled: false, cancellation_reason: "" };
  await page.route(api, route => route.fulfill({ json: envelope({
    agenda: [{ ...row, id: "later", name: "互动答疑", kind: "INTERACTION", lecturer_id: null, sort_order: 1, starts_at: "2026-10-22T03:30:00Z", ends_at: "2026-10-22T04:00:00Z" }, row],
    materials: [], resources: [{ subject_kind: "AGENDA_LECTURER", subject_id: "early", snapshot: JSON.stringify({ name: "陈老师", profile: { organization: "示例研究中心" } }) }],
  }) }));
  await page.route(api+"/partners", route => route.fulfill({ json: envelope([]) }));
  await page.route(api+"/agenda/*/courseware", route => route.fulfill({ json: envelope({ versions: [], sources: [], item: null, material: null }) }));
  await page.route("**/api/v1/resource-files/policy", route => route.fulfill({ json: envelope({ available: false }) }));
  let submitted: Record<string, unknown> = {};
  const docx = Buffer.from(zipSync({ "word/document.xml": new TextEncoder().encode("<fixture/>") }));
  await page.route(api+"/documents/*", route => {
    if (!route.request().url().endsWith("/AGENDA")) submitted = route.request().postDataJSON();
    return route.fulfill({ body: docx, contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
  });

  await page.goto(base+"agenda");
  const nav = page.getByRole("navigation", { name: "当前活动分区" });
  await expect(nav.getByRole("link")).toHaveText(["活动方案", "议程安排", "报名与名单", "现场签到", "活动评价", "本场材料"]);
  const cards = page.locator(".agenda-card");
  await expect(cards.first()).toContainText("09:00");
  await expect(cards.first()).toContainText("节能核算实务");
  await expect(cards.first()).toContainText("陈老师 · 示例研究中心");
  await expect(cards.last()).toContainText("互动答疑");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.getByText("聘请依据", { exact: false })).toHaveCount(0);
  const agendaDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "下载会议议程 Word" }).click();
  expect((await agendaDownload).suggestedFilename()).toBe("会议议程.docx");

  await nav.getByRole("link", { name: "活动方案" }).click();
  await page.getByRole("button", { name: "生成活动方案 Word" }).click();
  await page.getByLabel("活动背景", { exact: true }).fill("企业现场交流活动");
  const plan = page.waitForEvent("download");
  await page.getByRole("button", { name: "下载 Word", exact: true }).click();
  expect((await plan).suggestedFilename()).toBe("活动方案.docx");
  expect(submitted.background).toBe("企业现场交流活动");

  await nav.getByRole("link", { name: "活动评价" }).click();
  await page.getByRole("button", { name: "生成纸质评价表" }).click();
  const courses = page.getByLabel("需要评价的课程（每行一项）", { exact: true });
  await expect(courses).toHaveValue("节能核算实务");
  await courses.fill("温室气体盘查\n设备节能巡检");
  const evaluation = page.waitForEvent("download");
  await page.getByRole("button", { name: "下载 Word", exact: true }).click();
  expect((await evaluation).suggestedFilename()).toBe("评价表.docx");
  expect(submitted.courses).toEqual(["温室气体盘查", "设备节能巡检"]);
});

test("为共享讲师和场地打开导入，并可在材料表单保存新类别", async ({ page }) => {
  await prepareArtPage(page);
  await page.goto("/resources?kind=LECTURER");
  await page.getByRole("button", { name: /导入讲师/ }).click();
  await expect(page.getByRole("dialog", { name: "Excel 导入预览与确认" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "新增讲师", exact: true }).click();
  const form = page.getByRole("dialog");
  await expect(form.getByLabel("姓名", { exact: true })).toBeVisible();
  await form.getByRole("radio", { name: "机构", exact: true }).check();
  await expect(form.getByLabel("机构名称", { exact: true })).toBeVisible();

  await page.goto("/resources?kind=VENUE");
  await page.getByRole("button", { name: /导入场地/ }).click();
  await expect(page.getByRole("dialog", { name: "Excel 导入预览与确认" })).toBeVisible();

  await page.route("**/api/v1/material-categories", route => route.fulfill({ json: envelope(route.request().method() === "POST" ?
    "press-category" : [{ id: "news-category", name: "新闻报道（公众号）", description: "", status: "ACTIVE", revision: 0 }]) }));
  let submitted: Record<string, unknown> = {};
  const path = "**/api/v1/projects/"+project.id+"/materials";
  await page.route(path, route => {
    if (route.request().method() !== "POST") return route.fallback();
    submitted = route.request().postDataJSON();
    return route.fulfill({ json: envelope("press-material") });
  });
  await page.goto("/projects/"+project.id+"?tab=activities&activity="+activity.id+"&activityTab=materials");
  await page.getByRole("button", { name: "新增材料项", exact: true }).click();
  const material = page.getByRole("dialog", { name: "维护材料清单" });
  await material.getByLabel("材料名称", { exact: true }).fill("媒体报道");
  await material.getByRole("button", { name: "新增材料类别" }).click();
  const dialog = page.getByRole("dialog", { name: "新增材料类别" });
  await dialog.getByLabel("类别名称").fill("媒体见报记录");
  await dialog.getByRole("button", { name: "保存类别" }).click();
  await expect(dialog).toBeHidden();
  await expect(material.getByLabel("材料名称", { exact: true })).toHaveValue("媒体报道");
  await material.getByRole("button", { name: "保存清单", exact: true }).click();
  await expect.poll(() => submitted.categoryId).toBe("press-category");
});
