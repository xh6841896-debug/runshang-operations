import { expect, test } from '../fixtures/isolated-test';
import { prepareArtPage } from '../fixtures/art-design-server';
import { project, activity, envelope } from '../fixtures/art-design-data';
import { zipSync } from 'fflate';
import { createHash } from 'node:crypto';

// 活动全名与父项目名不同，真实选择器应保留父项目入口；本用例不向正式库归档文件。
test('历史归档父项目不会被活动文件夹名称筛空，已结项项目仍可选择其首场活动',async({page},info)=>{
  await prepareArtPage(page);const folder='第一场出口海外仓政策解读辅导会',name='2025 年万企项目';
  await page.route('**/api/v1/resource-files/policy',route=>route.fulfill({json:envelope({available:true,maxBytes:50*1024**2,extensions:['txt']})}));
  await page.route('**/api/v1/material-categories',route=>route.fulfill({json:envelope([{id:'archive-category',name:'项目方案',status:'ACTIVE'}])}));
  await page.route('**/api/v1/projects**',route=>{
    const url=new URL(route.request().url()),item={...project,name,status:'CLOSED',enabledModules:['roster'],canManage:true};
    if(url.pathname==='/api/v1/projects')return route.fulfill({json:envelope({items:url.searchParams.get('search')?[]:[item],total:1,page:0})});
    if(url.pathname===`/api/v1/projects/${project.id}`)return route.fulfill({json:envelope(item)});
    if(url.pathname===`/api/v1/projects/${project.id}/activities`)return route.fulfill({json:envelope([{...activity,name:folder}])});
    return route.fallback();
  });
  await page.goto('/materials');await page.getByRole('button',{name:'历史批量归档',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'历史材料智能归档',exact:true});
  await dialog.getByLabel('选择上传文件',{exact:true}).setInputFiles({name:`${folder}.zip`,mimeType:'application/zip',buffer:Buffer.from(zipSync({'活动方案.txt':new TextEncoder().encode('活动时间：2025年2月21日\n活动方案')}))});
  await expect(dialog.getByRole('button',{name:'显示可选项目',exact:true})).toBeEnabled();await expect(dialog.locator('.smart-search input')).toHaveValue('');
  await dialog.locator('.smart-search input').fill(folder);await dialog.getByRole('button',{name:'搜索',exact:true}).click();
  await expect(dialog.getByText(/未找到目标项目。请搜索父项目名称或编号/)).toBeVisible();
  await dialog.getByRole('button',{name:'显示可选项目',exact:true}).click();
  await dialog.getByRole('combobox',{name:'目标项目',exact:true}).click();await page.getByRole('option',{name,exact:true}).click();
  await dialog.getByRole('combobox',{name:'活动',exact:true}).click();await page.getByRole('option',{name:folder,exact:true}).click();
  await expect(dialog.locator('.smart-target-fields>label').nth(1).locator('.el-select__placeholder')).toHaveText(folder);
  await expect(dialog.getByRole('button',{name:/^归档 \d+ 份$/})).toBeEnabled();
  await page.screenshot({path:info.outputPath('archive-historical-project-activity.png'),fullPage:true});
});

// 恢复清单必须同时匹配原路径和指纹。重复条目仍以清单内第一个有效匹配为准。
test('历史归档恢复同时匹配原路径和指纹',async({page})=>{
  await prepareArtPage(page);
  const name='活动方案.txt', bytes=Buffer.from('活动时间：2025年2月21日\n恢复归档夹具');
  const hash=createHash('sha256').update(bytes).digest('hex');
  const target={...project,id:'59fd7e8e-83da-4ec1-9d71-74707e903379',name:'恢复归档目标项目',canManage:true,enabledModules:[]};
  const other={...target,id:'38913c31-3486-4c30-9c3c-c739afcad647',name:'其他项目'};
  await page.route('**/api/v1/resource-files/policy',route=>route.fulfill({json:envelope({available:true,maxBytes:50*1024**2,extensions:['txt']})}));
  await page.route('**/api/v1/material-categories',route=>route.fulfill({json:envelope([{id:'archive-category',name:'项目方案',status:'ACTIVE'}])}));
  await page.route('**/api/v1/projects**',route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/api/v1/projects')return route.fulfill({json:envelope({items:[target,other],total:2,page:0})});
    if(path==='/api/v1/projects/'+target.id)return route.fulfill({json:envelope(target)});
    if(path==='/api/v1/projects/'+other.id)return route.fulfill({json:envelope(other)});
    return route.fallback();
  });
  const manifest={version:2,entries:[
    {path:name,sourceHash:'0'.repeat(64),projectId:other.id},
    {path:'其他目录/'+name,sourceHash:hash,projectId:other.id},
    {path:name,sourceHash:hash,projectId:target.id},
    {path:name,sourceHash:hash,projectId:other.id},
  ]};
  await page.goto('/materials');
  await page.getByRole('button',{name:'历史批量归档',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'历史材料智能归档',exact:true});
  await dialog.getByLabel('恢复上次归档',{exact:true}).setInputFiles({name:'恢复清单.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(manifest))});
  await expect(dialog.getByText(/恢复清单已读取/)).toBeVisible();
  await dialog.getByLabel('选择上传文件',{exact:true}).setInputFiles({name,mimeType:'text/plain',buffer:bytes});
  await expect(dialog.getByText(/将归档到/)).toContainText(target.name);
  await expect(dialog.getByRole('button',{name:'归档 1 份',exact:true})).toBeEnabled();
});

test('历史归档拖入文件夹时逐批读取子目录和嵌套 ZIP',async({page})=>{
  await prepareArtPage(page);
  await page.route('**/api/v1/resource-files/policy',route=>route.fulfill({json:envelope({available:true,maxBytes:50*1024**2,extensions:['txt']})}));
  await page.goto('/materials');
  await page.getByRole('button',{name:'历史批量归档',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'历史材料智能归档',exact:true});
  await expect(dialog.getByRole('button',{name:'选择文件或压缩包',exact:true})).toBeEnabled();
  const pack=Array.from(zipSync({'活动方案.txt':new TextEncoder().encode('活动时间：2025年2月21日\n压缩包中的独立活动方案')}));
  await dialog.locator('.smart-source').evaluate((drop,bytes)=>{
    // Chromium 的目录读取接口可以多次返回非空结果，用两个回调批次模拟拖入目录。
    const fileEntry=(name:string,file:File)=>({name,isFile:true,file:(read:(entry:File)=>void)=>queueMicrotask(()=>read(file))});
    const a=fileEntry('原始记录.txt',new File(['另一份活动通知及记录'],'原始记录.txt'));
    const b=fileEntry('活动资料.zip',new File([new Uint8Array(bytes)],'活动资料.zip'));
    let index=0;
    const directory={name:'历史材料',isDirectory:true,createReader:()=>({readEntries:(read:(entries:unknown[])=>void)=>queueMicrotask(()=>read([[a],[b],[]][index++]??[]))})};
    const event=new Event('drop',{bubbles:true,cancelable:true});
    Object.defineProperty(event,'dataTransfer',{value:{files:[],items:[{kind:'file',webkitGetAsEntry:()=>directory,getAsFile:()=>null}]}});
    drop.dispatchEvent(event);
  },pack);
  await expect(dialog.locator('.smart-batch-title')).toContainText('2 份文件');
  await expect(dialog.getByText('活动方案.txt',{exact:true})).toBeVisible();
  await expect(dialog.getByText(/历史材料\/活动资料\.zip/)).toBeVisible();
  await expect(dialog.getByText('原始记录.txt',{exact:true})).toBeVisible();
});

test('恢复同一项目的多个活动时保留每份文件的归属',async({page})=>{
  await prepareArtPage(page);
  const target={...project,id:'3babece1-dd1d-47c1-9e19-917580609974',canManage:true,enabledModules:['activities']};
  const first={...activity,id:'4ccc9c77-beda-4802-ba40-c3cee2227690',name:'第一场独立课程'};
  const second={...activity,id:'c4d8ae6d-eee3-4b48-b41c-be96a7773600',name:'第二场独立课程'};
  const category='bcbfe182-3279-4057-8ba6-032a48470bb0',materialDate='2025-02-21';
  const rows=[first,second].map((event,index)=>{
    const bytes=Buffer.from('活动时间：2025年2月21日\n归档资料夹具 '+index);
    return {name:'恢复方案'+index+'.txt',activityId:event.id,bytes,sourceHash:createHash('sha256').update(bytes).digest('hex')};
  });
  const uploads=new Map<string,string>();
  await page.route('**/api/v1/resource-files/policy',route=>route.fulfill({json:envelope({available:true,maxBytes:50*1024**2,extensions:['txt']})}));
  await page.route('**/api/v1/material-categories',route=>route.fulfill({json:envelope([{id:category,name:'项目方案',status:'ACTIVE'}])}));
  await page.route('**/api/v1/projects**',route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/api/v1/projects')return route.fulfill({json:envelope({items:[target],total:1,page:0})});
    if(path==='/api/v1/projects/'+target.id)return route.fulfill({json:envelope(target)});
    if(path.endsWith('/activities'))return route.fulfill({json:envelope([first,second])});
    if(path.endsWith('/historical-materials/check'))return route.fulfill({json:envelope([])});
    if(path.endsWith('/historical-materials')){
      const body=route.request().postDataBuffer()!.toString('utf8');
      const name=body.match(/name="file"; filename="([^"]+)"/)?.[1]||'';
      const activityId=body.match(/name="activityId"\r\n\r\n([^\r\n]+)/)?.[1]||'';
      uploads.set(name,activityId);
      return route.fulfill({json:envelope({materialId:'saved-'+name,duplicate:false})});
    }
    return route.fallback();
  });
  await page.goto('/materials');
  await page.getByRole('button',{name:'历史批量归档',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'历史材料智能归档',exact:true});
  const manifest={version:2,entries:rows.map(row=>({path:row.name,sourceHash:row.sourceHash,projectId:target.id,activityId:row.activityId,categoryId:category,date:materialDate}))};
  await dialog.getByLabel('恢复上次归档',{exact:true}).setInputFiles({name:'分活动恢复.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(manifest))});
  await expect(dialog.getByText(/恢复清单已读取/)).toBeVisible();
  await dialog.getByLabel('选择上传文件',{exact:true}).setInputFiles(rows.map(row=>({name:row.name,mimeType:'text/plain',buffer:row.bytes})));
  await dialog.getByRole('button',{name:'归档 2 份',exact:true}).click();
  // 用实际 multipart 的两条活动标识判断归属，避免页面摘要正确而请求串档。
  await expect.poll(()=>rows.map(row=>uploads.get(row.name))).toEqual(rows.map(row=>row.activityId));
  await expect(dialog.getByText(/恢复清单中的多个活动/)).toBeVisible();
});

// 同页建档与后续上传只连接隔离接口；确认实际提交的活动标识，不向正式项目写入。
test('归档改进：直接在归档页建立历史项目活动并完成关联',async({page},info)=>{
 await prepareArtPage(page);let created=false;const submitted:unknown[]=[];
 const target={...project,name:'2025 历史资料项目',enabledModules:['activities'],canManage:true};
 await page.route('**/api/v1/resource-files/policy',route=>route.fulfill({json:envelope({available:true,maxBytes:50*1024**2,extensions:['txt']})}));
 await page.route('**/api/v1/material-categories',route=>route.fulfill({json:envelope([{id:'archive-category',name:'项目方案',status:'ACTIVE'}])}));
 await page.route('**/api/v1/projects**',route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/api/v1/projects/catalog')return route.fulfill({json:envelope({types:[{id:'historical-type',name:'活动',modules:['activities']}],versions:[]})});
  if(path==='/api/v1/projects')return route.fulfill({json:envelope({items:created?[target]:[],total:created?1:0,page:0})});
  if(path===`/api/v1/projects/${project.id}`)return route.fulfill({json:envelope(target)});
  if(path===`/api/v1/projects/${project.id}/activities`)return route.fulfill({json:envelope([{...activity,name:'福州场'}])});
  if(path.endsWith('/historical-materials/check'))return route.fulfill({json:envelope([])});
  if(path.endsWith('/historical-materials')){submitted.push(route.request().postData());return route.fulfill({json:envelope({materialId:'archived-material',duplicate:false})});}
  return route.fallback();
 });
 await page.route('**/api/v1/historical-materials/target',route=>{
  expect(route.request().postDataJSON()).toMatchObject({projectId:null,projectName:target.name,activityName:'福州场',date:'2025-02-21'});
  created=true;return route.fulfill({json:envelope({projectId:project.id,projectName:target.name,activityId:activity.id,activityName:'福州场'})});
 });
 await page.goto('/materials');await page.getByRole('button',{name:'历史批量归档',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'历史材料智能归档',exact:true});
 await dialog.getByLabel('选择上传文件',{exact:true}).setInputFiles({name:'福州场.zip',mimeType:'application/zip',buffer:Buffer.from(zipSync({'活动方案.txt':new TextEncoder().encode('活动时间：2025年2月21日\n历史活动方案')}))});
 await expect(dialog.getByRole('button',{name:'在这里新建历史项目'})).toBeEnabled();
 await dialog.getByRole('button',{name:'在这里新建历史项目'}).click();
 await dialog.getByRole('textbox',{name:'历史项目名称',exact:true}).fill(target.name);
 await dialog.getByRole('textbox',{name:'历史活动名称',exact:true}).fill('福州场');
 // 新建项目也可只收项目材料，切回活动模式时保留已填写名称。
 await dialog.getByRole('button',{name:'仅归入项目级材料',exact:true}).click();
 await expect(dialog.getByRole('textbox',{name:'历史活动名称',exact:true})).toHaveCount(0);
 await expect(dialog.getByRole('button',{name:/^归档 \d+ 份$/})).toBeEnabled();
 await dialog.getByRole('button',{name:'同时建立历史活动',exact:true}).click();
 await expect(dialog.getByRole('textbox',{name:'历史活动名称',exact:true})).toHaveValue('福州场');
 await page.screenshot({path:info.outputPath('historical-inline-target.png'),fullPage:true});
 await expect(dialog.getByText(/将归档到/)).toContainText(target.name+' / 福州场');
 await dialog.getByRole('button',{name:/^归档 \d+ 份$/}).click();await expect(dialog.getByRole('status').filter({hasText:'本批归档完成'})).toBeVisible();
 await expect(dialog.getByText(/归档至/)).toContainText(target.name+' / 福州场');
 expect(submitted).toHaveLength(1);expect(String(submitted[0])).toContain(activity.id);
});

// 一批 51 份资料覆盖预检、入库校验、只重试一行及替换补传；浏览器接口全部隔离。
test('历史归档直接展示失败原因并逐份补传',async({page},info)=>{
  await prepareArtPage(page);
  const name='三明跨境电商培训演示批次',archiveProject={...project,name:'省级外贸辅导演示项目',canManage:true,enabledModules:['activities']};
  const attempts:string[]=[];let checks=0;
  await page.route('**/api/v1/resource-files/policy',route=>route.fulfill({json:envelope({
    available:true,maxBytes:20*1024**2,extensions:['txt','pptx','xlsx','docx'],
  })}));
  await page.route('**/api/v1/projects**',route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/api/v1/projects')return route.fulfill({json:envelope({items:[archiveProject],total:1})});
    if(path===`/api/v1/projects/${project.id}`)return route.fulfill({json:envelope(archiveProject)});
    if(path.endsWith('/activities'))return route.fulfill({json:envelope([{...activity,name:'三明培训场'}])});
    if(path.endsWith('/historical-materials/check')){
      // 批量核对临时失败时，仍由单文件服务端流程逐份核对并归档。
      if(++checks===1)return route.fulfill({status:503,json:{code:'UNAVAILABLE',message:'批量核对暂不可用'}});
      return route.fulfill({json:envelope([])});
    }
    if(path.endsWith('/historical-materials')){
      const post=route.request().postDataBuffer()!.toString('utf8');
      const filename=post.match(/name="file"; filename="([^"]+)"/)?.[1]||'';
      attempts.push(filename);
      expect(post).toContain(activity.id);
      if(filename==='金融服务培训.pptx')return route.fulfill({status:400,json:{code:'FILE_REJECTED',message:'Office 文件含不允许的嵌入内容或目录结构'}});
      if(filename==='归档文件46.txt'&&attempts.filter(file=>file===filename).length===1)
        return route.fulfill({status:503,json:{code:'SCAN_TIMEOUT',message:'安全扫描超时，文件未保存，请稍后重试',requestId:'scan-fixture-46'}});
      return route.fulfill({json:envelope({materialId:`saved-${attempts.length}`,duplicate:false})});
    }
    return route.fallback();
  });

  const encode=(value:string)=>new TextEncoder().encode(value);
  const docs=Object.fromEntries(Array.from({length:46},(_,i)=>[`归档文件${i+1}.txt`,encode(`模拟材料 ${i+1}`)]));
  const zip=zipSync({
    ...docs,'活动方案.txt':encode('活动时间：2025年2月21日\n课程安排'),
    '讲师课件.pptx':encode('暂无讲师信息'),'金融服务培训.pptx':encode('模拟嵌入对象拒绝'),
    '第一场培训/签到表.xls':encode('旧版签到表'),'第二场培训/设计需求.doc':encode('旧版设计需求'),
  });
  await page.goto('/materials');
  await page.getByRole('button',{name:'历史批量归档',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'历史材料智能归档'});
  await expect(dialog.getByRole('button',{name:'选择文件或压缩包',exact:true})).toBeEnabled();
  await dialog.getByLabel('选择上传文件',{exact:true}).setInputFiles({name:`${name}.zip`,mimeType:'application/zip',buffer:Buffer.from(zip)});
  const filters=dialog.getByRole('group',{name:'按归档状态筛选'});
  const rows=dialog.locator('.smart-file-row');
  await expect(filters.getByRole('button',{name:'需处理 2',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(rows).toHaveCount(2);
  await expect(rows.filter({hasText:'签到表.xls'})).toContainText('转换为 XLSX');
  // 同批两个目录的问题集中出现，按路径筛查无需离开对话框，合格文件始终可先归档。
  const issueSearch=dialog.getByRole('searchbox',{name:'搜索问题文件'});
  await issueSearch.fill('第二场培训');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('设计需求.doc');
  await expect(dialog.getByText('49 份已通过检查的文件可以先归档。')).toBeVisible();
  await issueSearch.clear();
  await dialog.getByRole('combobox',{name:'目标项目',exact:true}).click();
  await page.getByRole('option',{name:archiveProject.name,exact:true}).click();
  await dialog.getByRole('combobox',{name:'活动',exact:true}).click();
  await page.getByRole('option',{name:'三明培训场',exact:true}).click();
  await dialog.getByRole('button',{name:'归档 49 份',exact:true}).click();

  await expect(filters.getByRole('button',{name:'需处理 4',exact:true})).toHaveAttribute('aria-pressed','true',{timeout:25000});
  await expect(filters.getByRole('button',{name:'已归档 47',exact:true})).toBeVisible();
  await expect(rows.filter({hasText:'金融服务培训.pptx'})).toContainText('可先导出 PDF');
  await expect(rows.filter({hasText:'金融服务培训.pptx'}).getByRole('button',{name:'替换文件'})).toBeVisible();
  await expect(rows.filter({hasText:'归档文件46.txt'})).toContainText('安全扫描超时');
  await expect(rows.filter({hasText:'归档文件46.txt'})).toContainText('请求编号 scan-fixture-46');
  expect(attempts).toHaveLength(49);
  expect(attempts).not.toContain('签到表.xls');
  expect(attempts).not.toContain('设计需求.doc');

  await rows.filter({hasText:'归档文件46.txt'}).getByRole('button',{name:'重试',exact:true}).click();
  await expect(filters.getByRole('button',{name:'需处理 3',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(filters.getByRole('button',{name:'已归档 48',exact:true})).toBeVisible();
  await expect(rows).toHaveCount(3);
  await expect(filters.getByRole('button',{name:'待关联课件 1',exact:true})).toBeVisible();
  expect(attempts).toHaveLength(50);
  expect(attempts.at(-1)).toBe('归档文件46.txt');
  await dialog.screenshot({path:info.outputPath('archive-result-48-3.png'),animations:'disabled'});

  await rows.filter({hasText:'签到表.xls'}).getByRole('button',{name:'替换文件',exact:true}).click();
  await dialog.getByLabel('选择替换文件',{exact:true}).setInputFiles({name:'签到表.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from('测试替换文件')});
  await expect(filters.getByRole('button',{name:'需处理 2',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(filters.getByRole('button',{name:'已归档 49',exact:true})).toBeVisible();
  expect(attempts).toHaveLength(51);
  expect(attempts.at(-1)).toBe('签到表.xlsx');
});

// 检查资源同步与实物上传的先后关系，所有写请求仍在浏览器夹具中处理。
test('扫描失败保留原材料行，权限核对失败逐项留痕，档案只在入库后处理',async({page})=>{
  await prepareArtPage(page);
  const target={...project,canManage:true,enabledModules:['activities']};
  let checks=0,uploads=0,resolves=0;
  await page.route('**/api/v1/resource-files/policy',route=>route.fulfill({json:envelope({available:true,maxBytes:50*1024**2,extensions:['txt']})}));
  await page.route('**/api/v1/projects**',route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/api/v1/projects')return route.fulfill({json:envelope({items:[target],total:1})});
    if(path.endsWith(project.id))return route.fulfill({json:envelope(target)});
    if(path.endsWith('/historical-materials/check')){
      if(++checks===1)return route.fulfill({status:403,json:{code:'FORBIDDEN',message:'当前账号无权归档',requestId:'check-denied'}});
      return route.fulfill({json:envelope([])});
    }
    if(path.endsWith('/historical-materials')){
      if(++uploads===1)return route.fulfill({status:503,json:{code:'SCAN_TIMEOUT',message:'安全扫描超时，文件未保存，请稍后重试'}});
      if(uploads===2)return route.fulfill({json:envelope({duplicate:false})});
      return route.fulfill({json:envelope({materialId:'saved',duplicate:false})});
    }
    if(path.endsWith('/historical-materials/resources')){
      resolves++;
      expect(uploads).toBe(3);
      const body=route.request().postDataJSON();
      expect(body.allowCreate).toBe(false);
      expect(body.candidates).toEqual([expect.objectContaining({kind:'VENUE',name:'演示国际会议中心'})]);
      return route.fulfill({json:envelope([{key:body.candidates[0].key,ambiguous:true,reason:'ADDRESS_REQUIRED'}])});
    }
    return route.fallback();
  });
  await page.goto('/materials');
  await page.getByRole('button',{name:'历史批量归档',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'历史材料智能归档'});
  await dialog.getByLabel('选择上传文件',{exact:true}).setInputFiles({name:'活动方案.txt',mimeType:'text/plain',
    buffer:Buffer.from('活动时间：2025年2月21日\n活动地点：演示国际会议中心\n')});
  await dialog.getByRole('combobox',{name:'目标项目',exact:true}).click();
  await page.getByRole('option',{name:target.name,exact:true}).click();
  await expect(dialog.getByRole('checkbox',{name:'允许新建信息完整且没有匹配档案的资源'})).not.toBeChecked();
  await dialog.getByRole('button',{name:'归档 1 份',exact:true}).click();
  const row=dialog.locator('.smart-file-row').filter({hasText:'活动方案.txt'});
  await expect(row).toContainText('本文件尚未发送。当前账号无权归档');
  await expect(row).toContainText('请求编号 check-denied');
  expect(uploads).toBe(0);expect(resolves).toBe(0);
  await row.getByRole('button',{name:'重试',exact:true}).click();
  await expect(row).toContainText('安全扫描超时');
  expect(resolves).toBe(0);
  await row.getByRole('button',{name:'重试',exact:true}).click();
  await expect(row).toContainText('服务端未返回归档编号');
  expect(resolves).toBe(0);
  await row.getByRole('button',{name:'重试',exact:true}).click();
  await expect(dialog.getByRole('button',{name:'已归档 1',exact:true})).toBeVisible();
  await dialog.getByText('待确认共享资源 1 项',{exact:true}).click();
  await expect(dialog.getByText('缺少带门牌的详细地址，请在资源中心确认场地。',{exact:false})).toBeVisible();
  expect(resolves).toBe(1);
});
