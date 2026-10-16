import { test, expect } from "@playwright/test";

// 夹具只替代会话与公开业务接口；HTML、JS、CSS、懒加载路由均读取真实 /hwpx/ 生产包。
const envelope=(data:unknown)=>({code:"OK",data,message:"成功"});
test("深层登录跳转、站内导航与刷新都留在部署目录",async({page})=>{
  const escaped:string[]=[],errors:string[]=[];
  page.on("request",request=>{const url=new URL(request.url());if(url.origin==="http://127.0.0.1:4174" && !url.pathname.startsWith("/hwpx/"))escaped.push(url.pathname);});
  page.on("pageerror",error=>errors.push(error.message));
  await page.route("**/hwpx/api/v1/**",route=>route.fulfill({status:401,json:{code:"AUTHENTICATION_REQUIRED",message:"请先登录"}}));
  await page.goto("/hwpx/projects/sample?tab=activities");
  await expect(page).toHaveURL(/\/hwpx\/login\?redirect=/);
  await expect(page.getByLabel("员工账号",{exact:true})).toBeVisible();
  await page.route("**/hwpx/api/v1/**",route=>{
    const path=new URL(route.request().url()).pathname;
    if(path.endsWith("/auth/me"))return route.fulfill({json:envelope({id:"subpath-user",username:"subpath",displayName:"子目录验证",roles:[],permissions:[],passwordChangeRequired:false,mfaRequired:false})});
    return route.fulfill({json:envelope({counts:[],todos:{items:[],total:0,page:0}})});
  });
  await page.goto("/hwpx/settings");
  await expect(page.getByRole("heading",{name:"系统设置",exact:true})).toBeVisible();
  await page.getByRole("link",{name:"账号与密码",exact:true}).click();
  await expect(page).toHaveURL(/\/hwpx\/settings\/security$/);
  await page.reload(); await expect(page.getByLabel("当前密码",{exact:true})).toBeVisible();
  expect(escaped).toEqual([]);expect(errors).toEqual([]);
});
test("公开报名深层地址使用前缀 API，并可直接刷新",async({page})=>{
  const seen:string[]=[];
  await page.route("**/hwpx/api/v1/**",route=>{seen.push(new URL(route.request().url()).pathname);return route.fulfill({status:410,json:{code:"REGISTRATION_CLOSED",message:"此报名链接已停止接收。"}});});
  await page.goto("/hwpx/registration/subpath-test-token");
  await expect(page.getByText("此报名链接已停止接收。",{exact:true})).toBeVisible();
  await page.reload();await expect(page.getByText("此报名链接已停止接收。",{exact:true})).toBeVisible();
  expect(seen.length).toBeGreaterThanOrEqual(2);expect(seen.every(path=>path.startsWith("/hwpx/api/v1/public/"))).toBe(true);
});
