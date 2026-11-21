import { chooseOption } from '../fixtures/select-option';
import { expect, test, type Locator, type Page } from "../fixtures/isolated-test";

// 所有接口均在浏览器网络边界隔离；长表单测试只使用虚构员工和角色，绝不写入本地真实账号。
const department = { id:"interaction-dept", code:"QA", name:"项目运营部", parentId:null, managerEmployeeId:"interaction-admin", status:"ACTIVE", sortOrder:0, revision:1 };
const permissions = [{ id:"interaction-view", code:"workspace:view", description:"访问工作空间" }, { id:"interaction-manage", code:"identity:manage", description:"组织管理" }];
const roles = Array.from({length:32}, (_, index) => ({
  id:"interaction-role-"+index, code:"INTERACTION_ROLE_"+index, name:"回归角色"+String(index+1).padStart(2,"0"),
  description:"交互验证角色", systemRole:index===0, importantRole:false, status:"ACTIVE", revision:1, permissionIds:["interaction-view"],
}));
const employees = Array.from({length:12}, (_, index) => ({
  id:index===0 ? "interaction-admin" : "interaction-employee-"+index,
  username:index===0 ? "interaction-admin" : "interaction-member-"+index,
  displayName:index===0 ? "本地管理员" : "测试成员"+index, departmentId:department.id, roleIds:[roles[0]!.id],
  status:"ACTIVE", revision:1, passwordChangeRequired:false, mfaEnrolled:false,
}));
const user = { id:"interaction-admin", username:"interaction-admin", displayName:"本地管理员", departmentId:department.id, roles:["SYSTEM_ADMIN"], permissions:["workspace:view","identity:manage","project:read","project:manage"], passwordChangeRequired:false };
const envelope = (data:unknown) => ({code:"OK",message:"成功",data});

async function prepare(page:Page) {
  // 未声明的 API 直接返回测试错误，避免测试页面意外连接真实业务端点。
  await page.route("**/api/v1/**", r=>r.fulfill({status:404,json:{code:"MOCK_NOT_DEFINED",message:"测试接口未声明"}}));
  // 员工点击保存后先读取权限预览，仅确认后提交员工。
  await page.route("**/api/v1/admin/identity/permission-preview", r=>r.fulfill({json:envelope({readableProjects:0,manageableProjects:0,roles:[],projects:[],operations:[]})}));
  await page.route("**/api/v1/auth/me", r=>r.fulfill({json:envelope(user)}));
  await page.route("**/api/v1/auth/csrf", r=>r.fulfill({json:envelope({headerName:"X-XSRF-TOKEN",parameterName:"_csrf",token:"interaction-csrf"})}));
  await page.route("**/api/v1/admin/identity", r=>r.fulfill({json:envelope({departments:[department],employees,roles,permissions})}));
  await page.goto("/admin/identity");
  await expect(page.getByRole("heading",{name:"用户管理",exact:true})).toBeVisible();
}

async function expectButtonInViewport(button:Locator, height:number) {
  const box=await button.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.y+box!.height).toBeLessThanOrEqual(height);
}

// 直接操纵真实正文滚动并检查按钮位置，复现角色较多时必须拖两套滚动条才能保存的问题。
for (const viewport of [{width:1280,height:480},{width:390,height:600}]) {
  test("long employee editor keeps one scroll area and reachable save at "+viewport.width, async ({page}, info) => {
    await page.setViewportSize(viewport);await prepare(page);
    let submitted:Record<string,unknown>|undefined, csrfHeader:string|undefined;
    await page.route("**/api/v1/admin/identity/employees", r=>{
      submitted=r.request().postDataJSON() as Record<string,unknown>;
      csrfHeader=r.request().headers()["x-xsrf-token"];
      return r.fulfill({json:envelope("mock-created-employee")});
    });
    await page.getByRole("button",{name:"新建员工",exact:true}).click();
    const dialog=page.getByRole("dialog"), body=dialog.locator(".el-dialog__body");
    const save=dialog.getByRole("button",{name:"检查并保存",exact:true});
    await expect(dialog).toBeVisible();
    await expect(page.locator("body")).toHaveClass(/el-popup-parent--hidden/);
    // 仅由 body 锁住背景滚动；根节点再加锁会改变 sticky 导航的滚动参照并导致错位。
    await expect(page.locator("body")).toHaveCSS("overflow-y","hidden");
    await expect.poll(()=>page.evaluate(()=>getComputedStyle(document.documentElement).overflowY)).not.toBe("hidden");
    await expect(dialog.getByRole("checkbox")).toHaveCount(32);
    expect(await body.evaluate(el=>el.scrollHeight-el.clientHeight)).toBeGreaterThan(250);
    await expect(dialog).toHaveCSS("overflow-y","hidden");
    // 滚动断言只针对当前可见的员工弹窗遮罩。
    await expect(page.locator(".el-overlay-dialog:visible")).toHaveCSS("overflow-y","hidden");
    // 外层壳没有可滚动高度，只有正文负责长内容，选项组也不能再套竖向滚动。
    expect(await dialog.evaluate(el=>el.scrollHeight-el.clientHeight)).toBeLessThanOrEqual(1);
    expect(await page.locator(".el-overlay-dialog:visible").evaluate(el=>el.scrollHeight-el.clientHeight)).toBeLessThanOrEqual(1);
    expect(await body.evaluate(root=>Array.from(root.querySelectorAll("*")).filter(el=>{
      const style=getComputedStyle(el);
      return ["auto","scroll"].includes(style.overflowY) && el.scrollHeight>el.clientHeight+1;
    }).length)).toBe(0);

    const documentTop=await page.evaluate(()=>scrollY);
    await expectButtonInViewport(save,viewport.height);
    for (const fraction of [0,.5,1]) {
      await body.evaluate((el,f)=>{el.scrollTop=Math.round((el.scrollHeight-el.clientHeight)*f);},fraction);
      await expectButtonInViewport(save,viewport.height);
      expect(await page.evaluate(()=>scrollY)).toBe(documentTop);
    }
    await body.hover();await page.mouse.wheel(0,-500);
    await expect.poll(()=>body.evaluate(el=>el.scrollTop)).toBeLessThan(await body.evaluate(el=>el.scrollHeight-el.clientHeight));
    await page.mouse.move(4,4);await page.mouse.wheel(0,600);
    expect(await page.evaluate(()=>scrollY)).toBe(documentTop);

    await dialog.getByLabel("姓名",{exact:true}).fill("新测试员工");
    await dialog.getByLabel(/^内部账号/).fill("interaction-new");
    await chooseOption(dialog.getByRole("combobox",{name:"所属部门",exact:true}), department.id);
    await dialog.getByLabel(/^临时密码/).fill("Test-only-2026!");
    await dialog.getByLabel(roles[0]!.name,{exact:true}).check();
    await save.click();
    expect(submitted).toBeUndefined();
    const confirmation=dialog.locator(".identity-notice");
    await expect(confirmation).toBeFocused();
    await expect(confirmation).toContainText("确认新建员工");
    const confirmSave=dialog.getByRole("button",{name:"确认保存",exact:true});
    await expectButtonInViewport(confirmSave,viewport.height);
    await expect.poll(async()=>{
      const notice=await confirmation.boundingBox(),content=await body.boundingBox(),actions=await dialog.locator(".identity-form-actions").boundingBox();
      return !!notice && !!content && !!actions && notice.y>=content.y-1 && notice.y+notice.height<=actions.y+1;
    }).toBe(true);
    await page.screenshot({path:info.outputPath("employee-confirmation-"+viewport.width+".png"),fullPage:false});
    await confirmSave.click();await expect(dialog).toBeHidden();
    expect(csrfHeader).toBe("interaction-csrf");
    expect(submitted).toMatchObject({username:"interaction-new",displayName:"新测试员工",departmentId:department.id,roleIds:[roles[0]!.id],status:"ACTIVE"});
    expect(submitted).not.toHaveProperty("permissionIds");

    // 再打开未提交表单并用 Escape 关闭，确认滚动锁不会残留在 HTML 或 body 上。
    await page.getByRole("button",{name:"新建员工",exact:true}).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");await expect(page.getByRole("dialog")).toBeHidden();
    await expect(page.locator("body")).not.toHaveClass(/el-popup-parent--hidden/);
    await expect.poll(()=>page.evaluate(()=>getComputedStyle(document.documentElement).overflowY)).not.toBe("hidden");
    await page.evaluate(()=>scrollTo(0,180));
    await expect.poll(()=>page.evaluate(()=>scrollY)).toBeGreaterThan(0);
  });
}

// 捕捉浏览器真正发出的 transitionrun，而非仅检查 CSS 或组件名称，确保离场/入场在切换时执行。
test("route and organization tabs animate by default and owners use first character",async({page},info)=>{
  await page.emulateMedia({reducedMotion:"no-preference"});await prepare(page);
  await expect(page.locator(".workspace-shell")).toHaveAttribute("data-motion","on");
  await page.evaluate(()=>{
    const state=window as typeof window & {interactionTransitions:{kind:string;phase:string;duration:string}[]};
    state.interactionTransitions=[];
    document.addEventListener("transitionrun",event=>{
      if(!(event instanceof TransitionEvent) || event.propertyName!=="opacity" || !(event.target instanceof HTMLElement))return;
      const className=event.target.className;
      const kind=className.includes("workspace-tab-") ? "tab" : className.includes("art-slide-") ? "route" : "";
      if(kind)state.interactionTransitions.push({kind,phase:className.includes("-leave-")?"leave":"enter",duration:getComputedStyle(event.target).transitionDuration});
    },true);
  });
  if(info.project.name.includes("mobile"))await page.getByRole("button",{name:"打开导航",exact:true}).click();
  const systemGroup=page.getByRole("button",{name:"系统管理子菜单",exact:true});if(await systemGroup.getAttribute("aria-expanded")!=="true")await systemGroup.click();
  await page.getByRole("link",{name:"部门管理",exact:true}).click();
  await expect(page.getByRole("heading",{name:"部门管理",exact:true})).toBeVisible();
  const owner=page.locator(".org-roster tbody tr").filter({hasText:department.name}).locator(".owner-avatar");
  await expect(owner).toHaveText("本");
  await expect.poll(()=>page.evaluate(()=>{
    const events=(window as typeof window & {interactionTransitions:{kind:string;phase:string;duration:string}[]}).interactionTransitions;
    return events.some(e=>e.kind==="route"&&e.phase==="enter"&&parseFloat(e.duration)>0);
  })).toBe(true);
  await page.screenshot({path:info.outputPath("organization-owner-first-character.png"),fullPage:false});
  await page.getByRole("button",{name:"账号菜单",exact:true}).click();
  await page.getByRole("menuitem",{name:"个人中心",exact:true}).click();
  await page.getByRole("navigation",{name:"个人中心分类"}).getByRole("link",{name:"安全设置",exact:true}).click();
  await expect(page.getByLabel("当前密码",{exact:true})).toBeVisible();
  await expect(page).toHaveURL(/\/account\/profile\?tab=security$/);
  await expect.poll(()=>page.evaluate(()=>{
    const events=(window as typeof window & {interactionTransitions:{kind:string;phase:string;duration:string}[]}).interactionTransitions;
    return events.some(e=>e.kind==="route"&&e.phase==="leave"&&parseFloat(e.duration)>0)
      && events.some(e=>e.kind==="route"&&e.phase==="enter"&&parseFloat(e.duration)>0);
  })).toBe(true);
});


// 名单录入属于直接使用提交按钮的业务弹窗；低屏下同样无需把外层页面拉到底才能保存。
for (const viewport of [{width:1280,height:480},{width:390,height:600}]) {
  test("roster editor keeps direct save reachable at "+viewport.width,async({page},info)=>{
    await page.setViewportSize(viewport);await prepare(page);
    const project={
      id:"interaction-project",code:"RS-2026-001",name:"交互回归项目",typeId:"interaction-type",departmentId:department.id,departmentName:department.name,
      managerId:user.id,managerName:user.displayName,status:"ACTIVE",revision:1,region:"测试地区",serviceUnit:"测试单位",targetAudience:"企业",
      objective:"",startDate:"2026-10-01",endDate:"2026-10-31",createdAt:"2026-10-01T00:00:00Z",updatedAt:"2026-10-01T00:00:00Z",
      canManage:true,executionInitialized:true,enabledModules:["activities","roster"],members:[],
      snapshot:{source:"TYPE",typeName:"活动项目",typeCode:"EVENT",definition:{confirmationRole:"SYSTEM_ADMIN",modules:["activities","roster"],stages:[],milestones:[],tasks:[],indicators:[],materials:[],executionTypes:[]}},
    };
    await page.route("**/api/v1/projects/interaction-project",r=>r.fulfill({json:envelope(project)}));
    await page.route("**/api/v1/projects/interaction-project/confirmation",r=>r.fulfill({json:envelope({canConfirm:false,confirmers:[]})}));
    await page.route("**/api/v1/projects/interaction-project/closure",r=>r.fulfill({json:envelope({canConfirm:false,confirmers:[],risks:[]})}));
    await page.route("**/api/v1/projects/interaction-project/activities",r=>r.fulfill({json:envelope([{id:"interaction-activity",name:"回归活动",kind:"TRAINING",status:"PLANNED",delivery_mode:"OFFLINE"}])}));
    await page.route("**/api/v1/projects/interaction-project/activities/interaction-activity/roster?**",r=>r.fulfill({json:envelope({items:[],total:0,page:0})}));
    // 项目名单选用资源走项目授权的最小目录，不再模拟全局资源主档接口。
    await page.route("**/api/v1/projects/interaction-project/resource-options?**",r=>r.fulfill({json:envelope({items:[{id:"interaction-enterprise",name:"回归企业",kind:"ENTERPRISE",region:"测试地区",status:"ACTIVE"}],total:1,page:0})}));
    let submitted:Record<string,unknown>|undefined, csrfHeader:string|undefined;
    await page.route("**/api/v1/projects/interaction-project/activities/interaction-activity/roster",r=>{
      submitted=r.request().postDataJSON() as Record<string,unknown>;csrfHeader=r.request().headers()["x-xsrf-token"];
      return r.fulfill({json:envelope("interaction-roster-person")});
    });
    await page.goto("/projects/interaction-project?tab=activities&activity=interaction-activity&activityTab=roster");
    await page.getByRole("button",{name:"录入人员",exact:true}).click();
    const dialog=page.getByRole("dialog"),body=dialog.locator(".el-dialog__body");
    const save=dialog.getByRole("button",{name:"保存为待核验名单",exact:true});
    await expect(dialog).toBeVisible();
    expect(await body.evaluate(el=>el.scrollHeight-el.clientHeight)).toBeGreaterThan(100);
    const pageTop=await page.evaluate(()=>scrollY);
    for(const fraction of [0,.5,1]){
      await body.evaluate((el,f)=>{el.scrollTop=(el.scrollHeight-el.clientHeight)*f;},fraction);
      await expectButtonInViewport(save,viewport.height);
      expect(await page.evaluate(()=>scrollY)).toBe(pageTop);
    }
    await dialog.getByLabel("姓名",{exact:true}).fill("名单测试员工");
    await dialog.getByLabel("手机号",{exact:true}).fill("13800000001");
    await dialog.getByRole("combobox",{name:"关联企业库",exact:true}).fill("回归企业");
    await page.getByRole("option",{name:"回归企业 · 测试地区",exact:true}).click();
    await dialog.getByLabel("职务",{exact:true}).fill("协调员");
    await dialog.getByLabel("来源",{exact:true}).fill("内部邀请");
    await expectButtonInViewport(save,viewport.height);
    await page.screenshot({path:info.outputPath("roster-direct-save-"+viewport.width+".png"),fullPage:false});
    await save.click();await expect(dialog).toBeHidden();
    expect(csrfHeader).toBe("interaction-csrf");
    expect(submitted).toMatchObject({name:"名单测试员工",enterpriseId:"interaction-enterprise",position:"协调员",source:"内部邀请"});
  });
}
