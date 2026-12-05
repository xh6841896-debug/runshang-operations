import {test,expect} from '../fixtures/isolated-test';
import {prepareArtPage} from '../fixtures/art-design-server';
import {project,member,user,work,envelope,paged} from '../fixtures/art-design-data';

/** 只使用合成项目和内存写入，验证同一真实工作面板的身份、反馈和状态边界。 */
test('负责人可安排工作，普通成员仅执行本人工作并反馈问题',async({page},info)=>{
 test.setTimeout(60000);await prepareArtPage(page);
 let managing=true,reported=false,converted=false,closed=false,cancelled=false;
 const staff={...member,id:'staff-member',employeeId:'staff-a',displayName:'执行成员',responsibility:'MEMBER'};
 const issue={...work,id:'issue-a',kind:'ISSUE',name:'投影设备故障',description:'投影设备无法连接',ownerId:null,ownerName:null,collaborators:[],reportedBy:staff.employeeId,reporterName:staff.displayName,status:'NOT_STARTED',progress:0,result:'',createdTaskId:null as string|null};
 await page.route('**/api/v1/auth/me',route=>route.fulfill({json:envelope(managing?user:{...user,id:staff.employeeId,displayName:staff.displayName,roles:['PROJECT_MEMBER'],permissions:['workspace:view','project:read','project:execute']})}));
 await page.route('**/api/v1/projects/**',route=>{
  const url=new URL(route.request().url()),path=url.pathname,method=route.request().method();
  if(path===`/api/v1/projects/${project.id}`)return route.fulfill({json:envelope({...project,status:closed?'CLOSED':'ACTIVE',members:[member,staff],currentRole:managing?'OWNER':'MEMBER',canManage:managing,canReportIssue:!closed})});
  if(path.endsWith('/work')&&method==='GET')return route.fulfill({json:envelope(paged(url.searchParams.get('kind')==='ISSUE'?(reported?[{...issue,createdTaskId:converted?'task-from-issue':null,canExecute:managing&&!closed}]:[]):[{...work,collaborators:[],description:'本人分配任务',ownerId:staff.employeeId,ownerName:staff.displayName,canExecute:!closed},{...work,id:'other-task',name:'其他成员的任务',collaborators:[],status:cancelled?'CANCELLED':'IN_PROGRESS',canExecute:managing&&!closed}]))});
  if(path.endsWith('/work/other-task/progress')){expect(managing).toBeTruthy();expect(route.request().postDataJSON()).toMatchObject({status:'CANCELLED'});cancelled=true;return route.fulfill({json:envelope(null)});}
  if(path.endsWith('/issue-feedback')){expect(method).toBe('POST');expect(managing).toBeFalsy();expect(route.request().postDataJSON()).toEqual({name:issue.name,description:issue.description});reported=true;return route.fulfill({json:envelope(issue.id)});}
  if(path.endsWith(`/work/${issue.id}/task`)){expect(managing).toBeTruthy();expect(route.request().postDataJSON()).toMatchObject({kind:'TASK',name:issue.name,description:issue.description});converted=true;return route.fulfill({json:envelope('task-from-issue')});}
  return route.fallback();
 });
 await page.goto(`/projects/${project.id}?tab=tasks`);await expect(page.getByRole('button',{name:'新增任务',exact:true})).toBeVisible({timeout:15000});
 await page.getByRole('button',{name:'新增任务',exact:true}).click();const editor=page.getByRole('dialog');await expect(editor.locator('input[name="name"]')).toBeVisible();await editor.getByRole('button',{name:'取消',exact:true}).click();
 const other=page.locator('tr').filter({hasText:'其他成员的任务'});await other.getByRole('button',{name:'更新进度',exact:true}).click();const progress=page.getByRole('dialog',{name:'更新执行进度',exact:true});await progress.getByRole('combobox').click();await page.getByRole('option',{name:'已取消',exact:true}).click();await progress.getByRole('checkbox',{name:'确认取消此任务',exact:true}).check();await progress.getByRole('button',{name:'保存进度',exact:true}).click();await expect(progress).toHaveCount(0);expect(cancelled).toBeTruthy();
 await other.getByRole('button',{name:'其他成员的任务的更多操作',exact:true}).click();await expect(page.getByRole('button',{name:'编辑计划',exact:true})).toHaveCount(0);await page.locator('.project-role-hint').click();
 await page.getByRole('navigation',{name:'项目分区',exact:true}).getByRole('link',{name:'活动',exact:true}).click();await page.getByRole('button',{name:'新建活动',exact:true}).click();const activity=page.getByRole('dialog',{name:'新建活动',exact:true});await expect(activity.locator('input[name="region"]')).toHaveAttribute('aria-required','true');await activity.getByRole('button',{name:'取消',exact:true}).click();await page.getByRole('navigation',{name:'项目分区',exact:true}).getByRole('link',{name:'任务',exact:true}).click();
 managing=false;await page.reload();await expect(page.locator('.project-role-hint')).toContainText('项目成员');await expect(page.getByRole('button',{name:'新增任务',exact:true})).toHaveCount(0);await expect(page.getByRole('button',{name:'更新进度',exact:true})).toHaveCount(1);
 if(info.project.name==='chromium')await page.screenshot({path:info.outputPath('member-project-workspace.png')});
 await page.getByRole('navigation',{name:'项目分区',exact:true}).getByRole('link',{name:'问题',exact:true}).click();await page.getByRole('button',{name:'提交问题反馈',exact:true}).click();
 const report=page.getByRole('dialog',{name:'提交问题反馈',exact:true});await report.locator('input[name="name"]').fill(issue.name);await report.locator('textarea[name="description"]').fill(issue.description);await report.getByRole('button',{name:'提交反馈',exact:true}).click();await expect(report).toHaveCount(0);expect(reported).toBeTruthy();
 managing=true;await page.reload();await page.getByRole('button',{name:issue.name+'的更多操作',exact:true}).click();await page.getByRole('button',{name:'生成处理任务',exact:true}).click();
 const task=page.getByRole('dialog');await expect(task.locator('input[name="name"]')).toHaveValue(issue.name);await task.getByRole('button',{name:'保存计划',exact:true}).click();await expect(task).toHaveCount(0);await expect(page.getByRole('link',{name:'查看处理任务',exact:true})).toBeVisible();expect(converted).toBeTruthy();
 closed=true;await page.reload();await expect(page.locator('.project-role-hint')).toContainText('项目已结项');await expect(page.getByRole('button',{name:'提交问题反馈',exact:true})).toHaveCount(0);await expect(page.getByRole('button',{name:'新增问题',exact:true})).toHaveCount(0);
});

/** 移出与负责人转交共享交接清单，但须分别明确接收人和确认责任转交。 */
test('移出成员和更换负责人前核对待办，交接后更新项目身份',async({page},info)=>{
 test.setTimeout(60000);await prepareArtPage(page);let removed=false,transferred=false;
 const leaving={...member,id:'leaving-member',employeeId:'leaving',displayName:'待移出成员',responsibility:'MEMBER'};
 const receiver={...member,id:'receiver-member',employeeId:'receiver',displayName:'交接成员',responsibility:'MEMBER'};
 const nextOwner={...member,id:'next-owner-member',employeeId:'next-owner',displayName:'接任负责人',responsibility:'MEMBER'};
 const pending={work:[{id:'pending-work',name:'核对交付清单',kind:'TASK'}],materials:[{id:'pending-material',name:'待交签到表',status:'MISSING'}]};
 await page.route('**/api/v1/projects/**',route=>{
  const url=new URL(route.request().url()),path=url.pathname,method=route.request().method();
  if(path===`/api/v1/projects/${project.id}`&&method==='GET')return route.fulfill({json:envelope({...project,revision:project.revision+(removed?1:0)+(transferred?1:0),managerId:transferred?nextOwner.employeeId:user.id,managerName:transferred?nextOwner.displayName:user.displayName,canManage:!transferred,currentRole:transferred?'MEMBER':'OWNER',canReportIssue:true,members:[{...member,responsibility:transferred?'MEMBER':'MANAGER'},...(removed?[]:[leaving]),receiver,{...nextOwner,responsibility:transferred?'MANAGER':'MEMBER'}]})});
  if(path.endsWith('/handover'))return route.fulfill({json:envelope(pending)});
  if(path.endsWith('/remove')){expect(route.request().postDataJSON()).toMatchObject({handoverTo:receiver.employeeId});removed=true;return route.fulfill({json:envelope(null)});}
  if(path==='/api/v1/projects/options')return route.fulfill({json:envelope({employees:[{id:user.id,displayName:user.displayName,departmentId:user.departmentId,canManage:true},{id:nextOwner.employeeId,displayName:nextOwner.displayName,departmentId:user.departmentId,canManage:true}],departments:[{id:user.departmentId,name:'项目运营部'}],administrator:true,employeeId:user.id,departmentId:user.departmentId})});
  if(path===`/api/v1/projects/${project.id}`&&method==='PUT'){expect(route.request().postDataJSON()).toMatchObject({details:{managerId:nextOwner.employeeId},transferAssignments:true});transferred=true;return route.fulfill({json:envelope(null)});}
  return route.fallback();
 });
 await page.goto(`/projects/${project.id}?tab=members`);const row=page.locator('tr').filter({hasText:leaving.displayName});await expect(row.getByRole('button',{name:'移出项目',exact:true})).toBeVisible({timeout:15000});await row.getByRole('button',{name:'移出项目',exact:true}).click();
 const remove=page.getByRole('dialog',{name:'移出项目成员',exact:true});await expect(remove.getByText('核对交付清单',{exact:false})).toBeVisible();await expect(remove.getByRole('button',{name:'确认移出',exact:true})).toBeDisabled();
 await remove.getByRole('combobox').click();await page.getByRole('option',{name:receiver.displayName,exact:true}).click();await remove.getByRole('checkbox',{name:'已核对员工身份及授权影响',exact:true}).check();await remove.getByRole('button',{name:'确认移出',exact:true}).click();await expect(remove).toHaveCount(0);expect(removed).toBeTruthy();
 await page.getByRole('button',{name:'转交负责人',exact:true}).click();const edit=page.getByRole('dialog',{name:'维护项目资料',exact:true});await edit.getByRole('combobox',{name:'项目负责人',exact:true}).click();await page.getByRole('option',{name:new RegExp(nextOwner.displayName)}).click();
 await expect(edit.getByText('待交签到表',{exact:false})).toBeVisible();await expect(edit.getByRole('button',{name:'保存项目',exact:true})).toBeDisabled();await edit.getByRole('checkbox',{name:'将以上全部未完成工作和待交材料移交给新负责人',exact:true}).check();await edit.getByRole('checkbox',{name:'确认转交项目负责人',exact:true}).check();
 if(info.project.name==='chromium')await page.screenshot({path:info.outputPath('project-owner-handover.png')});
 await edit.getByRole('button',{name:'保存项目',exact:true}).click();await expect(edit).toHaveCount(0);expect(transferred).toBeTruthy();await expect(page.locator('.project-role-hint')).toContainText('项目成员');await expect(page.getByRole('button',{name:'批量添加成员',exact:true})).toHaveCount(0);
 if(info.project.name==='mobile-chromium')expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
});


// 三个中心只处理已有业务；管理员与普通成员都从具体项目进入新建，不靠隐藏按钮代替服务端授权。
test('跨项目中心移除重复新建入口，归档入口仍遵循管理权限',async({page})=>{
 test.setTimeout(60000);await prepareArtPage(page);let administrator=true;
 await page.route('**/api/v1/auth/me',route=>route.fulfill({json:envelope(administrator?user:{...user,roles:['PROJECT_MEMBER'],permissions:['workspace:view','project:read','project:execute']})}));
 await page.route('**/api/v1/workflow/materials?**',route=>route.fulfill({json:envelope({items:[],total:0,page:0,pageSize:10,folders:true,breadcrumbs:[{id:'',name:'全部项目'}]})}));
 for(const role of [true,false]){
  administrator=role;
  for(const [path,title,create] of [['/activities','活动管理','新建活动'],['/tasks','任务中心','新建任务'],['/materials','材料与文件','新增材料']]){
   await page.goto(path!);await expect(page.getByRole('heading',{name:title!,exact:true})).toBeVisible({timeout:15000});await expect(page.getByRole('button',{name:create!,exact:true})).toHaveCount(0);
   if(path==='/materials')await expect(page.getByRole('button',{name:'历史批量归档',exact:true})).toHaveCount(administrator?1:0);
  }
 }
});

// 操作真实创建表单验证部门联动：切换部门清空旧负责人，候选名单不包含跨部门或不具备管理资格的员工。
test('新建项目只显示所选部门负责人，切换部门清除旧选择',async({page},info)=>{
 await prepareArtPage(page);
 const departmentB={id:'expo-dept',name:'互联会展部'};
 const employees=[{id:user.id,displayName:user.displayName,departmentId:user.departmentId,canManage:true},{id:'expo-manager',displayName:'会展负责人',departmentId:departmentB.id,canManage:true},{id:'expo-member',displayName:'会展普通成员',departmentId:departmentB.id,canManage:false}];
 await page.route('**/api/v1/projects/options',route=>route.fulfill({json:envelope({employees,departments:[{id:user.departmentId,name:'项目运营部'},departmentB],administrator:true,employeeId:user.id,departmentId:user.departmentId})}));
 await page.goto('/projects');await page.getByRole('button',{name:'新建项目',exact:true}).click();const dialog=page.getByRole('dialog',{name:'新建项目',exact:true});
 const ownerControl=dialog.locator('.el-select:has(input[name="managerId"])'),departmentControl=dialog.locator('.el-select:has(input[name="departmentId"])');await expect(ownerControl).toContainText(user.displayName+' · 项目运营部');await departmentControl.click();await page.getByRole('option',{name:departmentB.name,exact:true}).click();await expect(ownerControl).not.toContainText(user.displayName+' · 项目运营部');
 await ownerControl.click();await expect(page.getByRole('option',{name:'会展负责人 · 互联会展部',exact:true})).toBeVisible();await expect(page.getByRole('option',{name:user.displayName+' · 项目运营部',exact:true})).toHaveCount(0);await expect(page.getByRole('option',{name:'会展普通成员 · 互联会展部',exact:true})).toHaveCount(0);await page.getByRole('option',{name:'会展负责人 · 互联会展部',exact:true}).click();
 if(info.project.name==='chromium')await page.screenshot({path:info.outputPath('department-owner-options.png')});
 await departmentControl.click();await page.getByRole('option',{name:'项目运营部',exact:true}).click();await expect(ownerControl).not.toContainText('会展负责人 · 互联会展部');await ownerControl.click();await expect(page.getByRole('option',{name:user.displayName+' · 项目运营部',exact:true})).toBeVisible();await expect(page.getByRole('option',{name:'会展负责人 · 互联会展部',exact:true})).toHaveCount(0);
});
