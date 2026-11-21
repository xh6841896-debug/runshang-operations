import { expect, test, type Page } from "../fixtures/isolated-test";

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
  const sidebar=page.locator(".art-sidebar"), header=page.locator(".art-header");
  expect((await sidebar.boundingBox())!.y).toBe(0);
  // 页面呈现统一由固定页头的齿轮管理，长页面底部仍能打开且保存员工偏好。
  await page.getByRole("button",{name:"系统设置",exact:true}).click();await expect(page.locator('.art-settings-drawer')).toBeVisible();
  expect((await sidebar.boundingBox())!.y).toBe(0);expect((await header.boundingBox())!.y).toBe(0);
  await expect(page.getByRole('switch',{name:'天气',exact:true})).not.toBeChecked();await page.getByRole('switch',{name:'日程日历',exact:true}).uncheck();await page.getByRole('button',{name:'关闭系统设置'}).click();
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
    await expect(page.locator('.todo-content .pagination-size select')).toHaveValue("5");
    if(width>=2200) {
      // 工作台改为可拖拽的两列，项目、待办、日历各出现一次；超宽屏仍不重复出现。
      const tiles=await page.locator('.dashboard-tile').evaluateAll(elements=>elements.map(el=>({kind:(el as HTMLElement).dataset.widget,...(()=>{const b=el.getBoundingClientRect();return {x:b.x,y:b.y,width:b.width};})()})));
      const columns=[...new Set(tiles.map(tile=>Math.round(tile.x)))];expect(columns).toHaveLength(2);
      for(const tile of tiles)expect(tile.width).toBeGreaterThan(300);
      expect(await page.locator('.dashboard-tile[data-widget="todos"]').count()).toBe(1);
    }
  });
}
