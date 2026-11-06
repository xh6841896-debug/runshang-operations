import {test,expect} from '../fixtures/isolated-test';
import {prepareArtPage} from '../fixtures/art-design-server';
import {project,activity,resource,envelope} from '../fixtures/art-design-data';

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

test('资源列表卡片独立切换，筛选、讲师电话与指定主照片可用',async({page},info)=>{
 await prepareArtPage(page);let photo=false;let filtered=false;
 const teacher={...resource,kind:'LECTURER',name:'陈老师',coverId:null as string|null,profile:{...resource.profile,resourceType:'个人',organization:'海关学院',expertise:'出口退税',lecturerPhone:'13900139000',contact:'王助理',phone:'13800138000'}};
 await page.route('**/api/v1/resources**',route=>{
  const path=new URL(route.request().url()).pathname,url=new URL(route.request().url());
  if(path==='/api/v1/resources'){if(url.searchParams.get('search')==='出口退税'){filtered=true;expect(url.searchParams.get('region')).toBe('福州');expect(url.searchParams.get('category')).toBe('个人');}return route.fulfill({json:envelope({items:[{...teacher,coverId:'photo-1',revision:photo?2:1}],total:1,page:0})});}
  if(path.endsWith('/history'))return route.fulfill({json:envelope([])});
  if(path.endsWith('/courseware/project-files')||path.endsWith('/courseware/summary'))return route.fulfill({json:envelope([])});
  if(path.endsWith('/files'))return route.fulfill({json:envelope([{id:'photo-1',name:'正式肖像',filename:'portrait.png',content_type:'image/png',category:'讲师照片',size_bytes:100,uploaded_at:'2026-11-06T01:00:00Z'}])});
  if(path.endsWith('/preview'))return route.fulfill({json:envelope({url:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a32UAAAAASUVORK5CYII='})});
  if(path.endsWith('/photo')){expect(route.request().postDataJSON()).toEqual({fileId:'photo-1',revision:1});photo=true;return route.fulfill({json:envelope({...teacher,coverId:'photo-1',revision:2})});}
  return route.fallback();
 });
 await page.route('**/api/v1/resource-files/policy',route=>route.fulfill({json:envelope({available:false,maxBytes:50*1024**2,extensions:[]})}));
 await page.goto('/resources?kind=LECTURER');await expect(page.getByRole('columnheader',{name:'讲师 / 机构',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'卡片',exact:true}).click();await expect(page.locator('.resource-card')).toHaveCount(1);
 await page.reload();await expect(page.getByRole('button',{name:'卡片',exact:true})).toHaveAttribute('aria-pressed','true');
 await page.getByRole('button',{name:'列表',exact:true}).click();
 await page.getByRole('searchbox',{name:'搜索资源',exact:true}).fill('出口退税');await page.getByRole('textbox',{name:'地区',exact:true}).fill('福州');await page.getByRole('textbox',{name:'分类',exact:true}).fill('个人');await page.getByRole('option',{name:'个人',exact:true}).click();
 await page.getByRole('button',{name:'搜索',exact:true}).click();await expect.poll(()=>filtered).toBeTruthy();
 await page.getByRole('button',{name:'陈老师',exact:true}).click();
 const drawer=page.getByRole('dialog',{name:'讲师详情',exact:true});await expect(drawer.getByRole('link',{name:'13900139000',exact:true})).toHaveAttribute('href','tel:13900139000');
 await expect(drawer.getByText('海关学院',{exact:true}).first()).toBeVisible();if(info.project.name==='chromium')await page.screenshot({path:info.outputPath('lecturer-profile.png')});
 await drawer.getByRole('button',{name:'课件与文件',exact:true}).click();await drawer.getByRole('button',{name:'管理课件与照片',exact:true}).click();
 const files=page.getByRole('dialog',{name:'讲师照片与课件',exact:true});await files.getByRole('button',{name:'设为主照片',exact:true}).click();await expect(files.getByRole('button',{name:'已设为主照片',exact:true})).toBeDisabled();expect(photo).toBeTruthy();
 if(info.project.name==='mobile-chromium')expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
});
