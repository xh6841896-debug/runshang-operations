import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SmartArchiveDialog from '../src/components/projects/SmartArchiveDialog.vue';
import { apiRequest, uploadFile } from '../src/api/http';

// 使用真实整理器和弹窗，只替换 HTTP/上传边界；测试不访问本机后端或用户材料，不等同于安全扫描联调。
vi.mock('../src/api/http',async original=>({...await original<typeof import('../src/api/http')>(),apiRequest:vi.fn(),uploadFile:vi.fn()}));
const project='10000000-0000-4000-8000-000000000001',material='20000000-0000-4000-8000-000000000001',category='30000000-0000-4000-8000-000000000001';
describe('智能归档整批提交',()=>{
  beforeEach(()=>{
    vi.clearAllMocks();vi.mocked(apiRequest).mockImplementation(async path=>{
      if(path==='/resource-files/policy')return {available:true,maxBytes:50*1024**2,extensions:['txt']};
      if(path==='/material-categories')return [{id:category,name:'项目方案',status:'ACTIVE'}];
      if(path===`/projects/${project}`)return {id:project,name:'隔离项目',code:'TEST',enabledModules:[],canManage:true};
      if(path.startsWith('/projects?'))return {items:[{id:project,name:'隔离项目',code:'TEST'}],total:1,page:0};
      if(path.endsWith('/historical-materials/check'))return [];
      throw Error('测试未声明接口：'+path);
    });
  });
  async function render(count=1){
    const wrapper=mount(SmartArchiveDialog,{props:{projectId:project},global:{stubs:{ElDialog:{template:'<div><slot /><slot name="footer" /></div>'}}}});await flushPromises();
    const input=wrapper.get('input[aria-label="选择上传文件"]');Object.defineProperty(input.element,'files',{configurable:true,value:Array.from({length:count},(_,i)=>new File([`活动时间：2025年2月21日\n方案 ${i}`],`活动方案${i}.txt`))});await input.trigger('change');
    await vi.waitFor(()=>expect(wrapper.find('.smart-summary').exists()).toBe(true),{timeout:5000});await vi.waitFor(()=>expect(wrapper.get('.smart-footer .primary-action').attributes('disabled')).toBeUndefined(),{timeout:5000});return wrapper;
  }
  it('无需逐文件勾选即可提交，归档前核验服务端且失败重试不重复上传',async()=>{
    const wrapper=await render();vi.mocked(uploadFile).mockRejectedValueOnce(Error('响应中断'));
    await wrapper.get('.smart-footer .primary-action').trigger('click');await flushPromises();await vi.waitFor(()=>expect(wrapper.text()).toContain('部分文件尚未完成'));
    expect(uploadFile).toHaveBeenCalledOnce();const body=vi.mocked(uploadFile).mock.calls[0]![1];expect(body.get('materialDate')).toBe('2025-02-21');expect(body.get('categoryId')).toBe(category);
    const original=vi.mocked(apiRequest).getMockImplementation()!;
    vi.mocked(apiRequest).mockImplementation(async(path,options)=>path.endsWith('/historical-materials/check')?[{importId:JSON.parse(String(options?.body))[0].importId,duplicate:true,materialId:material}]:original(path,options));
    await wrapper.get('.smart-footer .primary-action').trigger('click');await vi.waitFor(()=>expect(wrapper.text()).toContain('本批归档完成'));expect(uploadFile).toHaveBeenCalledOnce();expect(wrapper.emitted('saved')).toHaveLength(1);wrapper.unmount();
  });
  it('处理明细使用正式分页事件，不把大量文件拉成一张长清单',async()=>{
    const wrapper=await render(30);await wrapper.get('.smart-summary button').trigger('click');expect(wrapper.findAll('.smart-details li')).toHaveLength(25);
    await wrapper.findAll('.smart-details .pagination-buttons button').find(button=>button.text()==='下一页')!.trigger('click');expect(wrapper.findAll('.smart-details li')).toHaveLength(5);wrapper.unmount();
  },15000);
  it('活动目录名没有命中父项目时仍能选择历史项目和其首场活动',async()=>{
    const activity='40000000-0000-4000-8000-000000000001',folder='第一场海外仓政策解读辅导会';
    const original=vi.mocked(apiRequest).getMockImplementation()!;
    vi.mocked(apiRequest).mockImplementation(async(path,options)=>{
      if(path.startsWith('/projects?'))return {items:new URL(path,'http://test.invalid').searchParams.get('search')?[]:[{id:project,name:'2025 年万企项目',code:'2025-WQ'}],total:1};
      if(path===`/projects/${project}`)return {id:project,name:'2025 年万企项目',code:'2025-WQ',status:'CLOSED',enabledModules:['roster'],canManage:true};
      if(path===`/projects/${project}/activities`)return [{id:activity,name:folder,starts_at:'2025-02-21T01:00:00Z'}];
      return original(path,options);
    });
    const wrapper=mount(SmartArchiveDialog,{global:{stubs:{ElDialog:{template:'<div><slot /><slot name="footer" /></div>'}}}});await flushPromises();
    const file=new File(['活动时间：2025年2月21日\n活动方案'],'方案.txt');Object.defineProperty(file,'webkitRelativePath',{value:`${folder}/方案.txt`});
    const input=wrapper.get('input[aria-label="选择上传文件"]');Object.defineProperty(input.element,'files',{value:[file]});await input.trigger('change');
    await vi.waitFor(()=>expect(wrapper.find('.smart-summary').exists()).toBe(true));
    await vi.waitFor(()=>expect(wrapper.find('.smart-target-fields select').exists()).toBe(true));
    expect((wrapper.get('.smart-search input').element as HTMLInputElement).value).toBe('');
    expect(wrapper.get('.smart-target-fields select').text()).toContain('2025 年万企项目');
    await wrapper.findAll('.smart-target-fields select')[0]!.setValue(project);await flushPromises();
    expect(wrapper.findAll('.smart-target-fields select')[1]!.text()).toContain(folder);
    await wrapper.findAll('.smart-target-fields select')[1]!.setValue(activity);await flushPromises();
    vi.mocked(uploadFile).mockResolvedValue({materialId:material,duplicate:false});
    await wrapper.get('.smart-footer .primary-action').trigger('click');await vi.waitFor(()=>expect(uploadFile).toHaveBeenCalledOnce());
    const [path,body]=vi.mocked(uploadFile).mock.calls[0]!;expect(path).toBe(`/projects/${project}/historical-materials`);expect(body.get('activityId')).toBe(activity);expect(body.get('materialDate')).toBe('2025-02-21');
    wrapper.unmount();
  });
});
