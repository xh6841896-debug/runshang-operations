import { test,expect } from '../fixtures/isolated-test';
import { prepareArtPage } from '../fixtures/art-design-server';
import { project,activity,envelope } from '../fixtures/art-design-data';
import { zipSync } from 'fflate';

// 只覆盖新增扫码填答和设计发布入口；真实组件运行，接口与答卷均留在当前隔离上下文。
test('手机扫码无需后台登录，四种题型可填写，网络重试使用同一提交标识',async({page})=>{
 await page.setViewportSize({width:390,height:844});let authCalls=0,attempt=0;
 const bodies:Record<string,unknown>[]=[];
 await page.route('**/api/v1/auth/me',route=>{authCalls++;return route.abort();});
 await page.route('**/api/v1/auth/csrf',route=>route.fulfill({json:envelope({headerName:'X-XSRF-TOKEN',token:'survey-test'})}));
 await page.route('**/api/v1/public/surveys/*',route=>{
  if(route.request().method()==='POST'){bodies.push(route.request().postDataJSON());return ++attempt===1?route.fulfill({status:503,json:{code:'UNAVAILABLE',message:'连接暂时中断，请保留本页重试'}}):route.fulfill({json:envelope({submitted:true})});}
  return route.fulfill({json:envelope({id:'public-test-survey',name:'活动满意度调查',activityName:activity.name,revision:1,questions:[{code:'S1',title:'总体满意度',type:'SCORE',required:true,options:[]},{code:'O1',title:'内容是否实用',type:'SINGLE',required:true,options:['实用','一般']},{code:'M1',title:'关注的内容',type:'MULTI',required:true,options:['政策','实操']},{code:'T1',title:'建议',type:'TEXT',required:false,options:[]}]})});
 });
 await page.goto('/survey/'+'a'.repeat(43));await expect(page.getByRole('heading',{name:'活动满意度调查',exact:true})).toBeVisible();
 await page.getByRole('radio',{name:'5 分',exact:true}).check();await page.getByRole('radio',{name:'实用',exact:true}).check();
 await page.getByRole('checkbox',{name:'政策',exact:true}).check();await page.getByRole('checkbox',{name:'实操',exact:true}).check();await page.getByRole('textbox',{name:'建议',exact:true}).fill('案例讲解很清晰');
 await page.getByRole('button',{name:'提交问卷',exact:true}).click();await expect(page.getByRole('alert')).toContainText('连接暂时中断');
 await expect(page.getByRole('textbox',{name:'建议',exact:true})).toHaveValue('案例讲解很清晰');await page.getByRole('button',{name:'提交问卷',exact:true}).click();
 await expect(page.getByRole('heading',{name:'提交成功，感谢您的反馈',exact:true})).toBeVisible();expect(bodies[1]!.submissionId).toBe(bodies[0]!.submissionId);
 expect(bodies[1]!.answers).toEqual({S1:5,O1:'实用',M1:['政策','实操'],T1:'案例讲解很清晰'});
 await page.reload();await expect(page.getByRole('heading',{name:'提交成功，感谢您的反馈',exact:true})).toBeVisible();expect(bodies).toHaveLength(2);expect(authCalls).toBe(0);
 await expect(page.getByRole('navigation')).toHaveCount(0);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('员工设计题目后发布二维码，并在结果页面查看统计和下载 Excel',async({page},info)=>{
 await prepareArtPage(page);const rows:Record<string,unknown>[]=[];let saved:Record<string,unknown>|undefined,enabled=false;
 const base=`/api/v1/projects/${project.id}/activities/${activity.id}/surveys`;
 await page.route('**'+base,route=>{if(route.request().method()==='POST'){saved=route.request().postDataJSON();rows.push({...saved,id:'survey-designed',revision:0,response_count:1});return route.fulfill({json:envelope('survey-designed')});}return route.fulfill({json:envelope({items:rows})});});
 await page.route('**'+base+'/survey-designed/publication',route=>{if(route.request().method()==='POST')enabled=route.request().postDataJSON().enabled;return route.fulfill({json:envelope({configured:true,enabled,accepting:enabled,revision:enabled?1:0,url:enabled?'https://survey.example.test/survey/'+'a'.repeat(43):'',qr:enabled?'data:image/svg+xml;base64,'+Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><rect width="160" height="160" fill="white"/></svg>').toString('base64'):''})});});
 await page.route('**'+base+'/survey-designed/responses?*',route=>route.fulfill({json:envelope({total:1,page:0,items:[{id:'answer',respondent_name:'',answers:{Q1:'实用',Q2:5}}],scores:[{code:'Q2',count:1,average:5}],choices:[{code:'Q1',option:'实用',count:1},{code:'Q1',option:'一般',count:0}],feedback:[]})}));
 await page.route(`**/api/v1/projects/${project.id}/export?**`,route=>route.fulfill({body:Buffer.from(zipSync({'result.xml':new Uint8Array([1])})),headers:{'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}}));
 await page.goto(`/projects/${project.id}?tab=activities&activity=${activity.id}&activityTab=evaluation`);await page.getByRole('button',{name:'设计调查问卷',exact:true}).click();
 const designer=page.getByRole('dialog',{name:'设计调查问卷',exact:true});await designer.getByLabel('问卷标题',{exact:true}).fill('活动满意度调查');
 await designer.getByRole('button',{name:'添加单选题',exact:true}).click();await designer.locator('input[name="questions[0].title"]').fill('内容是否实用');await designer.locator('textarea[name="questions[0].options"]').fill('实用\n一般');await designer.locator('input[name="name"]').focus();
 await designer.getByRole('button',{name:'添加评分题',exact:true}).click();await designer.locator('input[name="questions[1].title"]').fill('总体满意度');
 await expect(designer.getByRole('heading',{name:'手机填写预览',exact:true})).toBeVisible();await expect(designer.locator('input[name="questions[0].code"]')).toHaveCount(0);
 await page.screenshot({path:info.outputPath('survey-designer.png'),fullPage:true});await designer.getByRole('button',{name:'保存问卷',exact:true}).click();
 await expect.poll(()=>saved?.questions).toEqual([{code:'Q1',title:'内容是否实用',type:'SINGLE',required:true,options:['实用','一般']},{code:'Q2',title:'总体满意度',type:'SCORE',required:true,options:[]}]);
 await page.getByRole('button',{name:'发布与二维码',exact:true}).click();const publication=page.getByRole('dialog',{name:'活动满意度调查 · 扫码填写',exact:true});await publication.getByRole('button',{name:'发布扫码问卷',exact:true}).click();
 await expect(publication.getByText('正在接收扫码答卷',{exact:true})).toBeVisible();await expect(publication.getByRole('img',{name:'活动满意度调查填写二维码',exact:true})).toBeVisible();await publication.locator('.el-dialog__headerbtn').click();
 await page.getByRole('button',{name:'查看统计与明细',exact:true}).click();const results=page.getByRole('dialog',{name:'活动满意度调查 · 结果',exact:true});await expect(results).toContainText('100%');await expect(results).toContainText('5');
 const downloaded=page.waitForEvent('download');await results.getByRole('button',{name:'导出 Excel',exact:true}).click();expect((await downloaded).suggestedFilename()).toBe('评价明细.xlsx');
});

test('切换问卷时旧提交回执只归属原问卷，当前问卷可以继续填写',async({page})=>{
 const a='a'.repeat(43),b='b'.repeat(43);
 let releaseOldSubmission!:()=>void;
 const pendingOldSubmission=new Promise<void>(resolve=>{releaseOldSubmission=resolve;});
 await page.route('**/api/v1/auth/csrf',route=>route.fulfill({json:envelope({headerName:'X-XSRF-TOKEN',token:'survey-test'})}));
 await page.route('**/api/v1/public/surveys/*',async route=>{
  const first=new URL(route.request().url()).pathname.endsWith(a);
  if(route.request().method()==='POST'){
   if(first)await pendingOldSubmission;
   return route.fulfill({json:envelope({submitted:true})});
  }
  return route.fulfill({json:envelope({id:first?'survey-a':'survey-b',name:first?'培训问卷甲':'培训问卷乙',activityName:activity.name,revision:1,questions:[{code:'Q1',title:'活动建议',type:'TEXT',required:true,options:[]}]})});
 });
 await page.goto('/survey/'+b);
 await expect(page.getByRole('heading',{name:'培训问卷乙'})).toBeVisible();
 // 在同一个 RouterView 内打开另一个问卷，然后使用浏览器后退保留在途提交。
 await page.evaluate(async token=>{
  const app=document.querySelector('#app') as HTMLElement&{__vue_app__: {config:{globalProperties:{$router:{push:(path:string)=>Promise<void>}}}}};
  await app.__vue_app__.config.globalProperties.$router.push('/survey/'+token);
 },a);
 await page.getByRole('textbox',{name:'活动建议'}).fill('甲活动建议');
 const oldRequest=page.waitForRequest(request=>request.method()==='POST'&&request.url().endsWith(a));
 await page.getByRole('button',{name:'提交问卷',exact:true}).click();
 await oldRequest;
 await page.goBack();
 await expect(page.getByRole('heading',{name:'培训问卷乙'})).toBeVisible();
 const oldResponse=page.waitForResponse(response=>response.request().method()==='POST'&&response.url().endsWith(a));
 releaseOldSubmission();
 await oldResponse;
 await expect.poll(()=>page.evaluate(()=>({
  a:sessionStorage.getItem('runshang.survey-submission.v1:survey-a:done'),
  b:sessionStorage.getItem('runshang.survey-submission.v1:survey-b:done'),
 }))).toEqual({a:'true',b:null});
 await page.getByRole('textbox',{name:'活动建议'}).fill('乙活动建议');
 await page.getByRole('button',{name:'提交问卷',exact:true}).click();
 await expect(page.getByRole('heading',{name:'提交成功，感谢您的反馈'})).toBeVisible();
});
