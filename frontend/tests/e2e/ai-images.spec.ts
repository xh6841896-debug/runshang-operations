import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "../fixtures/isolated-test";

/** 真实页面使用隔离接口模拟历史、队列和归档，浏览器不提交正式业务数据。 */
async function install(page: Page, history = 0, qwenEnabled = false) {
  const existing = {
    id: "1763d063-5de4-4cef-8ba8-739f355038b3", kind: "GENERATE", format: "LANDSCAPE",
    prompt: "培训会主视觉", status: "SUCCEEDED", psd: false, createdAt: "2026-11-24T12:00:00Z",
    favorite: false, thumbnail: "/__ai-image-fixture.png",
  };
  const gallery = Array.from({ length: history }, (_, i) => ({
    ...existing, id: "image-" + (i + 1), prompt: i === 31 ? "早期计时卡片" : "培训稿 " + (i + 1),
  }));
  const state = { jobs: [] as unknown[], online: false, rejected: history === 0, submissions: [] as string[] };
  const success = (data: unknown) => ({ code: "OK", data });
  await page.route("**/api/v1/**", route => route.fulfill({ status: 404, json: { code: "TEST_ROUTE_MISSING" } }));
  await page.route("**/api/v1/auth/me", route => route.fulfill({ json: success({
    id: "test-employee", username: "employee", displayName: "验收员工", roles: ["PROJECT_MANAGER"],
    permissions: ["workspace:view", "race:read", "project:read", "project:assigned-manage"], passwordChangeRequired: false,
  }) }));
  await page.route("**/api/v1/auth/csrf", route => route.fulfill({ json: success({ headerName: "X-XSRF-TOKEN", token: "image-csrf" }) }));
  await page.route("**/api/v1/ai-images/status", route => route.fulfill({ json: success({
    enabled: true, online: state.online, models: qwenEnabled ? ["H3", "QWEN_IMAGE_2_1"] : ["H3"],
  }) }));
  await page.route(/\/api\/v1\/ai-images\/jobs\/[^/]+\/image\?download=false$/, route =>
    route.fulfill({ json: success("/__ai-image-fixture.png") }));
  await page.route("**/__ai-image-fixture.png", route => route.fulfill({
    contentType: "image/png", body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lMsAAAAASUVORK5CYII=", "base64"),
  }));
  await page.route(/\/api\/v1\/ai-images\/gallery\?/, route => {
    const query = new URL(route.request().url()).searchParams;
    const offset = (Number(query.get("page")) - 1) * 9;
    const rows = gallery.filter(row => row.prompt.includes(query.get("query") || "")
      && (!query.get("kind") || row.kind === query.get("kind"))
      && (!query.get("day") || row.createdAt.startsWith(query.get("day")!))
      && (!query.get("favorites") || row.favorite));
    return route.fulfill({ json: success({ items: rows.slice(offset, offset + 9), hasMore: rows.length > offset + 9 }) });
  });
  // 删除走与成图预览相同的员工会话，隔离接口只操作本测试的图库夹具。
  await page.route(/\/api\/v1\/ai-images\/jobs\/[^/]+$/, route => {
    expect(route.request().method()).toBe("DELETE");
    expect(route.request().headers()["x-xsrf-token"]).toBe("image-csrf");
    const id = new URL(route.request().url()).pathname.split("/").at(-1);
    const position = gallery.findIndex(item => item.id === id);
    if (position >= 0) gallery.splice(position, 1);
    return route.fulfill({ json: success(null) });
  });
  await page.route(/\/api\/v1\/ai-images\/jobs\/[^/]+\/favorite\?/, route => {
    expect(route.request().headers()["x-xsrf-token"]).toBe("image-csrf");
    const url = new URL(route.request().url());
    const item = gallery.find(row => row.id === url.pathname.split("/").at(-2));
    if (item) item.favorite = url.searchParams.get("selected") === "true";
    return route.fulfill({ json: success(null) });
  });
  await page.route(/\/api\/v1\/projects\?/, route => route.fulfill({ json: success({
    items: [{ id: "project-fixture", name: "培训项目", code: "PX-01", status: "ACTIVE" }], total: 1, page: 1,
  }) }));
  await page.route("**/api/v1/ai-images/jobs/*/archive", route => {
    expect(route.request().postDataJSON()).toEqual({ project: "project-fixture", name: "计时卡定稿" });
    return route.fulfill({ json: success("material-fixture") });
  });
  await page.route(/\/api\/v1\/ai-images\/jobs(\?queue=true)?$/, route => {
    if (route.request().method() === "GET") return route.fulfill({ json: success(state.jobs) });
    expect(route.request().headers()["x-xsrf-token"]).toBe("image-csrf");
    const data = route.request().postData() ?? "";
    if (state.rejected) {
      state.rejected = false;
      return route.fulfill({ status: 503, json: { code: "TEST_OFFLINE", message: "暂时无法提交" } });
    }
    state.submissions.push(data);
    state.jobs = [{ ...existing, status: "QUEUED" }];
    return route.fulfill({ status: 202, json: success(existing.id) });
  });
  return { state, existing, gallery };
}

// 夹具模拟标签页切换，验证隐藏时没有后台轮询，回来即读到作业的最新状态。
test("AI 页面隐藏时暂停轮询，恢复可见后立即刷新", async ({ page }) => {
  const { state } = await install(page);
  await page.clock.install();
  let reads = 0;
  page.on("response", response => {
    if (new URL(response.url()).pathname === "/api/v1/ai-images/status") reads++;
  });
  await page.goto("/ai-images");
  const worker = page.locator(".studio-worker");
  await expect(worker).toHaveAttribute("data-tone", "offline");
  const setHidden = (hidden: boolean) => page.evaluate(value => {
    Object.defineProperty(document, "hidden", { configurable: true, value });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
  await setHidden(true);
  const before = reads;
  state.online = true;
  const hiddenQueueReads: string[] = [];
  const recordHidden = (request: { url(): string }) => {
    if (/[/]api[/]v1[/]ai-images[/](status|jobs)$/.test(new URL(request.url()).pathname))
      hiddenQueueReads.push(request.url());
  };
  page.on("request", recordHidden);
  await page.clock.runFor(15_000);
  page.off("request", recordHidden);
  expect(hiddenQueueReads).toEqual([]);
  expect(reads).toBe(before);
  await setHidden(false);
  await expect(worker).toHaveAttribute("data-tone", "online");
  expect(reads).toBe(before + 1);
});

/** 工作机离线且图库为空时也能走完指引，实际表单和队列不受演示操作影响。 */
// 使用已知颜色和偏移的透明图层，验证导入后元素与透明背景的实际画布像素。
test("PSD 元素按原像素和偏移复原",async ({page})=>{
  const {gallery}=await install(page,1);
  gallery[0]!.psd=true;
  const {writePsdBuffer}=await import("ag-psd");
  const imageData={width:1,height:1,data:new Uint8ClampedArray([11,22,33,255])};
  const bytes=writePsdBuffer({width:4,height:4,children:[{name:"前景",top:2,left:1,imageData}]});
  await page.route("**/api/v1/ai-images/jobs/*/psd",route=>route.fulfill({json:{code:"OK",data:"/__fixture.psd"}}));
  await page.route("**/__fixture.psd",route=>route.fulfill({body:bytes}));
  await page.goto("/ai-images");
  await page.getByRole("button",{name:"用这张图设计"}).click();
  const editor=page.getByRole("dialog",{name:"设计画布"});
  await expect(editor.getByRole("button",{name:"前景",exact:true})).toBeVisible();
  const pixels=await editor.locator("canvas").evaluate(canvas=>{
    const ctx=(canvas as HTMLCanvasElement).getContext("2d")!;
    return [[...ctx.getImageData(1,2,1,1).data],[...ctx.getImageData(0,0,1,1).data]];
  });
  expect(pixels).toEqual([[11,22,33,255],[0,0,0,0]]);
});

// 用画布像素验证图形填充、隐藏和撤销，用属性面板验证锁定、复制与重做。
test("画布图形与图层历史",async ({page})=>{
  await install(page);await page.goto("/ai-images");
  await page.getByRole("button",{name:"设计画布",exact:true}).click();
  const e=page.getByRole("dialog",{name:"设计画布"});
  await e.getByRole("button",{name:"矩形",exact:true}).first().click();
  const alpha=()=>e.locator("canvas").evaluate(el=>(el as HTMLCanvasElement).getContext("2d")!.getImageData(90,90,1,1).data[3]);
  await expect.poll(alpha).toBe(255);
  await e.getByRole("button",{name:"隐藏",exact:true}).click();
  await expect.poll(alpha).toBe(0);
  await e.getByRole("button",{name:"撤销"}).click();
  await expect.poll(alpha).toBe(255);
  await e.getByRole("button",{name:"复制图层"}).click();
  await e.getByRole("button",{name:"锁定",exact:true}).click();
  await expect(e.getByRole("button",{name:"移除图层"})).toBeDisabled();
  await e.getByRole("button",{name:"撤销"}).click();
  await expect(e.getByRole("button",{name:"移除图层"})).toBeEnabled();
  await e.getByRole("button",{name:"重做"}).click();
  await expect(e.getByRole("button",{name:"移除图层"})).toBeDisabled();
});

// 同一张透明贴图验证点选穿透、裁剪复位与宽高联动。
test("透明素材精修",async ({page})=>{
  await install(page);await page.goto("/ai-images");
  await page.getByRole("button",{name:"设计画布",exact:true}).click();
  const e=page.getByRole("dialog",{name:"设计画布"});
  const png=await page.evaluate(()=>{
    const c=document.createElement('canvas');c.width=c.height=100;
    c.getContext('2d')!.fillRect(40,40,20,20);return c.toDataURL();
  });
  const base={name:'底色',x:0,y:0,width:100,height:100,color:'#336688',size:16,font:'sans-serif'};
  const draft={width:100,height:100,layers:[{...base,shape:'rect'},{...base,name:'透明贴图',png}]};
  await e.locator('input[accept=".json"]').setInputFiles({name:'测试.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(draft))});
  await e.getByRole("button",{name:"透明贴图",exact:true}).waitFor();
  const box=(await e.locator('canvas').boundingBox())!;
  await page.mouse.click(box.x+box.width*.2,box.y+box.height*.2);
  await expect(e.getByLabel("名称",{exact:true})).toHaveValue("底色");
  await page.mouse.click(box.x+box.width*.5,box.y+box.height*.5);
  await expect(e.getByLabel("名称",{exact:true})).toHaveValue("透明贴图");
  await e.getByText("裁剪边缘",{exact:true}).click();
  await e.getByLabel("左边 px").fill("20");await e.getByLabel("左边 px").press("Tab");
  await expect(e.getByLabel("横坐标 X")).toHaveValue("20");
  await expect(e.getByLabel("宽",{exact:true})).toHaveValue("80");
  await e.getByRole("button",{name:"还原裁剪"}).click();
  await expect(e.getByLabel("横坐标 X")).toHaveValue("0");
  await e.getByLabel("宽",{exact:true}).fill("150");await e.getByLabel("宽",{exact:true}).press("Tab");
  await expect(e.getByLabel("高",{exact:true})).toHaveValue("150");
});

// 用真实拖动验证中心吸附、参考线清除和 Alt 临时绕过。
test("拖动靠近中心时吸附",async ({page})=>{
  await install(page);await page.goto("/ai-images");
  await page.getByRole("button",{name:"设计画布",exact:true}).click();
  const e=page.getByRole("dialog",{name:"设计画布"});
  await e.getByRole("button",{name:"矩形",exact:true}).click();
  const box=(await e.locator("canvas").boundingBox())!;
  const x=box.x+box.width/2,y=box.y+box.height/2;
  await page.mouse.move(box.x+230*box.width/1920,box.y+160*box.height/1080);
  await page.mouse.down();await page.mouse.move(x+2,y+2);
  await expect(e.locator(".snap-line")).toHaveCount(2);
  await expect(e.getByLabel("横坐标 X")).toHaveValue("810");
  await page.keyboard.down("Alt");await page.mouse.move(x+3,y+3);
  await expect(e.locator(".snap-line")).toHaveCount(0);
  await expect(e.getByLabel("横坐标 X")).not.toHaveValue("810");
  await page.mouse.up();await page.keyboard.up("Alt");
});

// 使用实际中文标题触发分段字体下载，确认每个新增字体都能从站点加载。
test("画布商用字体加载",async ({page})=>{
  await install(page);await page.goto("/ai-images");
  await page.getByRole("button",{name:"设计画布",exact:true}).click();
  const editor=page.getByRole("dialog",{name:"设计画布"});
  await editor.getByRole("button",{name:"添加文字"}).click();
  for(const family of ["ZCOOL XiaoWei","ZCOOL QingKe HuangYou","Ma Shan Zheng","ZCOOL KuaiLe"]){
    await editor.getByLabel("字体",{exact:true}).selectOption('"'+family+'"');
    const loaded=await page.evaluate(async name=>(await document.fonts.load('80px "'+name+'"','活动标题')).length,family);
    expect(loaded).toBeGreaterThan(0);
  }
});

// 通过实际画板和导出文件核验自定义像素尺寸，以及尺寸的撤销与恢复。
test("自定义画布尺寸",async ({page})=>{
  await install(page);await page.goto("/ai-images");
  await page.getByRole("button",{name:"设计画布",exact:true}).click();
  const editor=page.getByRole("dialog",{name:"设计画布",exact:true});
  await editor.getByRole("button",{name:"修改画布尺寸"}).click();
  const panel=page.getByRole("dialog",{name:"画布尺寸",exact:true});
  await panel.getByLabel("宽度（px）").fill("810");await panel.getByLabel("高度（px）").fill("420");
  await panel.getByRole("button",{name:"应用尺寸"}).click();
  await expect(editor.locator("canvas")).toHaveAttribute("width","810");
  await editor.getByRole("button",{name:"撤销"}).click();
  await expect(editor.locator("canvas")).toHaveAttribute("width","1920");
  await editor.getByRole("button",{name:"重做"}).click();
  const pending=page.waitForEvent("download");
  await editor.getByRole("button",{name:"导出 PNG"}).click();
  const stream=await (await pending).createReadStream();const chunks=[];
  for await(const chunk of stream!)chunks.push(chunk);
  const png=Buffer.concat(chunks);
  expect([png.readUInt32BE(16),png.readUInt32BE(20)]).toEqual([810,420]);
});

// 经真实页面验证两个入口、可编辑文字与下载，桌面和窄屏共用同一流程。
test("设计画布从图库打开并导出文字", async ({page})=>{
  await install(page,1);
  await page.goto("/ai-images");
  await page.getByRole("button",{name:"设计画布",exact:true}).click();
  const editor=page.getByRole("dialog",{name:"设计画布"});
  await editor.getByRole("button",{name:"添加文字"}).click();
  await editor.getByLabel("文字内容").fill("福州大会");
  await editor.getByLabel("字体",{exact:true}).selectOption('"Noto Serif SC"');
  const download=page.waitForEvent("download");
  await editor.getByRole("button",{name:"导出 PNG"}).click();
  expect((await download).suggestedFilename()).toBe("主视觉.png");
  // 文件选择器的取消事件会冒泡；草稿仍应保持打开，退出时可选择继续编辑。
  await editor.locator('input[accept="image/png,image/jpeg,image/webp"]').dispatchEvent("cancel",{bubbles:true});
  await expect(editor.getByLabel("文字内容")).toHaveValue("福州大会");
  await editor.getByRole("button",{name:"返回"}).click();
  await editor.getByRole("button",{name:"继续编辑"}).click();
  await editor.getByRole("button",{name:"返回"}).click();
  await editor.getByRole("button",{name:"放弃修改"}).click();
  await page.getByRole("button",{name:"用这张图设计"}).first().click();
  await expect(editor.getByRole("button",{name:"主视觉",exact:true})).toBeVisible();
});


// 公共字体逐一读取许可与实际 WOFF2；分别通过中文和西文字体的画布入口验证延迟加载。
test("画布字库含可加载的中西文商用字体",async ({page})=>{
  test.setTimeout(60000);
  await install(page);await page.goto("/ai-images");
  await page.getByRole("button",{name:"设计画布",exact:true}).click();
  const editor=page.getByRole("dialog",{name:"设计画布"});
  await editor.getByRole("button",{name:"添加文字"}).click();
  const select=editor.getByLabel("字体",{exact:true});
  const assets = JSON.parse(await readFile(new URL("../../src/components/design/font-assets.json",import.meta.url),"utf-8")) as [string,string,string,string,string?][];
  expect(assets.length+6).toBeGreaterThanOrEqual(100);
  await expect(select.locator("option")).toHaveCount(assets.length+6);
  await editor.getByLabel("字体分类").selectOption("中文");
  const western = ["sans-serif","serif","handwriting","display","monospace"];
  expect(assets.filter(([, ,category])=>!western.includes(category)).length+6).toBeGreaterThanOrEqual(30);
  await expect(select.locator("option")).toHaveCount(assets.filter(([, ,category])=>!western.includes(category)).length+6);
  for(const family of ["Long Cang","Zhi Mang Xing","Liu Jian Mao Cao","LXGW WenKai TC","Chiron Hei HK","Chiron GoRound TC","Chiron Sung HK Variable","Iansui","LXGW Marker Gothic","Chocolate Classical Sans","Smiley Sans","LXGW WenKai","Zhuque Fangsong (technical preview)"]){
    await select.selectOption(JSON.stringify(family));
    await expect.poll(()=>page.evaluate(async name=>(await document.fonts.load('80px '+JSON.stringify(name),'活動标题')).length,family)).toBeGreaterThan(0);
  }
  await editor.getByLabel("字体分类").selectOption("");
  await editor.getByLabel("搜索字体").fill("Montserrat");
  await expect(select.getByRole("option",{name:"Montserrat",exact:true})).toHaveCount(1);
  const load=page.waitForResponse(response=>response.url().endsWith("/canvas-fonts/montserrat.woff2"));
  await select.selectOption('"Montserrat"');
  expect((await load).ok()).toBe(true);
  await expect.poll(()=>page.evaluate(async()=> (await document.fonts.load('80px "Montserrat"','Runshang 123')).length)).toBe(1);
  const href=await editor.getByRole("link",{name:"字体许可"}).getAttribute("href");
  expect(await (await page.request.get(href!)).text()).toContain("SIL OPEN FONT LICENSE");

  if(page.viewportSize()!.width>800) {
    expect(await page.evaluate(async rows=>{
      const failed:string[]=[];
      const western = ["sans-serif","serif","handwriting","display","monospace"];
      for(let i=0;i<rows.length;i+=6){
        await Promise.all(rows.slice(i,i+6).map(async ([id,name,category,,source])=>{
          const notice=await fetch("/licenses/canvas-fonts/"+id+".txt");
          if(!notice.ok || !(await notice.text()).includes("SIL OPEN FONT LICENSE")){failed.push(id+":许可");return;}
          if(source || western.includes(category)){
            try {
              const face=await new FontFace(name,'url("/canvas-fonts/'+id+'.woff2")').load();
              if(face.status!=="loaded")failed.push(id+":字形");
            }catch{failed.push(id+":文件");}
          }
        }));
      }
      return failed;
    },assets)).toEqual([]);
  }
});

// 字体文件留在浏览器，保存、刷新和重开草稿后仍使用原来的字形。
test("画布可导入并恢复自用字体",async ({page})=>{
  await install(page);await page.goto("/ai-images");
  const entry=page.getByRole("button",{name:"设计画布",exact:true});
  await entry.click();
  const editor=page.getByRole("dialog",{name:"设计画布"});
  await editor.getByRole("button",{name:"添加文字"}).click();
  const input=editor.locator('input[accept=".ttf,.otf,.woff,.woff2"]');
  await input.setInputFiles({name:"故障字体.woff2",mimeType:"font/woff2",buffer:Buffer.from("无效文件")});
  await expect(editor.getByRole("alert")).toContainText("无法读取或保存");
  const font=await (await page.request.get("/canvas-fonts/instrument-serif.woff2")).body();
  await input.setInputFiles({name:"自用标题字体.woff2",mimeType:"font/woff2",buffer:font});
  const select=editor.getByLabel("字体",{exact:true});
  await expect(select.locator("option:checked")).toHaveText("自用标题字体");
  const family=await select.inputValue();
  await editor.getByLabel("文字内容").fill("Welcome 2026 欢迎");
  const saving=page.waitForEvent("download");
  await editor.getByRole("button",{name:"保存草稿"}).click();
  const saved=await (await saving).path();
  await page.reload();await entry.click();
  await editor.locator('input[accept=".json"]').setInputFiles(saved);
  await expect(editor.getByLabel("文字内容")).toHaveValue("Welcome 2026 欢迎");
  await expect(select.locator("option:checked")).toHaveText("自用标题字体");
  await expect.poll(()=>page.evaluate(async value=>(await document.fonts.load('80px '+value,'Welcome 2026')).length,family)).toBe(1);
  const exported=page.waitForEvent("download");
  await editor.getByRole("button",{name:"导出 PNG"}).click();
  expect((await exported).suggestedFilename()).toBe("主视觉.png");
});

// 用可控坐标核验框选、分布、组合位移与撤销，并验证同一流程在触屏尺寸可操作。
test("画布多选对齐、等距和编组拖动",async ({page})=>{
  await install(page);await page.goto("/ai-images");
  await page.getByRole("button",{name:"设计画布",exact:true}).click();
  const editor=page.getByRole("dialog",{name:"设计画布"});
  const layer={shape:"rect",font:"sans-serif",size:28,color:"#6f6c9d",width:100,height:80};
  const data={width:640,height:400,layers:[
    {...layer,name:"左侧",x:95,y:110},{...layer,name:"中间",x:220,y:135},{...layer,name:"右侧",x:410,y:120},
  ]};
  await editor.locator('input[accept=".json"]').setInputFiles({name:"分布.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(data))});
  await expect(editor.getByRole("button",{name:"左侧",exact:true})).toBeVisible();
  const area=(await editor.locator("canvas").boundingBox())!;
  const point=(x:number,y:number)=>[area.x+x*area.width/640,area.y+y*area.height/400] as const;
  await page.mouse.move(...point(65,90));
  await page.mouse.down();await page.mouse.move(...point(540,235));await page.mouse.up();
  await expect(editor.getByRole("heading",{name:"3 个图层已选中"})).toBeVisible();
  await editor.getByRole("button",{name:"靠上",exact:true}).click();
  await editor.getByRole("button",{name:"水平等距",exact:true}).click();
  await editor.getByRole("button",{name:"编组",exact:true}).click();
  await expect(editor.getByRole("button",{name:"取消编组"})).toBeVisible();
  await editor.getByRole("button",{name:"吸附 开"}).click();
  const shifted=(await editor.locator("canvas").boundingBox())!;
  const after=(x:number,y:number)=>[shifted.x+x*shifted.width/640,shifted.y+y*shifted.height/400] as const;
  await page.mouse.move(...after(145,150));await page.mouse.down();
  await page.mouse.move(...after(195,190));await page.mouse.up();
  await editor.locator(".layer-list button").filter({hasText:"左侧"}).click();
  await expect.poll(async()=>Number(await editor.getByLabel("横坐标 X").inputValue())).toBeGreaterThan(140);
  await editor.getByRole("button",{name:"撤销"}).click();
  await expect(editor.getByRole("heading",{name:"3 个图层已选中"})).toBeVisible();
  await editor.getByRole("button",{name:"取消编组"}).click();
  await editor.locator(".layer-list button").filter({hasText:"中间"}).click();
  await expect(editor.getByLabel("横坐标 X")).toHaveValue("252.5");
  await expect(editor.getByLabel("纵坐标 Y")).toHaveValue("110");
  await editor.getByRole("button",{name:"多选",exact:true}).click();
  await editor.locator(".layer-list button").filter({hasText:"左侧"}).click();
  await expect(editor.getByRole("heading",{name:"2 个图层已选中"})).toBeVisible();
});


// 用同一段中文逐项比较实绘像素。常规字重也要在粗体、斜体、字号、行距变化时重绘。
test("画布粗斜体和字号行距实际改变中文像素",async ({page})=>{
  await install(page);await page.goto("/ai-images");
  await page.getByRole("button",{name:"设计画布",exact:true}).click();
  const editor=page.getByRole("dialog",{name:"设计画布",exact:true});
  await editor.getByRole("button",{name:"添加文字"}).click();
  await editor.getByLabel("文字内容").fill("润商设计\n活动海报");
  await editor.getByLabel("字体",{exact:true}).selectOption('"Ma Shan Zheng"');
  await expect.poll(()=>page.evaluate(async()=> (await document.fonts.load('80px "Ma Shan Zheng"','润商设计活动海报')).length)).toBeGreaterThan(0);
  const metrics=()=>editor.locator("canvas").evaluate(el=>{
    const width=760,height=530;
    const data=(el as HTMLCanvasElement).getContext("2d")!.getImageData(0,0,width,height).data;
    let ink=0,hash=0,bottom=0,right=0;
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const alpha=data[(y*width+x)*4+3]!;
      if(!alpha)continue;
      ink+=alpha;hash=Math.imul(hash+alpha+x,31)+y;
      bottom=Math.max(bottom,y);right=Math.max(right,x);
    }
    return {ink,hash,bottom,right};
  });
  const initial=await metrics();
  expect(initial.ink).toBeGreaterThan(0);
  const bold=editor.getByRole("button",{name:"粗体",exact:true});
  await bold.click();
  await expect.poll(async()=> (await metrics()).ink).toBeGreaterThan(initial.ink*1.15);
  await bold.click();
  const italic=editor.getByRole("button",{name:"斜体",exact:true});
  await italic.click();
  await expect.poll(async()=> (await metrics()).hash).not.toBe(initial.hash);
  await italic.click();
  const size=editor.getByLabel("字号",{exact:true});
  await size.fill("104");await size.press("Tab");
  await expect.poll(async()=> (await metrics()).right).toBeGreaterThan(initial.right+70);
  const larger=await metrics();
  const lineHeight=editor.getByLabel("行距",{exact:true});
  await lineHeight.fill("1.8");await lineHeight.press("Tab");
  await expect.poll(async()=> (await metrics()).bottom).toBeGreaterThan(larger.bottom+50);
  const letterSpacing=editor.getByLabel("字间距",{exact:true});
  await letterSpacing.fill("18");await letterSpacing.press("Tab");
  await expect.poll(async()=> (await metrics()).right).toBeGreaterThan(larger.right+40);
  const pending=page.waitForEvent("download");
  await editor.getByRole("button",{name:"导出 PNG"}).click();
  expect((await pending).suggestedFilename()).toBe("主视觉.png");
});

// 多页草稿往返、模板底色和真实 JPEG 文件格式一起验证。
test("画布保留多页模板、文字效果和 JPG 导出",async ({page},testInfo)=>{
  await install(page);await page.goto("/ai-images");
  await page.getByRole("button",{name:"设计画布",exact:true}).click();
  const editor=page.getByRole("dialog",{name:"设计画布",exact:true});
  await editor.getByRole("button",{name:"版式模板",exact:true}).click();
  await editor.getByRole("button",{name:/会议主视觉/}).click();
  await expect(editor.getByLabel("文字内容")).toHaveValue("企业服务大会");
  await editor.getByLabel("文字效果").selectOption("outline");
  await editor.getByRole("button",{name:"下划线",exact:true}).click();
  await editor.getByRole("button",{name:"复制页面"}).click();
  await expect(editor.getByLabel("页面",{exact:true})).toHaveValue("1");
  await editor.getByRole("button",{name:"版式模板",exact:true}).click();
  await editor.getByRole("button",{name:/方形宣传卡/}).click();
  await expect(editor.locator("canvas")).toHaveAttribute("width","1080");
  expect(await editor.locator("canvas").evaluate(el=>Array.from((el as HTMLCanvasElement).getContext("2d")!.getImageData(0,0,1,1).data))).toEqual([245,236,224,255]);
  await editor.getByRole("button",{name:"放大画布"}).click();
  await expect(editor.getByRole("button",{name:"适应工作区"})).toHaveText("125%");
  await editor.getByRole("button",{name:"适应工作区"}).click();
  await editor.getByRole("button",{name:"新增页面"}).click();
  await expect(editor.getByLabel("页面",{exact:true})).toHaveValue("2");
  await editor.getByText("页面操作",{exact:true}).click();
  await editor.getByRole("button",{name:"删除当前页"}).click();
  await editor.getByLabel("导出格式").selectOption("jpeg");
  const exportFile=page.waitForEvent("download");
  await editor.getByRole("button",{name:"导出 JPG"}).click();
  const jpg=await exportFile;
  expect(jpg.suggestedFilename()).toBe("主视觉-第 2 页.jpg");
  const stream=await jpg.createReadStream();
  const chunks=[];for await(const chunk of stream!)chunks.push(chunk);
  expect([...Buffer.concat(chunks).subarray(0,3)]).toEqual([255,216,255]);

  const saving=page.waitForEvent("download");
  await editor.getByRole("button",{name:"保存草稿"}).click();
  const draft=await (await saving).path();
  await page.reload();await page.getByRole("button",{name:"设计画布",exact:true}).click();
  await editor.locator('input[accept=".json"]').setInputFiles(draft);
  await expect(editor.getByLabel("页面",{exact:true})).toHaveValue("1");
  await expect(editor.locator("canvas")).toHaveAttribute("width","1080");
  await editor.getByLabel("页面",{exact:true}).selectOption("0");
  await editor.getByRole("button",{name:"主标题",exact:true}).click();
  await expect(editor.getByLabel("文字效果")).toHaveValue("outline");
  await expect(editor.getByRole("button",{name:"下划线",exact:true})).toHaveAttribute("aria-pressed","true");
  expect(await editor.evaluate(element=>element.scrollWidth<=window.innerWidth)).toBe(true);
  await page.screenshot({path:testInfo.outputPath("设计画布.png")});
});

test("离线浏览生图、改图、等比放大与分层新手指引", async ({ page }, testInfo) => {
  const { state } = await install(page, 0, true);
  await page.goto("/ai-images");
  await expect(page.getByRole("status").filter({ hasText: "工作机离线" })).toHaveAttribute("data-tone", "offline");
  const trigger = page.getByRole("button", { name: "新手指引" });
  const prompt = page.getByLabel("图片描述");
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize()!.width);
  await prompt.fill("保留我正在写的活动主视觉需求");
  await trigger.click();
  const guide = page.getByRole("dialog", { name: "AI 生图与分层新手指引" });
  const titles = [
    "把活动需求写清楚", "选模型和画幅", "核对设计方案再生成", "在任务队列查看进度", "在图库找回并复用成图",
    "用参考图修改指定内容", "用等比放大提高像素尺寸", "选原图和需要的拆层数", "下载 PSD 并检查图层",
  ];
  const anchors = ["prompt", "settings", "generate-actions", "queue", "gallery", "EDIT", "UPSCALE", "SPLIT", "gallery"];
  for (const [index, title] of titles.entries()) {
    await expect(guide.getByRole("heading", { name: title, exact: true })).toBeVisible();
    await expect(guide.getByText(`第 ${index + 1} 步 / 共 ${titles.length} 步`)).toBeVisible();
    // 高亮必须罩住当前控件，卡片不能挡住它，也不能超出手机视口。
    await expect.poll(async () => {
      const [target, cutout, panel] = await Promise.all([
        page.locator(`[data-ai-guide="${anchors[index]}"]`).boundingBox(),
        guide.locator(".guide-spotlight").boundingBox(),
        guide.locator(".guide-panel").boundingBox(),
      ]);
      if (!target || !cutout || !panel) return false;
      const viewport = page.viewportSize()!;
      return Math.abs(cutout.x - target.x) <= 6 && Math.abs(cutout.y - target.y) <= 6
        && cutout.width >= target.width && cutout.height >= target.height
        && panel.x >= 10 && panel.y >= 10 && panel.x + panel.width <= viewport.width - 10
        && panel.y + panel.height <= viewport.height - 10
        && (panel.x >= cutout.x + cutout.width || panel.x + panel.width <= cutout.x
          || panel.y >= cutout.y + cutout.height || panel.y + panel.height <= cutout.y);
    }).toBe(true);
    const images = guide.locator("img");
    await expect(images.first()).toBeVisible();
    await expect.poll(() => images.evaluateAll(items => items.every(item => (item as HTMLImageElement).naturalWidth > 0))).toBe(true);
    if (index === 3) await expect(guide.getByRole("progressbar", { name: "示例采样进度" })).toBeVisible();
    if (index === 5) {
      await expect(images).toHaveCount(2);
      await page.screenshot({ path: testInfo.outputPath("guide-reference-edit.png") });
    }
    if (index === 8) await page.screenshot({ path: testInfo.outputPath("guide-psd.png") });
    await guide.getByRole("button", { name: index === 8 ? "完成指引" : "下一步" }).click();
  }
  await expect(guide).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(prompt).toHaveValue("保留我正在写的活动主视觉需求");
  expect(state.submissions).toEqual([]);

  await page.getByRole("button", { name: "参考图改图", exact: true }).click();
  await page.getByLabel("改图说明").fill("只改底部光轨");
  await trigger.click();
  await expect(guide.getByRole("heading", { name: titles[0] })).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(guide.getByRole("heading", { name: titles[1] })).toBeVisible();
  await guide.getByRole("button", { name: "上一步" }).click();
  await expect(guide.getByRole("heading", { name: titles[0] })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(guide).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(page.getByLabel("改图说明")).toHaveValue("只改底部光轨");
});

/** 切换原生分辨率不同的模型时须重置不兼容的画幅，任务可从图库确认所选模型。 */
test("从生图选择 Qwen 原生 2K 并记录模型", async ({ page }) => {
  const { state, gallery } = await install(page, 1, true);
  await page.goto("/ai-images");
  const model = page.getByLabel("生成模型");
  await expect(model).toHaveValue("QWEN_IMAGE_2_1");
  await model.selectOption("H3");
  await page.getByLabel("清晰度").selectOption("16");
  await page.getByLabel("画幅", { exact: true }).selectOption("CUSTOM");
  await model.selectOption("QWEN_IMAGE_2_1");
  await expect(page.getByLabel("画幅", { exact: true })).toHaveValue("LANDSCAPE");
  await expect(page.getByLabel("清晰度")).toHaveCount(0);
  await expect(page.getByText("原生 2K，成图后可等比放大。")).toBeVisible();
  await page.getByLabel("图片描述").fill("秋日创意市集");
  await page.getByRole("button", { name: "原样生成" }).click();
  await expect.poll(() => state.submissions.length).toBe(1);
  expect(state.submissions[0]).toMatch(/name="model"\r\n\r\nQWEN_IMAGE_2_1/);
  expect(state.submissions[0]).toMatch(/name="megapixels"\r\n\r\n4/);
  Object.assign(gallery[0]!, { model: "QWEN_IMAGE_2_1" });
  await page.getByRole("button", { name: "我的成图", exact: true }).click();
  await page.getByRole("button", { name: "搜索", exact: true }).click();
  await expect(page.getByRole("listitem").getByText("Qwen-Image-2.1 Turbo", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "参考图改图", exact: true }).click();
  const editModel = page.getByLabel("改图模型");
  await expect(editModel).toHaveValue("QWEN_IMAGE_2_1");
  await expect(page.getByLabel("画幅", { exact: true })).toHaveValue("ORIGINAL");
  await page.getByRole("button", { name: "从我的成图选择", exact: true }).click();
  await page.getByRole("button", { name: "选择 培训稿 1", exact: true }).click();
  await page.getByLabel("改图说明").fill("把光轨改为暖金色");
  await page.getByRole("region", { name: "创作" }).locator("form button[type=submit]").click();
  await expect.poll(() => state.submissions.length).toBe(2);
  expect(state.submissions[1]).toMatch(/name="model"\r\n\r\nQWEN_IMAGE_2_1/);
  expect(state.submissions[1]).toMatch(/name="format"\r\n\r\nORIGINAL/);
  await editModel.selectOption("H3");
  await expect(page.getByLabel("清晰度")).toHaveValue("16");
});

/** 已提交提示只跟随本次任务，后台其他等候任务不能让提示卡在失败结果上方。 */
test("本次任务失败后隐藏提交提示", async ({ page }) => {
  const { state, existing } = await install(page, 1);
  await page.clock.install();
  await page.goto("/ai-images");
  await page.getByLabel("图片描述").fill("活动预览图");
  await page.getByRole("button", { name: "原样生成" }).click();
  await expect(page.getByText("任务已入队。", { exact: true })).toBeVisible();
  state.jobs = [
    { ...existing, status: "FAILED", failure: "WORKER_FAILED" },
    { ...existing, id: "queued-other", status: "QUEUED", prompt: "另一项任务" },
  ];
  await page.clock.runFor(5000);
  await expect(page.getByText("处理失败", { exact: true })).toBeVisible();
  await expect(page.getByText("另一项任务", { exact: true })).toBeVisible();
  await expect(page.getByText(/任务已入队|已提交任务/)).toHaveCount(0);
});

test("在成图预览确认或取消删除", async ({ page }) => {
  const { gallery } = await install(page, 1);
  await page.goto("/ai-images");
  const card = page.getByRole("button", { name: "预览 培训稿 1", exact: true });
  await card.click();
  const preview = page.getByRole("dialog", { name: "成图预览" });
  await preview.getByRole("button", { name: "删除图片", exact: true }).click();
  const confirmation = page.locator(".el-message-box");
  await confirmation.getByRole("button", { name: "取消", exact: true }).click();
  await expect(preview).toBeVisible();
  expect(gallery).toHaveLength(1);
  await preview.getByRole("button", { name: "删除图片", exact: true }).click();
  await confirmation.getByRole("button", { name: "删除图片", exact: true }).click();
  await expect(preview).toBeHidden();
  await expect(card).toHaveCount(0);
  await expect(page.getByText("暂无成图。", { exact: false })).toBeVisible();
  expect(gallery).toHaveLength(0);
});

test("员工提交任务，队列显示真实进度，整理后显示成图并复用拆层", async ({ page }, testInfo) => {
  const { state, existing, gallery } = await install(page);
  await page.clock.install();
  await page.goto("/ai-images");
  await expect(page.getByRole("heading", { name: "AI 生图与分层" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "工作机离线" })).toHaveAttribute("data-tone", "offline");
  await expect(page.getByText("暂无成图。", { exact: false })).toBeVisible();
  if (testInfo.project.name === "chromium") {
    const race = page.getByRole("link", { name: "赛事大屏", exact: true });
    await expect(race.locator("../..").locator("xpath=following-sibling::*[1]").getByRole("link")).toHaveText("AI 生图与分层");
  }

  await page.getByLabel("图片描述").fill("培训会主视觉");
  const optimize = page.getByRole("button", { name: "优化并生成", exact: true });
  await optimize.click();
  await expect(page.getByRole("alert")).toHaveText("暂时无法提交");
  await optimize.click();
  await expect(page.getByText("任务已入队。")).toBeVisible();
  expect(state.submissions[0]).toContain("LANDSCAPE");
  expect(state.submissions[0]).toContain('name="optimizePrompt"');

  state.online = true;
  state.jobs = [{ ...existing, status: "RUNNING" }];
  await page.clock.runFor(5000);
  await expect(page.getByRole("status").filter({ hasText: "工作机在线" })).toHaveAttribute("data-tone", "online");
  const progress = page.getByRole("progressbar", { name: "模型采样进度" });
  await expect(progress).toHaveAttribute("aria-valuetext", "等待模型进度");
  state.jobs = [{ ...existing, status: "RUNNING", samplingPercent: 50 }];
  await page.clock.runFor(5000);
  await expect(progress).toHaveAttribute("aria-valuenow", "50");
  await expect(page.getByText("50%", { exact: true })).toBeVisible();
  state.jobs = [{ ...existing, status: "RUNNING", samplingPercent: 100 }];
  await page.clock.runFor(5000);
  await expect(progress).toHaveAttribute("aria-valuetext", "正在整理结果");
  await expect(page.getByText("100%", { exact: true })).toHaveCount(0);
  state.jobs = [existing];
  gallery.push(existing);
  await page.clock.runFor(5000);
  await expect(page.getByAltText("本次任务成图")).toBeVisible();
  await page.getByRole("button", { name: "查看成图" }).click();
  await expect(page.getByRole("button", { name: "下载 PNG" })).toBeVisible();
  await page.getByRole("button", { name: "拆分此图" }).click();
  await expect(page.getByAltText("已选参考图")).toBeVisible();
  await page.getByLabel("图层数").selectOption("6");
  await page.getByRole("region", { name: "创作" }).locator("form button[type=submit]").click();
  await expect.poll(() => state.submissions.length).toBe(2);
  expect(state.submissions[1]).toMatch(/name="layers"\r\n\r\n6/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("图库翻到 30 条以外，保留筛选并能收藏、归档和选择参考图", async ({ page }) => {
  await install(page, 32);
  await page.goto("/ai-images");
  const next = page.getByRole("button", { name: "下一页" });
  for (let i = 0; i < 3; i++) await next.click();
  await expect(page.getByText("第 4 页")).toBeVisible();
  const card = page.getByRole("button", { name: "预览 早期计时卡片" });
  await card.click();
  const preview = page.getByRole("dialog", { name: "成图预览" });
  await expect(preview.getByAltText("AI 任务生成预览")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(preview).toBeHidden();
  await expect(page.getByText("第 4 页")).toBeVisible();
  await page.getByRole("listitem").filter({ has: card }).getByRole("button", { name: "收藏图片" }).click();
  await page.getByRole("button", { name: "仅看收藏" }).click();
  await expect(page.getByRole("button", { name: "取消收藏" })).toBeVisible();
  await page.getByLabel("搜索提示词").fill("计时卡片");
  await page.getByRole("button", { name: "搜索", exact: true }).click();
  await page.getByLabel("任务类型", { exact: true }).selectOption("GENERATE");
  await page.getByLabel("生成日期").fill("2026-11-24");
  await card.click();
  await preview.getByRole("button", { name: "存入项目资料" }).click();
  const archive = page.getByRole("dialog", { name: "存入项目资料" });
  await archive.getByLabel("目标项目").selectOption("project-fixture");
  await archive.getByLabel("资料名称").fill("计时卡定稿");
  await archive.getByRole("button", { name: "确认存入项目资料" }).click();
  await expect(page.getByRole("link", { name: "打开项目资料" })).toHaveAttribute("href", "/materials/project-fixture/material-fixture");
  await page.getByRole("button", { name: "参考图改图", exact: true }).click();
  await page.getByRole("button", { name: "从我的成图选择" }).click();
  await page.getByRole("button", { name: "选择 早期计时卡片" }).click();
  await expect(page.getByLabel("画幅", { exact: true })).toHaveValue("ORIGINAL");
  await expect(page.getByAltText("已选参考图")).toBeVisible();
});

test("上传计时卡片后可提交精确选区、自定义尺寸和 4 倍等比放大", async ({ page }) => {
  const { state } = await install(page, 1);
  await page.goto("/ai-images");
  await page.getByRole("button", { name: "参考图改图", exact: true }).click();
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 310;
    canvas.height = 237;
    const context = canvas.getContext("2d")!;
    context.fillText("03:00", 20, 28);
    const data = canvas.toDataURL();
    return data.slice(data.indexOf(",") + 1);
  });
  const file = { name: "timer.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") };
  await page.getByLabel("上传参考图片").setInputFiles(file);
  await page.getByLabel("改图说明").fill("修改计时区的背景颜色");
  await page.getByLabel("提示词扩写").check();
  await page.getByLabel("局部改图").check();
  await expect(page.getByAltText("局部改图原图")).toBeVisible();
  await page.getByLabel("左", { exact: true }).fill("20");
  await page.getByLabel("左", { exact: true }).press("Tab");
  const submit = page.getByRole("region", { name: "创作" }).locator("form button[type=submit]");
  await submit.click();
  await expect.poll(() => state.submissions.length).toBe(1);
  expect(state.submissions[0]).toMatch(/name="cropX"\r\n\r\n20/);
  expect(state.submissions[0]).toMatch(/name="expandPrompt"\r\n\r\ntrue/);

  await page.getByRole("button", { name: "参考图改图", exact: true }).first().click();
  await page.getByLabel("上传参考图片").setInputFiles(file);
  await page.getByLabel("画幅", { exact: true }).selectOption("CUSTOM");
  await page.getByLabel("宽度（像素）").fill("1240");
  await page.getByLabel("高度（像素）").fill("948");
  await submit.click();
  await expect.poll(() => state.submissions.length).toBe(2);
  expect(state.submissions[1]).toMatch(/name="height"\r\n\r\n948/);

  await page.getByRole("button", { name: "等比放大", exact: true }).click();
  await page.getByLabel("上传参考图片").setInputFiles(file);
  await page.getByLabel("放大倍数").selectOption("4");
  await submit.click();
  await expect.poll(() => state.submissions.length).toBe(3);
  expect(state.submissions[2]).toMatch(/name="scale"\r\n\r\n4/);
});

/** 设计批注只随助手请求发送，员工可以审核和单独更改实际排版文字。 */
test("生成设计方案携带参考案例，确认可单独修改排版文字", async ({ page }) => {
  const { state } = await install(page, 1, true);
  await page.clock.install();
  let ready = false;
  await page.route("**/api/v1/ai-images/plans", route => {
    expect(route.request().postData()).toContain("企业服务月");
    expect(route.request().postData()).toContain("右侧放低对比度建筑线稿");
    return route.fulfill({ status: 202, json: { code: "OK", data: "draft-fixture" } });
  });
  await page.route("**/api/v1/ai-images/plans/draft-fixture", route => route.fulfill({
    json: { code: "OK", data: ready ? { status: "PLANNED", text: "深蓝背景，使用暖橙轮廓光。", copy: "企业服务月" } : { status: "QUEUED" } },
  }));
  await page.goto("/ai-images");
  const description = page.getByLabel("图片描述");
  await expect(description).toHaveAttribute("placeholder", /主标题[\s\S]+副标题[\s\S]+活动日期[\s\S]+举办地点/);
  await description.fill("做一张主视觉，主题是企业服务月。");
  await page.getByLabel("生成模型").selectOption("QWEN_IMAGE_2_1");
  await page.getByLabel("参考案例批注（选填）").fill("右侧放低对比度建筑线稿");
  await page.getByRole("button", { name: "生成设计方案" }).click();
  await expect(page.getByText("方案已入队，等待工作机…")).toBeVisible();
  ready = true;
  await page.clock.runFor(2500);
  await expect(page.getByLabel("画面方案")).toHaveValue("深蓝背景，使用暖橙轮廓光。");
  await expect(page.getByLabel("要排在图上的文字")).toHaveValue("企业服务月");
  await page.getByLabel("画面方案").fill("标题放中间，深蓝背景。");
  await page.getByLabel("要排在图上的文字").fill("");
  await page.getByRole("button", { name: "按此方案生成" }).click();
  await expect.poll(() => state.submissions.length).toBe(1);
  expect(state.submissions[0]).toContain("标题放中间");
  expect(state.submissions[0]).toContain('name="approvedCopy"');
  expect(state.submissions[0]).toContain("draft-fixture");
  expect(state.submissions[0]).toContain("右侧放低对比度建筑线稿");
  await page.getByRole("button", { name: "原样生成" }).click();
  await expect.poll(() => state.submissions.length).toBe(2);
  expect(state.submissions[1]).not.toContain('name="optimizePrompt"');
  expect(state.submissions[1]).not.toContain('name="approvedCopy"');
  expect(state.submissions[1]).not.toContain('name="referenceNotes"');
});
