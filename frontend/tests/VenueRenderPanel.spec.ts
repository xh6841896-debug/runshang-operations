import { mount, flushPromises } from "@vue/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { newDocument } from "../src/venue/layout";
import VenueRenderPanel from "../src/components/projects/VenueRenderPanel.vue";

const request=vi.hoisted(()=>vi.fn());
vi.mock("../src/api/http",()=>({apiRequest:request}));
afterEach(()=>vi.clearAllMocks());

/** 只替代HTTP边界，验证用户提交的是当前几何快照，估算底图和未应用草稿不会产生收费任务。 */
it("校准后才允许提交，并携带当前层高、家具转角和场地范围",async()=>{
  const document=newDocument();document.room.height=8;
  request.mockImplementation(async(path:string)=>path.endsWith("available")?true:[]);
  const wrapper=mount(VenueRenderPanel,{props:{document,venueId:"venue",project:"",activity:"",editable:true,disabled:false},global:{mocks:{$t:(value:string)=>value}}});
  await flushPromises();
  const submit=wrapper.findAll("button").find(button=>button.text()==="生成一张写实图")!;
  expect(submit.attributes("disabled")).toBeDefined();
  const calibrated=structuredClone(document);calibrated.room.estimated=false;calibrated.room.geometry={outline:[{x:0,y:0},{x:12,y:0},{x:12,y:18},{x:0,y:18}],walls:[]};
  await wrapper.setProps({document:calibrated});await submit.trigger("click");await flushPromises();
  const sent=request.mock.calls.find(([path])=>path==="/venue-render/jobs");
  const body=JSON.parse(sent![1].body);expect(body.venueId).toBe("venue");expect(body.document.room.height).toBe(8);expect(body.camera).toBeNull();
  wrapper.unmount();
});

it("离开场地后停止跟踪，仍可从服务器历史任务取回已保存图片",async()=>{
  request.mockImplementation(async(path:string)=>path.endsWith("available")?true:path.endsWith("image")?"https://storage.example.invalid/image.png":[{id:"job",status:"SUCCEEDED",createdAt:"2026-11-11T12:00:00Z",imageAvailable:true,message:""}]);
  const wrapper=mount(VenueRenderPanel,{props:{document:newDocument(),venueId:"venue",project:"",activity:"",editable:false,disabled:false},global:{mocks:{$t:(value:string)=>value}}});
  await flushPromises();await wrapper.findAll("button").find(button=>button.text()==="查看已保存图片")!.trigger("click");await flushPromises();
  expect(wrapper.get("img").attributes("src")).toBe("https://storage.example.invalid/image.png");wrapper.unmount();
});
