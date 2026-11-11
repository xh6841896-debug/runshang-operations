import { test, expect, type Page } from '../fixtures/isolated-test';
import { prepareArtPage } from '../fixtures/art-design-server';
import { envelope } from '../fixtures/art-design-data';
import { zipSync } from 'fflate';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { user } from '../fixtures/art-design-data';

// 真实页面只连接本用例接口夹具；下载、回收与恢复写入内存，不接触正式材料或本机用户文件。
const project='10000000-0000-4000-8000-000000000001',activity='20000000-0000-4000-8000-000000000001',category='30000000-0000-4000-8000-000000000001';
const owner=`PROJECT/${project}`,event=`${owner}/${activity}`,leaf=`${event}/${category}`;
const trail=[{id:'',name:'全部文件'},{id:owner,name:'2025 年培训项目'},{id:event,name:'第一场政策辅导会'},{id:leaf,name:'方案与议程'}];
const file={id:'40000000-0000-4000-8000-000000000001',filename:'活动议程.docx',source:'PROJECT',historical:true,contentType:'application/octet-stream',sizeBytes:4096,uploadedAt:'2025-02-21T02:00:00Z',uploadedBy:'隔离员工',ownerName:'2025 年培训项目',projectId:project,materialId:'50000000-0000-4000-8000-000000000001',resourceId:null,resourceKind:null,recycleRevision:0,deletedAt:null,canDownload:true,canExport:true,canTrash:true,canRestore:true,canPurge:true};
const document=zipSync({'[Content_Types].xml':new TextEncoder().encode('<Types/>'),'word/document.xml':new TextEncoder().encode('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:t>隔离议程预览内容</w:t></w:p></w:document>')});
async function fixture(page:Page){
 await prepareArtPage(page);let recycled=false;const actions:{path:string;body:unknown}[]=[];
 await page.route('**/api/v1/files/**',async route=>{
  const request=route.request(),url=new URL(request.url()),folder=url.searchParams.get('folder')||'';
  if(request.method()==='POST'){
   actions.push({path:url.pathname,body:request.postDataJSON()});
   if(url.pathname.endsWith('/archive'))return route.fulfill({contentType:'application/zip',body:Buffer.from(zipSync({'议程.txt':new TextEncoder().encode('合成归档')}))});
   if(url.pathname.endsWith('/batch')){recycled=request.postDataJSON().action==='TRASH';return route.fulfill({json:envelope({changed:1,retainedShared:0,cleanupPending:0})});}
   recycled=url.pathname.endsWith('/trash');return route.fulfill({json:envelope(null)});
  }
  if(url.pathname.endsWith('/favorites'))return route.fulfill({json:envelope([])});
  if(url.searchParams.get('recycled')==='true')return route.fulfill({json:envelope({items:recycled?[{...file,deletedAt:'2026-10-29',recycleRevision:1}]:[],total:recycled?1:0,folders:false,breadcrumbs:[{id:'',name:'文件回收站'}]})});
  const index=folder===leaf?3:folder===event?2:folder===owner?1:0;
  return route.fulfill({json:envelope({items:index===3&&!recycled?[file]:index<3?[{...trail[index+1],count:300,sizeBytes:1024**2}]:[],total:1,folders:index<3,breadcrumbs:trail.slice(0,index+1)})});
 });
 await page.route('**/api/v1/workflow/materials?**',route=>{
  const folder=new URL(route.request().url()).searchParams.get('folder')||'',index=folder===leaf?3:folder===event?2:folder===owner?1:0;
  return route.fulfill({json:envelope({items:index===3?[{id:file.materialId,name:'活动议程',projectId:project,projectName:file.ownerName,status:'COMPLETED',projectStatus:'CLOSED',canManage:true,canUpload:false}]:[{...trail[index+1],count:300,pending:4,completed:296}],total:1,folders:index<3,breadcrumbs:trail.slice(0,index+1)})});
 });
 await page.route('**/api/v1/projects/*/materials/*/files/*/content',route=>route.fulfill({contentType:'application/octet-stream',body:Buffer.from(document)}));
 return {actions};
}

test('归档改进：文件右键批量删除与回收站清空使用真实页面，窄屏保留显式按钮',async({page},info)=>{
 await prepareArtPage(page);if(info.project.name.includes('mobile'))await page.setViewportSize({width:320,height:740});
 await page.route('**/api/v1/auth/me',route=>route.fulfill({json:envelope({...user,permissions:[...user.permissions,'project:file:purge']})}));
 let items=[file,{...file,id:'40000000-0000-4000-8000-000000000002',filename:'签到表.pdf'}],trashed=false;
 const batches:unknown[]=[];
 await page.route('**/api/v1/files/**',async route=>{
  const url=new URL(route.request().url());
  if(url.pathname.endsWith('/favorites'))return route.fulfill({json:envelope([])});
  if(url.pathname.endsWith('/batch')){
   const body=route.request().postDataJSON();batches.push(body);const changed=items.length;
   if(body.action==='TRASH')trashed=true;else if(body.action==='PURGE')items=[];
   return route.fulfill({json:envelope({changed,retainedShared:0,cleanupPending:0})});
  }
  const recycle=url.searchParams.get('recycled')==='true';
  const visible=recycle===trashed?items.map(row=>({...row,deletedAt:trashed?'2026-11-05':null,recycleRevision:trashed?1:0})):[];
  return route.fulfill({json:envelope({items:visible,total:visible.length,folders:false,breadcrumbs:[{id:'',name:recycle?'文件回收站':'全部文件'}]})});
 });
 await page.goto('/files');await page.getByRole('checkbox',{name:'选择本页全部文件'}).check();
 if(info.project.name.includes('mobile'))await page.getByRole('button',{name:'批量删除（2）'}).click();
 else {
  await page.locator('tbody tr').first().click({button:'right'});
  await expect(page.getByRole('menu',{name:'文件快捷操作'})).toBeVisible();
  await page.getByRole('menuitem',{name:'删除所选文件（2）'}).click();
 }
 await expect(page.getByRole('dialog',{name:'删除文件'})).toContainText('所选 2 个文件');
 expect(batches).toHaveLength(0);await page.getByRole('button',{name:'移入回收站',exact:true}).click();
 await expect(page.getByRole('status').filter({hasText:'已移入回收站 2 个文件'})).toBeVisible();
 await page.getByRole('button',{name:'文件回收站',exact:true}).click();
 await page.getByRole('button',{name:'清空文件回收站'}).click();
 await expect(page.getByRole('button',{name:'永久清空',exact:true})).toBeDisabled();
 await page.getByRole('checkbox',{name:'我确认永久清空后不能恢复'}).check();
 await page.getByRole('button',{name:'永久清空',exact:true}).click();
 await expect(page.getByText('文件回收站为空',{exact:true})).toBeVisible();expect(batches).toHaveLength(2);
 expect(batches[0]).toMatchObject({action:'TRASH',items:[{id:file.id,revision:0},{id:'40000000-0000-4000-8000-000000000002',revision:0}]});
 expect(batches[1]).toMatchObject({action:'PURGE',items:[],confirmed:true});
 expect(await page.locator('.file-directory').evaluate(node=>node.scrollWidth>node.clientWidth+2)).toBe(false);
 await page.screenshot({path:info.outputPath('file-batch-purge.png'),fullPage:true});
});
test('目录浏览、预览、选择下载以及删除恢复在真实页面中可用',async({page},info)=>{
 if(info.project.name.includes('mobile'))await page.setViewportSize({width:320,height:740});
 const {actions}=await fixture(page);await page.goto('/files');
 await page.getByRole('button',{name:'打开2025 年培训项目',exact:true}).focus();await page.keyboard.press('Enter');
 await page.getByRole('button',{name:'打开第一场政策辅导会',exact:true}).click();await page.getByRole('button',{name:'打开方案与议程',exact:true}).click();
 await expect(page.getByRole('navigation',{name:'文件位置'})).toContainText('第一场政策辅导会');
 await page.getByRole('button',{name:'预览',exact:true}).click();await expect(page.getByRole('dialog')).toContainText('隔离议程预览内容');await page.getByRole('button',{name:'关闭此对话框',exact:true}).click();
 await page.getByRole('checkbox',{name:'选择活动议程.docx',exact:true}).check();
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'下载所选（1）',exact:true}).click();expect((await download).suggestedFilename()).toBe('归档材料.zip');
 expect(actions.find(item=>item.path.endsWith('/archive'))?.body).toMatchObject({folder:leaf,ids:[file.id]});
 await page.getByRole('button',{name:'删除',exact:true}).click();await expect(page.getByRole('dialog',{name:'删除文件'})).toContainText('可恢复');
 await page.getByRole('button',{name:'移入回收站',exact:true}).click();await expect(page.getByRole('status').filter({hasText:'已移入回收站 1 个文件'})).toBeVisible();
 await page.getByRole('button',{name:'文件回收站',exact:true}).click();await page.getByRole('button',{name:'恢复文件',exact:true}).click();await expect(page.getByText('文件回收站为空',{exact:true})).toBeVisible();
 expect(actions.find(item=>item.path.endsWith('/batch'))?.body).toMatchObject({action:'TRASH',items:[{id:file.id,revision:0}]});expect(actions.find(item=>item.path.endsWith('/restore'))?.body).toEqual({revision:1});
 await page.screenshot({path:info.outputPath('file-directory-recycled.png'),fullPage:true});
});
test('材料中心先汇总再进入活动分类，并可直接转到相同位置的文件中心',async({page},info)=>{
 if(info.project.name.includes('mobile'))await page.setViewportSize({width:320,height:740});
 await fixture(page);await page.goto('/materials');await expect(page.locator('.material-directory h1')).toHaveCSS('white-space',info.project.name.includes('mobile')?'nowrap':'normal');
 const heading=await page.locator('.material-directory h1').boundingBox();expect(heading!.height).toBeLessThan(60);expect(heading!.width).toBeGreaterThan(120);await expect(page.getByRole('list',{name:'材料目录'})).toContainText('300 项');await expect(page.getByRole('list',{name:'材料目录'})).toContainText('4 项待处理');
 await page.getByRole('button',{name:'打开2025 年培训项目',exact:true}).click();await page.getByRole('button',{name:'打开第一场政策辅导会',exact:true}).click();
 await page.screenshot({path:info.outputPath('material-directory-categories.png'),fullPage:true});
 await page.getByRole('link',{name:'查看归档文件',exact:true}).click();await expect(page).toHaveURL(new RegExp('/files\\?folder='));await expect(page.getByRole('button',{name:'打开方案与议程',exact:true})).toBeVisible();
 const overflow=await page.locator('.file-directory').evaluate(element=>element.scrollWidth>element.clientWidth+2);expect(overflow).toBe(false);
});
test('失败可重试，空目录有提示，只有查看权限时不提供删除',async({page})=>{
 const {actions}=await fixture(page);await page.route('**/api/v1/auth/me',route=>route.fulfill({json:envelope({id:'reader',username:'reader',displayName:'只读员工',departmentId:'department',roles:['PROJECT_MEMBER'],permissions:['project:read'],passwordChangeRequired:false})}));
 let failed=true;
 await page.route('**/api/v1/files/browse?**',route=>{
  if(failed){failed=false;return route.fulfill({status:503,json:{code:'TEST_OFFLINE',message:'隔离网络失败'}});}
  // 文件动作由服务端逐对象授权，列表只读用户不能收到管理员夹具的删除与原件读取能力。
  const empty=!!new URL(route.request().url()).searchParams.get('search');return route.fulfill({json:envelope({items:empty?[]:[{...file,canDownload:false,canExport:false,canTrash:false,canRestore:false,canPurge:false}],total:empty?0:1,folders:false,breadcrumbs:[trail[0]]})});
 });
 await page.goto('/files');await expect(page.getByRole('alert')).toContainText('隔离网络失败');await page.getByRole('button',{name:'重试',exact:true}).click();await expect(page.getByRole('checkbox',{name:'选择活动议程.docx'})).toBeVisible();await expect(page.getByRole('button',{name:'删除',exact:true})).toHaveCount(0);
 await page.getByRole('searchbox',{name:'搜索文件',exact:true}).fill('不存在');await page.getByRole('button',{name:'搜索',exact:true}).click();await expect(page.getByText('没有符合条件的文件或目录',{exact:true})).toBeVisible();
 expect(actions).toEqual([]);
});
test('直接选择文件夹时上传本名并独立保留原路径，格式说明始终显示',async({page},info)=>{
 await prepareArtPage(page);const name='【会议议程】“离境即退税”政策解读与实操辅导会(1).txt',directory=info.outputPath('2025资料');
 await mkdir(directory,{recursive:true});await writeFile(path.join(directory,name),'活动时间：2025年2月21日\n会议议程与归档说明','utf8');
 await page.route('**/api/v1/resource-files/policy',route=>route.fulfill({json:envelope({available:true,maxBytes:50*1024**2,extensionMaxBytes:{pptx:200*1024**2},extensions:['txt','pptx']})}));
 await page.route('**/api/v1/material-categories',route=>route.fulfill({json:envelope([{id:category,name:'项目方案',status:'ACTIVE'}])}));
 let received='';
 await page.route('**/api/v1/projects**',route=>{
  const url=new URL(route.request().url()),item={id:project,name:'隔离历史项目',code:'TEST-ARCHIVE',enabledModules:[],canManage:true};
  if(url.pathname==='/api/v1/projects')return route.fulfill({json:envelope({items:[item],total:1})});
  if(url.pathname===`/api/v1/projects/${project}`)return route.fulfill({json:envelope(item)});
  if(url.pathname.endsWith('/historical-materials/check'))return route.fulfill({json:envelope([])});
  if(url.pathname.endsWith('/historical-materials')){
   received=route.request().postDataBuffer()!.toString('utf8');const filename=received.match(/name="file"; filename="([^"]+)"/)?.[1]||'';
   if(filename.includes('/'))return route.fulfill({status:400,json:{code:'FILE_REJECTED',message:'文件名无效，请使用不含路径或控制字符的名称'}});
   return route.fulfill({json:envelope({materialId:file.materialId,duplicate:false})});
  }
  return route.fallback();
 });
 await page.goto('/materials');await page.getByRole('button',{name:'历史批量归档',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'历史材料智能归档',exact:true});await expect(dialog.getByRole('note')).toContainText('200 MB');
 await dialog.getByLabel('选择上传文件夹',{exact:true}).setInputFiles(directory);await expect(dialog.locator('.smart-summary')).toBeVisible();
 await dialog.getByRole('combobox',{name:'目标项目',exact:true}).click();await page.getByRole('option',{name:'隔离历史项目',exact:true}).click();
 await dialog.getByRole('button',{name:'一键归档',exact:false}).click();await expect(dialog.getByText('本批归档完成，原文件保持不变。',{exact:true})).toBeVisible();
 expect(received).toContain(`name="file"; filename="${name}"`);expect(received).toContain(`2025资料/${name}`);expect(await dialog.locator('details').count()).toBe(0);
});
