import { flushPromises, mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import UploadQueue from "../src/components/files/UploadQueue.vue";
import { expandHistoricalFiles } from "../src/files/historical-import";
import { zipSync } from "fflate";

/** 验证队列真实提交边界、部分失败重试和解包限制，不以进度100%代替服务端保存结果。 */
describe("统一上传与历史解包", () => {
  it('按格式使用 200 MB PPTX 策略，说明直接显示且无需展开三角形',async()=>{
    const upload=vi.fn().mockResolvedValue({id:'saved'}),pptx=new File([new Uint8Array(2048)],'课件.pptx'),tooLarge=new File(['small-fixture'],'超限.pptx');
    // 超限元数据应在读取字节前拒绝，避免测试分配超大数组；不代替真实扫描与网络验收。
    Object.defineProperty(tooLarge,'size',{value:200*1024**2+1});
    const wrapper=mount(UploadQueue,{props:{policy:{available:true,maxBytes:1024,extensionMaxBytes:{pptx:200*1024**2},extensions:['pptx','pdf']},upload}});
    await choose(wrapper,[pptx,new File([new Uint8Array(2048)],'普通.pdf'),tooLarge]);
    expect(wrapper.find('details').exists()).toBe(false);expect(wrapper.get('[role="note"]').text()).toContain('200 MB');
    await wrapper.get('.upload-queue > button.primary-action').trigger('click');await flushPromises();expect(upload).toHaveBeenCalledOnce();expect(upload.mock.calls[0]?.[0].file.name).toBe('课件.pptx');wrapper.unmount();
  });
  const policy={available:true,maxBytes:1024,extensions:["pdf","zip","rar"]};
  async function choose(wrapper:any,files:File[]) {const input=wrapper.get('input[aria-label="选择上传文件"]');Object.defineProperty(input.element,"files",{configurable:true,value:files});await input.trigger("change");await vi.waitFor(()=>expect(wrapper.text()).not.toContain("正在读取文件与检查重复"));}
  it("先取得部署的格式名单再允许选择，不短暂展示其他格式",async()=>{
    const wrapper=mount(UploadQueue,{props:{upload:vi.fn()}});
    const picker=wrapper.get('input[type=file]');
    expect(picker.attributes('disabled')).toBeDefined();expect(picker.attributes('accept')).toBeUndefined();
    await wrapper.setProps({policy:{...policy,extensions:['doc','txt']}});
    expect(picker.attributes('disabled')).toBeUndefined();expect(picker.attributes('accept')).toBe('.doc,.txt');
    wrapper.unmount();
  });
  it("服务未启用时可预览选择但禁止保存",async()=>{const upload=vi.fn();const wrapper=mount(UploadQueue,{props:{policy:{...policy,available:false},upload}});await choose(wrapper,[new File(["%PDF-x"],"a.pdf")]);expect(wrapper.text()).toContain("当前不能保存");expect(wrapper.get('.upload-queue > button.primary-action').attributes('disabled')).toBeDefined();await wrapper.get('.upload-queue > button.primary-action').trigger('click');expect(upload).not.toHaveBeenCalled();wrapper.unmount();});
  it("单份文件读取失败时具名显示，前后文件仍能保存",async()=>{
    const unreadable=new File(["%PDF-x"],"无法读取.pdf");
    // 模拟批次中途遇到失效的本地文件；后续文件仍应进入队列。
    Object.defineProperty(unreadable,"arrayBuffer",{value:vi.fn().mockRejectedValue(new DOMException("read failed","NotReadableError"))});
    const upload=vi.fn().mockResolvedValue("saved");
    const wrapper=mount(UploadQueue,{props:{policy,upload}});
    await choose(wrapper,[new File(["%PDF-a"],"前一份.pdf"),unreadable,new File(["%PDF-b"],"后一份.pdf")]);
    const rows=wrapper.findAll("li");
    expect(rows.map(row=>row.get("strong").text())).toEqual(["前一份.pdf","无法读取.pdf","后一份.pdf"]);
    expect(rows[1]!.get('[role="alert"]').text()).toContain("文件读取失败");
    await wrapper.get('.upload-queue > button.primary-action').trigger("click");
    await flushPromises();
    expect(upload.mock.calls.map(([entry])=>entry.file.name)).toEqual(["前一份.pdf","后一份.pdf"]);
    wrapper.unmount();
  });
  it("失败只重试该文件，已保存文件不重复提交，传输完成仍等待扫描",async()=>{
    let finish!:(value:unknown)=>void;const upload=vi.fn().mockImplementationOnce(async (_row,progress)=>{progress(100);return new Promise(resolve=>finish=resolve);}).mockRejectedValueOnce(new Error("扫描不可用，文件未保存")).mockResolvedValueOnce("saved-b");
    const wrapper=mount(UploadQueue,{props:{policy,upload}});await choose(wrapper,[new File(["%PDF-a"],"a.pdf"),new File(["%PDF-b"],"b.pdf")]);await wrapper.get('.upload-queue > button.primary-action').trigger('click');await flushPromises();expect(wrapper.text()).toContain("正在扫描并保存");expect(wrapper.text()).not.toContain("已保存");finish("saved-a");await flushPromises();expect(wrapper.text()).toContain("扫描不可用");await wrapper.findAll('button').find(button=>button.text()==='重试')!.trigger('click');await flushPromises();expect(upload.mock.calls.map(args=>args[0].file.name)).toEqual(["a.pdf","b.pdf","b.pdf"]);expect(wrapper.findAll('li').map(row=>row.text())).toEqual(expect.arrayContaining([expect.stringContaining('已保存')]));wrapper.unmount();
  });
  // 超限项说明真实上限，普通上传与归档的格式拒绝包含具体扩展名。
  it("本队列按路径与内容去重，拒绝脚本和超限文件",async()=>{const wrapper=mount(UploadQueue,{props:{policy,upload:vi.fn()}});const file=new File(["%PDF-a"],"a.pdf");await choose(wrapper,[file,file,new File(["run"],"x.exe"),new File([new Uint8Array(2048)],"big.pdf")]);expect(wrapper.text()).toContain("重复，已跳过");expect(wrapper.text()).toContain("当前不支持此格式（.exe）");expect(wrapper.text()).toContain("文件超过 1 KB 的上传上限");wrapper.unmount();});
  it("ZIP 展开保留原路径，RAR 保留原包，拒绝目录穿越和解压炸弹",async()=>{
    const zip=new File([zipSync({"2020/企业/材料.pdf":new TextEncoder().encode('%PDF-ok')})],"历史.zip");const rar=new File(["Rar!"],"old.rar");const rows=await expandHistoricalFiles([zip,rar]);expect(rows.map(row=>row.path)).toEqual(["历史.zip/2020/企业/材料.pdf","old.rar"]);
    await expect(expandHistoricalFiles([new File([zipSync({"../outside.pdf":new Uint8Array([1])})],"bad.zip")])).rejects.toThrow("无效路径");
    await expect(expandHistoricalFiles([new File([zipSync({"big.pdf":new Uint8Array(50000)})],"bomb.zip")])).rejects.toThrow("比例");
  });
});
