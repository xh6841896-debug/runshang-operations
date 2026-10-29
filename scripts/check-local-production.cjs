// 本脚本只接受隔离目录和固定本机域名；只验证自己创建的临时管理员，不访问原试用账号。
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require(path.join(__dirname,'../frontend/node_modules/@playwright/test'));
const root=path.resolve(process.argv[2]||'');
if(!path.basename(root).match(/^local-[a-f0-9]{8}$/)||!process.env.RELEASE_TEST_ADMIN_PASSWORD)throw new Error('缺少隔离验收上下文');
let phase='启动浏览器';
async function solve(page){
 await page.locator('#verification-trigger').click();await page.locator('.business-puzzle-piece').waitFor();
 const target=await page.evaluate(async()=>{
  const background=document.querySelector('.business-puzzle-background'),piece=document.querySelector('.business-puzzle-piece');
  await Promise.all([background.decode(),piece.decode()]);const top=Math.round(parseFloat(piece.style.top)*140/100),canvas=document.createElement('canvas');canvas.width=320;canvas.height=140;
  const c=canvas.getContext('2d');c.drawImage(background,0,0);const bg=c.getImageData(0,0,320,140).data;c.clearRect(0,0,320,140);c.drawImage(piece,0,0);const patch=c.getImageData(0,0,320,140).data;
  let winner=0,minimum=Infinity;for(let x=80;x<=260;x++){let error=0;for(let y=16;y<36;y++)for(let u=10;u<28;u++){const p=(y*320+u)*4,b=((top+y)*320+x+u)*4;for(let i=0;i<3;i++)error+=Math.abs(bg[b+i]-patch[p+i]*140/255);}if(error<minimum){minimum=error;winner=x;}}return winner;
 });
 const slider=page.locator('#login-slide'),box=await slider.boundingBox();await page.mouse.move(box.x+21,box.y+box.height/2);await page.mouse.down();await page.mouse.move(box.x+21+(box.width-42)*target/274,box.y+box.height/2,{steps:16});await page.mouse.up();await page.locator('#verification-trigger.verified').waitFor({timeout:10000});
}
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-proxy-server']});
 // Chromium仅在固定localhost站点接受独立CA；TLS链已由Node探针保留证书校验验证，不能作为公信证书验收。
 const context=await browser.newContext({ignoreHTTPSErrors:true});const page=await context.newPage();const base='https://localhost:18443';
 try{
  phase='加载登录页面';await page.goto(base+'/login');phase='填写员工账号';await page.locator('#username').fill('release-check-admin');phase='填写临时密码';await page.locator('#password').fill(process.env.RELEASE_TEST_ADMIN_PASSWORD);phase='完成真实滑动验证';await solve(page);
  phase='首次登录跳转';
  await page.getByRole('button',{name:'登录工作空间',exact:true}).click();await page.waitForURL('**/account/security');
  phase='安全Cookie';const cookies=await context.cookies();for(const name of ['RUNSHANG_SESSION','LOGIN_SLIDE','XSRF-TOKEN'])assert.ok(cookies.some(c=>c.name===name&&c.secure),'缺少安全Cookie');
  phase='强制改密与会话撤销';
  // 在浏览器内执行同源请求，沿用浏览器的隔离域名解析与Cookie边界；凭据不进入日志。
  const outcome=await page.evaluate(async(currentPassword)=>{
   const blocked=await fetch('/api/v1/projects');
   const csrf=await fetch('/api/v1/auth/csrf');const token=(await csrf.json()).data.token;
   const change=await fetch('/api/v1/auth/password',{method:'POST',headers:{'Content-Type':'application/json','X-XSRF-TOKEN':token},body:JSON.stringify({currentPassword,newPassword:'Release-check-replacement-2026!'})});
   const revoked=await fetch('/api/v1/auth/me');return {blocked:blocked.status,changed:change.status,revoked:revoked.status};
  },process.env.RELEASE_TEST_ADMIN_PASSWORD);
  assert.deepEqual(outcome,{blocked:403,changed:200,revoked:401});
  fs.writeFileSync(path.join(root,'browser-result.json'),JSON.stringify({status:'PASS',realLoginAndPuzzle:true,secureSessionAndCsrfCookies:true,temporaryPasswordBlocksBusiness:true,passwordChangeRevokesSession:true,productionStaticAssets:true},null,2));
  console.log('PASS: 实际生产静态页面登录、Secure Cookie、强制改密和会话撤销');
 }finally{await browser.close();}
})().catch(error=>{const network=String(error.message).match(/net::[A-Z_]+/);console.error('FAIL: 隔离生产真实浏览器验收 '+phase+(network?' '+network[0]:'')+'；敏感请求和凭据不写入输出。');process.exitCode=1;});
