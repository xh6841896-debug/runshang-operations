import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PrivateDocumentPreview from '../src/components/files/PrivateDocumentPreview.vue';
import { readPrivateContent } from '../src/api/http';
import { loadPdf, openOfficeDocument } from '../src/files/archive-documents';

// 替换私有网络及解码器边界，验证真实组件关闭取消、按页读取和原始文本安全展示；不代替真实浏览器预览验收。
vi.mock('../src/api/http',()=>({readPrivateContent:vi.fn()}));
vi.mock('../src/files/archive-documents',()=>({openOfficeDocument:vi.fn(),loadPdf:vi.fn(),preparePdfEngine:vi.fn(async()=>undefined)}));
describe('私有文档预览',()=>{
  beforeEach(()=>vi.clearAllMocks());
  it('正文不作为 HTML 执行，只读取当前 Office 页，关闭时释放解码器',async()=>{
    const page=vi.fn(async(index:number)=>({text:index===0?'<script>不能执行</script>':'第二页',images:[]})),close=vi.fn(async()=>{});
    vi.mocked(readPrivateContent).mockResolvedValue(new Blob(['zip']));vi.mocked(openOfficeDocument).mockResolvedValue({count:2,page,close});
    const wrapper=mount(PrivateDocumentPreview,{props:{endpoint:'/resources/r/files/f/content',name:'课件.pptx'},global:{stubs:{ElDialog:{template:'<div><slot /></div>'}}}});await flushPromises();
    expect(wrapper.get('pre').text()).toBe('<script>不能执行</script>');expect(wrapper.find('script').exists()).toBe(false);expect(page.mock.calls).toEqual([[0]]);
    await wrapper.findAll('button').find(button=>button.text()==='下一页')!.trigger('click');await flushPromises();expect(page.mock.calls).toEqual([[0],[1]]);expect(wrapper.get('pre').text()).toBe('第二页');
    const signal=vi.mocked(readPrivateContent).mock.calls[0]![1]!;wrapper.unmount();expect(signal.aborted).toBe(true);expect(close).toHaveBeenCalledOnce();
  });
  it('撤权读取失败不显示正文，关闭会取消未结束请求',async()=>{
    vi.mocked(readPrivateContent).mockRejectedValue(Error('当前已无权访问'));const wrapper=mount(PrivateDocumentPreview,{props:{endpoint:'/projects/p/materials/m/files/f/content',name:'课件.pdf'},global:{stubs:{ElDialog:{template:'<div><slot /></div>'}}}});await flushPromises();expect(wrapper.get('[role=alert]').text()).toBe('当前已无权访问');expect(wrapper.find('canvas').exists()).toBe(false);expect(loadPdf).not.toHaveBeenCalled();expect(openOfficeDocument).not.toHaveBeenCalled();wrapper.unmount();
  });
});
