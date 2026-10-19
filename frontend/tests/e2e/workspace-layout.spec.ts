import { expect, test, type Page } from "@playwright/test";

/** 全部接口使用隔离夹具；只检验布局、滚动与分页，不读取真实员工或修改业务数据。 */
async function prepare(page:Page) {
  const envelope=(data:unknown)=>({code:"OK",data});
  await page.route("**/api/v1/**",route=>route.fulfill({status:404,json:{code:"TEST_ROUTE_MISSING"}}));
  await page.route("**/api/v1/auth/me",route=>route.fulfill({json:envelope({id:"layout-employee",username:"layout-test",displayName:"布局验收",roles:["SYSTEM_ADMIN"],permissions:["workspace:view","project:read","resource:read","identity:manage"],passwordChangeRequired:false})}));
  await page.route("**/api/v1/auth/csrf",route=>route.fulfill({json:envelope({headerName:"X-XSRF-TOKEN",token:"layout-csrf"})}));
  await page.route("**/api/v1/projects?**",route=>route.fulfill({json:envelope({items:[],page:0,total:0})}));
  const items=Array.from({length:20},(_,index)=>({id:"todo-"+index,projectId:"layout-project",projectName:"大屏布局回归项目",name:"核对交付材料 "+(index+1),kind:"TASK",status:"IN_PROGRESS",priority:"NORMAL",risk:"TODO",dueDate:null,read:false}));
  await page.route("**/api/v1/projects/notices?**",route=>route.fulfill({json:envelope({counts:[],todos:{items,page:0,total:20}})}));
  await page.route("**/api/v1/projects/reports",route=>route.fulfill({json:envelope({summary:{projects:1}})}));
  await page.addInitScript(()=>{const key="runshang.workspace-widgets.v1:layout-employee";if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({weather:false,calendar:true,updates:true}));});
}

test("settings remain reachable from page bottom and preserve workspace preferences",async({page})=>{
  await prepare(page); await page.setViewportSize({width:1440,height:900}); await page.goto("/account/security");
  // 用额外正文高度稳定复现长页面，避免测试依赖某个业务表单是否恰好超过视口。
  await page.locator("main").evaluate(el=>{el.style.minHeight="2800px";});
  await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
  expect(await page.evaluate(()=>scrollY)).toBeGreaterThan(1000);
  const sidebar=page.locator(".workspace-sidebar"), header=page.locator(".workspace-header");
  expect((await sidebar.boundingBox())!.y).toBe(0);
  // 设置改为独立分类页，不再保留重复弹窗；长页面底部仍可从固定页头进入。
  await page.getByRole("button",{name:"账号菜单",exact:true}).click(); await page.getByRole("menuitem",{name:"系统设置",exact:true}).click();
  await expect(page.getByRole("heading",{name:"外观",exact:true})).toBeVisible();
  expect((await sidebar.boundingBox())!.y).toBe(0); expect((await header.boundingBox())!.y).toBe(0);
  await page.getByRole("navigation",{name:"设置分类"}).getByRole("link",{name:"工作台",exact:true}).click();
  await expect(page.getByRole("checkbox",{name:"天气",exact:true})).not.toBeChecked();
  await page.getByRole("checkbox",{name:"日程日历",exact:true}).uncheck();
  await page.goto("/"); await page.reload();
  await expect(page.getByRole("heading",{name:"日程日历",exact:true})).toHaveCount(0);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem("runshang.workspace-widgets.v1:layout-employee")!))).toEqual({weather:false,calendar:false,updates:true});
  await expect(page.locator("body")).not.toHaveClass(/el-popup-parent--hidden/);
  expect((await sidebar.boundingBox())!.y).toBe(0);
});

for(const width of [1440,1920,2560,3840,390]) {
  test("workspace uses available width and keeps short todos at "+width,async({page})=>{
    await prepare(page); await page.setViewportSize({width,height:1080}); await page.goto("/");
    await expect(page.locator(".task-row")).toHaveCount(5);
    const dashboard=await page.locator(".redesigned-dashboard").boundingBox(), content=await page.locator(".workspace-content").boundingBox();
    const padding=await page.locator(".workspace-content").evaluate(el=>{const css=getComputedStyle(el);return parseFloat(css.paddingLeft)+parseFloat(css.paddingRight);});
    expect(Math.abs(dashboard!.width-(content!.width-padding))).toBeLessThan(2);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await expect(page.locator('.todo-content [aria-label="每页显示条数"]')).toHaveValue("5");
    if(width>=2200) {
      const recent=await page.locator(".recent-projects").boundingBox(),todos=await page.locator(".execution-section").boundingBox();
      expect(Math.abs(recent!.y-todos!.y)).toBeLessThan(2); expect(recent!.x).toBeGreaterThan(todos!.x+todos!.width);
      expect((await page.locator(".dashboard-secondary").boundingBox())!.width).toBeGreaterThanOrEqual(360);
    }
  });
}
