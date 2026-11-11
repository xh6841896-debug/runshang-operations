import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiRequest, uploadFile } from "../src/api/http";
import ResourceFilesDialog from "../src/components/projects/ResourceFilesDialog.vue";
vi.mock("../src/api/http",async original=>({...await original<typeof import("../src/api/http")>(),apiRequest:vi.fn(),uploadFile:vi.fn()}));
/** 资源与讲师上传共用队列，验证不可用提示、分类和服务端扫描失败的逐文件反馈。 */
describe("资源上传队列",()=>{
  // 常用分类与文件列表是不同响应契约，不能用空数组替代常用项分页对象。
  beforeEach(()=>{vi.clearAllMocks();vi.mocked(apiRequest).mockImplementation(async path=>path.startsWith('/common-text/')?{items:[],canShare:false}:path==="/resource-files/policy"?{available:true,maxBytes:1024,extensions:["pdf"]}:[]);});
  async function render(){const wrapper=mount(ResourceFilesDialog,{props:{resourceId:"r",canEdit:true,resourceKind:"LECTURER"},global:{stubs:{ElDialog:{template:"<div><slot /></div>"}}}});await flushPromises();return wrapper;}
  async function choose(wrapper:any){const input=wrapper.get('input[type="file"]');Object.defineProperty(input.element,"files",{configurable:true,value:[new File(["%PDF-a"],"课程.pdf")]});await input.trigger("change");await vi.waitFor(()=>expect(wrapper.text()).toContain("待保存"));}
  it("讲师文件按不可变上传入口提交名称和分类",async()=>{const wrapper=await render();await choose(wrapper);vi.mocked(uploadFile).mockResolvedValue("file-version");await wrapper.get('.upload-queue > button.primary-action').trigger('click');await flushPromises();expect(uploadFile).toHaveBeenCalledOnce();const body=vi.mocked(uploadFile).mock.calls[0]![1];expect(body.get('name')).toBe('课程.pdf');expect(body.get('category')).toBe('课件');expect(wrapper.emitted('updated')).toHaveLength(1);expect(wrapper.text()).toContain('已保存');wrapper.unmount();});
  it("扫描失败保留文件且提供单文件重试",async()=>{const wrapper=await render();await choose(wrapper);vi.mocked(uploadFile).mockRejectedValue(new Error('扫描不可用，未保存'));await wrapper.get('.upload-queue > button.primary-action').trigger('click');await flushPromises();expect(wrapper.get('li [role="alert"]').text()).toContain('扫描不可用');expect(wrapper.findAll('button').some(b=>b.text()==='重试')).toBe(true);expect(wrapper.emitted('updated')).toBeUndefined();wrapper.unmount();});
});
