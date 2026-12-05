import {test,expect} from '../fixtures/isolated-test';
import {prepareArtPage} from '../fixtures/art-design-server';
import {project,activity,envelope} from '../fixtures/art-design-data';

// 只验证本轮四项视觉与输入反馈：真实列表、表单、候选浮层及窄屏，不访问正式业务数据。
test('已上传文件保留搜索与来源，移除格式和上传日期筛选',async({page})=>{
 await prepareArtPage(page);let query:URL|undefined;
 await page.route('**/api/v1/files/browse?**',route=>{query=new URL(route.request().url());return route.fulfill({json:envelope({items:[{id:'PROJECT/test',name:'test1',canDownload:true,count:11,sizeBytes:4487770}],total:1,page:0,pageSize:10,folders:true,breadcrumbs:[{id:'',name:'全部文件'}]})});});
 await page.goto('/files?extension=pdf&uploadedAfter=2026-11-04');await expect(page.getByRole('button',{name:'打开test1',exact:true})).toBeVisible();
 await expect(page.getByLabel('文件格式',{exact:true})).toHaveCount(0);await expect(page.getByLabel('上传开始日期',{exact:true})).toHaveCount(0);await expect(page.getByRole('button',{name:'应用筛选',exact:true})).toHaveCount(0);
 expect(query?.searchParams.has('extension')).toBe(false);expect(query?.searchParams.has('uploadedAfter')).toBe(false);
 // 先校验宽屏同行基线，再切换为手机宽度检查换行后的溢出。
 await page.setViewportSize({width:1280,height:800});
 const controls=await page.locator('.directory-search').evaluate(node=>Array.from(node.querySelectorAll('input[type=search],.el-select__wrapper,button.primary-action')).map(item=>{const r=item.getBoundingClientRect();return r.y+r.height/2;}));expect(Math.max(...controls)-Math.min(...controls)).toBeLessThanOrEqual(1);
 await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('议程字号一致，手动展开保留全部预设且自由输入可直接保存',async({page},info)=>{
 await prepareArtPage(page);const row={id:'agenda-ui',name:'开场互动',kind:'INTERACTION',sort_order:1,starts_at:activity.starts_at,ends_at:activity.ends_at,lecturer_id:null,description:'请按活动实际安排维护议程',revision:1,cancelled:false};let saved:Record<string,unknown>|undefined;
 await page.route(`**/api/v1/projects/${project.id}/activities/${activity.id}`,route=>route.fulfill({json:envelope({agenda:[row],materials:[],resources:[]})}));
 await page.route(`**/api/v1/projects/${project.id}/activities/${activity.id}/agenda/${row.id}`,route=>{saved=route.request().postDataJSON();return route.fulfill({json:envelope(row.id)});});
 await page.goto(`/projects/${project.id}?tab=activities&activity=${activity.id}&activityTab=agenda`);
 // 跟随真实议程卡片的语义而非旧列表样式名，继续检查标题和说明的字号。
 const title=page.getByRole('heading',{name:row.name,exact:true});
 const text=page.getByRole('listitem').filter({has:title});await expect(title).toBeVisible();
 const sizes=await text.locator('h5,p').evaluateAll(nodes=>nodes.filter(node=>node.textContent?.trim()).map(node=>parseFloat(getComputedStyle(node).fontSize)));expect(sizes.length).toBeGreaterThan(1);expect(Math.min(...sizes)).toBeGreaterThanOrEqual(14);
 await page.getByRole('button',{name:'编辑议程',exact:true}).click();const dialog=page.getByRole('dialog',{name:'维护议程',exact:true});
 await dialog.getByRole('button',{name:'展开类型预设选项',exact:true}).click();for(const name of ['签到','致辞','政策宣讲','课程','互动'])await expect(page.getByRole('option',{name,exact:true})).toBeVisible();
 const option=page.getByRole('option',{name:'签到',exact:true});expect(await option.evaluate(node=>getComputedStyle(node).listStyleType)).toBe('none');
 await page.screenshot({path:info.outputPath('agenda-presets-restored.png'),fullPage:true});await page.getByRole('option',{name:'政策宣讲',exact:true}).click();await expect(dialog.locator('input[name=kind]')).toHaveValue('政策宣讲');
 await dialog.locator('input[name=kind]').fill('专家圆桌');await dialog.getByRole('button',{name:'展开类型预设选项',exact:true}).click();await expect(page.getByRole('option',{name:'课程',exact:true})).toBeVisible();await expect(dialog.locator('input[name=kind]')).toHaveValue('专家圆桌');
 await dialog.locator('input[name=name]').click();await dialog.getByRole('button',{name:'保存议程',exact:true}).click();await expect.poll(()=>saved?.kind).toBe('专家圆桌');
});

test('项目任务表格显示设置栏透明，正文和设置浮层使用统一字号',async({page},info)=>{
 await prepareArtPage(page);await page.goto(`/projects/${project.id}?tab=tasks`);
 const caption=page.locator('.art-native-caption').first();await expect(caption.getByRole('button',{name:'显示设置',exact:true})).toBeVisible();
 expect(await caption.evaluate(node=>getComputedStyle(node).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
 await caption.getByRole('button',{name:'显示设置',exact:true}).click();const menu=page.locator('.table-display-menu');await expect(menu).toBeVisible();
 expect(await menu.locator('.table-density-label').evaluate(node=>parseFloat(getComputedStyle(node).fontSize))).toBeGreaterThanOrEqual(14);
 await page.keyboard.press('Escape');await page.screenshot({path:info.outputPath('task-table-toolbar.png'),fullPage:true});
});
