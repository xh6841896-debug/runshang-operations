import { test, expect, type Page } from "../fixtures/isolated-test";
import { prepareArtPage } from "../fixtures/art-design-server";
import { activity, envelope, project } from "../fixtures/art-design-data";
import { newDocument } from "../../src/venue/layout";

const activityLayout = `/api/v1/projects/${project.id}/activities/${activity.id}/venue-layout`;
const venueKey = (id: string) => `venue-layout:${id}:${project.id}:${activity.id}`;

/** 仅隔离网络和业务数据，用真实活动场地选择器、草稿和正式保存复现断线与并发。 */
async function fixture(page: Page, failSwitch = false) {
  await prepareArtPage(page);
  const oldVenue = { id: "venue-a", name: "原会场", status: "ACTIVE", kind: "VENUE" };
  const nextVenue = { id: "venue-b", name: "候选会场", status: "ACTIVE", kind: "VENUE" };
  const doc = newDocument();
  doc.name = "原会场方案";
  const layout = { venueId: oldVenue.id, venueName: oldVenue.name, document: doc, revision: 3, activitySnapshot: false, templates: [] };
  const saved: Array<{venueId: string; document: typeof doc}> = [];
  await page.route(`**/api/v1/projects/${project.id}`, route => route.fulfill({json:envelope(project)}));
  await page.route(`**/api/v1/projects/${project.id}/activities`, route => route.fulfill({json:envelope([activity])}));
  await page.route(`**/api/v1/projects/${project.id}/resource-options?**`, route =>
    route.fulfill({json:envelope({items:[oldVenue,nextVenue],total:2,page:0})}));
  await page.route(`**${activityLayout}**`, route => {
    if (route.request().method() === "PUT") {
      const input = route.request().postDataJSON();
      saved.push(input);
      return route.fulfill({json:envelope({...layout,venueId:input.venueId,document:input.document,revision:4})});
    }
    if (new URL(route.request().url()).searchParams.get("venueId") === nextVenue.id) {
      if (failSwitch) return route.fulfill({status:503,json:{code:"TEST_OFFLINE",message:"候选会场暂时读取失败"}});
      return route.fulfill({json:envelope({...layout,venueId:nextVenue.id,venueName:nextVenue.name,document:{...doc,name:"候选会场底图"}})});
    }
    return route.fulfill({json:envelope(layout)});
  });
  await page.route("**/api/v1/venue-layout/deepseek", route => route.fulfill({json:envelope(false)}));
  await page.goto(`/activities/${project.id}/${activity.id}/venue-layout`);
  await expect(page.getByRole("button",{name:"保存方案",exact:true})).toBeEnabled();
  const commands=page.getByRole("navigation",{name:"场地编辑工具"});
  await commands.locator(".venue-file-menu summary").click();
  await commands.getByRole("button",{name:"场地概况",exact:true}).click();
  return { saved, picker:page.getByRole("combobox",{name:"选择场地",exact:true}) };
}

async function editLayoutName(page: Page, value: string) {
  const name=page.getByLabel("方案名称",{exact:true});
  if (!await name.isVisible()) await page.getByRole("button",{name:"显示属性面板",exact:true}).click();
  await name.fill(value);
}

test("切换活动场地失败后，原方案仍可生成可恢复草稿",async({page})=>{
  const {picker}=await fixture(page,true);
  await picker.click();
  await page.getByRole("option",{name:"候选会场",exact:true}).click();
  await expect(page.getByRole("alert").filter({hasText:"候选会场暂时读取失败"})).toBeVisible();
  await expect(page.getByRole("heading",{name:"原会场",exact:true})).toBeVisible();
  const draft=page.waitForRequest(request=>request.method()==="PUT"&&decodeURIComponent(new URL(request.url()).pathname).endsWith(venueKey("venue-a")),{timeout:7000});
  await editLayoutName(page,"切换失败后补记");
  expect((await draft).postDataJSON().content.document.name).toBe("切换失败后补记");
});

test("活动场地保存进行中，另一场地不能和当前方案混写",async({page})=>{
  const {picker,saved}=await fixture(page);
  let release!:()=>void;
  const hold=new Promise<void>(resolve=>{release=resolve;});
  await page.route("**/api/v1/form-drafts/**",async route=>{
    if(route.request().method()==="PUT")await hold;
    return route.fallback();
  });
  const draft=page.waitForRequest(request=>request.method()==="PUT"&&request.url().includes("/form-drafts/"));
  await editLayoutName(page,"本次只保存原会场");
  await page.getByRole("button",{name:"保存方案",exact:true}).click();
  await draft;
  try {
    // 旧版本选择器仍可写入另一个场地 ID；释放草稿请求后核对正式写入的真实请求体。
    if(await picker.isEnabled()){
      await picker.click();
      await page.getByRole("option",{name:"候选会场",exact:true}).click();
    }
  } finally { release(); }
  await expect.poll(()=>saved).toEqual([expect.objectContaining({
    venueId:"venue-a", document:expect.objectContaining({name:"本次只保存原会场"}),
  })]);
});

test("切到候选场地后仍需正式保存才能关联到活动",async({page})=>{
  const {picker,saved}=await fixture(page);
  await picker.click();
  await page.getByRole("option",{name:"候选会场",exact:true}).click();
  await expect(page.getByRole("heading",{name:"候选会场",exact:true})).toBeVisible();
  const status=page.locator(".studio-save-state");
  await expect(status).toContainText("待正式保存");
  expect(saved).toHaveLength(0);
  await page.getByRole("button",{name:"保存方案",exact:true}).click();
  await expect.poll(()=>saved).toEqual([expect.objectContaining({
    venueId:"venue-b",document:expect.objectContaining({name:"候选会场底图"}),
  })]);
});
