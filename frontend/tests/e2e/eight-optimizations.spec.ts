import { chooseOption } from '../fixtures/select-option';
import { test, expect, type Page } from "../fixtures/isolated-test";
import { newDocument } from "../../src/venue/layout";

/** 浏览器使用隔离接口数据验证操作与响应式布局，不写入员工真实项目或上传私有材料。 */
const modules=["activities","roster"];
const project={id:"p",name:"验收项目",code:"P-TEST",status:"ACTIVE",canManage:true,revision:0,enabledModules:modules,members:[],snapshot:{typeName:"培训",definition:{modules,stages:[],tasks:[],materials:[],indicators:[]}}};
const activity={id:"a",name:"验收培训",kind:"TRAINING",status:"PLANNED",starts_at:"2030-01-01T01:00:00Z",ends_at:"2030-01-01T03:00:00Z",revision:0};
async function fixture(page:Page,enabled=false) {
  const saved:any[]=[];let document=newDocument();
  await page.route("**/api/v1/**",async route=>{
    const request=route.request(),path=new URL(request.url()).pathname.replace("/api/v1","");let data:any=[];
    if(path==="/auth/me")data={id:"test-eight",username:"test-eight",displayName:"验收员工",roles:["SYSTEM_ADMIN"],permissions:["workspace:view","project:read","project:manage","resource:read","resource:manage","race:read"],passwordChangeRequired:false};
    else if(path==="/auth/csrf")data={headerName:"X-XSRF-TOKEN",token:"fixture"};
    else if(path==="/projects")data={items:[project],total:1};
    else if(path==="/projects/p")data=project;
    else if(path==="/projects/p/activities")data=[activity];
    else if(path==="/projects/p/activities/a")data={agenda:[],resources:[],materials:[]};
    else if(path==="/resource-files/policy")data={available:enabled,maxBytes:50*1024*1024,extensions:["pdf","zip","rar","7z"]};
    else if(path==="/material-categories")data=[{id:"cat",name:"过程记录",status:"ACTIVE"}];
    else if(path==="/projects/p/historical-materials/check")data=request.postDataJSON().map((row:any)=>({importId:row.importId,duplicate:false}));
    else if(path==="/resources/v/layout") {if(request.method()==="PUT"){saved.push(request.postDataJSON());document=saved.at(-1).document;}data={venueId:"v",venueName:"培训场地",revision:0,document,activitySnapshot:false,templates:[]};}
    else if(path.includes("/workflow/"))data={items:[],total:0,page:0};
    else if(path==="/projects/notices")data={counts:[],todos:{items:[],total:0,page:0}};
    return route.fulfill({json:{code:"OK",data}});
  });return {saved};
}
test("主导航设置在赛事后，搜索保留键盘开关且首页可选活动任务",async({page},info)=>{
  await fixture(page);await page.goto("/account/profile?tab=preferences");
  if(info.project.name.includes("mobile"))await page.getByRole("button",{name:"打开导航",exact:true}).click();
  const nav=page.getByRole("navigation",{name:info.project.name.includes("mobile")?"移动端导航":"工作空间导航"});
  await expect(nav.getByRole('link',{name:'系统设置',exact:true})).toHaveCount(0);await expect(nav.getByRole('link',{name:'赛事大屏',exact:true})).toBeVisible();
  if(info.project.name.includes("mobile"))await page.getByRole('button',{name:'关闭导航',exact:true}).click();
  await expect(page.locator('.art-profile-main')).toBeVisible();
  await expect(page.getByLabel("登录后默认首页").locator('option[value="/activities"]')).toHaveCount(1);await chooseOption(page.getByRole('combobox',{name:"登录后默认首页",exact:true}), "/tasks");
  await page.locator(".art-profile-main").getByRole("heading").first().click();await page.keyboard.press("/");await expect(page.getByRole("dialog",{name:"搜索工作空间"})).toBeVisible();await page.keyboard.press("Escape");await expect(page.getByRole("button",{name:"搜索工作空间",exact:true})).toBeFocused();

});
test("场地自定义物品、收起面板、上下双视图、排布先预览后提交",async({page},info)=>{
  const {saved}=await fixture(page);await page.goto("/resources/v/layout");await expect(page.getByRole("heading",{name:/场地底图与布置/})).toBeVisible();
  await page.getByRole("button",{name:"沙发",exact:true}).click();await page.getByRole("textbox",{name:"名称",exact:true}).fill("三人沙发");await page.getByRole("button",{name:"临时添加到方案",exact:true}).click();
  await page.getByRole("button",{name:"收起物品库",exact:true}).click();await expect(page.locator('.venue-workspace')).toHaveClass(/library-hidden/);
  await page.getByRole("button",{name:"排布",exact:true}).click();await page.getByLabel("排数",{exact:true}).fill("1");await page.getByLabel("每排组数",{exact:true}).fill("1");await page.getByRole("button",{name:"预览排布",exact:true}).click();
  await page.getByRole("button",{name:"保存场地底图",exact:true}).click();await expect.poll(()=>saved[0]?.document.objects.length).toBe(1);
  await page.getByRole("button",{name:"确认添加布局",exact:true}).click();await page.getByRole("button",{name:"保存场地底图",exact:true}).click();await expect.poll(()=>saved.at(-1)?.document.objects.length).toBeGreaterThan(1);
  await expect(page.locator('.venue-plan')).toBeVisible();await expect(page.locator('.venue-three')).toBeVisible();const plan=await page.locator('.venue-plan').boundingBox(),three=await page.locator('.venue-three').boundingBox();expect(three!.y).toBeGreaterThanOrEqual(plan!.y+plan!.height-1);
  await page.getByRole("button",{name:"收起属性",exact:true}).click();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:info.outputPath("venue-expanded.png"),fullPage:true});
});
test("历史导入预览路径与归属，服务关闭时不能保存",async({page})=>{
  await fixture(page);await page.goto("/materials");await page.getByRole("button",{name:"历史批量归档",exact:true}).click();
  await page.getByLabel("选择上传文件",{exact:true}).setInputFiles([{name:"历史.pdf",mimeType:"application/pdf",buffer:Buffer.from("%PDF-1.4")}]);
  await chooseOption(page.locator(".archive-batch-fields select").first(), "p");await page.getByRole("button",{name:"批量指定",exact:true}).click();await page.getByRole("button",{name:"预览匹配并检查重复",exact:true}).click();
  await page.getByText("已核对每个文件的项目、活动和分类",{exact:false}).click();await expect(page.getByRole("button",{name:"开始保存",exact:true})).toBeDisabled();await expect(page.getByText("上传服务未启用或不可用",{exact:false})).toBeVisible();
});
test("议程讲师模块关闭时显示启用入口且不显示关联单位",async({page})=>{
  await fixture(page);await page.goto("/projects/p?tab=activities&activity=a&activityTab=agenda");await page.getByRole("button",{name:"添加议程",exact:true}).click();await expect(page.getByText("当前项目未启用讲师模块",{exact:false})).toBeVisible();await expect(page.getByRole("link",{name:"调整项目模块",exact:true})).toBeVisible();await expect(page.getByText("关联单位",{exact:true})).toHaveCount(0);
});
