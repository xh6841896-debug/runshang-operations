import { test, expect } from '../fixtures/isolated-test';
import { prepareArtPage } from '../fixtures/art-design-server';
import { project, race, envelope } from '../fixtures/art-design-data';
import { zipSync } from 'fflate';
import { defaultRaceLayout, type RaceSession } from '../../src/api/races';

// 浏览器运行正式组件和解码器；HTTP 明确限定为合成夹具，禁止触及本机或正式业务数据库。
const projectId='70000000-0000-4000-8000-000000000001',category='70000000-0000-4000-8000-000000000002',resource='70000000-0000-4000-8000-000000000003',sharedFile='70000000-0000-4000-8000-000000000004';
const encode=(value:string)=>new TextEncoder().encode(value);
test.setTimeout(90000);
test('整包自动排除视频、精选照片、去重并关联课件，文件中心本机预览',async({page},info)=>{
  await prepareArtPage(page);const posted:string[]=[],shares:string[]=[],resources:string[]=[];
  const course=zipSync({'[Content_Types].xml':encode('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/></Types>'),'ppt/presentation.xml':encode('<p:presentation xmlns:p="p" xmlns:r="r"><p:sldIdLst><p:sldId id="256" r:id="slide1"/></p:sldIdLst></p:presentation>'),'ppt/_rels/presentation.xml.rels':encode('<Relationships><Relationship Id="slide1" Target="slides/slide1.xml"/></Relationships>'),'ppt/slides/slide1.xml':encode('<p:sld><a:p><a:t>合成课程</a:t></a:p><a:p><a:t>主讲：赵甲</a:t></a:p></p:sld>')},{level:0});
  await page.route('**/api/v1/resource-files/policy',route=>route.fulfill({json:envelope({available:true,maxBytes:52428800,extensions:['txt','pptx','png']})}));
  await page.route('**/api/v1/material-categories',route=>route.fulfill({json:envelope([{id:category,name:'项目方案',status:'ACTIVE'},{id:'70000000-0000-4000-8000-000000000006',name:'现场照片',status:'ACTIVE'}])}));
  await page.route('**/api/v1/projects**',route=>{
    const path=new URL(route.request().url()).pathname,body=route.request().postData()||'';
    if(path.endsWith('/historical-materials/check'))return route.fulfill({json:envelope([])});
    if(path.endsWith('/historical-materials/resources')){const candidates=JSON.parse(body).candidates as {key:string;name:string}[];resources.push(...candidates.map(item=>item.name));return route.fulfill({json:envelope(candidates.map(item=>({key:item.key,id:resource,created:true,ambiguous:false})))});}
    if(path.endsWith('/shared-resource')){shares.push(path);return route.fulfill({json:envelope({fileId:sharedFile,duplicate:false})});}
    if(path.endsWith('/historical-materials')){const filename=body.match(/name="file"; filename="([^"]+)"/)?.[1]||'';posted.push(filename);return route.fulfill({json:envelope({materialId:`71000000-0000-4000-8000-${String(posted.length).padStart(12,'0')}`,duplicate:false})});}
    const item={...project,id:projectId,name:'合成历史项目',canManage:true,enabledModules:[]};
    if(path==='/api/v1/projects')return route.fulfill({json:envelope({items:[item],total:1,page:0})});
    if(path===`/api/v1/projects/${projectId}`)return route.fulfill({json:envelope(item)});
    return route.fallback();
  });
  // 文件目录按对象授权预览；夹具只授予当前文件下载能力。
  await page.route('**/api/v1/files/browse?*',route=>route.fulfill({json:envelope({items:[{id:sharedFile,filename:'赵甲课程.pptx',source:'RESOURCE',contentType:'application/vnd.openxmlformats-officedocument.presentationml.presentation',sizeBytes:course.length,uploadedAt:'2025-02-21T10:00:00Z',uploadedBy:'合成员工',ownerName:'赵甲',resourceId:resource,resourceKind:'LECTURER',historical:false,canDownload:true}],total:1,folders:false,breadcrumbs:[{id:'',name:'全部文件'}]})}));
  await page.route(`**/api/v1/resources/${resource}/files/${sharedFile}/content`,route=>route.fulfill({contentType:'application/octet-stream',headers:{'Cache-Control':'no-store'},body:Buffer.from(course)}));
  await page.goto('/materials');
  const photos=await page.evaluate(()=>Array.from({length:6},(_,i)=>{const canvas=document.createElement('canvas');canvas.width=1000;canvas.height=750;const ctx=canvas.getContext('2d')!;const gradient=ctx.createLinearGradient(0,0,1000,750);gradient.addColorStop(0,`hsl(${i*57} 75% 40%)`);gradient.addColorStop(1,`hsl(${i*57+100} 65% 25%)`);ctx.fillStyle=gradient;ctx.fillRect(0,0,1000,750);ctx.fillStyle='#222';ctx.fillRect(50+i*100,50,200,300);return canvas.toDataURL('image/png').split(',')[1]!;}));
  const plan=encode('活动时间：2025年2月21日\n赵甲 示例科技有限公司\n活动地点：示例软件园三楼大会议室');
  const entries:Record<string,Uint8Array>={'活动方案.txt':plan,'方案副本.txt':plan,'授课/赵甲课程.pptx':course,'现场录像.mp4':new Uint8Array(128*1024),'签到.png':Buffer.from(photos[0]!,'base64')};photos.forEach((data,i)=>entries[`现场照片/纪实${i}.png`]=Buffer.from(data,'base64'));
  await page.getByRole('button',{name:'历史批量归档',exact:true}).click();const dialog=page.getByRole('dialog',{name:'历史材料智能归档',exact:true});
  await dialog.getByLabel('选择上传文件',{exact:true}).setInputFiles({name:'合成活动.zip',mimeType:'application/zip',buffer:Buffer.from(zipSync(entries,{level:0}))});
  await expect(dialog.getByText('已自动整理。确认整批归属后即可一键归档，不需要逐个勾选文件。',{exact:true})).toBeVisible({timeout:30000});
  await dialog.locator('.smart-target-fields').getByRole('combobox').first().click();await page.getByRole('option',{name:'合成历史项目',exact:true}).click();
  // 当前默认保留全部照片；显式选择五张，覆盖精选分支。
  await dialog.getByRole('combobox',{name:'活动照片处理',exact:true}).click();await page.getByRole('option',{name:'5',exact:true}).click();
  await expect(dialog.getByRole('button',{name:/合并重复/})).toContainText('1');
  await dialog.getByRole('button',{name:/一键归档/}).click();await expect(dialog.getByText('本批归档完成，原文件保持不变。',{exact:true})).toBeVisible();
  expect(posted.filter(name=>name.endsWith('.jpg'))).toHaveLength(5);expect(posted).toContain('签到.png');expect(posted).toContain('赵甲课程.pptx');expect(posted.some(name=>name.endsWith('.mp4'))).toBe(false);expect(posted.filter(name=>name.endsWith('.txt'))).toHaveLength(1);expect(shares).toHaveLength(1);expect(resources).toContain('赵甲');
  await page.screenshot({path:info.outputPath('smart-archive-result.png'),fullPage:true});await dialog.getByRole('button',{name:'关闭',exact:true}).click();await page.goto('/files');
  await page.getByRole('button',{name:'预览',exact:true}).click();const preview=page.getByRole('dialog',{name:'赵甲课程.pptx',exact:true});await expect(preview.locator('pre')).toContainText('主讲：赵甲');await page.screenshot({path:info.outputPath('private-course-preview.png'),fullPage:true});
});

test('2026 原版舞台可独立拖动队名和进度条，保存后只更新对应屏幕',async({page},info)=>{
  await prepareArtPage(page);let session:RaceSession={...race,state:{...race.state,rulesVersion:2,phase:'ROUND3',teams:Array.from({length:10},(_,i)=>({no:i+1,name:`合成队伍${i+1}`,round2Score:100-i*10,round3Score:i<5?i*20:0})),finalists:[1,2,3,4,5],finishers:[],leftLayout:defaultRaceLayout(),rightLayout:defaultRaceLayout(),finalSection:'BUZZER'}};
  let layouts=0;await page.route('**/api/v1/races/**',route=>{
    const path=new URL(route.request().url()).pathname;
    if(path.endsWith('/layouts')){const value=route.request().postDataJSON();layouts++;session={...session,revision:session.revision+1,state:{...session.state,leftLayout:value.left,rightLayout:value.right}};return route.fulfill({json:envelope(session)});}
    if(path.endsWith('/backgrounds/left')||path.endsWith('/backgrounds/right'))return route.fulfill({json:envelope(null)});
    if(path.endsWith('/playback'))return route.fulfill({json:envelope([])});
    if(path.endsWith('/events'))return route.abort('blockedbyclient');
    if(path.endsWith('/history'))return route.fulfill({json:envelope({items:[],total:0})});
    return route.fulfill({json:envelope(session)});
  });
  await page.goto(`/races/${session.id}?section=display`);await page.getByRole('button',{name:'调整画面元素',exact:true}).first().click();const dialog=page.getByRole('dialog',{name:'画面元素校准 · 1号屏',exact:true});
  const name=dialog.locator('[data-element="final-name-1"]'),progress=dialog.locator('[data-element="final-progress-1"]');await expect(name).toBeVisible();await name.scrollIntoViewIfNeeded();const before=await name.boundingBox(),other=await progress.boundingBox();
  const original=dialog.frameLocator('.race-engine').locator('.wall>.left'),card=original.locator('.summit-runner[data-team="1"]'),column=card.locator('.summit-column');
  await expect(card.locator('strong')).toHaveText('合成队伍1');const originalBefore=await card.boundingBox(),columnBefore=await column.boundingBox();
  await page.mouse.move(before!.x+before!.width/2,before!.y+before!.height/2);await page.mouse.down();await page.mouse.move(before!.x+before!.width/2+36,before!.y+before!.height/2-25,{steps:8});await page.mouse.up();
  const after=await name.boundingBox();expect(after!.x-before!.x).toBeGreaterThan(25);expect(Math.abs((await progress.boundingBox())!.x-other!.x)).toBeLessThan(1);
  // 校准必须真正移动原版金框，不能只移动上面透明的命中区域；进度条保持独立。
  await expect.poll(async()=>(await card.boundingBox())!.x-originalBefore!.x).toBeGreaterThan(25);
  expect(Math.abs((await column.boundingBox())!.x-columnBefore!.x)).toBeLessThan(1);
  await page.screenshot({path:info.outputPath('race-element-calibration.png'),fullPage:true});await dialog.getByRole('button',{name:'完成调整',exact:true}).click();await page.getByRole('button',{name:'保存两屏布局',exact:true}).click();await expect.poll(()=>layouts).toBe(1);expect(session.state.leftLayout?.elements?.['final-name-1']).toBeDefined();expect(session.state.rightLayout?.elements?.['final-name-1']).toBeUndefined();expect(session.state.teams[0]?.round3Score).toBe(0);
});

test('新赛制保留原版追逐、晋级、百分享度与颁奖影片',async({page},info)=>{
  await prepareArtPage(page);
  // 只替换 HTTP 为隔离快照，原版 JS、字体、CSS、影片及分数动画全部真实运行。
  let session:RaceSession={...race,state:{...race.state,rulesVersion:2,phase:'ROUND2',teams:Array.from({length:10},(_,i)=>({no:i+1,name:`原版队伍${i+1}`,round2Score:100-i*10,round3Score:0})),finalists:[],finishers:[],leftLayout:defaultRaceLayout(),rightLayout:defaultRaceLayout(),finalSection:'BUZZER'}};
  const commands:string[]=[];
  const awards={firstPrize:[2,6],secondPrize:[1,3,4],thirdPrize:[5,7,8,9,10]};
  const connect=(tab:typeof page)=>tab.route('**/api/v1/races/**',route=>{
    const path=new URL(route.request().url()).pathname;
    if(path.endsWith('/playback'))return route.fulfill({json:envelope({serverRevision:session.revision,players:[]})});
    if(path.endsWith('/history'))return route.fulfill({json:envelope([])});
    // 模拟后端状态，浏览器必须由实际裁判按钮发出开加时和发布命令。
    if(path.endsWith('/commands')) {
      const input=route.request().postDataJSON();
      expect(input.revision).toBe(session.revision);commands.push(input.action);
      if(input.action==='START_TIEBREAK'){
        expect(input.confirmed).toBe(true);session.state.phase='ROUND3_TIEBREAK';session.state.tiebreakScores={1:0,6:0};
      }else if(input.action==='JUDGE_QUESTION'){
        expect(input.questionNo).toBe((session.state.tiebreakQuestions||0)+1);session.state.tiebreakQuestions=input.questionNo;
        if(input.teamNo){
          expect(input).toMatchObject({teamNo:6,delta:10});session.state.tiebreakScores={1:0,6:10};
          session.state.phase='FINAL_REVIEW';session.state.tiebreakTeams=[];session.awardPreview=awards;
        }
      }else if(input.action==='CONFIRM_AWARDS'){
        expect(input.confirmed).toBe(true);session.state.awards=awards;session.state.phase='AWARDS';delete session.awardPreview;
      }
      session.revision++;
    }
    return route.fulfill({json:envelope(session)});
  });
  await connect(page);
  await page.goto(`/race-display/${session.id}?screen=left`);
  const view=page.frameLocator('.race-engine'),left=view.locator('.wall>.left'),right=view.locator('.wall>.right');
  // 冷启动需要初始化原版字体和素材，等到两个画面的实际队伍节点挂载再提交下一帧。
  await expect(left.locator('.runner')).toHaveCount(10,{timeout:15000});await expect(view.locator('html')).toHaveAttribute('data-motion','full');
  await expect(left.locator('[data-team="1"] .odometer')).toHaveText('100');
  session.state.teams[1]!.round2Score=120;session.revision++;
  await expect(left.locator('.runner[data-team="2"]')).toHaveAttribute('data-rank','1');await expect(right.locator('[data-team="2"] .odometer')).toHaveText('120');
  // 模拟第 6 队赢下分界加赛，确认后分数表清空也不得改回第 5 队。
  session.state.teams[5]!.round2Score=session.state.teams[4]!.round2Score;
  session.state.phase='ROUND2_TIEBREAK';session.state.tiebreakTeams=[5,6];session.state.tiebreakScores={5:0,6:10};session.revision++;
  await expect(left.locator('.race-round-status')).toContainText('原版队伍6 10分');
  session.state.phase='QUALIFIED';session.state.finalists=[2,1,3,4,6];session.state.tiebreakScores={};session.revision++;
  await expect(left).toHaveClass(/result-mode/,{timeout:15000});await expect(left.locator('.runner.qualified')).toHaveCount(5);
  for (const side of [left,right]) {
    await expect(side.locator('.runner[data-team="6"]')).toHaveClass(/qualified/);
    await expect(side.locator('.runner[data-team="6"]')).toHaveAttribute('data-rank','5');
    await expect(side.locator('.runner[data-team="5"]')).not.toHaveClass(/qualified/);
  }
  await page.reload();
  await expect(left.locator('.runner[data-team="6"]')).toHaveClass(/qualified/);
  await expect(left.locator('.runner[data-team="5"]')).not.toHaveClass(/qualified/);
  session.state.phase='ROUND3';session.revision++;
  await expect(left.locator('.summit-runner')).toHaveCount(5,{timeout:45000});
  await expect(left.locator('.summit-column').first()).toHaveAttribute('aria-valuemax','100');
  await expect(left.locator('.summit-tick[data-value="150"] b').first()).toHaveText('100 分');
  session.state.teams[1]!.round3Score=100;session.state.finishers=[2];session.revision++;
  await expect(left.locator('[data-team="2"] .summit-score')).toHaveText('100',{timeout:30000});
  await expect(left.locator('.summit-runner[data-team="2"]')).toHaveClass(/summit-qualified/);
  session.state.phase='FINAL_REVIEW';session.state.tiebreakTeams=[1,6];session.revision++;
  await expect(left.locator('.race-round-status')).toContainText('等待开始决赛加时');
  await expect(view.locator('.film-team')).toHaveCount(0);
  await page.screenshot({path:info.outputPath('original-final-design.png'),fullPage:true});
  const operator=await page.context().newPage();await prepareArtPage(operator);await connect(operator);await operator.goto(`/races/${session.id}`);
  const publish=operator.getByRole('button',{name:'核对并发布奖项',exact:true});
  await expect(publish).toHaveCount(0);
  operator.once('dialog',dialog=>dialog.accept());
  await operator.getByRole('button',{name:'开始决赛加时',exact:true}).click();
  await expect(left.locator('.race-round-status')).toContainText('同分加赛');
  await expect(operator.locator('.race-score-row[data-team="3"]').getByRole('button',{name:/加10分/})).toBeDisabled();
  await operator.getByRole('button',{name:'无人抢答 · 跳过本题',exact:true}).click();
  await expect(operator.getByText('第 2 题',{exact:true})).toBeVisible();
  await operator.locator('.race-score-row[data-team="6"]').getByRole('button',{name:/加10分/}).click();
  await expect(publish).toBeEnabled();
  await expect(right.locator('.race-round-status')).toContainText('等待最终结果确认');
  await expect(view.locator('.film-team')).toHaveCount(0);
  operator.once('dialog',dialog=>dialog.dismiss());await publish.click();
  expect(commands).toEqual(['START_TIEBREAK','JUDGE_QUESTION','JUDGE_QUESTION']);
  operator.once('dialog',async dialog=>{expect(dialog.message()).toContain('团体一等奖：原版队伍2、原版队伍6');await dialog.accept();});
  await publish.click();
  await expect.poll(()=>commands.at(-1)).toBe('CONFIRM_AWARDS');
  await expect(view.locator('html')).toHaveAttribute('data-summit-phase','awards',{timeout:45000});
  await expect(view.locator('.film-team')).toHaveCount(10);await expect(view.locator('.film-awards video').first()).toHaveCount(1);
  await expect(left.locator('.film-team.gold strong')).toHaveText(['原版队伍2','原版队伍6']);
  const bronzeNames=['原版队伍5','原版队伍7','原版队伍8','原版队伍9','原版队伍10'];
  await expect(left.locator('.film-third-list li')).toHaveText(bronzeNames);
  await expect(right.locator('.film-third-list li')).toHaveText(bronzeNames);
  await page.screenshot({path:info.outputPath('original-awards-design.png'),fullPage:true});
  expect(await page.locator('.race-native-stage').count()).toBe(0);
});

test('私有 PDF 使用实际 worker 绘制当前页并安全关闭',async({page})=>{
  await prepareArtPage(page);
  // 生成完整交叉引用表的小型 PDF，验证实际 PDF.js 解析、worker 资源路径和画布，不替换解码器。
  const stream='BT /F1 18 Tf 30 100 Td (Synthetic PDF preview) Tj ET';
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let document='%PDF-1.4\n';const offsets=[0];objects.forEach((value,index)=>{offsets.push(Buffer.byteLength(document));document+=`${index+1} 0 obj\n${value}\nendobj\n`;});const xref=Buffer.byteLength(document);document+=`xref\n0 6\n0000000000 65535 f \n${offsets.slice(1).map(value=>String(value).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  // 文件目录按对象授权预览；夹具只授予当前文件下载能力。
  await page.route('**/api/v1/files/browse?*',route=>route.fulfill({json:envelope({items:[{id:sharedFile,filename:'合成课件.pdf',source:'RESOURCE',contentType:'application/pdf',sizeBytes:document.length,uploadedAt:'2025-02-21T10:00:00Z',uploadedBy:'合成员工',ownerName:'合成讲师',resourceId:resource,resourceKind:'LECTURER',historical:false,canDownload:true}],total:1,folders:false,breadcrumbs:[{id:'',name:'全部文件'}]})}));
  await page.route(`**/api/v1/resources/${resource}/files/${sharedFile}/content`,route=>route.fulfill({contentType:'application/octet-stream',body:Buffer.from(document)}));
  await page.goto('/files');await page.getByRole('button',{name:'预览',exact:true}).click();const dialog=page.getByRole('dialog',{name:'合成课件.pdf',exact:true});await expect(dialog.locator('canvas')).toBeVisible({timeout:30000});await expect.poll(()=>dialog.locator('canvas').evaluate(canvas=>(canvas as HTMLCanvasElement).width)).toBeGreaterThan(0);await dialog.getByText('查看本页文本',{exact:true}).click();await expect(dialog.locator('pre')).toContainText('Synthetic PDF preview');await dialog.locator('.el-dialog__headerbtn').click();await expect(dialog).toHaveCount(0);
});
