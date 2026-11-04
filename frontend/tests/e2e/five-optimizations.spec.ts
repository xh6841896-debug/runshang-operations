import { test,expect } from '../fixtures/isolated-test';
import { prepareArtPage } from '../fixtures/art-design-server';
import { project,activity,identity,envelope } from '../fixtures/art-design-data';
import { zipSync } from 'fflate';

// 指定项目需要独立选择查看与维护范围，保存前展示具体名称，避免只看范围标签误配权限。
test('指定项目的查看与维护可分别选择并进入确认预览',async({page})=>{
 await prepareArtPage(page);const projects=[{id:'scope-a',name:'项目甲'},{id:'scope-b',name:'项目乙'}];let saved:Record<string,unknown>|undefined;
 await page.route('**/api/v1/admin/identity/project-options?**',route=>route.fulfill({json:envelope(projects)}));
 await page.route('**/api/v1/admin/identity/permission-preview',route=>{const role=route.request().postDataJSON().role;return route.fulfill({json:envelope({affectedEmployees:0,readScope:role.readScope,writeScope:role.writeScope,readProjects:projects.filter(item=>role.readProjectIds.includes(item.id)),writeProjects:projects.filter(item=>role.writeProjectIds.includes(item.id)),added:[],removed:[]})});});
 await page.route('**/api/v1/admin/identity/roles',route=>{saved=route.request().postDataJSON();return route.fulfill({json:envelope('selected-role')});});
 await page.goto('/admin/roles');await page.getByRole('button',{name:'新建角色',exact:true}).click();const dialog=page.getByRole('dialog',{name:'新建角色',exact:true});await dialog.getByLabel('角色名称',{exact:true}).fill('指定项目职责');
 await dialog.getByRole('combobox',{name:'查看项目范围',exact:true}).click();await page.getByRole('option',{name:'指定项目',exact:true}).click();await dialog.getByRole('checkbox',{name:'项目甲',exact:true}).check();await dialog.getByRole('checkbox',{name:'项目乙',exact:true}).check();
 await dialog.getByRole('combobox',{name:'维护项目范围',exact:true}).click();await page.getByRole('option',{name:'指定项目',exact:true}).click();await dialog.locator('.scope-projects').nth(1).getByRole('checkbox',{name:'项目乙',exact:true}).check();
 await dialog.getByRole('button',{name:'检查并保存',exact:true}).click();await expect(dialog.getByText('维护指定项目：项目乙',{exact:true})).toBeVisible();await dialog.getByRole('button',{name:'确认保存',exact:true}).click();
 await expect.poll(()=>saved?.writeProjectIds).toEqual(['scope-b']);expect(saved?.readProjectIds).toEqual(['scope-a','scope-b']);
});

// 本组只验证本次五项优化的真实组件，所有读写接口在当前浏览器上下文内隔离。
test('角色设置区分查看与维护，并以服务端预览确认保存',async({page},info)=>{
 await prepareArtPage(page);
 const permissions=[{id:'read',code:'project:read',description:'查看授权项目'},{id:'file',code:'project:file:read',description:'读取项目文件原件'}];
 await page.route('**/api/v1/admin/identity',route=>route.fulfill({json:envelope({...identity,permissions})}));
 let proposal:Record<string,unknown>|undefined,saved:Record<string,unknown>|undefined;
 await page.route('**/api/v1/admin/identity/permission-preview',route=>{proposal=route.request().postDataJSON().role;return route.fulfill({json:envelope({affectedEmployees:0,readScope:proposal!.readScope,writeScope:proposal!.writeScope,added:['查看授权项目','读取项目文件原件'],removed:[]})});});
 await page.route('**/api/v1/admin/identity/roles',route=>{saved=route.request().postDataJSON();return route.fulfill({json:envelope('new-role')});});
 await page.goto('/admin/roles');await page.getByRole('button',{name:'新建角色',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'新建角色',exact:true});await dialog.getByLabel('角色名称',{exact:true}).fill('公司资料查看');
 await dialog.getByRole('combobox',{name:'查看项目范围',exact:true}).click();await page.getByRole('option',{name:'全公司项目',exact:true}).click();
 await dialog.getByRole('combobox',{name:'维护项目范围',exact:true}).click();await page.getByRole('option',{name:'不允许维护',exact:true}).click();
 await dialog.getByRole('button',{name:'调整具体操作',exact:true}).click();
 await dialog.getByRole('checkbox',{name:'查看授权项目',exact:true}).check();await dialog.getByRole('checkbox',{name:'读取项目文件原件',exact:true}).check();
 await dialog.getByRole('button',{name:'检查并保存',exact:true}).click();
 await expect(dialog.getByRole('heading',{name:'最终权限预览',exact:true})).toBeVisible();expect(saved).toBeUndefined();
 await page.screenshot({path:info.outputPath('permission-scope-preview.png'),fullPage:true});
 await dialog.getByRole('button',{name:'确认保存',exact:true}).click();
 await expect.poll(()=>saved?.readScope).toBe('COMPANY');expect(saved?.writeScope).toBe('NONE');
});

test('自定义输入可保存为常用项并在下次打开时选择',async({page})=>{
 await prepareArtPage(page);const choices:{id:string;value:string;department:boolean;canDelete:boolean}[]=[];
 await page.route('**/api/v1/common-text/agendaKind',route=>{
  if(route.request().method()==='POST'){const input=route.request().postDataJSON();choices.push({id:'choice-'+choices.length,value:input.value,department:input.department,canDelete:true});return route.fulfill({json:envelope(null)});}
  return route.fulfill({json:envelope({items:choices,canShare:true})});
 });
 await page.goto(`/projects/${project.id}?tab=activities&activity=${activity.id}&activityTab=agenda`);
 await page.getByRole('button',{name:'添加议程',exact:true}).click();let dialog=page.getByRole('dialog',{name:'维护议程',exact:true});
 await dialog.locator('input[name="kind"]').fill('专家论坛');await dialog.getByRole('button',{name:'存为个人常用',exact:true}).click();
 await expect(dialog.getByText('已保存为个人常用项。',{exact:true})).toBeVisible();
 await dialog.locator('.el-dialog__headerbtn').click();await page.getByRole('button',{name:'添加议程',exact:true}).click();dialog=page.getByRole('dialog',{name:'维护议程',exact:true});
 await dialog.locator('input[name="kind"]').fill('');await page.getByRole('option',{name:'专家论坛',exact:true}).click();
 await dialog.getByRole('button',{name:'存为部门常用',exact:true}).click();await expect.poll(()=>choices.length).toBe(2);expect(choices[1]!.department).toBe(true);
});

test('文件格式日期筛选随目录下载提交，收藏可恢复，统一反馈支持失败和取消后重试',async({page})=>{
 await prepareArtPage(page);let favorite=false;const owner='PROJECT/11111111-1111-4111-8111-111111111111';
 await page.route('**/api/v1/files/favorites',route=>{
  if(route.request().method()==='POST')favorite=true;if(route.request().method()==='DELETE')favorite=false;
  return route.fulfill({json:envelope(route.request().method()==='GET'&&favorite?[{folder:owner,label:'test1',canOpen:true}]:[])});
 });
 const queries:URL[]=[];
 await page.route('**/api/v1/files/browse?**',route=>{const url=new URL(route.request().url());queries.push(url);return route.fulfill({json:envelope({items:[{id:!!url.searchParams.get('folder')?owner+'/project':owner,name:'test1',canDownload:true,count:1,sizeBytes:3}],total:1,page:0,pageSize:10,folders:true,breadcrumbs:[{id:'',name:'全部文件'},...!!url.searchParams.get('folder')?[{id:owner,name:'test1'}]:[]]})});});
 await page.goto('/files?uploadedAfter=2026-11-04&uploadedBefore=2026-11-04');await page.getByLabel('文件格式',{exact:true}).fill('pdf');await page.getByRole('button',{name:'应用筛选',exact:true}).click();
 await expect.poll(()=>queries.at(-1)?.searchParams.get('extension')).toBe('pdf');
 await page.getByRole('button',{name:'打开test1',exact:true}).click();await page.getByRole('button',{name:'收藏本目录',exact:true}).click();
 await expect(page.getByRole('navigation',{name:'常用目录',exact:true})).toContainText('test1');await page.reload();await expect(page.getByRole('button',{name:'取消收藏',exact:true})).toBeVisible();
 let attempt=0,unblock:()=>void=()=>{},requestBody:Record<string,unknown>|undefined;
 const body=Buffer.from(zipSync({'说明.pdf':new Uint8Array([1,2,3])}));
 await page.route('**/api/v1/files/archive',async route=>{requestBody=route.request().postDataJSON();if(++attempt===1)return route.fulfill({status:503,json:{code:'FAILED',message:'临时打包失败'}});if(attempt===2){await new Promise<void>(resolve=>unblock=resolve);try{await route.abort();}catch{}return;}return route.fulfill({body,headers:{'Content-Type':'application/zip','Content-Length':String(body.length)}});});
 const download=page.getByRole('button',{name:'下载test1',exact:true});await download.click();await expect(page.getByRole('alert')).toContainText('临时打包失败');
 await download.click();await page.getByRole('button',{name:'取消操作',exact:true}).click();unblock();await expect(download).toBeEnabled();
 const event=page.waitForEvent('download');await download.click();expect((await event).suggestedFilename()).toBe('归档材料.zip');
 expect(requestBody?.filters).toEqual({extension:'pdf',uploadedAfter:'2026-11-04',uploadedBefore:'2026-11-04'});
 await expect(page.getByRole('complementary',{name:'操作进度',exact:true})).toContainText('已交给浏览器');
});

test('活动材料只请求当前场次所需页，不遍历项目全部材料',async({page})=>{
 await prepareArtPage(page);const calls:URL[]=[];
 await page.route(`**/api/v1/projects/${project.id}/materials?**`,route=>{calls.push(new URL(route.request().url()));return route.fulfill({json:envelope({items:Array.from({length:25},(_,index)=>({id:'material-'+index,name:'目标材料 '+index,description:'',activityId:activity.id,serviceId:null,required:false,categoryId:null,categoryName:null,workId:null,workName:null,ownerId:null,ownerName:null,dueDate:null,directoryName:'活动材料',status:'MISSING',revision:0,canUpload:true,supplementary:false})),total:1000,page:0})});});
 await page.goto(`/projects/${project.id}?tab=activities&activity=${activity.id}&activityTab=materials`);
 await expect(page.getByText('目标材料 0',{exact:true})).toBeVisible();expect(calls).toHaveLength(1);expect(calls[0]!.searchParams.get('activityId')).toBe(activity.id);
});
