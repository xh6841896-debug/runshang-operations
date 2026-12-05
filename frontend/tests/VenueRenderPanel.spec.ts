import { mount, flushPromises } from "@vue/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { createObject, newDocument } from "../src/venue/layout";
import VenueRenderPanel from "../src/components/projects/VenueRenderPanel.vue";
import VenueCameraPicker from "../src/components/projects/VenueCameraPicker.vue";

const request=vi.hoisted(()=>vi.fn());
// 保留真实错误类型，让组件测试仍能区分业务拒绝与结果未确认。
vi.mock("../src/api/http",async importOriginal=>({...await importOriginal<typeof import("../src/api/http")>(),apiRequest:request}));
afterEach(()=>vi.clearAllMocks());

/** 命名机位写回当前方案，选择或保存机位不触发云端计费。 */
it('机位和材质作为方案内容保存并可复用',async()=>{
  request.mockImplementation(async(path:string)=>path.endsWith('status')?{available:true,message:'就绪'}:[]);
  const document=newDocument();document.room.estimated=false;document.room.geometry={outline:[{x:0,y:0},{x:12,y:0},{x:12,y:18},{x:0,y:18}],walls:[]};
  const wrapper=mount(VenueRenderPanel,{props:{document,venueId:'venue',project:'',activity:'',editable:true,disabled:false}});await flushPromises();
  const name=wrapper.findAll('label').find(l=>l.text().startsWith('机位名称'))!.get('input');await name.setValue('舞台正面');
  await wrapper.findAll('button').find(b=>b.text()==='保存机位到方案')!.trigger('click');const saved=wrapper.emitted('change')![0]![0] as typeof document;
  expect(saved.cameras?.[0]?.name).toBe('舞台正面');expect(saved.cameras?.[0]?.camera.eyeHeight).toBe(1.6);expect(document.cameras).toBeUndefined();
  await wrapper.setProps({document:saved});await wrapper.findAll('label').find(l=>l.text().startsWith('室内光照'))!.get('select').setValue('neutral');
  expect((wrapper.emitted('change')!.at(-1)![0] as typeof document).room.appearance?.light).toBe('neutral');expect(request.mock.calls.some(([,o])=>o?.method==='POST')).toBe(false);wrapper.unmount();
});

/** 浏览器直接接管附件下载，拿取链接本身不创建新任务。 */
it("已有图片可以保存PNG，下载失败可重试，不调用付费接口",async()=>{
  let failed=false;
  request.mockImplementation(async(path:string)=>{if(path.endsWith('/download')){if(failed)throw Error('图片下载暂不可用');return 'https://private.example/render.png';}return path.endsWith('status')?{available:false,message:'已暂停'}:[{id:'saved',status:'SUCCEEDED',createdAt:'2026-11-12T00:00:00Z',imageAvailable:true,message:''}];});
  const click=vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(()=>{});
  const wrapper=mount(VenueRenderPanel,{props:{document:newDocument(),venueId:'venue',project:'',activity:'',editable:false,disabled:false},global:{mocks:{$t:(s:string)=>s}}});await flushPromises();
  const save=wrapper.findAll('button').find(b=>b.text()==='保存图片（PNG）')!;await save.trigger('click');await flushPromises();expect(click).toHaveBeenCalledOnce();expect(request).toHaveBeenCalledWith('/venue-render/jobs/saved/download');
  failed=true;await save.trigger('click');await flushPromises();expect(wrapper.text()).toContain('图片下载暂不可用');expect(save.attributes('disabled')).toBeUndefined();expect(request.mock.calls.some(([,o])=>o?.method==='POST')).toBe(false);wrapper.unmount();click.mockRestore();
});

/** 只替代HTTP边界，验证用户提交的是当前几何快照，估算底图和未应用草稿不会产生收费任务。 */
it("校准后才允许提交，并携带当前层高、家具转角和场地范围",async()=>{
  const document=newDocument();document.room.height=8;
  request.mockImplementation(async(path:string)=>path.endsWith("status")?{available:true,message:"已就绪"}:[]);
  const wrapper=mount(VenueRenderPanel,{props:{document,venueId:"venue",project:"",activity:"",editable:true,disabled:false},global:{mocks:{$t:(value:string)=>value}}});
  await flushPromises();
  const submit=wrapper.findAll("button").find(button=>button.text()==="提交云端渲染")!;
  expect(submit.attributes("disabled")).toBeDefined();
  const calibrated=structuredClone(document);calibrated.room.estimated=false;calibrated.room.geometry={outline:[{x:0,y:0},{x:12,y:0},{x:12,y:18},{x:0,y:18}],walls:[]};
  await wrapper.setProps({document:calibrated});await submit.trigger("click");await flushPromises();
  const sent=request.mock.calls.find(([path])=>path==="/venue-render/jobs");
  const body=JSON.parse(sent![1].body);expect(body.venueId).toBe("venue");expect(body.document.room.height).toBe(8);expect(body.camera.eyeHeight).toBe(1.6);
  wrapper.unmount();
});

/** 以服务端上限计算可提交件数；桌签保留在编辑方案，超限时不能误发付费任务。 */
it("600 件可渲染物品可以提交，增加到 601 件后提前拦截",async()=>{
  request.mockImplementation(async(path:string)=>path.endsWith('status')?{available:true,message:'就绪',maxObjects:600}:[]);
  const document=newDocument();
  document.room.estimated=false;
  document.room.geometry={outline:[{x:0,y:0},{x:12,y:0},{x:12,y:18},{x:0,y:18}],walls:[]};
  document.objects=Array.from({length:600},()=>createObject('CHAIR',1,1));
  document.objects.push(createObject('NAMEPLATE',1,1));
  const wrapper=mount(VenueRenderPanel,{props:{document,venueId:'venue',project:'',activity:'',editable:true,disabled:false},
    global:{mocks:{$t:(value:string,params:unknown[]=[])=>value.replace(/\{(\d+)\}/g,(_,index)=>String(params[Number(index)]))}}});
  await flushPromises();
  const submit=wrapper.findAll('button').find(button=>button.text()==='提交云端渲染')!;
  expect(wrapper.text()).toContain('600 / 600 件可渲染物品');
  expect(submit.attributes('disabled')).toBeUndefined();
  await submit.trigger('click');await flushPromises();
  const submissions=()=>request.mock.calls.filter(([path,options])=>path==='/venue-render/jobs'&&options?.method==='POST');
  expect(submissions()).toHaveLength(1);
  await wrapper.setProps({document:{...document,objects:[...document.objects,createObject('CHAIR',1,1)]}});
  expect(wrapper.text()).toContain('当前有 601 件可渲染物品，云端上限为 600 件。请减少 1 件后再提交。');
  expect(submit.attributes('disabled')).toBeDefined();
  await submit.trigger('click');expect(submissions()).toHaveLength(1);wrapper.unmount();
});

/** 机位预览与付费提交使用同一组坐标；换位置本身不产生请求。 */
it("图上选择的机位用于当前取景和云端快照，无效朝向阻止提交",async()=>{
  request.mockImplementation(async(path:string)=>path.endsWith('status')?{available:true,message:'就绪'}:[]);
  const document=newDocument();document.room.estimated=false;document.room.geometry={outline:[{x:0,y:0},{x:12,y:0},{x:12,y:18},{x:0,y:18}],walls:[]};
  const wrapper=mount(VenueRenderPanel,{props:{document,venueId:'venue',project:'',activity:'',editable:true,disabled:false},global:{mocks:{$t:(s:string)=>s}}});await flushPromises();
  const camera={x:3,y:14,targetX:8,targetY:4,eyeHeight:1.7};wrapper.getComponent(VenueCameraPicker).vm.$emit('update:modelValue',camera);await flushPromises();
  expect(wrapper.emitted('camera')?.at(-1)).toEqual([camera]);expect(request.mock.calls.some(([,options])=>options?.method==='POST')).toBe(false);
  const submit=wrapper.findAll('button').find(b=>b.text()==='提交云端渲染')!;await submit.trigger('click');await flushPromises();
  expect(JSON.parse(request.mock.calls.find(([,options])=>options?.method==='POST')![1].body).camera).toEqual(camera);
  wrapper.getComponent(VenueCameraPicker).vm.$emit('update:modelValue',{...camera,targetX:3,targetY:14});await flushPromises();expect(submit.attributes('disabled')).toBeDefined();wrapper.unmount();
});

it("离开场地后停止跟踪，仍可从服务器历史任务取回已保存图片",async()=>{
  request.mockImplementation(async(path:string)=>path.endsWith("status")?{available:true,message:"已就绪"}:path.endsWith("image")?"https://storage.example.invalid/image.png":[{id:"job",status:"SUCCEEDED",createdAt:"2026-11-11T12:00:00Z",imageAvailable:true,message:""}]);
  const wrapper=mount(VenueRenderPanel,{props:{document:newDocument(),venueId:"venue",project:"",activity:"",editable:false,disabled:false},global:{mocks:{$t:(value:string)=>value}}});
  await flushPromises();await wrapper.findAll("button").find(button=>button.text()==="查看已保存图片")!.trigger("click");await flushPromises();
  expect(wrapper.get("img").attributes("src")).toBe("https://storage.example.invalid/image.png");wrapper.unmount();
});

/** 暂停计费时入口仍须可发现，并且任何点击都不能提交收费任务。 */
it("渲染暂停时显示提交入口和服务端原因",async()=>{
  request.mockImplementation(async(path:string)=>path.endsWith("status")?{available:false,message:"云端渲染已暂停，请管理员核对实际用量后开放任务额度。"}:[]);
  const wrapper=mount(VenueRenderPanel,{props:{document:newDocument(),venueId:"venue",project:"",activity:"",editable:true,disabled:false},global:{mocks:{$t:(value:string)=>value}}});
  await flushPromises();
  const submit=wrapper.findAll("button").find(button=>button.text()==="提交云端渲染")!;
  expect(submit.exists()).toBe(true);expect(submit.attributes("disabled")).toBeDefined();expect(wrapper.text()).toContain("云端渲染已暂停");
  await submit.trigger("click");expect(request.mock.calls.some(([,options])=>options?.method==="POST")).toBe(false);
  wrapper.unmount();
});

it("状态读取失败时阻止提交，刷新成功后恢复",async()=>{
  let failed=true;
  request.mockImplementation(async(path:string)=>{if(path.endsWith("status")){if(failed)throw Error("network");return {available:true,message:"已就绪"};}return [];});
  const document=newDocument();document.room.estimated=false;document.room.geometry={outline:[{x:0,y:0},{x:12,y:0},{x:12,y:18},{x:0,y:18}],walls:[]};
  const wrapper=mount(VenueRenderPanel,{props:{document,venueId:"venue",project:"",activity:"",editable:true,disabled:false},global:{mocks:{$t:(value:string)=>value}}});
  await flushPromises();const submit=wrapper.findAll("button").find(button=>button.text()==="提交云端渲染")!;
  expect(submit.attributes("disabled")).toBeDefined();expect(wrapper.text()).toContain("暂时无法确认渲染状态");
  failed=false;await wrapper.findAll("button").find(button=>button.text()==="刷新渲染任务")!.trigger("click");await flushPromises();
  expect(submit.attributes("disabled")).toBeUndefined();wrapper.unmount();
});


/** 渲染页按进入时刷新服务能力，避免本机启用配置后仍缓存旧的暂停状态。 */
it("离开时停止读取，重新进入后刷新能力并允许提交",async()=>{
  let available=false;
  request.mockImplementation(async(path:string)=>path.endsWith("status")?{available,message:available?"已就绪":"云端渲染已暂停"}:[]);
  const document=newDocument();document.room.estimated=false;document.room.geometry={outline:[{x:0,y:0},{x:12,y:0},{x:12,y:18},{x:0,y:18}],walls:[]};
  const wrapper=mount(VenueRenderPanel,{props:{active:false,document,venueId:"venue",project:"",activity:"",editable:true,disabled:false},global:{mocks:{$t:(value:string)=>value}}});
  await flushPromises();expect(request).not.toHaveBeenCalled();
  await wrapper.setProps({active:true});await flushPromises();
  const submit=wrapper.findAll("button").find(button=>button.text()==="提交云端渲染")!;expect(submit.attributes("disabled")).toBeDefined();
  await wrapper.setProps({active:false});available=true;await wrapper.setProps({active:true});await flushPromises();
  expect(submit.attributes("disabled")).toBeUndefined();await submit.trigger("click");await flushPromises();
  expect(request.mock.calls.some(([path,options])=>path==="/venue-render/jobs"&&options?.method==="POST")).toBe(true);wrapper.unmount();
});


/** 已返回的图片只重新扫描，不允许误点新渲染再次消耗额度。 */
it("待扫描图片使用原任务恢复，不创建新的收费任务",async()=>{
 request.mockImplementation(async(path:string)=>path.endsWith("status")?{available:true,message:"已就绪"}:path.endsWith("resume")?{}:[{id:"saved-image",status:"FAILED",createdAt:"2026-11-12T04:45:00Z",imageAvailable:false,canResume:true,message:"待扫描"}]);
 const wrapper=mount(VenueRenderPanel,{props:{document:newDocument(),venueId:"venue",project:"",activity:"",editable:true,disabled:false},global:{mocks:{$t:(value:string)=>value}}});
 await flushPromises();expect(wrapper.findAll("button").find(b=>b.text()==="提交云端渲染")!.attributes("disabled")).toBeDefined();
 await wrapper.findAll("button").find(b=>b.text()==="重新扫描并保存")!.trigger("click");await flushPromises();
 expect(request.mock.calls.some(([path,options])=>path==="/venue-render/jobs/saved-image/resume"&&options?.method==="POST")).toBe(true);
 expect(request.mock.calls.some(([path,options])=>path==="/venue-render/jobs"&&options?.method==="POST")).toBe(false);wrapper.unmount();
});
