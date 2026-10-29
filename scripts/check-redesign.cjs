/** 在独立试用环境检查真实滑动凭证与单页创建；只创建带“界面验收”前缀的测试草稿。 */
const { chromium, expect } = require('../frontend/node_modules/@playwright/test');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../.tools/trial');
(async()=>{
 const browser=await chromium.launch({headless:true,channel:'msedge'});
 try {
  const anonymous=await browser.newContext(); const login=await anonymous.newPage();
  await login.goto('http://127.0.0.1:5173/login',{waitUntil:'networkidle'});
  await login.screenshot({path:path.join(root,'login-redesign.png'),fullPage:true});
  await expect(login.getByRole('button',{name:'登录',exact:true})).toBeDisabled();
  // 缺少验证凭证的直接登录请求不能建立会话。
  const rejected=await anonymous.request.post('http://127.0.0.1:5173/api/v1/auth/login',{data:{username:'trial-admin',password:'incorrect-password'}});
  if(rejected.status()!==400) throw Error('Missing slide proof was not rejected');
  await anonymous.close();
  const context=await browser.newContext({storageState:path.join(root,'browser-session.json'),viewport:{width:1440,height:1000}});
  const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:5173/projects',{waitUntil:'networkidle'});
  await page.getByRole('button',{name:'新建项目',exact:true}).click();
  const dialog=page.getByRole('dialog');await dialog.locator('.create-choice-group').first().getByRole('button').first().click();
  await dialog.locator('.create-choice-group').nth(1).getByRole('button').first().click();
  await dialog.getByLabel('项目名称',{exact:true}).fill('界面验收：简化立项 '+new Date().toISOString().slice(0,16));
  for(const [label,value] of Object.entries({'委托或服务单位':'测试委托单位','服务地区':'测试地区','计划开始日期':'2026-10-01','计划结束日期':'2026-10-31','服务对象':'企业','项目目标':'验收简化立项界面'})) await dialog.getByLabel(label,{exact:true}).fill(value);
  await page.screenshot({path:path.join(root,'create-redesign.png'),fullPage:true});
  await expect(dialog.getByRole('button',{name:'下一步'})).toHaveCount(0);
  await dialog.getByRole('button',{name:'创建项目',exact:true}).click();
  await page.waitForURL(/\/projects\/[0-9a-f-]+/);await page.waitForLoadState('networkidle');
  await expect(page.getByRole('button',{name:'提交立项',exact:true})).toBeVisible();
  await page.screenshot({path:path.join(root,'project-redesign.png'),fullPage:true});
  for(const width of [375,1440]){
   await page.setViewportSize({width,height:1000});
   for(const route of ['/','/admin/identity']){
    await page.goto('http://127.0.0.1:5173'+route,{waitUntil:'networkidle'});
    if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)) throw Error(`Overflow ${route} ${width}`);
    await page.screenshot({path:path.join(root,`${route==='/'?'dashboard':'team'}-redesign-${width}.png`),fullPage:true});
   }
  }
  if(errors.length) throw Error(errors.join('\n'));
  console.log('Redesign passed: login gate, one-page draft creation, desktop/mobile dashboard and team pages.');
 } finally {await browser.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
