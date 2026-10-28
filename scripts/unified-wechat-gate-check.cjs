/** 未配置微信时允许预生成入口，但公开端必须拒绝身份确认；仅复验独立测试项目。 */
const {chromium}=require('../frontend/node_modules/@playwright/test');
const {solve}=require('./unified-live-check.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../.tools/unified-test-20261002'),out=path.resolve(__dirname,'../docs/测试证据-20261002');
const read=f=>JSON.parse(fs.readFileSync(path.join(root,f),'utf8').replace(/^\uFEFF/,''));
(async()=>{const browser=await chromium.launch({headless:true});const context=await browser.newContext();try{
 const page=await context.newPage(),credentials=read('credentials.json'),base='http://127.0.0.1:5183';await page.goto(base+'/login',{waitUntil:'networkidle'});await page.locator('#username').fill(credentials.username);await page.locator('#password').fill(credentials.password);await solve(page);await page.getByRole('button',{name:'登录工作空间',exact:true}).click();await page.waitForURL(base+'/');
 const get=async route=>(await(await context.request.get(base+'/api/v1'+route)).json()).data;
 const project=read('live-state.json').project,activities=await get('/projects/'+project+'/activities'),activity=activities[0].id;
 const attendance=await get('/projects/'+project+'/activities/'+activity+'/attendance'),node=attendance.nodes[0].id;
 const link=await get('/projects/'+project+'/activities/'+activity+'/attendance/'+node+'/check-in');assert.equal(link.configured,false);
 const anonymous=await browser.newContext();try{const csrf=(await(await anonymous.request.get(base+'/api/v1/auth/csrf')).json()).data;
 const token=link.url.split('/').pop(),url=base+'/api/v1/public/check-ins/'+token;
 const view=(await(await anonymous.request.get(url)).json()).data;assert.equal(view.configured,false);assert.equal(view.name,'');
 const response=await anonymous.request.post(url,{headers:{[csrf.headerName]:csrf.token},data:{confirmed:true}});assert.equal(response.status(),409);const body=await response.json();assert.equal(body.code,'WECHAT_NOT_CONFIGURED');
 fs.writeFileSync(path.join(out,'wechat-gate-recheck.json'),JSON.stringify({status:'PASS',configured:false,publicNameEmpty:true,confirmStatus:response.status(),confirmCode:body.code,note:'管理端预生成二维码返回200；公众号未配置的公开确认返回409。原脚本对管理接口的503预期错误。'},null,2));console.log('PASS 微信未配置：公开确认409，无姓名泄露，无伪造身份');
 }finally{await anonymous.close();}
}finally{await browser.close();}})().catch(error=>{console.error(error.message);process.exitCode=1;});
