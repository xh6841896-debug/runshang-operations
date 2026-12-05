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
async function fixture(page:Page,entry=file){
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
  return route.fulfill({json:envelope({items:index===3&&!recycled?[entry]:index<3?[{...trail[index+1],count:300,sizeBytes:1024**2}]:[],total:1,folders:index<3,breadcrumbs:trail.slice(0,index+1)})});
 });
 await page.route('**/api/v1/workflow/materials?**',route=>{
  const query=new URL(route.request().url()).searchParams,folder=query.get('folder')||'',index=folder===leaf?3:folder===event?2:folder===owner?1:0;
  if(!query.has('folder'))return route.fulfill({json:envelope({items:query.get('status')==='OPEN'?[{id:file.materialId,name:'跨活动待收集材料',projectId:project,projectName:file.ownerName,status:'MISSING',projectStatus:'ACTIVE',canManage:true,canUpload:true}]:[],total:1})});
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
 await page.getByRole('link',{name:'文件回收站',exact:true}).click();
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
 await page.getByRole('link',{name:'文件回收站',exact:true}).click();await page.getByRole('button',{name:'恢复文件',exact:true}).click();await expect(page.getByText('文件回收站为空',{exact:true})).toBeVisible();
 expect(actions.find(item=>item.path.endsWith('/batch'))?.body).toMatchObject({action:'TRASH',items:[{id:file.id,revision:0}]});expect(actions.find(item=>item.path.endsWith('/restore'))?.body).toEqual({revision:1});
 await page.screenshot({path:info.outputPath('file-directory-recycled.png'),fullPage:true});
});

// CSV 从同一授权内容入口读取，浏览器展示纯文本且不会执行表格公式。
test('已上传的 CSV 直接按纯文本预览',async({page})=>{
 const name='签到.csv';
 await fixture(page,{...file,filename:name,contentType:'text/csv'});
 await page.route('**/api/v1/projects/*/materials/*/files/*/content',route=>route.fulfill({contentType:'text/csv',body:'姓名,序号\n测试,=1+2'}));
 await page.goto('/materials?'+new URLSearchParams({view:'files',folder:leaf}));
 await page.getByRole('button',{name:'预览',exact:true}).click();
 const dialog=page.getByRole('dialog',{name,exact:true});
 await expect(dialog.locator('pre')).toContainText('测试,=1+2');
 await expect(dialog.getByRole('button',{name:'下一页',exact:true})).toHaveCount(0);
});

// 长 TXT 的开头用于预览，下载仍获取服务端签发的完整私有原件。
test('长 TXT 预览说明截断并能下载完整原件',async({page})=>{
 const name='完整纪要.txt',body='首行\n'+'中'.repeat(180000)+'\n原件末尾';
 await fixture(page,{...file,filename:name,contentType:'text/plain'});
 await page.route('**/api/v1/projects/*/materials/*/files/*/content',route=>route.fulfill({contentType:'text/plain',body}));
 await page.route('**/api/v1/projects/*/materials/*/files/*/download',route=>route.fulfill({json:envelope({url:'/fixture/full-note'})}));
 await page.route('**/fixture/full-note',route=>route.fulfill({body,headers:{'Content-Disposition':'attachment; filename="full-note.txt"'}}));
 await page.goto('/materials?'+new URLSearchParams({view:'files',folder:leaf}));
 await page.getByRole('button',{name:'预览',exact:true}).click();
 const dialog=page.getByRole('dialog',{name,exact:true});
 await expect(dialog.getByText('预览仅显示开头 512 KiB，下载可查看完整原件。')).toBeVisible();
 const displayed=await dialog.locator('pre').textContent();
 expect(displayed).toContain('首行');expect(displayed).not.toContain('原件末尾');expect(displayed).not.toContain('�');
 const saved=page.waitForEvent('download');await dialog.getByRole('button',{name:'下载原件',exact:true}).click();
 expect((await saved).suggestedFilename()).toBe('full-note.txt');
});

test('清空回收站以已显示的筛选结果为准，未提交的搜索词不参与删除',async({page})=>{
 await prepareArtPage(page);
 await page.route('**/api/v1/auth/me',route=>route.fulfill({json:envelope({...user,permissions:[...user.permissions,'project:file:purge']})}));
 const removed:string[]=[],terms=['活动议程','活动签到'];
 await page.route('**/api/v1/files/**',route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.pathname.endsWith('/favorites'))return route.fulfill({json:envelope([])});
  if(url.pathname.endsWith('/batch')){
   const term=request.postDataJSON().search;
   removed.push(...terms.filter(value=>value.includes(term)));
   return route.fulfill({json:envelope({changed:removed.length,retainedShared:0,cleanupPending:0})});
  }
  const items=terms.filter(value=>!removed.includes(value)&&value.includes(url.searchParams.get('search')||''))
   .map((name,index)=>({...file,id:file.id.slice(0,-1)+(index+1),filename:name+'.pdf',deletedAt:'2026-11-05',recycleRevision:1}));
  return route.fulfill({json:envelope({items,total:items.length,folders:false,breadcrumbs:[{id:'',name:'文件回收站'}]})});
 });
 await page.goto('/files?recycled=true&search='+encodeURIComponent('活动议程'));
 await expect(page.getByText('活动议程.pdf',{exact:true})).toBeVisible();
 // 输入另一个文件名，但不提交搜索。确认操作应始终与页面已展示的结果一致。
 await page.getByRole('searchbox',{name:'搜索文件',exact:true}).fill('活动签到');
 await page.getByRole('button',{name:'清空文件回收站',exact:true}).click();
 await page.getByRole('checkbox',{name:'我确认永久清空后不能恢复'}).check();
 await page.getByRole('button',{name:'永久清空',exact:true}).click();
 await expect.poll(()=>removed).toEqual(['活动议程']);
 await expect(page.getByText('活动议程.pdf',{exact:true})).toHaveCount(0);
});
// 延迟私有文件响应时先请求 PDF 解析模块；放行后仍通过真实画布预览。
test('PDF 预览并行读取私有原件和解析模块',async({page})=>{
 const name='隔离议程.pdf';
 await fixture(page,{...file,filename:name});
 let pdf='%PDF-1.4\n';
 const offsets=[0];
 for(const body of [
  '<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 320 240] /Resources << >> >>',
 ]){offsets.push(pdf.length);pdf+=offsets.length-1+' 0 obj\n'+body+'\nendobj\n';}
 const xref=pdf.length;
 pdf+='xref\n0 4\n0000000000 65535 f \n'+offsets.slice(1).map(offset=>String(offset).padStart(10,'0')+' 00000 n \n').join('')
  +'trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 let release=()=>{};
 const gate=new Promise<void>(resolve=>{release=resolve;});
 await page.route('**/api/v1/projects/*/materials/*/files/*/content',async route=>{
  expect(route.request().method()).toBe('POST');
  await gate;
  await route.fulfill({contentType:'application/octet-stream',body:Buffer.from(pdf)});
 });
 await page.goto('/files?'+new URLSearchParams({folder:leaf}));
 const privateRequest=page.waitForRequest(request=>request.url().endsWith('/content'));
 // 开发入口请求 pdfjs-dist，发布包请求其独立的哈希分块。两个入口都必须在文件放行之前请求解析器。
 const engineRequest=page.waitForRequest(request=>{
  const path=new URL(request.url()).pathname;
  return request.resourceType()==='script'&&(path.includes('pdfjs-dist')||/\/assets\/pdf-[\w-]+\.js$/.test(path));
 },{timeout:10000});
 const requests=Promise.all([privateRequest,engineRequest]);
 try {
  await page.getByRole('button',{name:'预览',exact:true}).click();
  await requests;
  await expect(page.getByRole('dialog',{name})).toContainText('正在读取当前内容');
 }finally{release();}
 const preview=page.getByRole('dialog',{name});
 await expect(preview.locator('canvas')).toBeVisible();
 await expect(preview.locator('.private-document-preview')).toHaveAttribute('aria-busy','false');
});

test('材料与文件共用一个入口，切换视图保留项目和活动目录',async({page},info)=>{
 if(info.project.name.includes('mobile'))await page.setViewportSize({width:320,height:740});
 await fixture(page);await page.goto('/materials');
 const heading=page.getByRole('heading',{name:'材料与文件',exact:true});
 await expect(heading).toBeVisible();expect((await heading.boundingBox())!.height).toBeLessThan(60);
 const views=page.getByRole('navigation',{name:'材料与文件视图'});
 await expect(views.getByRole('link',{name:'材料清单',exact:true})).toHaveAttribute('aria-current','page');
 await expect(page.getByRole('list',{name:'材料目录'})).toContainText('300 项');await expect(page.getByRole('list',{name:'材料目录'})).toContainText('4 项待处理');
 await page.getByRole('button',{name:'打开2025 年培训项目',exact:true}).click();await page.getByRole('button',{name:'打开第一场政策辅导会',exact:true}).click();
 await expect(page.getByRole('button',{name:'打开方案与议程',exact:true})).toBeVisible();
 await heading.scrollIntoViewIfNeeded();
 await page.screenshot({path:info.outputPath('material-directory-categories.png'),fullPage:true});
 await views.getByRole('link',{name:'已上传文件',exact:true}).click();await expect(page).toHaveURL(url=>url.pathname==='/materials'&&url.searchParams.get('view')==='files'&&url.searchParams.get('folder')===event);
 await expect(views.getByRole('link',{name:'已上传文件',exact:true})).toHaveAttribute('aria-current','page');
 await expect(page.getByRole('button',{name:'打开方案与议程',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'历史批量归档',exact:true})).toBeVisible();
 const overflow=await page.locator('.materials-workspace').evaluate(element=>element.scrollWidth>element.clientWidth+2);expect(overflow).toBe(false);
 await heading.scrollIntoViewIfNeeded();
 await page.screenshot({path:info.outputPath('materials-workspace-files.png'),fullPage:true});
 await views.getByRole('link',{name:'材料清单',exact:true}).click();
 await expect(page).toHaveURL(url=>url.pathname==='/materials'&&!url.searchParams.has('view')&&url.searchParams.get('folder')===event);
 // 同一页可集中看待收集事项，直接出现跨目录材料行，浏览器返回保留活动位置。
 await page.getByRole('button',{name:'集中查看待收集材料',exact:true}).click();
 await expect(page).toHaveURL(url=>url.searchParams.get('layout')==='list'&&url.searchParams.get('status')==='OPEN'&&!url.searchParams.has('folder'));
 await expect(page.getByText('跨活动待收集材料',{exact:true})).toBeVisible();
 await page.goBack();
 await expect(page.getByRole('button',{name:'打开方案与议程',exact:true})).toBeVisible();
});

test('旧文件地址保留筛选，共享资源只读者只进入有权访问的文件视图',async({page})=>{
 await fixture(page);
 await page.route('**/api/v1/auth/me',route=>route.fulfill({json:envelope({...user,roles:[],permissions:['resource:read']})}));
 const materialReads:string[]=[];
 page.on('request',request=>{if(request.url().includes('/api/v1/workflow/materials'))materialReads.push(request.url());});
 await page.goto('/files?source=RESOURCE&search='+encodeURIComponent('活动议程')+'&recycled=true');
 await expect(page).toHaveURL(url=>url.pathname==='/materials'&&url.searchParams.get('source')==='RESOURCE'&&url.searchParams.get('search')==='活动议程'&&url.searchParams.get('recycled')==='true');
 const views=page.getByRole('navigation',{name:'材料与文件视图'});
 await expect(views.getByRole('link',{name:'文件回收站',exact:true})).toHaveAttribute('aria-current','page');
 await expect(views.getByRole('link',{name:'材料清单',exact:true})).toHaveCount(0);
 await expect(page.getByRole('button',{name:'历史批量归档',exact:true})).toHaveCount(0);
 await expect(page.getByRole('searchbox',{name:'搜索文件'})).toHaveValue('活动议程');
 await page.goto('/materials');
 await expect(views.getByRole('link',{name:'已上传文件',exact:true})).toHaveAttribute('aria-current','page');
 expect(materialReads).toEqual([]);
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
test('从活动文件目录归档时带入归属并保留原路径，提前展示可接受的格式',async({page},info)=>{
 await prepareArtPage(page);const name='【会议议程】“离境即退税”政策解读与实操辅导会(1).txt',directory=info.outputPath('2025资料');
 await mkdir(directory,{recursive:true});await writeFile(path.join(directory,name),'活动时间：2025年2月21日\n会议议程与归档说明','utf8');
 await page.route('**/api/v1/resource-files/policy',route=>route.fulfill({json:envelope({available:true,maxBytes:50*1024**2,extensionMaxBytes:{pptx:200*1024**2},extensions:['txt','pptx']})}));
 await page.route('**/api/v1/material-categories',route=>route.fulfill({json:envelope([{id:category,name:'项目方案',status:'ACTIVE'}])}));
 let received='';
 await page.route('**/api/v1/projects**',route=>{
  const url=new URL(route.request().url()),item={id:project,name:'隔离历史项目',code:'TEST-ARCHIVE',enabledModules:['activities'],canManage:true};
  if(url.pathname==='/api/v1/projects')return route.fulfill({json:envelope({items:[item],total:1})});
  if(url.pathname===`/api/v1/projects/${project}`)return route.fulfill({json:envelope(item)});
  if(url.pathname.endsWith('/activities'))return route.fulfill({json:envelope([{id:activity,name:'第一场政策辅导会',starts_at:'2025-02-21T02:00:00Z'}])});
  if(url.pathname.endsWith('/historical-materials/check'))return route.fulfill({json:envelope([])});
  if(url.pathname.endsWith('/historical-materials')){
   received=route.request().postDataBuffer()!.toString('utf8');const filename=received.match(/name="file"; filename="([^"]+)"/)?.[1]||'';
   if(filename.includes('/'))return route.fulfill({status:400,json:{code:'FILE_REJECTED',message:'文件名无效，请使用不含路径或控制字符的名称'}});
   return route.fulfill({json:envelope({materialId:file.materialId,duplicate:false})});
  }
  return route.fallback();
 });
 await page.goto('/materials?'+new URLSearchParams({view:'files',folder:event}));await page.getByRole('button',{name:'历史批量归档',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'历史材料智能归档',exact:true});await expect(dialog.getByRole('note')).toContainText('200 MB');
 await expect(dialog.getByRole('note')).toContainText('txt');
 await dialog.getByLabel('选择上传文件夹',{exact:true}).setInputFiles(directory);await expect(dialog.locator('.smart-summary')).toBeVisible();
 // 从活动进入时带入项目及活动，用户仍可展开确认或改选目标。
 const target=dialog.getByRole('combobox',{name:'活动',exact:true});
 await expect(dialog.getByText('隔离历史项目 / 第一场政策辅导会',{exact:true})).toBeVisible();
 await target.click();
 await page.getByRole('option',{name:'项目级材料（不关联具体活动）',exact:true}).click();
 await expect(dialog.getByText('隔离历史项目 / 项目级材料（不关联具体活动）',{exact:true})).toBeVisible();
 await target.click();
 await page.getByRole('option',{name:'第一场政策辅导会',exact:true}).click();
 await dialog.getByRole('button',{name:/^归档 \d+ 份$/}).click();await expect(dialog.getByText('本批归档完成，原文件保持不变。',{exact:true})).toBeVisible();
 expect(received).toContain(`name="file"; filename="${name}"`);expect(received).toContain(`2025资料/${name}`);expect(received).toContain(activity);expect(await dialog.locator('details').count()).toBe(0);
});
