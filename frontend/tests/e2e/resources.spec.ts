import { chooseOption } from '../fixtures/select-option';
import { test, expect, type Page } from "../fixtures/isolated-test";
// 界面用例模拟存储返回值；真实权限、快照时间边界和默认关闭规则由后端集成测试覆盖。
const png="iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV1kAAAAASUVORK5CYII=";
const profile={contact:"",phone:"",address:"",industry:"",businessStatus:"",expertise:"",organization:"",resourceType:"个人",capacity:0,facilities:"",logistics:"",notes:""};
const envelope=(data:unknown)=>({code:"OK",data});
async function prepare(page:Page, roles=["SYSTEM_ADMIN"], permissions=["workspace:view","project:read","project:manage","resource:read","resource:manage"]){
 await page.route("**/api/v1/auth/me",r=>r.fulfill({json:envelope({id:"admin",username:"admin",displayName:"管理员",roles,permissions,passwordChangeRequired:false})}));
 await page.route("**/api/v1/auth/csrf",r=>r.fulfill({json:envelope({headerName:"X-XSRF-TOKEN",token:"resource-csrf"})}));
 await page.route("**/api/v1/common-text/**",r=>r.fulfill({json:envelope({items:[],canShare:false})}));
 await page.route("**/api/v1/resources/resource-1/courseware/**",r=>r.fulfill({json:envelope([])}));
 await page.route("**/api/v1/resources/resource-1/history",r=>r.fulfill({json:envelope([])}));
 await page.route("**/api/v1/resource-files/policy",r=>r.fulfill({json:envelope({available:true,maxBytes:1048576,extensions:["png","pdf","docx"]})}));
 await page.route("**/api/v1/resources?*",r=>r.fulfill({json:envelope({items:[{id:"resource-1",kind:"LECTURER",name:"测试讲师",region:"福州",creditCode:null,profile,status:"ACTIVE",revision:0}],total:1})}));
}
// 前端入口按原子权限控制；成员可协作维护，管理员角色也不能绕过被撤销的资源写权限。
test("project member can edit resources and add files without enterprise merge",async({page})=>{
 await prepare(page,["PROJECT_MEMBER"],["workspace:view","project:read","resource:read","resource:manage"]);
 await page.route("**/api/v1/resources?*",r=>r.fulfill({json:envelope({items:[{id:"resource-1",kind:"ENTERPRISE",name:"测试企业",region:"福州",creditCode:null,profile,status:"ACTIVE",revision:0}],total:1})}));
 await page.route("**/api/v1/resources/resource-1/files",r=>r.fulfill({json:envelope([])}));
 await page.goto("/resources");
 await expect(page.getByRole("button",{name:"新增企业"})).toBeVisible();
 await page.getByRole("button",{name:"测试企业",exact:true}).click();
 await expect(page.getByRole("button",{name:"编辑资料"})).toBeVisible();
 await expect(page.getByRole("button",{name:"合并企业"})).toHaveCount(0);
 await page.getByRole("button",{name:"图片与资料"}).click();
 await expect(page.getByRole("dialog",{name:"资源图片与资料"}).locator('input[type="file"]')).toBeVisible();
});
test("resource read permission does not expose write actions even for system administrator",async({page})=>{
 await prepare(page,["SYSTEM_ADMIN"],["workspace:view","project:read","resource:read"]);
 await page.route("**/api/v1/resources/resource-1/files",r=>r.fulfill({json:envelope([])}));
 await page.goto("/resources");
 await expect(page.getByRole("button",{name:"新增企业"})).toHaveCount(0);
 await expect(page.getByRole("button",{name:"Excel 导入企业"})).toHaveCount(0);
 await page.getByRole("button",{name:"测试讲师",exact:true}).click();
 await expect(page.getByRole("button",{name:"编辑资料"})).toHaveCount(0);
 await page.getByRole("navigation",{name:"讲师详情",exact:true}).getByRole("button",{name:"课件与文件",exact:true}).click();
 await expect(page.getByRole('button',{name:'管理课件与照片',exact:true})).toHaveCount(0);
 await expect(page.getByRole('dialog',{name:'讲师详情'}).locator('input[type=file]')).toHaveCount(0);

});
test("lecturer image upload preserves multipart and refreshes private gallery",async({page})=>{
 await prepare(page);let uploaded=false;
 await page.route("**/api/v1/resources/resource-1/files",r=>{
  if(r.request().method()==="POST"){
   expect(r.request().headers()["x-xsrf-token"]).toBe("resource-csrf");
   expect(r.request().headers()["content-type"]).toContain("multipart/form-data; boundary=");
   expect(r.request().postDataBuffer()?.toString()).toContain("讲师照片");uploaded=true;return r.fulfill({json:envelope("file-1")});
  }
  return r.fulfill({json:envelope(uploaded?[{id:"file-1",name:"讲师.png",category:"讲师照片",filename:"讲师.png",content_type:"image/png",size_bytes:80,uploaded_at:"2026-09-30T00:00:00Z",description:""}]:[])});
 });
 await page.route("**/api/v1/resources/resource-1/files/file-1/preview",r=>r.fulfill({json:envelope({url:`data:image/png;base64,${png}`})}));
 await page.goto("/resources?kind=LECTURER");await page.getByRole("button",{name:"测试讲师",exact:true}).click();await page.getByRole("navigation",{name:"讲师详情",exact:true}).getByRole("button",{name:"课件与文件",exact:true}).click();await page.getByRole("button",{name:"管理课件与照片",exact:true}).click();const dialog=page.getByRole("dialog",{name:"讲师照片与课件"});
 await dialog.locator("input[type=file]").setInputFiles({name:"讲师.png",mimeType:"image/png",buffer:Buffer.from(png,"base64")});
 // 新队列直接显示选中的文件，并提供图片裁剪，文件仍由显式保存提交。
 await expect(dialog.getByRole("button",{name:"裁剪图片",exact:true})).toBeVisible();
 // 文件分类支持自由输入与预设，使用当前自动补全浮层选择，不能按固定值下拉的内部结构操作。
 await dialog.getByRole('button',{name:'展开分类预设选项',exact:true}).click();await page.getByRole('option',{name:'讲师照片',exact:true}).click();
 await dialog.getByRole("button",{name:"开始保存",exact:true}).click();
 // 上传反馈位于全局浮层，附件刷新和本地预览释放仍由下方断言验证。
 await expect(dialog.locator('.upload-file-info > span[role="status"]')).toHaveText("已保存");
 await expect(dialog.locator(".resource-gallery img")).toBeVisible();
 await expect(dialog.getByRole("button",{name:"裁剪图片",exact:true})).toHaveCount(0);
 // 文件保存后返回原详情，附件列表同步更新，不必关闭抽屉重新打开。
 await dialog.locator(".el-dialog__headerbtn").click();
 await expect(page.getByRole("dialog",{name:"讲师详情"})).toContainText("讲师.png");
});
test("document selection defaults to courseware and retains failure for retry",async({page})=>{
 await prepare(page);
 await page.route("**/api/v1/resources/resource-1/files",r=>r.request().method()==="GET"?r.fulfill({json:envelope([])}):r.fulfill({status:503,json:{code:"FILES_UNAVAILABLE",message:"文件服务暂不可用"}}));
 await page.goto("/resources?kind=LECTURER");await page.getByRole("button",{name:"测试讲师",exact:true}).click();await page.getByRole("navigation",{name:"讲师详情",exact:true}).getByRole("button",{name:"课件与文件",exact:true}).click();await page.getByRole("button",{name:"管理课件与照片",exact:true}).click();const dialog=page.getByRole("dialog",{name:"讲师照片与课件"});
 await dialog.locator("input[type=file]").setInputFiles({name:"课程资料.pdf",mimeType:"application/pdf",buffer:Buffer.from("%PDF-test")});
 await expect(dialog.locator(".upload-file-info .art-input-select input")).toHaveValue("课件");
 await dialog.getByRole("button",{name:"开始保存",exact:true}).click();
 await expect(dialog.getByRole("alert")).toContainText("文件服务暂不可用");
 await expect(dialog.getByLabel("资料名称",{exact:true})).toHaveValue("课程资料.pdf");
});
test("venue resource saves facilities while layout editing has a dedicated entry",async({page})=>{
 await prepare(page);let saved: any;
 await page.route("**/api/v1/resources",r=>{saved=r.request().postDataJSON();return r.fulfill({json:envelope("venue-1")});});
 await page.goto("/resources?kind=VENUE");
 await page.getByRole("button",{name:"新增场地"}).click();const dialog=page.getByRole("dialog");
 // 必填地址直接可填；选填布局与设施共用一次展开，保存仍沿用原始设施字段。
 await expect(dialog.locator("details")).toHaveCount(0);
 await dialog.getByLabel("名称",{exact:true}).fill("测试会议室");await dialog.getByLabel("资源类型",{exact:true}).fill("会议室");await dialog.getByLabel("场地地址",{exact:true}).fill("测试地址");
 // 选填设施直接展开；真实二维／三维布置由场地编辑器专项回归验证。
 await dialog.getByLabel("设施及适用活动",{exact:true}).fill("布局：围桌式；投影、白板");await dialog.getByRole("button",{name:"保存资料",exact:true}).click();
 await expect(dialog).toBeHidden();expect(saved.profile.facilities).toBe("布局：围桌式；投影、白板");
});

// 场地使用同一个地区组件，真实选择到区县后应保存中文完整路径，避免只提交末级名称或内部编码。
test("venue region can be searched to county and saved as a full path",async({page})=>{
 await prepare(page);let saved:Record<string,unknown>|undefined;
 await page.route("**/api/v1/resources",r=>{saved=r.request().postDataJSON();return r.fulfill({json:envelope("venue-region")});});
 await page.goto("/resources?kind=VENUE");
 await page.getByRole("button",{name:"新增场地",exact:true}).click();const dialog=page.getByRole("dialog");
 await dialog.getByLabel("名称",{exact:true}).fill("企业培训会议室");await dialog.getByLabel("资源类型",{exact:true}).fill("会议室");await dialog.getByLabel("场地地址",{exact:true}).fill("公司培训中心");
 await dialog.getByPlaceholder("请选择地区",{exact:true}).fill("鼓楼区");
 await page.getByText("福建省 / 福州市 / 鼓楼区",{exact:true}).click();
 await dialog.getByRole("button",{name:"保存资料",exact:true}).click();await expect(dialog).toBeHidden();
 expect(saved).toMatchObject({kind:"VENUE",region:"福建省 / 福州市 / 鼓楼区"});
});

// 详情沿用真实资源字段和独立授权查询，验证新抽屉路径，不使用设计稿的示例附件或虚构使用次数。
test("resource details slide from the right and preserve keyboard focus and real records",async({page})=>{
 await prepare(page);
 await page.route("**/api/v1/resources?*",r=>r.fulfill({json:envelope({items:[{id:"resource-1",kind:"LECTURER",name:"测试讲师",region:"福建省 / 福州市 / 鼓楼区",creditCode:null,profile:{...profile,contact:"李老师",phone:"0591-12345678",organization:"企业服务中心",expertise:"企业管理与数字化课程"},status:"ACTIVE",revision:0}],total:1})}));
 await page.route("**/api/v1/resources/resource-1/files",r=>r.fulfill({json:envelope([{id:"real-file",name:"企业管理课程.pdf",category:"课件",content_type:"application/pdf",size_bytes:3200,uploaded_at:"2026-10-01T00:00:00Z"}])}));
 await page.route("**/api/v1/resources/resource-1/history",r=>r.fulfill({json:envelope([{id:"history-1",projectId:"project-1",projectName:"企业管理培训项目",agendaId:"agenda-1",activityId:"activity-1",activityName:"企业管理专题课",agendaName:"课程已执行",startsAt:"2026-10-01T00:00:00Z"}])}));
 await page.goto("/resources?kind=LECTURER");
 // 默认列表与卡片共用详情，卡片专属外观断言先通过真实切换按钮进入对应排列。
 await page.getByRole('button',{name:'卡片视图',exact:true}).click();
 const card=page.locator(".resource-card"), trigger=page.getByRole("button",{name:"查看测试讲师详情"});
 await expect(card.locator(".resource-card-top svg")).toHaveCount(1);
 await expect(card.locator(".resource-lines svg")).toHaveCount(3);
 await expect(card).toContainText("李老师");await expect(card).toContainText("企业服务中心");
 await test.info().attach("resource-cards", {body:await page.screenshot({path:test.info().outputPath("resources-cards.png"),fullPage:true}),contentType:"image/png"});
 await trigger.focus();await page.keyboard.press("Enter");
 const drawer=page.getByRole("dialog",{name:"讲师详情"});
 await expect(drawer).toBeVisible();await expect(drawer).toContainText("0591-12345678");
 await drawer.getByRole("button",{name:"课件与文件",exact:true}).click();await expect(drawer).toContainText("企业管理课程.pdf");
 await drawer.getByRole("button",{name:"活动记录",exact:true}).click();
 await expect(drawer.getByRole("link",{name:"企业管理专题课"})).toHaveAttribute("href",/\/resources\/resource-1\/activities\/project-1\/activity-1\?/);
 // 动效默认开启，等待抽屉完成滑入后验证贴齐右侧，避免把中间动画帧当作溢出。
 await expect.poll(async()=>{const rect=await drawer.boundingBox();return rect?Math.round(rect.x+rect.width):0;}).toBe(page.viewportSize()?.width);
 await test.info().attach("resource-drawer", {body:await page.screenshot({path:test.info().outputPath("resources-drawer.png"),fullPage:true}),contentType:"image/png"});
 await page.keyboard.press("Escape");await expect(drawer).toBeHidden();await expect(trigger).toBeFocused();
});
test("failed detail sections can retry without replacing errors with empty results",async({page})=>{
 await prepare(page);let attempts=0;
 await page.route("**/api/v1/resources/resource-1/files",r=>r.fulfill({json:envelope([])}));
 await page.route("**/api/v1/resources/resource-1/history",r=>{attempts++;return attempts===1?r.fulfill({status:403,json:{code:"FORBIDDEN",message:"当前账号无权读取使用记录"}}):r.fulfill({json:envelope([])});});
 await page.goto("/resources?kind=LECTURER");await page.getByRole("button",{name:"测试讲师",exact:true}).click();
 const drawer=page.getByRole("dialog",{name:"讲师详情"}), alert=drawer.getByRole("alert");
 await drawer.getByRole("button",{name:"活动记录",exact:true}).click();
 await expect(alert).toContainText("当前账号无权读取使用记录");await expect(drawer.getByText("暂无可查看的活动记录。",{exact:true})).toHaveCount(0);
 await alert.getByRole("button",{name:"重试"}).click();await expect(drawer.getByText("暂无可查看的活动记录。",{exact:true})).toBeVisible();expect(attempts).toBe(2);
});
test("resource cards and drawer reflow at 320 pixels with long real fields",async({page})=>{
 await prepare(page);await page.setViewportSize({width:320,height:740});
 await page.route("**/api/v1/resources?*",r=>r.fulfill({json:envelope({items:[{id:"resource-1",kind:"VENUE",name:"企业数字化发展交流培训多功能会议室".repeat(3),region:"福建省 / 福州市 / 鼓楼区",creditCode:null,profile:{...profile,contact:"培训中心联系人",resourceType:"培训会议室",capacity:60,address:"福州市鼓楼区企业服务中心五楼培训会议室",facilities:"布局：围桌式；投影、白板",logistics:"提供停车与餐饮保障"},status:"ACTIVE",revision:0}],total:1})}));
 await page.route("**/api/v1/resources/resource-1/files",r=>r.fulfill({json:envelope([])}));
 await page.goto("/resources?kind=VENUE");await expect(page.locator(".resource-card")).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 await page.locator(".resource-detail-link").click();const drawer=page.getByRole("dialog",{name:"场地详情"});
 await expect(drawer.getByText("60 人",{exact:true})).toBeVisible();await expect(drawer.getByText("提供停车与餐饮保障",{exact:true})).toBeVisible();
 expect(await drawer.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
 await drawer.locator(".el-drawer__close-btn").click();await expect(drawer).toBeHidden();
});
