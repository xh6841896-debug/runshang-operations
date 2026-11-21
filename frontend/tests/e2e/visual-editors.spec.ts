import {readyFloor,placeAsset} from "../fixtures/venue-workspace";
import { chooseOption } from '../fixtures/select-option';
import { test, expect, type Page } from "../fixtures/isolated-test";
import { defaultRegistration } from "../../src/api/registration-pages";

/** 浏览器交互隔离外部接口；真实持久化、权限及版本历史由后端数据库集成测试验证。 */
const envelope=(data:unknown)=>({code:"OK",message:"成功",data});
const p="visual-project",a="visual-activity",r="visual-venue";
async function staff(page:Page, handler:(path:string,method:string,body:()=>any)=>unknown) {
  await page.route("**/api/v1/**",async route=> { const request=route.request(),path=new URL(request.url()).pathname; let data:unknown;
    if(path.endsWith("/auth/me")) data={id:"visual-user",username:"visual-test",displayName:"编辑器测试员",departmentId:"visual-dept",roles:["SYSTEM_ADMIN"],permissions:["workspace:view","project:read","project:manage","resource:read","resource:manage"],passwordChangeRequired:false};
    else if(path.endsWith("/auth/csrf")) data={headerName:"X-XSRF-TOKEN",token:"visual-csrf"};
    else if(path.endsWith(`/projects/${p}`)) data={id:p,name:"设计验收活动项目",status:"ACTIVE",canManage:true};
    else if(path.endsWith("/activities")) data=[{id:a,name:"企业培训日",status:"PLANNED"}];
    else data=handler(path,request.method(),()=>request.postDataJSON());
    return route.fulfill({json:envelope(data??{items:[],total:0,page:0})});
  });
}
test("报名设计添加字段、实时预览、保存草稿并发布",async({page},info)=> {
  let definition=defaultRegistration(),revision=0,publishedVersion=0; const saves:unknown[]=[];
  const state=()=>({revision,publishedVersion,draft:definition,history:publishedVersion?[{version:publishedVersion,publishedAt:new Date().toISOString()}]:[]});
  await staff(page,(path,method,body)=> {if(path.endsWith("registration-page-templates"))return[];if(path.endsWith("registration-page/publish")){revision++;publishedVersion++;return state();} if(path.endsWith("registration-page")){if(method==="PUT"){const value=body();definition=value.definition;revision++;saves.push(value);}return state();} });
  await page.goto(`/projects/${p}/activities/${a}/registration-design`);await page.waitForLoadState("networkidle");
  await expect(page.getByRole("heading",{name:/报名页面设计/})).toBeVisible();await expect(page.locator(".registration-phone")).toBeVisible();
  await page.getByRole("button",{name:"＋ 下拉选择",exact:true}).click();
  await page.getByLabel("标题",{exact:true}).fill("用餐需求");await page.getByLabel("选项（每行一项，最多30项）").fill("需要午餐\n无需午餐");await page.getByLabel("选项（每行一项，最多30项）").blur();
  await page.getByLabel("必填",{exact:true}).check();await expect(page.locator(".registration-phone").getByLabel("用餐需求",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"页面",exact:true}).click();await page.getByLabel("页面标题",{exact:true}).fill("企业培训 · 统一报名");await expect(page.locator(".registration-phone h2")).toHaveText("企业培训 · 统一报名");
  await page.getByRole("link",{name:"← 返回活动",exact:true}).click();await page.getByRole("button",{name:"继续编辑",exact:true}).click();await expect(page).toHaveURL(/registration-design$/);await page.getByRole("button",{name:"保存草稿",exact:true}).click();await expect(page.getByRole("status")).toContainText("草稿已保存");expect(publishedVersion).toBe(0);
  await page.getByRole("button",{name:"保存并发布",exact:true}).click();await page.getByRole("button",{name:"保存并发布",exact:true}).last().click();await expect(page.getByRole("status")).toContainText("已发布 V1");expect(saves.length).toBe(2);expect(definition.fields.at(-1)?.label).toBe("用餐需求");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:info.outputPath("registration-designer.png"),fullPage:true});
});
test("发布表单可由企业为多人提交各自的自定义答案",async({page})=> {
  const definition=defaultRegistration();definition.title="可配置企业报名";definition.fields.push({id:"custom_meal1234",label:"用餐需求",scope:"PERSON",type:"SELECT",required:true,placeholder:"",options:["需要午餐","无需午餐"]},{id:"custom_tax12345",label:"企业税号",scope:"ENTERPRISE",type:"TEXT",required:true,placeholder:"",options:[]});let posted:any;
  await page.route("**/api/v1/auth/csrf",route=>route.fulfill({json:envelope({headerName:"X-XSRF-TOKEN",token:"visual-csrf"})}));
  await page.route("**/api/v1/public/registrations/*",route=> { if(route.request().method()==="POST"){posted=route.request().postDataJSON();return route.fulfill({json:envelope({number:"test-receipt",participants:2,submittedAt:new Date().toISOString()})});} return route.fulfill({json:envelope({name:"企业培训日",startsAt:"2026-11-01T01:00:00Z",endsAt:"2026-11-01T09:00:00Z",deadline:"2026-10-31T09:00:00Z",region:"福州",accepting:true,wechatEnabled:false,design:{version:3,definition}})}); });
  await page.goto(`/registration/${"p".repeat(43)}`);await page.waitForLoadState("networkidle");await page.getByLabel("企业名称",{exact:true}).fill("测试企业");await page.getByLabel("企业税号",{exact:true}).fill("TEST-TAX");await page.getByLabel("姓名",{exact:true}).fill("张三");await page.getByLabel("手机号",{exact:true}).fill("13800004001");await chooseOption(page.getByRole('combobox',{name:"用餐需求",exact:true}), "需要午餐");await page.getByRole("button",{name:"＋ 添加参会人",exact:true}).click();await page.getByLabel("姓名",{exact:true}).nth(1).fill("李四");await page.getByLabel("手机号",{exact:true}).nth(1).fill("13800004002");await chooseOption(page.getByRole('combobox',{name:"用餐需求",exact:true}).nth(1), "无需午餐");await page.getByLabel("同意将报名资料用于本次活动").check();await page.getByRole("button",{name:"提交报名",exact:true}).click();await expect(page.getByRole("heading",{name:"报名成功",exact:true})).toBeVisible();expect(posted.custom).toEqual({version:3,data:{enterprise:{custom_tax12345:"TEST-TAX"},participants:[{custom_meal1234:"需要午餐"},{custom_meal1234:"无需午餐"}]}});// 语言显示偏好可以保存，报名姓名、联系方式和自定义答案不能持久化。
  const stored=await page.evaluate(()=>JSON.stringify([Object.entries(localStorage),Object.entries(sessionStorage)]));for(const value of ["张三","李四","13800004001","13800004002","TEST-TAX","需要午餐"])expect(stored).not.toContain(value);
});
test("场地二维编辑同步三维、批量布局与活动快照保存",async({page},info)=> {
  let layoutDocument=readyFloor(),revision=0;const saves:any[]=[];layoutDocument.room.estimated=false;
  await staff(page,(path,method,body)=> { if(path.endsWith("/venue-layout")){if(method==="PUT"){const value=body();layoutDocument=value.document;revision++;saves.push(value);}return{venueId:r,venueName:"测试会议厅",revision,document:layoutDocument,activitySnapshot:revision>0,templates:[]};} });
  const errors:string[]=[];page.on("pageerror",e=>errors.push(e.stack || e.message));
  await page.goto(`/projects/${p}/activities/${a}/venue-layout`);await page.waitForLoadState("networkidle");expect(errors).toEqual([]);await page.screenshot({path:info.outputPath("venue-initial.png"),fullPage:true});await expect(page.locator(".plan-svg")).toBeVisible();
  await placeAsset(page,"长桌");await expect(page.locator(".plan-object")).toHaveCount(1);await page.getByLabel("名称 / 桌签文字",{exact:true}).fill("主会场长桌");await page.getByText("位置与转角",{exact:true}).click();await page.getByLabel("横坐标(m)",{exact:true}).fill("4");await page.getByLabel("纵坐标(m)",{exact:true}).fill("5");
  await expect(page.locator(".plan-object")).toHaveAttribute("transform","translate(4 5) rotate(0)");// 手动指针拖拽前等待目标稳定，避免路由入场平移让旧坐标点到空白画布。
  await page.locator(".plan-object").first().hover();const box=await page.locator(".plan-object").first().boundingBox();expect(box).toBeTruthy();await page.mouse.move(box!.x+box!.width/2,box!.y+box!.height/2);await page.mouse.down();await page.mouse.move(box!.x+box!.width/2+20,box!.y+box!.height/2+15,{steps:4});await page.mouse.up();await expect(page.locator(".plan-object")).not.toHaveAttribute("transform","translate(4 5) rotate(0)");await page.getByRole("button",{name:"撤销",exact:true}).click();await expect(page.locator(".plan-object")).toHaveAttribute("transform","translate(4 5) rotate(0)");const views=page.getByRole("navigation",{name:"画布布局"});await views.getByRole("button",{name:/^3D/}).click();await expect(page.locator(".three-host canvas")).toBeVisible();await views.getByRole("button",{name:/^平面/}).click();await expect(page.getByText("此浏览器未提供可用的 WebGL。",{exact:false})).toHaveCount(0);
  await page.getByRole("button",{name:"排布",exact:true}).click();await page.getByLabel("排数",{exact:true}).fill("2");await page.getByLabel("每排组数",{exact:true}).fill("2");// 批量布局先核对二维预览，再显式加入正式文档。
  await page.getByRole("button",{name:"预览排布",exact:true}).click();await page.getByRole("button",{name:"确认添加布局",exact:true}).click();await expect(page.locator(".plan-object")).toHaveCount(17);
  await page.getByRole("button",{name:"撤销",exact:true}).click();await expect(page.locator(".plan-object")).toHaveCount(1);await page.getByRole("button",{name:"重做",exact:true}).click();await expect(page.locator(".plan-object")).toHaveCount(17);
  await page.getByRole("navigation",{name:"排布类型"}).getByRole("button",{name:"桌签",exact:true}).click();await page.getByLabel("桌签文字（每行一张）").fill("张三\n李四");await page.getByRole("button",{name:"生成桌签",exact:true}).click();await expect(page.locator(".plan-object")).toHaveCount(19);
  await page.getByRole("button",{name:"保存方案",exact:true}).click();await expect(page.getByText("活动布置方案已保存，共享底图和其他活动保持不变",{exact:true}).first()).toBeVisible();expect(saves[0].venueId).toBe(r);expect(saves[0].document.objects).toHaveLength(19);expect(errors).toEqual([]);
  await page.getByRole("button",{name:"图纸清单",exact:true}).click();const download=page.waitForEvent("download");await page.getByRole("button",{name:"导出物料CSV",exact:true}).click();expect((await download).suggestedFilename()).toMatch(/物料清单.csv$/);const png=page.waitForEvent("download");await page.getByRole("button",{name:"导出平面PNG（4K）",exact:true}).click();expect((await png).suggestedFilename()).toMatch(/平面图.png$/);const three=page.waitForEvent("download");await page.getByRole("button",{name:"导出三维图（4K）",exact:true}).click();expect((await three).suggestedFilename()).toMatch(/完整墙体预览\.png$/);const popup=page.waitForEvent("popup");await page.getByRole("button",{name:"打印桌签",exact:true}).click();const print=await popup;await expect(print.locator(".plate")).toHaveCount(2);await expect(print.locator(".plate").first()).toHaveAttribute("style","width:250mm;height:120mm");await print.close();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:info.outputPath("venue-editor.png"),fullPage:true});
});
