/** 复用项目已安装的 Playwright 检查本机试用；凭据只从忽略目录读取，不进入日志。 */
const { solvePuzzle } = require('./trial-puzzle.cjs');
const { chromium } = require('../frontend/node_modules/@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../.tools/trial');
const credentials = JSON.parse(fs.readFileSync(path.join(root, 'credentials.json'), 'utf8').replace(/^\uFEFF/, ''));
(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const failures=[];
    page.on('pageerror',error=>failures.push(error.message));
    page.on('response',response=>{ if(response.url().includes('/api/') && response.status()>=500) failures.push(`${response.status()} ${response.url()}`); });
    await page.goto('http://127.0.0.1:5173', { waitUntil: 'networkidle' });
    if(await page.getByText('为账号绑定身份验证器',{exact:true}).isVisible()) throw Error('Trial still shows MFA enrollment.');
    await page.locator('#username').fill(credentials.username);
    await page.locator('#password').fill(credentials.password);
    await solvePuzzle(page);
    await page.getByRole('button', { name: '登录', exact:true }).click();
    await page.waitForURL('http://127.0.0.1:5173/', { timeout: 30000 });
    await page.waitForLoadState('networkidle');
    console.log('Password and slide verification succeeded.');
    await page.getByText('正在汇总授权项目…',{exact:true}).waitFor({state:'hidden',timeout:30000});
    await page.screenshot({ path: path.join(root, 'dashboard.png'), fullPage: true });
    await page.context().storageState({ path: path.join(root, 'browser-session.json') });
    const samplePath=path.join(root,'sample-data.json');
    if(fs.existsSync(samplePath)) {
      const sample=JSON.parse(fs.readFileSync(samplePath,'utf8'));
      for(const tab of ['overview','tasks','indicators','materials','resources','communications','activities','roster','attendance','evaluation','enterpriseService']) {
        await page.goto(`http://127.0.0.1:5173/projects/${sample.project}?tab=${tab}`,{waitUntil:'networkidle'});
        await page.getByRole('heading',{name:'试用：企业能力提升项目',exact:true}).waitFor({timeout:30000});
        await page.waitForLoadState('networkidle');
        console.log(`Opened project tab: ${tab}`);
      }
      for(const width of [375,1440]) {
        await page.setViewportSize({width,height:1000});
        await page.goto(`http://127.0.0.1:5173/projects/${sample.project}?tab=attendance`,{waitUntil:'networkidle'});
        await page.getByText('试用参训人',{exact:true}).waitFor({timeout:30000});
        await page.screenshot({path:path.join(root,`attendance-${width}.png`),fullPage:true});
      }
    }
    if(failures.length) throw Error(JSON.stringify(failures));
    console.log('Trial browser checks passed: no MFA enrollment, no page errors or API 5xx.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
