/** 本机反馈验收使用真实服务与既有虚构样例，不启用文件服务或写入真实业务资料。 */
const {chromium,expect}=require('../frontend/node_modules/@playwright/test');
const {solvePuzzle}=require('./trial-puzzle.cjs');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../.tools/trial');
const credentials=JSON.parse(fs.readFileSync(path.join(root,'credentials.json'),'utf8').replace(/^\uFEFF/,''));
(async()=>{
 const browser=await chromium.launch({headless:true,channel:'msedge'});
 try{
  const context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage();
  const failures=[];page.on('pageerror',e=>failures.push(e.message));
  page.on('response',r=>{if(r.url().includes('/api/')&&r.status()>=500)failures.push(`${r.status()} ${new URL(r.url()).pathname}`);});
  await page.goto('http://127.0.0.1:5173/login',{waitUntil:'networkidle'});
  await page.locator('.puzzle-piece').waitFor();
  await page.screenshot({path:path.join(root,'feedback-login.png'),fullPage:true});
  await page.locator('#login-slide').focus();await page.locator('#login-slide').press('End');await page.locator('#login-slide').press('Enter');
  await expect(page.getByRole('alert')).toContainText('拼图未对齐');
  await expect(page.locator('.puzzle-piece')).toBeVisible();await solvePuzzle(page);
  await page.locator('#username').fill(credentials.username);await page.locator('#password').fill(credentials.password);
  await page.getByRole('button',{name:'登录',exact:true}).click();
  await expect(page.locator('.login-transition')).toBeVisible();
  await page.screenshot({path:path.join(root,'feedback-login-loading.png')});
  await page.waitForURL('http://127.0.0.1:5173/');await page.waitForLoadState('networkidle');
  await expect(page.locator('.workspace-sidebar').getByText('管理与追溯')).toHaveCount(0);
  await expect(page.locator('.workspace-sidebar').getByRole('link',{name:'组织与权限'})).toHaveCount(0);
  await page.getByRole('button',{name:'打开账号菜单'}).click();await expect(page.getByRole('link',{name:'组织与权限',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'打开账号菜单'}).click();
  const sample=JSON.parse(fs.readFileSync(path.join(root,'sample-data.json'),'utf8'));
  await page.goto(`http://127.0.0.1:5173/projects/${sample.project}`,{waitUntil:'networkidle'});
  await page.evaluate(()=>window.scrollTo(0,180));
  const before=await page.evaluate(()=>scrollY);
  await page.getByRole('navigation',{name:'项目工作分组'}).getByRole('link',{name:'日常执行'}).click();
  await page.waitForLoadState('networkidle');
  const after=await page.evaluate(()=>scrollY);if(Math.abs(before-after)>3)throw Error(`Tab changed scroll: ${before} -> ${after}`);
  await page.goto('http://127.0.0.1:5173/projects',{waitUntil:'networkidle'});
  await page.getByRole('button',{name:'新建项目',exact:true}).click();const dialog=page.getByRole('dialog');
  for(const label of ['委托或服务单位','服务地区','计划开始日期','计划结束日期','服务对象','项目目标']){
   await expect(dialog.getByLabel(label,{exact:true})).toBeVisible();await expect(dialog.getByLabel(label,{exact:true})).toHaveAttribute('required','');
  }
  await expect(dialog.getByText('补充资料（选填）')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.goto('http://127.0.0.1:5173/resources',{waitUntil:'networkidle'});
  await page.getByRole('navigation',{name:'资源分类'}).getByRole('button',{name:'讲师',exact:true}).click();
  await page.locator('.resource-card').first().getByRole('button',{name:'照片与课件'}).click();
  await expect(dialog.getByText('文件上传暂未启用。可以先选择图片预览，文件不会保存。')).toBeVisible();
  await dialog.locator('input[type=file]').setInputFiles(path.join(root,'feedback-login.png'));
  await expect(dialog.locator('.local-preview img')).toBeVisible();
  await expect(dialog.getByRole('radio',{name:'课件',exact:true})).toBeVisible();
  await expect(dialog.getByRole('button',{name:'上传资料',exact:true})).toBeDisabled();
  await page.screenshot({path:path.join(root,'feedback-resource-upload.png'),fullPage:true});await page.keyboard.press('Escape');
  for(const width of [375,1440]){
   await page.setViewportSize({width,height:1000});
   await page.getByRole('navigation',{name:'资源分类'}).getByRole('button',{name:'场地',exact:true}).click();
   await page.getByRole('button',{name:'新增场地',exact:true}).click();
   for(const label of ['课桌式','剧院式','围桌式']) await expect(dialog.getByRole('button',{name:new RegExp(label)})).toBeVisible();
   await dialog.getByRole('button',{name:/围桌式/}).click();
   await expect(dialog.getByRole('button',{name:/围桌式/})).toHaveAttribute('aria-pressed','true');
   if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error(`Resource overflow ${width}`);
   await page.screenshot({path:path.join(root,`feedback-venue-${width}.png`),fullPage:true});await page.keyboard.press('Escape');
  }
  if(failures.length)throw Error(failures.join('\n'));
  await context.storageState({path:path.join(root,'browser-session.json')});
  console.log('Feedback passed: random puzzle, loading transition, account menu, stable project scroll, required fields, resource preview and venue layouts.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
