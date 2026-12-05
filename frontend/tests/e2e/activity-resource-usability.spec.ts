import {test,expect} from '../fixtures/isolated-test';
import {prepareArtPage} from '../fixtures/art-design-server';
import {project,activity,resource,work,envelope} from '../fixtures/art-design-data';

// 新交互只连接内存夹具；服务端事务、权限和迁移由本轮定向集成用例覆盖。
test('议程批量录入排序保留输入，项目入口统一且返回原位置',async({page},info)=>{
 await prepareArtPage(page);let saves=0;const submissions:Record<string,unknown>[]=[];
 const event={...activity,starts_at:'2035-06-01T00:00:00Z',ends_at:'2035-06-01T09:00:00Z',revision:0};
 let agenda=[{id:'old-agenda',name:'已有课程',kind:'COURSE',sort_order:1,starts_at:'2035-06-01T01:00:00Z',ends_at:'2035-06-01T02:00:00Z',lecturer_id:null,description:'',revision:0,cancelled:false,confirmed_at:null,cancellation_reason:''}];
 await page.route('**/api/v1/projects/**',route=>{
  const path=new URL(route.request().url()).pathname;
  if(path===`/api/v1/projects/${project.id}`)return route.fulfill({json:envelope({...project,revision:0})});
  if(path===`/api/v1/projects/${project.id}/activities`)return route.fulfill({json:envelope([event])});
  if(path===`/api/v1/projects/${project.id}/activities/${activity.id}`)return route.fulfill({json:envelope({agenda,resources:[],materials:[]})});
  if(path.endsWith('/agenda')&&route.request().method()==='PUT'){
   const input=route.request().postDataJSON();submissions.push(input);saves++;
   if(saves===1)return route.fulfill({status:409,json:{code:'REVISION_CONFLICT',message:'第2条记录已变化，请核对',data:{'items.1':'第2条记录已变化，请核对'}}});
   agenda=input.items.map((item:{id?:string;value:{name:string;kind:string;startsAt:string;endsAt:string;lecturerId:null;description:string}},index:number)=>({...agenda[0],id:item.id||`new-${index}`,name:item.value.name,kind:item.value.kind,sort_order:index+1,starts_at:item.value.startsAt,ends_at:item.value.endsAt,revision:1}));
   return route.fulfill({json:envelope(agenda.map(row=>row.id))});
  }
  return route.fallback();
 });
 const original=`/projects/${project.id}?tab=activities&returnTo=${encodeURIComponent('/projects?search=培训&page=2')}`;
 await page.goto(original);await expect(page.getByText('共 1 场活动',{exact:false})).toBeVisible({timeout:15000});
 await page.locator('.project-activity-summary').getByRole('link',{name:activity.name,exact:true}).click();
 await expect(page).toHaveURL(new RegExp(`/activities/${project.id}/${activity.id}`));
 await page.getByRole('button',{name:'添加 / 批量编辑议程',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'批量编辑议程',exact:true});
 await dialog.getByRole('textbox',{name:'批量添加名称（每行一条）'}).fill('开场致辞\n专题课程');await dialog.getByRole('button',{name:'生成议程',exact:true}).click();
 const rows=dialog.locator('.agenda-editor-row');await expect(rows).toHaveCount(3);
 await rows.nth(2).getByRole('button',{name:'上移',exact:true}).click();
 await expect(rows.nth(1).getByRole('textbox',{name:'名称',exact:true})).toHaveValue('专题课程');
 const type=rows.nth(1).getByRole('textbox',{name:'类型',exact:true});await type.fill('案例交流');
 await dialog.getByRole('button',{name:'保存全部议程',exact:true}).click();
 await expect(rows.nth(1).getByRole('alert')).toHaveText('第2条记录已变化，请核对');await expect(type).toHaveValue('案例交流');if(info.project.name==='chromium')await page.screenshot({path:info.outputPath('agenda-batch-editor.png')});
 await dialog.getByRole('button',{name:'保存全部议程',exact:true}).click();await expect(dialog).toHaveCount(0);
 expect(submissions).toHaveLength(2);expect(submissions[1]).toMatchObject({activityRevision:0,items:[{value:{name:'已有课程',sortOrder:1}},{value:{name:'专题课程',kind:'案例交流',sortOrder:2}},{value:{name:'开场致辞',sortOrder:3}}]});
 await page.getByRole('link',{name:'返回项目',exact:true}).click();await expect(page).toHaveURL(new RegExp(`/projects/${project.id}.*tab=activities`));
 await expect(page.getByRole('link',{name:'管理本项目活动',exact:true})).toBeVisible();
 // 空白活动粘贴时复用占位行，不额外留下必须填写的空议程。
 if(info.project.name==='chromium'){agenda=[];await page.locator('.project-activity-summary').getByRole('link',{name:activity.name,exact:true}).click();await page.getByRole('button',{name:'添加 / 批量编辑议程',exact:true}).click();const empty=page.getByRole('dialog',{name:'批量编辑议程',exact:true});await empty.getByRole('textbox',{name:'批量添加名称（每行一条）'}).fill('签到入场\n结束交流');await empty.getByRole('button',{name:'生成议程',exact:true}).click();await expect(empty.locator('.agenda-editor-row')).toHaveCount(2);await expect(empty.locator('.agenda-editor-row').first().getByRole('textbox',{name:'名称',exact:true})).toHaveValue('签到入场');await empty.getByRole('button',{name:'取消',exact:true}).click();}
 if(info.project.name==='mobile-chromium')expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
});

test('讲师课件批量读取遇到单文件失败时，其他文件照常上传并可单独补选',async({page})=>{
 await prepareArtPage(page);
 const teacher={...resource,kind:'LECTURER',name:'上传验证讲师'};
 const uploaded:string[]=[];
 await page.addInitScript(()=>{
  const original=File.prototype.arrayBuffer;
  let first=true;
  // 仅隔离本地读取异常，后续队列和上传仍使用真实页面与 XHR。
  File.prototype.arrayBuffer=function(){
   if(this.name==='unreadable.pdf'&&first){first=false;return Promise.reject(new DOMException('unavailable','NotReadableError'));}
   return original.call(this);
  };
 });
 await page.route('**/api/v1/resources?*',route=>route.fulfill({json:envelope({items:[teacher],total:1,page:0})}));
 await page.route('**/api/v1/resource-files/policy',route=>route.fulfill({json:envelope({available:true,maxBytes:1024,extensions:['pdf']})}));
 await page.route(`**/api/v1/resources/${teacher.id}/files`,route=>{
  if(route.request().method()==='GET')return route.fulfill({json:envelope([])});
  uploaded.push(route.request().postDataBuffer()!.toString().match(/filename="([^"]+)"/)?.[1]||'');
  return route.fulfill({json:envelope('saved')});
 });
 await page.goto('/resources?kind=LECTURER');
 await page.getByRole('button',{name:teacher.name,exact:true}).click();
 const drawer=page.getByRole('dialog',{name:'讲师详情',exact:true});
 await drawer.getByRole('button',{name:'课件与文件',exact:true}).click();
 await drawer.getByRole('button',{name:'管理课件与照片',exact:true}).click();
 const queue=page.getByRole('dialog',{name:'讲师照片与课件',exact:true}).getByRole('region',{name:'文件上传队列'});
 const choose=queue.getByLabel('选择上传文件',{exact:true});
 const file=(name:string)=>({name,mimeType:'application/pdf',buffer:Buffer.from('%PDF-fixture')});
 await choose.setInputFiles([file('first.pdf'),file('unreadable.pdf'),file('last.pdf')]);
 const failed=queue.locator('li').filter({hasText:'unreadable.pdf'});
 await expect(failed.getByRole('alert')).toContainText('文件读取失败');
 await queue.getByRole('button',{name:'开始保存',exact:true}).click();
 await expect(queue.locator('li').filter({hasText:'last.pdf'}).getByRole('status')).toHaveText('已保存');
 expect(uploaded).toEqual(['first.pdf','last.pdf']);
 await failed.getByRole('button',{name:'移除',exact:true}).click();
 await choose.setInputFiles(file('unreadable.pdf'));
 await queue.getByRole('button',{name:'开始保存',exact:true}).click();
 await expect(queue.locator('li').filter({hasText:'unreadable.pdf'}).getByRole('status')).toHaveText('已保存');
 expect(uploaded).toEqual(['first.pdf','last.pdf','unreadable.pdf']);
});

test('资源列表卡片独立切换，筛选、讲师电话与指定主照片可用',async({page},info)=>{
 await prepareArtPage(page);let photo=false;let filtered=false;
 const teacher={...resource,kind:'LECTURER',name:'陈老师',coverId:null as string|null,profile:{...resource.profile,resourceType:'个人',organization:'海关学院',expertise:'出口退税',lecturerPhone:'13900139000',contact:'王助理',phone:'13800138000'}};
 await page.route('**/api/v1/resources**',route=>{
  const path=new URL(route.request().url()).pathname,url=new URL(route.request().url());
  if(path==='/api/v1/resources'){if(url.searchParams.get('search')==='出口退税'){filtered=true;expect(url.searchParams.get('region')).toBe('福州');expect(url.searchParams.get('category')).toBe('个人');}return route.fulfill({json:envelope({items:[{...teacher,kind:url.searchParams.get('kind')||'LECTURER',coverId:'photo-1',revision:photo?2:1}],total:1,page:0})});}
  if(path.endsWith('/history'))return route.fulfill({json:envelope([])});
  if(path.endsWith('/courseware/project-files')||path.endsWith('/courseware/summary'))return route.fulfill({json:envelope([])});
  if(path.endsWith('/files'))return route.fulfill({json:envelope([{id:'photo-1',name:'正式肖像',filename:'portrait.png',content_type:'image/png',category:'讲师照片',size_bytes:100,uploaded_at:'2026-11-06T01:00:00Z'}])});
  if(path.endsWith('/preview'))return route.fulfill({json:envelope({url:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a32UAAAAASUVORK5CYII='})});
  if(path.endsWith('/photo')){expect(route.request().postDataJSON()).toEqual({fileId:'photo-1',revision:1});photo=true;return route.fulfill({json:envelope({...teacher,coverId:'photo-1',revision:2})});}
  return route.fallback();
 });
 await page.route('**/api/v1/resource-files/policy',route=>route.fulfill({json:envelope({available:false,maxBytes:50*1024**2,extensions:[]})}));
 await page.goto('/resources?kind=LECTURER');await expect(page.getByRole('columnheader',{name:'讲师 / 机构',exact:true})).toBeVisible({timeout:15000});
 await page.getByRole('button',{name:'卡片视图',exact:true}).click();await expect(page.locator('.resource-card')).toHaveCount(1);
 await page.reload();await expect(page.getByRole('button',{name:'卡片视图',exact:true})).toHaveAttribute('aria-pressed','true');
 await page.getByRole('button',{name:'列表视图',exact:true}).click();
 await expect(page.locator('.resource-filter')).toHaveCount(0);
 await page.getByRole('searchbox',{name:'搜索资源',exact:true}).fill('出口退税');await page.getByRole('button',{name:'筛选',exact:true}).click();await page.getByRole('textbox',{name:'地区',exact:true}).fill('福州');await page.getByRole('textbox',{name:'分类',exact:true}).fill('个人');await page.getByRole('option',{name:'个人',exact:true}).click();
 await page.getByRole('button',{name:'应用筛选',exact:true}).click();await expect.poll(()=>filtered).toBeTruthy();await page.locator('.resource-filter-toggle').click();
 if(info.project.name==='chromium'){const search=await page.getByRole('searchbox',{name:'搜索资源',exact:true}).boundingBox(),button=await page.getByRole('button',{name:'搜索',exact:true}).boundingBox();expect(Math.abs(search!.y-button!.y)).toBeLessThan(3);await page.screenshot({path:info.outputPath('resource-toolbar.png')});}
 await page.getByRole('button',{name:'陈老师',exact:true}).click();
 const drawer=page.getByRole('dialog',{name:'讲师详情',exact:true});await expect(drawer.getByRole('link',{name:'13900139000',exact:true})).toHaveAttribute('href','tel:13900139000');
 await expect(drawer.getByText('海关学院 · 个人',{exact:true})).toBeVisible();if(info.project.name==='chromium')await page.screenshot({path:info.outputPath('lecturer-profile.png')});
 await drawer.getByRole('button',{name:'课件与文件',exact:true}).click();await drawer.getByRole('button',{name:'管理课件与照片',exact:true}).click();
 const files=page.getByRole('dialog',{name:'讲师照片与课件',exact:true});await files.getByRole('button',{name:'设为主照片',exact:true}).click();await expect(files.getByRole('button',{name:'已设为主照片',exact:true})).toBeDisabled();expect(photo).toBeTruthy();
 // 其他资源没有头像，名称区域仍须伸展，不能继承头像的固定宽度。
 await page.goto('/resources?kind=ENTERPRISE');await expect(page.getByRole('columnheader',{name:'名称 / 分类',exact:true})).toBeVisible();expect((await page.locator('.resource-name>div').first().boundingBox())!.width).toBeGreaterThan(120);
 if(info.project.name==='mobile-chromium')expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
});

// 项目与执行工作区使用真实组件；仅拦截合成项目接口，不创建实际项目或活动。
test('项目采用单层导航并与任务中心共用业务操作',async({page},info)=>{
 await prepareArtPage(page);
 await page.route(`**/api/v1/projects/${project.id}`,route=>route.fulfill({json:envelope({...project,enabledModules:[...project.enabledModules,'enterpriseService']})}));
 await page.route('**/enterprise-services',route=>route.fulfill({json:envelope([{id:'preview-service',name:'演示辅导',service_type:'政策咨询',enterprises:[],experts:[],status:'PLANNED',revision:0}])}));

 await page.goto(`/projects/${project.id}?tab=overview`);
 await expect(page.getByRole('navigation',{name:'项目分区',exact:true})).toBeVisible({timeout:15000});
 await expect(page.locator('.project-section-links')).toHaveCount(0);
 await expect(page.locator('#project-basic-title')).toBeVisible();
 const properties=await page.locator('.project-overview-properties').boundingBox();expect(properties!.y).toBeLessThan(650);
 if(info.project.name==='chromium')await page.screenshot({path:info.outputPath('project-overview.png')});
 await page.getByRole('navigation',{name:'项目分区',exact:true}).getByRole('link',{name:'材料',exact:true}).click();
 // 切换动画期间前后分区会短暂共存，等材料清单实际出现再继续。
 await expect(page.getByRole('heading',{name:'材料清单',exact:true})).toBeVisible();
 await page.getByRole('navigation',{name:'项目分区',exact:true}).getByRole('link',{name:'任务',exact:true}).click();
 await expect(page.getByRole('button',{name:'新增任务',exact:true})).toBeVisible();
 await page.getByRole('link',{name:'进入任务中心',exact:true}).click();
 await expect(page).toHaveURL(new RegExp(`/tasks/${project.id}.*kind=TASK`));
 await expect(page.getByRole('button',{name:'新增任务',exact:true})).toBeVisible();
 await page.getByRole('link',{name:'返回项目',exact:true}).click();
 await expect(page).toHaveURL(new RegExp(`/projects/${project.id}.*tab=tasks`));
 await page.goto(`/projects/${project.id}?tab=executions&focus=${work.id}`);
 await expect(page).toHaveURL(new RegExp(`/tasks/${project.id}/${work.id}.*kind=EXECUTION`));

 await page.goto(`/projects/${project.id}?tab=enterpriseService`);await expect(page.getByRole('heading',{name:'演示辅导',exact:false})).toBeVisible();
 await expect(page.getByRole('button',{name:'新建服务记录',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'生成后续任务',exact:true})).toBeVisible();
 await page.getByRole('link',{name:'进入任务中心管理企业服务',exact:true}).click();await expect(page.getByRole('button',{name:'新建服务记录',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'生成后续任务',exact:true})).toBeVisible();
 if(info.project.name==='mobile-chromium')expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
});

test('活动地区必填且长表单保存区能看到系统错误',async({page},info)=>{
 await prepareArtPage(page);let posts=0;
 await page.route(`**/api/v1/projects/${project.id}`,route=>route.fulfill({json:envelope({...project,region:''})}));
 await page.route(`**/api/v1/projects/${project.id}/activities`,route=>{
  if(route.request().method()!=='POST')return route.fallback();
  posts++;return route.fulfill({status:503,json:{code:'SERVICE_UNAVAILABLE',message:'保存暂时失败，请稍后重试'}});
 });
 await page.goto(`/activities/${project.id}`);await page.getByRole('button',{name:'新建活动',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'新建活动',exact:true});
 await dialog.locator('input[name="name"]').fill('地区必填演示');
 // 操作真实日期输入框并失焦提交到适配器，不直接篡改隐藏校验值。
 for(const [name,value] of [['startsAt','2035-06-01 09:00'],['endsAt','2035-06-01 10:00']]){
  const input=dialog.locator(`.art-date-picker:has(input[name="${name}"]) .el-input__inner`);await input.fill(value!);await input.press('Tab');
 }
 await dialog.getByRole('button',{name:'保存并安排议程',exact:true}).click();
 const region=dialog.locator('input[name="region"]');await expect(region).toHaveAttribute('aria-invalid','true');await expect(region).toBeFocused();expect(posts).toBe(0);
 await region.click();await page.getByRole('button',{name:'福建省',exact:true}).click();await page.getByRole('button',{name:'福州市',exact:true}).click();await page.getByRole('button',{name:'选择此地区',exact:true}).click();await expect(region).not.toHaveAttribute('aria-invalid','true');
 await dialog.getByRole('button',{name:'保存并安排议程',exact:true}).click();
 await expect(dialog.getByRole('alert').filter({hasText:'保存暂时失败，请稍后重试'})).toHaveCount(1);expect(posts).toBe(1);
 await dialog.getByRole('button',{name:'保存并安排议程',exact:true}).scrollIntoViewIfNeeded();await expect(dialog.locator('.form-feedback-summary')).toHaveCount(0);
 if(info.project.name==='chromium')await page.screenshot({path:info.outputPath('form-error-footer.png')});
});
