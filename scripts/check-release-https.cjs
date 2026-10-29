// 真实HTTPS验收保留TLS证书校验；只输出检查名与状态，不保存Cookie、接口正文或签名URL。
const https=require('node:https'),http=require('node:http'),assert=require('node:assert/strict');
const target=new URL(process.argv[2]||'');
// 仅固定的隔离验收域名允许本进程回环解析；证书校验仍开启，生产命令不接受这项映射。
const local=process.env.RELEASE_LOCAL_ACCEPTANCE==='true';
if(local&&target.hostname!=='localhost')throw new Error('隔离映射只能用于固定本机验收地址');
if(target.protocol!=='https:'||target.username||target.password||target.search||target.hash||target.pathname!=='/')throw new Error('请提供正式HTTPS根网址');
const results=[];
let activeCheck='初始化';
function request(protocol,path,headers={}) {
  return new Promise((resolve,reject)=>{
    const u=new URL(path,target);u.protocol=protocol;
    if(protocol==='http:')u.port=local?'18480':'';
    const options={method:'GET',headers,timeout:10000};
    if(local)options.lookup=(_host,lookupOptions,done)=>lookupOptions.all?done(null,[{address:'127.0.0.1',family:4}]):done(null,'127.0.0.1',4);
    const req=(protocol==='https:'?https:http).request(u,options,res=>{
      let body='';res.on('data',chunk=>{if(body.length<65536)body+=chunk.toString('utf8');});
      res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body}));
    });req.on('error',()=>reject(new Error('连接或TLS校验失败')));req.on('timeout',()=>req.destroy(new Error('请求超时')));req.end();
  });
}
async function check(name,run){activeCheck=name;await run();results.push({name,status:'PASS'});console.log('PASS: '+name);}
(async()=>{
  await check('TLS证书校验及静态登录页',async()=>{const r=await request('https:','/login');assert.equal(r.status,200);assert.match(r.body,/id="app"/);assert.match(r.headers['strict-transport-security']||'',/max-age=/);assert.equal(r.headers['x-content-type-options'],'nosniff');});
  await check('HTTP仅跳转同一HTTPS业务域名',async()=>{const r=await request('http:','/login');assert.ok([301,302,307,308].includes(r.status));const next=new URL(r.headers.location);assert.equal(next.protocol,'https:');assert.equal(next.hostname,target.hostname);});
  for(const p of ['/actuator','/actuator/health','/actuator/prometheus','/.env','/.git/config','/assets/not-found.js'])await check('拒绝路径 '+p,async()=>{assert.equal((await request('https:',p)).status,404);});
  await check('API不能通过SPA回退伪装成功',async()=>{const r=await request('https:','/api/v1/projects');assert.equal(r.status,401);assert.doesNotMatch(r.body,/<html/i);});
  await check('伪造转发协议不能削弱Cookie',async()=>{
    const r=await request('https:','/api/v1/auth/slide',{'X-Forwarded-Proto':'http','Forwarded':'for=192.0.2.1;proto=http','X-Forwarded-For':'192.0.2.1'});
    assert.equal(r.status,200);
    const cookie=(r.headers['set-cookie']||[]).find(value=>value.startsWith('LOGIN_SLIDE='));
    assert.ok(cookie);assert.match(cookie,/; Secure/i);assert.match(cookie,/; HttpOnly/i);
  });
  await check('CSRF Cookie保持Secure',async()=>{
    const r=await request('https:','/api/v1/auth/csrf');assert.equal(r.status,200);
    const cookie=(r.headers['set-cookie']||[]).find(value=>value.startsWith('XSRF-TOKEN='));
    assert.ok(cookie);assert.match(cookie,/; Secure/i);
  });
  console.log(JSON.stringify({status:'PASS',environment:local?'ISOLATED_LOCAL':'TARGET_DOMAIN',checkedAt:new Date().toISOString(),checks:results}));
})().catch(()=>{console.error('FAIL: '+activeCheck+'；检查域名、证书、网关日志与服务状态。');process.exitCode=1;});
