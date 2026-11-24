import { test, expect, type BrowserContext } from "../fixtures/isolated-test";
import { defaultRaceDemo, defaultRaceLayout, type RaceDemoPhase, type RaceSession } from "../../src/api/races";

test.setTimeout(90000);
const ok=(data:unknown)=>({code:"OK",data});
const png="iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV1kAAAAASUVORK5CYII=";
// 两个隔离浏览器只通过这份模拟服务端状态通信；真实数据库、幂等和授权由后端集成测试覆盖。
function fixture() {
  let race:RaceSession={id:"race-1",name:"福建国际贸易单一窗口知识竞赛",projectId:null,projectName:null,revision:0,canManage:true,updatedAt:"2026-10-12T00:00:00Z",state:{phase:"ROUND2",teams:Array.from({length:10},(_,i)=>({no:i+1,name:["海峡先锋","闽江竞锋","凌云报关","丝路领航","逐浪精英","远航通关","榕城奋进","同心致远","蓝海破浪","卓越同行"][i]!,round2Score:i<5?(5-i)*10:0,round3Score:0})),finalists:[],finishers:[],leftBackground:"left-file",rightBackground:"right-file",reducedMotion:true}};
  const players=new Map<string,{employeeName:string;reportedAt:number;online:boolean;playback:unknown}>();let playerId=0;
  const commands:Record<string,unknown>[]=[]; const projectQueries:string[]=[]; let created:Record<string,unknown>|undefined, empty=false, disconnected=false, forbidden=false, deleted=false, viewers:string[]=[];
  async function prepare(context:BrowserContext,readOnly=false,administrator=false) {
    // 写后响应也返回当前账号权限，与真实快照契约一致。
    const currentPlayer=++playerId;
    const responseRace=()=>({...race,canManage:!readOnly,canManageViewers:administrator&&!readOnly});
    await context.route("**/api/v1/**",async route=>{
      const request=route.request(),url=new URL(request.url()),path=url.pathname;
      if(path.endsWith("/auth/me")) return route.fulfill({json:ok({id:"employee-1",username:"operator",displayName:"现场工作人员",roles:[administrator?"SYSTEM_ADMIN":"PROJECT_MEMBER"],permissions:readOnly?["race:read"]:["race:read","race:manage","project:read","resource:read","template:manage"],passwordChangeRequired:false})});
      if(path.endsWith("/auth/csrf")) return route.fulfill({json:ok({headerName:"X-XSRF-TOKEN",token:"race-csrf"})});
      if(path==="/api/v1/projects") {projectQueries.push(url.href);return route.fulfill({json:ok({items:[],total:0})});}
      if(path==="/api/v1/races/file-policy") return route.fulfill({json:ok({available:true,maxBytes:1048576,maxImagePixels:20000000,extensions:["png","jpg"]})});
      if(path==="/api/v1/races" && request.method()==="POST") {created=request.postDataJSON(); race={...race,name:String(created!.name),projectId:null,state:{...race.state,teams:[],finalists:[],finishers:[]}};empty=false;return route.fulfill({json:ok(race.id)});}
      if(path==="/api/v1/races") return route.fulfill({json:ok({items:empty?[]:[race],total:empty?0:1,page:0})});
      // 模拟授权表单和删除后的统一拒绝；真实名单范围、事务和撤权由后端容器测试覆盖。
      if(path.startsWith('/api/v1/races/race-1') && deleted) return route.fulfill({status:404,json:{code:'RACE_NOT_FOUND',message:'比赛不存在、已删除或无权访问，请联系管理员核对场次及查看权限'}});
      // 隔离浏览器通过服务端心跳交换已应用版本，测试不使用 localStorage 模拟跨电脑同步。
      if(path.endsWith('/playback')) {
        if(request.method()==='POST'){players.set(`${currentPlayer}:${request.postDataJSON().screen}`,{employeeName:'播放电脑',reportedAt:Date.now(),online:true,playback:request.postDataJSON()});return route.fulfill({json:ok({serverRevision:race.revision})});}
        return route.fulfill({json:ok({serverRevision:race.revision,players:[...players.values()]})});
      }
      if(path.endsWith('/viewers')) {
        if(!administrator) return route.fulfill({status:403,json:{code:'FORBIDDEN',message:'仅管理员可指定查看员工'}});
        if(request.method()==='GET') return route.fulfill({json:ok({revision:race.revision,employeeIds:viewers,employees:[{id:'employee-2',displayName:'跨部门播放员',departmentName:'执行部',available:true}]})});
        const input=request.postDataJSON();expect(input.revision).toBe(race.revision);viewers=input.employeeIds;race.revision++;return route.fulfill({json:ok({...race,canManageViewers:true})});
      }
      if(path==='/api/v1/races/race-1' && request.method()==='DELETE') {
        expect(readOnly).toBe(false);expect(request.postDataJSON().revision).toBe(race.revision);deleted=true;empty=true;return route.fulfill({json:ok(null)});
      }
      if(path==="/api/v1/races/race-1" && request.method()==="PUT") {
        const input=request.postDataJSON();race.name=input.name;race.state.teams=input.teams.map((name:string,i:number)=>({no:i+1,name,round2Score:race.state.teams[i]?.round2Score||0,round3Score:race.state.teams[i]?.round3Score||0}));race.revision++;return route.fulfill({json:ok(responseRace())});
      }
      if(path.endsWith('/presentation')) {
        if(readOnly)return route.fulfill({status:403,json:{code:'FORBIDDEN',message:'禁止切换投屏'}});
        const body=request.postDataJSON();
        if(body.revision!==race.revision)return route.fulfill({status:409,json:{code:'REVISION_CONFLICT',message:'比赛已更新'}});
        race.state.screenPresentation=body.presentation;
        const demo=race.state.screenDemo??defaultRaceDemo();
        if(body.demoAction==='RESET'){
          race.state.screenDemo=defaultRaceDemo();
        }else{
          // 浏览器只模拟彩排快照传输；排名和业务边界由真实后端测试覆盖。
          if(body.demoAction==='SCORE'){
            const team=demo.teams.find(team=>team.no===body.teamNo)!;
            if(demo.phase==='ROUND2')team.round2Score+=body.delta;
            else team.round3Score+=body.delta;
          }else if(body.demoAction){
            demo.phase=body.demoAction as RaceDemoPhase;
            demo.finalists=demo.phase==='ROUND2'?[]:[1,2,3,4,5];
            demo.awards=demo.phase==='AWARDS'?{firstPrize:[1,2],secondPrize:[3,4,5],thirdPrize:[6,7,8,9,10]}:null;
          }
          race.state.screenDemo=demo;
        }
        race.revision++;return route.fulfill({json:ok(responseRace())});
      }
      if(path.endsWith('/layouts')) {
        const body=request.postDataJSON();if(body.revision!==race.revision)return route.fulfill({status:409,json:{code:'REVISION_CONFLICT',message:'比赛已更新，请读取当前布局'}});
        race.state.leftLayout=body.left;race.state.rightLayout=body.right;race.revision++;return route.fulfill({json:ok(responseRace())});
      }
      if(path.endsWith("/history")) return route.fulfill({json:ok([])});
      if(path.endsWith("/preview")) {
        const left=path.includes("left-file");
        const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="1152"><rect width="1280" height="1152" fill="${path.includes('new-left-file')?'#183f45':left?'#193d65':'#294154'}"/><path d="M0 0L1280 1152" stroke="${left?'#4a85ad':'#aa8957'}" stroke-width="80" opacity=".4"/></svg>`;
        return route.fulfill({json:ok({url:`data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`,expiresIn:60})});
      }
      if(path.endsWith("/commands")) {
        const body=request.postDataJSON(); commands.push(body);
        expect(request.headers()["x-xsrf-token"]).toBe("race-csrf");expect(body.commandId).toMatch(/^[0-9a-f-]{36}$/);
        if(body.revision!==race.revision) return route.fulfill({status:409,json:{code:"REVISION_CONFLICT",message:"请核对最新成绩"}});
        if(body.action==="SCORE") {const team=race.state.teams.find(t=>t.no===body.teamNo)!;if(race.state.phase==="ROUND2") team.round2Score=Math.max(0,team.round2Score+body.delta);else team.round3Score=Math.max(0,team.round3Score+body.delta);}
        if(body.action==="QUALIFY") {race.state.finalists=[1,2,3,4,5];race.state.phase="QUALIFIED";}
        if(body.action==="START_FINAL") race.state.phase="ROUND3";
        if(body.action==="RESET_FINAL") {race.state.phase="ROUND3";race.state.finishers=[];race.state.teams.forEach(t=>t.round3Score=0);}
        if(body.action==="MOTION") race.state.reducedMotion=body.reducedMotion;
        race.revision++; return route.fulfill({json:ok(responseRace())});
      }
      if(path.endsWith("/backgrounds/left") && request.method()==="POST") {
        expect(request.headers()["content-type"]).toContain("multipart/form-data; boundary=");
        expect(request.postDataBuffer()?.toString()).toContain('name="revision"');
        race.state.leftBackground="new-left-file";race.revision++;return route.fulfill({json:ok(responseRace())});
      }
      if(path==="/api/v1/races/race-1") {
        if(disconnected) return route.abort("failed");
        if(forbidden) return route.fulfill({status:403,json:{code:"FORBIDDEN",message:"比赛权限已撤销"}});
        return route.fulfill({json:ok(responseRace())});
      }
      return route.fulfill({json:ok({items:[],total:0})});
    });
  }
  return {prepare,commands,projectQueries,get created(){return created;},get race(){return race;},get viewers(){return viewers;},set empty(value:boolean){empty=value;},set disconnected(value:boolean){disconnected=value;},set forbidden(value:boolean){forbidden=value;}};
}

// 使用真实原版 JS、CSS 和影片，覆盖复制链接后的独立渲染器，不用组件桩模拟动效。
const engine=(page:import("@playwright/test").Page)=>page.frameLocator('.race-engine').first();
const scoreButton=(page:import("@playwright/test").Page,no:number,delta:number)=>page.locator(`.race-score-row[data-team="${no}"]`).getByRole('button',{name:new RegExp(`${delta>0?'加':'减'}${Math.abs(delta)}分$`)});
// 控制台固定按比赛控制、画面和素材分区；原版舞台断言仍通过真实播放端执行。
const section=(page:import("@playwright/test").Page,name:string)=>page.getByRole('navigation',{name:'比赛控制分区'}).getByRole('link',{name,exact:true}).click();
// 次要管理操作统一从菜单进入，删除确认仍由各用例显式接受或取消。
async function moreAction(page:import("@playwright/test").Page,name:string) {
  if(name==='指定查看员工'){await section(page,'赛前配置');await page.getByRole('button',{name:'播放权限',exact:false}).click();return;}
  await page.getByRole('button',{name:'比赛维护'}).click();
  await page.locator('.record-action-popover:visible').getByRole('button',{name,exact:true}).click();
}

// 类型维护已收进新建项目，赛事入口保持直达，不依赖已移除菜单的固定序号。
test("先创建场次再设置队伍，主导航保留赛事入口",async({page,context})=>{
  const server=fixture();server.empty=true;await server.prepare(context);await page.goto("/races");
  // 手机导航由抽屉呈现，同样保留实际赛事入口。
  await expect(page.locator('.art-header')).toBeVisible();
  const mobile=await page.getByRole('button',{name:'打开导航',exact:true}).isVisible();if(mobile)await page.getByRole('button',{name:'打开导航',exact:true}).click();
  await expect(page.getByRole('navigation',{name:mobile?'移动端导航':'工作空间导航'}).getByRole('link',{name:'赛事大屏',exact:true})).toHaveAttribute('href','/races');
  if(mobile)await page.getByRole('button',{name:'关闭导航',exact:true}).click();
  await expect(page.locator('.sidebar-nav a[href="/templates"]')).toHaveCount(0);
  await page.getByRole("button",{name:"新建比赛场次"}).click();const dialog=page.getByRole("dialog",{name:"新建比赛场次"});
  await expect(dialog.getByLabel('参赛队伍',{exact:true})).toHaveCount(0);
  await dialog.getByLabel("比赛名称",{exact:true}).fill("现场知识竞赛");await dialog.getByRole("button",{name:"创建比赛",exact:true}).click();
  await expect(page).toHaveURL(/\/races\/race-1\?section=preflight$/);expect(server.created?.projectId).toBeNull();expect(server.created?.teams).toEqual([]);expect(server.projectQueries).toHaveLength(0);
  await expect(page.locator('.race-score-row')).toHaveCount(0);await section(page,'屏幕管理');await expect(page.getByLabel('独立播放地址',{exact:true})).toHaveCount(2);await section(page,'赛前配置');
  await page.getByRole('button',{name:'参赛队伍',exact:false}).click();const teams=page.getByRole('dialog',{name:'设置参赛队伍'});
  await teams.getByLabel('参赛队伍',{exact:true}).fill(Array.from({length:10},(_,i)=>`参赛队${i+1}`).join('\n'));await teams.getByRole('button',{name:'保存队伍',exact:true}).click();
  await section(page,'比赛控制');await expect(page.locator('.race-score-row')).toHaveCount(10);
  await section(page,'屏幕管理');await expect(engine(page).locator('.wall .runner[data-team="10"] .team-name')).toHaveText(['参赛队10','参赛队10']);
});

// 操作员与播放员使用独立会话，通过真实渲染器核对积分、晋级转场和颁奖输出。
test('屏幕管理三版加减分及转场同步到双屏',async({page,context,browser})=>{
  test.setTimeout(240000);
  const server=fixture();
  server.race.state.leftLayout={...defaultRaceLayout(),width:1920};
  await server.prepare(context);
  await page.goto('/races/race-1?section=display');
  const versions=page.getByRole('group',{name:'投屏演示',exact:true});
  const stages=page.getByRole('group',{name:'演示环节',exact:true});
  const addressFields=page.getByLabel('独立播放地址',{exact:true});
  await expect(addressFields).toHaveCount(2);
  const addresses=await addressFields.evaluateAll(inputs=>inputs.map(input=>(input as HTMLInputElement).value));
  const players=await browser.newContext({viewport:{width:960,height:600}});
  await server.prepare(players,true);
  try{
    const left=await players.newPage(),right=await players.newPage();
    const screens=[left,right] as const;
    await Promise.all(screens.map((display,index)=>display.goto(addresses[index]!)));
    const both=async(check:(display:typeof left,index:number)=>Promise<void>)=>Promise.all(screens.map(check));
    const originalTeam=(display:typeof left)=>engine(display).locator('.runner[data-team="1"] .team-name').first();
    await both(display=>expect(originalTeam(display)).toHaveText('海峡先锋'));
    const width=page.getByLabel('宽度（像素）').first();
    await width.fill('1600');
    for(const [label,variant,presentation] of [['线上原版',null,'CLASSIC'],['台阶动画版','steps','STEPS'],['山体 3D 版','tiandu','MOUNTAIN']] as const){
      await versions.getByRole('button',{name:label,exact:true}).click();
      // 切换版本保留刚才的环节，显式重置才从第二环节重新彩排。
      if(variant)await expect(stages.getByRole('button',{name:'颁奖',exact:true})).toHaveAttribute('aria-pressed','true');
      await stages.getByRole('button',{name:'重置演示',exact:true}).click();
      const scores=async(round2:boolean,expected:number)=>{
        await both(async(display,index)=>{
          await expect(display.locator('.race-wall')).toHaveAttribute('data-presentation',presentation);
          if(variant){
            const shown=engine(display).locator(`.stage-${index===0?'left':'right'} canvas`);
            await expect(shown).toHaveAttribute('aria-label',new RegExp('演示队伍 01 · '+expected+' 分'),{timeout:50000});
            await expect(shown).toBeVisible();
          }else{
            const value=engine(display).locator(round2?'.runner[data-team="1"] .odometer':'.wall [data-team="1"] .summit-score').first();
            await expect(value).toHaveText(String(expected),{timeout:50000});
          }
        });
      };
      await scores(true,180);
      await page.getByRole('button',{name:'演示加 30 分',exact:true}).click();
      await scores(true,210);
      await page.getByRole('button',{name:'演示减 10 分',exact:true}).click();
      await scores(true,200);
      await stages.getByRole('button',{name:'五强晋级',exact:true}).click();
      await both(async display=>{
        if(variant)await expect(engine(display).locator('.preview-area')).toHaveAttribute('data-scene','qualification');
        else await expect(engine(display).locator('.wall .result-heading h2').first()).toHaveText('恭喜晋级');
      });
      await stages.getByRole('button',{name:'第三环节',exact:true}).click();
      await both(async display=>{
        if(variant)await expect(engine(display).locator('.preview-area')).toHaveAttribute('data-scene','transition',{timeout:50000});
        else await expect(engine(display).locator('html')).toHaveAttribute('data-summit-entering','true',{timeout:50000});
      });
      await both(async display=>{
        if(variant)await expect(engine(display).locator('.preview-area')).toHaveAttribute('data-scene','round3',{timeout:50000});
        else await expect(engine(display).locator('.wall .summit-board h2').first()).toHaveText('巅峰问鼎',{timeout:50000});
      });
      await page.getByRole('button',{name:'演示加 30 分',exact:true}).click();
      await scores(false,30);
      await page.getByRole('button',{name:'演示减 10 分',exact:true}).click();
      await scores(false,20);
      await stages.getByRole('button',{name:'颁奖',exact:true}).click();
      await both(async display=>{
        if(variant)await expect(engine(display).locator('.preview-area')).toHaveAttribute('data-scene','award',{timeout:30000});
        else await expect(engine(display).locator('.film-team.gold').first()).toBeAttached({timeout:50000});
      });
    }
    await versions.getByRole('button',{name:'恢复正式画面',exact:true}).click();
    await both(async(display,index)=>{
      await expect(originalTeam(display)).toHaveText('海峡先锋',{timeout:20000});
      await expect(display).toHaveURL(addresses[index]!);
    });
    expect(server.race.state.teams[0]!.round2Score).toBe(50);
    expect(server.race.state.leftLayout?.width).toBe(1920);
    expect(server.commands).toEqual([]);
    await expect(width).toHaveValue('1600');
    await page.getByRole('button',{name:'保存两屏布局',exact:true}).click();
    await expect.poll(()=>server.race.state.leftLayout?.width).toBe(1600);
  }finally{await players.close();}
});

test("复制地址直接打开默认完整动效，逐队加减分双屏同步，刷新及断线恢复",async({page,context,browser})=>{
  const server=fixture();await server.prepare(context);const displayContext=await browser.newContext({viewport:{width:1600,height:900},reducedMotion:'reduce'});await server.prepare(displayContext);
  await displayContext.addInitScript(()=>sessionStorage.setItem('race-motion','reduced'));
  const display=await displayContext.newPage();const errors:string[]=[];display.on('pageerror',error=>errors.push(error.message));
  try {
    await page.goto('/races/race-1');await section(page,'屏幕管理');const address=await page.getByLabel('独立播放地址',{exact:true}).first().inputValue();await display.goto(address);
    const view=engine(display);await expect(view.locator('html')).toHaveAttribute('data-motion','full',{timeout:15000});await expect(view.locator('.wall>.side')).toHaveCount(2);
    const left=view.locator('[data-screen="left"]'),right=view.locator('[data-screen="right"]');
    await expect(left.locator('.race-custom-visual')).toHaveAttribute('src',/^data:image/);await expect(right.locator('.race-custom-visual')).toHaveAttribute('src',/^data:image/);
    const oldRight=await right.locator('.race-custom-visual').getAttribute('src'),oldLeft=await left.locator('.race-custom-visual').getAttribute('src');expect(oldLeft).not.toBe(oldRight);
    await expect(page.getByRole('button',{name:/减少动态|开启完整动效/})).toHaveCount(0);await expect(page.getByLabel('计分队伍',{exact:true})).toHaveCount(0);
    await section(page,'比赛控制');await scoreButton(page,3,30).click();
    await expect(left.locator('.runner[data-team="3"]')).toHaveClass(/charging/);
    for(const side of [left,right]) {await expect(side.locator('.runner[data-team="3"]')).toHaveAttribute('data-rank','1');await expect(side.locator('[data-team="3"] .odometer')).toHaveText('60');}
    await expect(page.locator('.race-score-row').nth(2)).toHaveAttribute('data-team','3');expect(server.commands).toHaveLength(1);
    await scoreButton(page,3,-10).click();await expect(left.locator('[data-team="3"] .odometer')).toHaveText('50');await expect(right.locator('[data-team="3"] .odometer')).toHaveText('50');
    expect(server.commands[1]).toMatchObject({teamNo:3,delta:-10});
    await section(page,'赛前配置');await page.getByLabel('选择1号屏图片').setInputFiles({name:'左侧主视觉.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});await page.getByRole('button',{name:'应用到 1 号屏',exact:true}).click();
    await expect(left.locator('.race-custom-visual')).not.toHaveAttribute('src',oldLeft!);await expect(right.locator('.race-custom-visual')).toHaveAttribute('src',oldRight!);
    await display.reload();await expect(view.locator('html')).toHaveAttribute('data-motion','full',{timeout:15000});await expect(view.locator('.wall [data-team="3"] .odometer')).toHaveText(['50','50']);
    server.disconnected=true;await expect(display.getByRole('status')).toContainText('最后确认画面');await expect(view.locator('.wall>.side')).toHaveCount(2);
    server.disconnected=false;await expect(display.getByRole('status')).toHaveCount(0);await display.getByRole('button',{name:'全屏播放'}).click();await expect(display.locator('.race-display-toolbar')).toBeHidden();
    expect(errors).toEqual([]);await display.screenshot({path:test.info().outputPath('race-dual-display-original.png')});
  } finally {await displayContext.close();}
});

test("晋级飞入、第三环节奖杯及原版颁奖影片默认播放",async({page,context})=>{
  const server=fixture();await server.prepare(context);await page.goto('/races/race-1');
  // 计分页与独立播放页同时打开，切换控制区不会重建舞台或跳过需要验证的转场。
  const display=await context.newPage();await display.goto('/race-display/race-1');const view=engine(display);
  await expect(view.locator('html')).toHaveAttribute('data-synced','true');
  page.once('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:'确认前五名 → 晋级展示'}).click();await expect(view.locator('.wall .result-heading h2')).toHaveText(['恭喜晋级','恭喜晋级']);
  await expect(view.locator('html')).toHaveAttribute('data-result','done');await expect(view.locator('.wall .runner.qualified')).toHaveCount(10);
  page.once('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:'开始第三环节',exact:true}).click();
  await expect(view.locator('html')).toHaveAttribute('data-summit-entering','true');await expect(view.locator('.wall .summit-flight')).toHaveCount(10);
  await expect(view.locator('.wall .summit-board h2')).toHaveText(['巅峰问鼎','巅峰问鼎']);await expect(view.locator('html')).not.toHaveAttribute('data-summit-entering','true');
  await expect(view.locator('.wall .summit-score')).toHaveText(Array(10).fill('0'));
  const video=view.locator('.wall .summit-trophy video').first();await expect.poll(()=>video.evaluate(el=>(el as HTMLVideoElement).currentTime)).toBeGreaterThan(.1);
  await scoreButton(page,1,10).click();await expect(view.locator('.wall [data-team="1"] .summit-score')).toHaveText(['10','10']);expect(server.race.state.teams[0]?.round2Score).toBe(50);
  server.race.state.phase='AWARDS';server.race.state.finishers=[1,2];server.race.revision++;
  await expect(view.locator('.film-team.gold')).toHaveCount(4);await expect(view.locator('.film-team.silver')).toHaveCount(6);
  const awards=view.locator('.film-stage video').first();await expect.poll(()=>awards.evaluate(el=>(el as HTMLVideoElement).currentTime),{timeout:10000}).toBeGreaterThan(.1);
  await expect(view.locator('.film-team.gold').first()).toHaveCSS('opacity','1',{timeout:10000});
  await display.screenshot({path:test.info().outputPath('race-original-awards.png'),fullPage:true});
});

test("显示页直接进入第三环节仍自动播放，不依赖控制台点击",async({page,context})=>{
  const server=fixture();server.race.state.phase='ROUND3';server.race.state.finalists=[1,2,3,4,5];await server.prepare(context);await page.emulateMedia({reducedMotion:'reduce'});await page.goto('/race-display/race-1');const view=engine(page);
  await expect(view.locator('html')).toHaveAttribute('data-motion','full',{timeout:15000});
  await expect(view.locator('.wall .summit-board h2')).toHaveText(['巅峰问鼎','巅峰问鼎']);
  await expect.poll(()=>view.locator('.wall .summit-trophy video').first().evaluate(el=>(el as HTMLVideoElement).currentTime)).toBeGreaterThan(.1);
  await page.reload();await expect.poll(()=>view.locator('.wall .summit-trophy video').first().evaluate(el=>(el as HTMLVideoElement).currentTime)).toBeGreaterThan(.1);
});

test("只读禁用逐队按钮，权限撤销清除渲染器",async({page,context})=>{
  const server=fixture();await server.prepare(context,true);await page.goto('/races/race-1');
  await expect(scoreButton(page,1,10)).toBeDisabled();await expect(page.getByRole('button',{name:'场次设置',exact:true})).toHaveCount(0);
  await page.goto('/race-display/race-1');await expect(engine(page).locator('.wall>.side')).toHaveCount(2);server.forbidden=true;await expect(page.locator('.race-engine')).toHaveCount(0);
  await expect(page.getByText('比赛权限已撤销',{exact:true})).toBeVisible();
});

test("管理员保存指定查看员工，取消删除保留比赛，确认删除关闭独立播放页",async({page,context,browser})=>{
  const server=fixture();await server.prepare(context,false,true);
  const displayContext=await browser.newContext();await server.prepare(displayContext,true);const display=await displayContext.newPage();
  try {
    await page.goto('/races/race-1');await moreAction(page,'指定查看员工');
    const dialog=page.getByRole('dialog',{name:'指定查看员工'});await dialog.getByLabel('查找员工',{exact:true}).fill('执行部');
    await dialog.getByRole('checkbox',{name:'跨部门播放员 · 执行部'}).check();await page.screenshot({path:test.info().outputPath('race-viewer-permissions.png'),fullPage:true});await dialog.getByRole('button',{name:'保存查看权限'}).click();
    await expect(dialog).toBeHidden();expect(server.viewers).toEqual(['employee-2']);
    await display.goto('/race-display/race-1');await expect(engine(display).locator('.wall>.side')).toHaveCount(2);
    page.once('dialog',dialog=>dialog.dismiss());await moreAction(page,'删除比赛场次');
    await expect(page).toHaveURL(/\/races\/race-1(?:\?section=preflight)?$/);
    page.once('dialog',dialog=>dialog.accept());await moreAction(page,'删除比赛场次');
    await expect(page).toHaveURL(/\/races$/);await expect(page.getByText('暂无可查看的比赛场次',{exact:true})).toBeVisible();
    await expect(display.locator('.race-engine')).toHaveCount(0);await expect(display.getByText(/比赛不存在、已删除或无权访问/)).toBeVisible();
  } finally {await displayContext.close();}
});

test("颁奖页直达自动播放，队名同步，重播本轮返回零分第三环节",async({page,context})=>{
  const server=fixture();server.race.state.phase='AWARDS';server.race.state.finalists=[1,2,3,4,5];server.race.state.finishers=[1,2];server.race.state.teams[0]!.round3Score=150;server.race.state.teams[1]!.round3Score=150;
  await server.prepare(context);await page.goto('/race-display/race-1');const view=engine(page);
  // 直达颁奖页需先完成真实影片预载，等待上限与慢网用例一致，不把五秒冷启动当作画面丢失。
  await expect(view.locator('.film-team.gold')).toHaveCount(4,{timeout:60000});
  await expect.poll(()=>view.locator('.film-stage video').first().evaluate(el=>(el as HTMLVideoElement).currentTime),{timeout:15000}).toBeGreaterThan(.1);
  server.race.state.teams[0]!.name='福州第一队';server.race.revision++;
  await expect(view.locator('.film-team[data-team="1"] strong')).toHaveText(['福州第一队','福州第一队']);
  const control=await context.newPage();await control.goto('/races/race-1');control.once('dialog',dialog=>dialog.accept());await moreAction(control,'重置第三环节');
  await expect(view.locator('.wall .summit-score')).toHaveText(Array(10).fill('0'));await expect(view.locator('.film-awards')).toHaveCount(0);
  await expect(scoreButton(control,1,30)).toBeEnabled();
});

test("颁奖影片延迟加载超过原版保护时间仍自动播放",async({page,context})=>{
  const server=fixture();server.race.state.phase='AWARDS';server.race.state.finalists=[1,2,3,4,5];server.race.state.finishers=[1,2];await server.prepare(context);
  // 真实影片延后六秒抵达，复现公网冷启动；转场必须等待影片，不能提前退回静态海报。
  let releaseAt=0;
  await context.route('**/race-engine/assets/cinematic/finale-loop.mp4',async route=>{
    if(!releaseAt)releaseAt=Date.now()+6000;
    await new Promise(resolve=>setTimeout(resolve,Math.max(0,releaseAt-Date.now())));await route.fallback();
  });
  await page.goto('/race-display/race-1');const view=engine(page);
  await expect(view.locator('.film-team.gold')).toHaveCount(4,{timeout:60000});
  await expect.poll(()=>view.locator('.film-stage video').first().evaluate(el=>(el as HTMLVideoElement).currentTime),{timeout:10000}).toBeGreaterThan(.1);
  await expect(view.locator('.film-awards.still')).toHaveCount(0);
});

test("列表与逐队控制台在常见窗口尺寸下无横向溢出",async({page,context})=>{
  const server=fixture();await server.prepare(context);
  for(const width of [320,768,1024,1440]) {await page.setViewportSize({width,height:900});await page.goto('/races');await expect(page.getByRole('link',{name:'进入控制台',exact:true})).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.goto('/races/race-1');await expect(page.locator('.race-score-row')).toHaveCount(10);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await section(page,'屏幕管理');await expect(page.locator('.race-wall').first()).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await section(page,'赛前配置');await expect(page.getByLabel('选择1号屏图片')).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
  await section(page,'屏幕管理');await expect(engine(page).locator('.wall .runner[data-team="10"]').first()).toHaveCSS('opacity','1');await section(page,'比赛控制');
  await page.screenshot({path:test.info().outputPath('race-control-direct-scoring.png'),fullPage:true});
});

test("旧经典偏好仍使用统一控制台分区，更多菜单保留查看授权与删除确认",async({page,context})=>{
  const server=fixture();await server.prepare(context,false,true);
  // 经典配色仍保留，但控制分区和管理入口必须与简约外观一致。
  await context.addInitScript(()=>localStorage.setItem('runshang.appearance.v1:employee-1','classic'));
  await page.goto('/races/race-1');await expect(page.locator('html')).toHaveAttribute('data-appearance','art');
  await expect(page.locator('.race-score-row')).toHaveCount(10);await expect(page.locator('.race-wall')).toHaveCount(0);
  const partitions=page.getByRole('navigation',{name:'比赛控制分区'});
  await partitions.getByRole('link',{name:'屏幕管理',exact:true}).click();
  await expect(page).toHaveURL(/section=display/);await expect(page.locator('.race-score-row')).toHaveCount(0);
  await expect(engine(page).locator('.wall>.side')).toHaveCount(2);
  await partitions.getByRole('link',{name:'比赛控制',exact:true}).click();await expect(scoreButton(page,1,10)).toBeEnabled();
  await scoreButton(page,1,10).click();expect(server.commands).toHaveLength(1);
  await moreAction(page,'指定查看员工');
  const dialog=page.getByRole('dialog',{name:'指定查看员工'});await dialog.getByRole('checkbox',{name:'跨部门播放员 · 执行部'}).check();
  await dialog.getByRole('button',{name:'保存查看权限'}).click();await expect(dialog).toBeHidden();expect(server.viewers).toEqual(['employee-2']);
  await page.getByRole('button',{name:'比赛维护'}).click();page.once('dialog',confirmation=>confirmation.dismiss());
  await page.locator('.record-action-popover:visible').getByRole('button',{name:'删除比赛场次',exact:true}).click();await expect(page).toHaveURL(/\/races\/race-1/);
  await page.getByRole('button',{name:'比赛维护'}).click();page.once('dialog',confirmation=>confirmation.accept());
  await page.locator('.record-action-popover:visible').getByRole('button',{name:'删除比赛场次',exact:true}).click();
  await expect(page).toHaveURL(/\/races$/);await expect(page.getByText('暂无可查看的比赛场次',{exact:true})).toBeVisible();
});

// 旧背景地址继续可用；赛前集中配置和设置往返均保留场次，移除黑白选项。
test('独立屏幕地址与设置往返保留原分区',async({page,context})=>{
  const server=fixture();await server.prepare(context,false,true);await page.goto('/races/race-1?section=display');
  await expect(page.getByRole('navigation',{name:'比赛控制分区'}).getByRole('link')).toHaveText(['比赛控制','屏幕管理','赛前配置','操作记录']);
  const addresses=page.getByLabel('独立播放地址',{exact:true});await expect(addresses).toHaveCount(2);
  await expect(addresses.nth(0)).toHaveValue(/screen=left/);await expect(addresses.nth(1)).toHaveValue(/screen=right/);
  // 页面设置整合进右上角抽屉，打开及关闭不得改变比赛分区或成绩。
  await page.getByRole('button',{name:'系统设置',exact:true}).click();await expect(page.locator('.art-settings-drawer')).toBeVisible();
  await page.getByRole('button',{name:'关闭系统设置',exact:true}).click();await expect(page).toHaveURL(/section=display$/);
  await expect(addresses).toHaveCount(2);expect(server.commands).toHaveLength(0);
});

/** 单屏按真实窗口尺寸绘制；两个窗口的临时布局与场次的保存配置相互独立。 */
test('独立播放支持窗口适配、全屏校准和重置',async({page,context})=>{
  const server=fixture();
  server.race.state.leftLayout={...defaultRaceLayout(),width:800,height:900,offsetX:1};
  server.race.state.rightLayout={...defaultRaceLayout(),fit:'COVER'};
  await server.prepare(context,true);
  const layoutWrites:string[]=[];
  context.on('request',request=>{if(request.method()!=='GET'&&new URL(request.url()).pathname.endsWith('/layouts'))layoutWrites.push(request.method());});
  await page.setViewportSize({width:1440,height:820});
  await page.goto('/race-display/race-1?screen=left');
  const fit=page.getByRole('combobox',{name:'本窗口画面适配',exact:true});
  const output=page.locator('.race-output'),canvas=output.locator('.race-output-canvas');
  await expect(fit.locator('option')).toHaveText(['使用后台设置 · 完整显示','完整显示','铺满裁切','拉伸铺满']);
  const sizeDelta=()=>canvas.evaluate(el=>{
    const inner=el.getBoundingClientRect(),outer=el.parentElement!.getBoundingClientRect();
    return {width:Math.round(inner.width-outer.width),height:Math.round(inner.height-outer.height)};
  });
  await fit.selectOption('COVER');
  await expect.poll(async()=>(await sizeDelta()).height).toBeGreaterThan(25);
  await page.getByRole('button',{name:'重置本窗口调整'}).click();
  await expect(fit).toHaveValue('');
  await expect.poll(async()=>(await sizeDelta()).width).toBeLessThan(-25);
  await fit.selectOption('STRETCH');
  await page.getByRole('button',{name:'全屏播放',exact:true}).click();
  await expect.poll(()=>page.evaluate(()=>!!document.fullscreenElement)).toBe(true);
  await expect.poll(async()=>Math.max(...Object.values(await sizeDelta()).map(Math.abs))).toBeLessThanOrEqual(1);

  await page.keyboard.press('c');
  await expect(page.getByLabel('屏幕校准画面')).toHaveAttribute('data-screen','left');
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('=');
  await expect.poll(()=>canvas.evaluate((el:HTMLElement)=>[el.style.left,el.style.top])).toEqual(['53%','50.5%']);
  await expect.poll(()=>canvas.evaluate(el=>Math.round(el.getBoundingClientRect().height/el.parentElement!.getBoundingClientRect().height*100))).toBe(102);
  await page.keyboard.press('0');
  await expect.poll(async()=>(await sizeDelta()).width).toBeLessThan(-25);
  await expect.poll(async()=>Math.abs((await sizeDelta()).height)).toBeLessThanOrEqual(1);
  await page.keyboard.press('c');
  await expect(page.getByLabel('屏幕校准画面')).toHaveCount(0);
  await expect(output.locator('.race-engine')).toBeVisible();
  await page.evaluate(()=>document.exitFullscreen());
  await expect(fit).toHaveValue('');
  await fit.selectOption('STRETCH');
  const right=await context.newPage();
  try{
    await right.goto('/race-display/race-1?screen=right');
    await expect(right.getByRole('combobox',{name:'本窗口画面适配',exact:true}).locator('option').first()).toHaveText('使用后台设置 · 铺满裁切');
  }finally{await right.close();}
  expect(layoutWrites).toEqual([]);
  expect(server.commands).toHaveLength(0);
  expect(server.race.revision).toBe(0);
});

test('播放端报告就绪与最新版本，校准和静态备用不改变成绩',async({page,context,browser})=>{
  const server=fixture();await server.prepare(context);const displayContext=await browser.newContext();await server.prepare(displayContext,true);const display=await displayContext.newPage();
  try{
    await page.goto('/races/race-1');await display.goto('/race-display/race-1?screen=left');
    const status=page.getByRole('region',{name:'播放电脑状态'});
    await expect(status.getByText('已应用最新快照',{exact:true})).toBeVisible({timeout:60000});
    await scoreButton(page,1,10).click();await expect(page.getByText(/服务端已保存/)).toBeVisible();
    await expect.poll(()=>status.textContent()).toContain('已应用最新快照');
    await display.getByRole('button',{name:'屏幕校准',exact:true}).click();await expect(display.getByLabel('屏幕校准画面')).toBeVisible();
    await expect(status.getByText('正在校准屏幕',{exact:true})).toBeVisible();
    await display.getByRole('button',{name:'静态成绩备用',exact:true}).click();await expect(display.getByLabel('静态成绩备用画面')).toBeVisible();
    await expect(status.getByText('静态备用画面',{exact:true})).toBeVisible();
    await display.reload();await expect(display.getByLabel('静态成绩备用画面')).toBeVisible();await expect(display).toHaveURL(/mode=static/);
    // 单侧画面全屏必须完整拟合，不能按组合比例导致底部被裁掉。
    await display.getByRole('button',{name:'全屏播放',exact:true}).click();
    const fit=await display.locator('.race-safe-screen').evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=-1&&r.top>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1;});expect(fit).toBe(true);
    expect(server.commands).toHaveLength(1);await display.screenshot({path:test.info().outputPath('race-static-left.png'),fullPage:true});
  }finally{await displayContext.close();}
});

// 真实影片请求失败时不能报就绪；切到静态备用仍使用最新授权成绩，不执行补分。
test('素材失败报告异常并可切换静态成绩备用',async({page,context,browser})=>{
  const server=fixture();await server.prepare(context);const playback=await browser.newContext();await server.prepare(playback,true);
  await playback.route('**/race-engine/assets/cinematic/race.mp4',route=>route.abort('failed'));const display=await playback.newPage();
  try{
    await page.goto('/races/race-1');await display.goto('/race-display/race-1');
    await expect(display.getByRole('alert')).toContainText('影片或动效检查失败');
    const status=page.getByRole('region',{name:'播放电脑状态'});await expect(status.getByText('播放异常，需要检查',{exact:true})).toBeVisible();
    await expect(status.getByText('已应用最新快照',{exact:true})).toHaveCount(0);
    await display.getByRole('button',{name:'静态成绩备用',exact:true}).click();await expect(display.getByLabel('静态成绩备用画面')).toBeVisible();
    await expect(status.getByText('静态备用画面',{exact:true})).toBeVisible();expect(server.commands).toHaveLength(0);
  }finally{await playback.close();}
});

// 独立输出的配置来自同一服务端；两窗口使用不同布局，但同一队分数与修订号一致。
test('两屏独立布局保存并同步计分',async({page,context,browser})=>{
  const server=fixture();await server.prepare(context);await page.goto('/races');
  await expect(page.getByRole('link',{name:'打开大屏',exact:true})).toHaveCount(0);
  await page.getByRole('link',{name:'进入控制台',exact:true}).click();
  await section(page,'屏幕管理');const cards=page.locator('.race-output-card');
  await cards.nth(0).getByLabel('宽度（像素）').fill('1920');await cards.nth(0).getByLabel('高度（像素）').fill('1080');
  await cards.nth(1).getByLabel('缩放（%）').fill('90');await cards.nth(1).getByLabel('水平偏移（%）').fill('2');
  await page.getByRole('button',{name:'保存两屏布局'}).click();await expect(page.getByText('屏幕布局已保存，两个播放窗口会自动读取。')).toBeVisible();
  expect(server.race.state.leftLayout?.width).toBe(1920);expect(server.race.state.rightLayout?.zoom).toBe(90);
  const playback=await browser.newContext();await server.prepare(playback,true);const left=await playback.newPage(),right=await playback.newPage();
  try{
    await left.goto('/race-display/race-1?screen=left');await right.goto('/race-display/race-1?screen=right');
    await expect(left.locator('.race-output')).toHaveCSS('aspect-ratio','1920 / 1080');await expect(right.locator('.race-output')).toHaveCSS('aspect-ratio','1280 / 1152');
    await section(page,'比赛控制');await scoreButton(page,3,30).click();
    for(const output of [left,right])await expect(engine(output).locator('.wall [data-team="3"] .odometer')).toHaveText(['60','60'],{timeout:60000});
    await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:test.info().outputPath('race-control-redesigned.png'),fullPage:true});
    await section(page,'屏幕管理');
    for(const index of [0,1]){const preview=page.frameLocator('.race-engine').nth(index);await expect(preview.locator('.wall [data-team="3"] .odometer')).toHaveText(['60','60']);await expect(preview.locator('.wall .runner[data-team="3"]').first()).toHaveCSS('opacity','1');}
    await page.screenshot({path:test.info().outputPath('race-independent-layouts.png'),fullPage:true});
  }finally{await playback.close();}
});
