import { test, expect } from "../fixtures/isolated-test";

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
  await expect(page.getByRole("heading",{name:"工作习惯",exact:true})).toBeVisible();
  await page.getByRole("navigation",{name:"个人中心分类"}).getByRole("link",{name:"安全设置",exact:true}).click();
  await expect(page).toHaveURL(/\/hwpx\/account\/profile\?tab=security$/);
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

/** 赛前生成的单侧播放与校准地址必须保留部署前缀，播放诊断也不能请求域名根目录接口。 */
test('赛前播放地址与单侧设置保留部署目录',async({page})=>{
  const requests:string[]=[];
  const race={id:'subpath-race',name:'子目录比赛',projectId:null,revision:0,canManage:true,state:{phase:'ROUND2',teams:Array.from({length:6},(_,i)=>({no:i+1,name:'队伍'+(i+1),round2Score:0,round3Score:0})),finalists:[],finishers:[],leftBackground:null,rightBackground:null,reducedMotion:false}};
  await page.route('**/hwpx/api/v1/**',route=>{
    const path=new URL(route.request().url()).pathname;requests.push(path);
    if(path.endsWith('/auth/me'))return route.fulfill({json:envelope({id:'subpath-operator',displayName:'操作员',roles:['PROJECT_MEMBER'],permissions:['race:read','race:manage'],passwordChangeRequired:false})});
    if(path.endsWith('/auth/csrf'))return route.fulfill({json:envelope({headerName:'X-XSRF-TOKEN',token:'subpath-csrf'})});
    if(path.endsWith('/playback'))return route.fulfill({json:envelope({serverRevision:0,players:[]})});
    if(path.endsWith('/history'))return route.fulfill({json:envelope([])});
    if(path.endsWith('/file-policy'))return route.fulfill({json:envelope({available:false,maxBytes:0,extensions:[]})});
    return route.fulfill({json:envelope(race)});
  });
  await page.goto('/hwpx/races/subpath-race?section=display');
  const screen = page.locator('.race-output-card').first();
  const address = await screen.getByLabel('独立播放地址', { exact: true }).inputValue();
  expect(address).toBe('http://127.0.0.1:4174/hwpx/race-display/subpath-race?screen=left');
  await expect(screen.getByRole('link', { name: '校准', exact: true })).toHaveAttribute('href', address + '&calibrate=1');
  await page.goto(address);
  await expect(page.getByLabel('1号屏画面', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '屏幕校准', exact: true }).click();
  await expect(page).toHaveURL(/screen=left&calibrate=1$/);
  await expect(page.getByLabel('屏幕校准画面', { exact: true })).toHaveAttribute('data-screen', 'left');
  expect(requests.every(path=>path.startsWith('/hwpx/api/v1/'))).toBe(true);
});
