import { test, expect, type Page } from "@playwright/test";
// 界面用例模拟存储返回值；真实权限、快照时间边界和默认关闭规则由后端集成测试覆盖。
const png="iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV1kAAAAASUVORK5CYII=";
const profile={contact:"",phone:"",address:"",industry:"",businessStatus:"",expertise:"",organization:"",resourceType:"个人",capacity:0,facilities:"",logistics:"",notes:""};
const envelope=(data:unknown)=>({code:"OK",data});
async function prepare(page:Page){
 await page.route("**/api/v1/auth/me",r=>r.fulfill({json:envelope({id:"admin",username:"admin",displayName:"管理员",roles:["SYSTEM_ADMIN"],permissions:["project:read","project:manage"],passwordChangeRequired:false})}));
 await page.route("**/api/v1/auth/csrf",r=>r.fulfill({json:envelope({headerName:"X-XSRF-TOKEN",token:"resource-csrf"})}));
 await page.route("**/api/v1/resource-files/policy",r=>r.fulfill({json:envelope({available:true,maxBytes:1048576,extensions:["png","pdf","docx"]})}));
 await page.route("**/api/v1/resources?*",r=>r.fulfill({json:envelope({items:[{id:"resource-1",kind:"LECTURER",name:"测试讲师",region:"福州",creditCode:null,profile,status:"ACTIVE",revision:0}],total:1})}));
}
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
 await page.goto("/resources");await page.getByRole("button",{name:"照片与课件"}).click();const dialog=page.getByRole("dialog");
 await dialog.locator("input[type=file]").setInputFiles({name:"讲师.png",mimeType:"image/png",buffer:Buffer.from(png,"base64")});
 await expect(dialog.getByAltText("所选图片的本地预览")).toBeVisible();
 await dialog.getByRole("button",{name:"上传资料",exact:true}).click();
 await expect(dialog.getByText("资料已保存。",{exact:true})).toBeVisible();
 await expect(dialog.locator(".resource-gallery img")).toBeVisible();
 await expect(dialog.locator(".local-preview")).toHaveCount(0);
});
test("document selection defaults to courseware and retains failure for retry",async({page})=>{
 await prepare(page);
 await page.route("**/api/v1/resources/resource-1/files",r=>r.request().method()==="GET"?r.fulfill({json:envelope([])}):r.fulfill({status:503,json:{code:"FILES_UNAVAILABLE",message:"文件服务暂不可用"}}));
 await page.goto("/resources");await page.getByRole("button",{name:"照片与课件"}).click();const dialog=page.getByRole("dialog");
 await dialog.locator("input[type=file]").setInputFiles({name:"课程资料.pdf",mimeType:"application/pdf",buffer:Buffer.from("%PDF-test")});
 await expect(dialog.getByRole("radio",{name:"课件",exact:true})).toBeChecked();
 await dialog.getByRole("button",{name:"上传资料",exact:true}).click();
 await expect(dialog.getByRole("alert")).toContainText("文件服务暂不可用");
 await expect(dialog.getByLabel("资料名称",{exact:true})).toHaveValue("课程资料.pdf");
});
test("venue layout is selected visually and saved with facilities",async({page})=>{
 await prepare(page);let saved: any;
 await page.route("**/api/v1/resources",r=>{saved=r.request().postDataJSON();return r.fulfill({json:envelope("venue-1")});});
 await page.goto("/resources");await page.getByRole("navigation",{name:"资源分类"}).getByRole("button",{name:"场地",exact:true}).click();
 await page.getByRole("button",{name:"新增场地"}).click();const dialog=page.getByRole("dialog");
 await dialog.getByLabel("名称",{exact:true}).fill("测试会议室");await dialog.getByLabel("资源类型",{exact:true}).fill("会议室");await dialog.getByLabel("地址",{exact:true}).fill("测试地址");
 await dialog.getByRole("button",{name:/围桌式/}).click();await dialog.getByText("设施与交通保障（选填）",{exact:true}).click();
 await dialog.getByLabel("设施及适用活动",{exact:true}).fill("投影、白板");await dialog.getByRole("button",{name:"保存资源",exact:true}).click();
 await expect(dialog).toBeHidden();expect(saved.profile.facilities).toBe("布局：围桌式；投影、白板");
});

// 场地使用同一个地区组件，真实选择到区县后应保存中文完整路径，避免只提交末级名称或内部编码。
test("venue region can be searched to county and saved as a full path",async({page})=>{
 await prepare(page);let saved:Record<string,unknown>|undefined;
 await page.route("**/api/v1/resources",r=>{saved=r.request().postDataJSON();return r.fulfill({json:envelope("venue-region")});});
 await page.goto("/resources");await page.getByRole("navigation",{name:"资源分类"}).getByRole("button",{name:"场地",exact:true}).click();
 await page.getByRole("button",{name:"新增场地",exact:true}).click();const dialog=page.getByRole("dialog");
 await dialog.getByLabel("名称",{exact:true}).fill("企业培训会议室");await dialog.getByLabel("资源类型",{exact:true}).fill("会议室");await dialog.getByLabel("地址",{exact:true}).fill("公司培训中心");
 await dialog.getByPlaceholder("请选择地区",{exact:true}).fill("鼓楼区");
 await page.getByText("福建省 / 福州市 / 鼓楼区",{exact:true}).click();
 await dialog.getByRole("button",{name:"保存资源",exact:true}).click();await expect(dialog).toBeHidden();
 expect(saved).toMatchObject({kind:"VENUE",region:"福建省 / 福州市 / 鼓楼区"});
});
