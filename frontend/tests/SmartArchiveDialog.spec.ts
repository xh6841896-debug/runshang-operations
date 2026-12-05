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
    await wrapper.get('.smart-footer .primary-action').trigger('click');await flushPromises();
    // 失败行直接显示在需处理列表，点击同一行重试，并用幂等核对避免发两次原件。
    const retry=await vi.waitFor(()=>{
      const row=wrapper.get('.smart-file-list[aria-label="需处理"] .smart-file-row');
      expect(row.text()).toContain('响应中断');
      return row.get('button');
    });
    expect(uploadFile).toHaveBeenCalledOnce();const body=vi.mocked(uploadFile).mock.calls[0]![1];expect(body.get('materialDate')).toBe('2025-02-21');expect(body.get('categoryId')).toBe(category);
    const original=vi.mocked(apiRequest).getMockImplementation()!;
    vi.mocked(apiRequest).mockImplementation(async(path,options)=>path.endsWith('/historical-materials/check')?[{importId:JSON.parse(String(options?.body))[0].importId,duplicate:true,materialId:material}]:original(path,options));
    expect(retry.text()).toBe('重试');await retry.trigger('click');await vi.waitFor(()=>expect(wrapper.text()).toContain('本批归档完成'));expect(uploadFile).toHaveBeenCalledOnce();expect(wrapper.emitted('saved')).toHaveLength(1);wrapper.unmount();
  });
  it('处理明细使用正式分页事件，不把大量文件拉成一张长清单',async()=>{
    const wrapper=await render(30);const files=wrapper.get('.smart-file-list[aria-label="待归档"]');
    expect(files.findAll('li')).toHaveLength(25);expect(files.text()).toContain('活动方案0.txt');
    await wrapper.findAll('.smart-results .pagination-buttons button').find(button=>button.text()==='下一页')!.trigger('click');
    expect(files.findAll('li')).toHaveLength(5);expect(files.text()).not.toContain('活动方案0.txt');wrapper.unmount();
  },15000);
  it('预检问题从多个文件夹集中显示，替换一份后留在问题列表',async()=>{
    // 文件来源各在不同目录；替换后只更新待归档计划，不提前发送本批材料。
    const wrapper=await render();
    const add=wrapper.get('input[aria-label="选择上传文件"]');
    const files=['活动一/签到表.xls','活动二/会议记录.doc'].map(relative=>{
      const file=new File(['待更换'],relative.split('/').pop()!);
      Object.defineProperty(file,'webkitRelativePath',{value:relative});
      return file;
    });
    Object.defineProperty(add.element,'files',{configurable:true,value:files});
    await add.trigger('change');
    await vi.waitFor(()=>expect(wrapper.get('.smart-file-list[aria-label="需处理"]').findAll('li')).toHaveLength(2));
    await wrapper.get('.smart-file-row button').trigger('click');
    const replacement=wrapper.get('input[aria-label="选择替换文件"]');
    Object.defineProperty(replacement.element,'files',{value:[new File(['可归档'], '签到表.txt')]});
    await replacement.trigger('change');
    await vi.waitFor(()=>{
      const rows=wrapper.get('.smart-file-list[aria-label="需处理"]').findAll('li');
      expect(rows).toHaveLength(1);expect(rows[0]!.text()).toContain('会议记录.doc');
    });
    expect(uploadFile).not.toHaveBeenCalled();wrapper.unmount();
  });
  it('归档改进：最多两个上传并行，显示发送后等待状态且整批只刷新一次',async()=>{
    const release:(()=>void)[]=[];
    vi.mocked(uploadFile).mockImplementation(<T>(_path:string,_body:FormData,progress:(value:number)=>void)=>new Promise<T>(resolve=>{progress(100);release.push(()=>resolve({materialId:material,duplicate:false} as T));}));
    const wrapper=await render(3);await wrapper.get('.smart-summary button').trigger('click');
    await wrapper.get('.smart-footer .primary-action').trigger('click');
    await vi.waitFor(()=>expect(uploadFile).toHaveBeenCalledTimes(2));
    expect(wrapper.findAll('.smart-status').filter(node=>node.text()==='正在校验和保存')).toHaveLength(2);expect(wrapper.emitted('saved')).toBeUndefined();
    release[0]!();await vi.waitFor(()=>expect(uploadFile).toHaveBeenCalledTimes(3));
    release[1]!();release[2]!();await vi.waitFor(()=>expect(wrapper.text()).toContain('本批归档完成'));
    expect(wrapper.emitted('saved')).toHaveLength(1);wrapper.unmount();
  });
  it('归档改进：在当前归档弹窗建项目和活动，提交文件使用返回的关联',async()=>{
    const activity='40000000-0000-4000-8000-000000000009';let created=false;
    const original=vi.mocked(apiRequest).getMockImplementation()!;
    vi.mocked(apiRequest).mockImplementation(async(path,options)=>{
      if(path==='/projects/catalog')return {types:[{id:'type-1',name:'活动',modules:['activities']}],versions:[]};
      if(path===`/projects/${project}`)return {id:project,name:'历史项目',enabledModules:['activities'],canManage:true};
      if(path===`/projects/${project}/activities`)return created?[{id:activity,name:'福州场',starts_at:'2025-02-21T00:00:00+08:00'}]:[];
      if(path==='/historical-materials/target'){created=true;return {projectId:project,projectName:'历史项目',activityId:activity,activityName:'福州场'};}
      return original(path,options);
    });
    vi.mocked(uploadFile).mockResolvedValue({materialId:material,duplicate:false});
    const wrapper=await render();await wrapper.findAll('button').find(button=>button.text()==='在这里新建历史项目')!.trigger('click');await flushPromises();
    await wrapper.findAll('label').find(label=>label.text().startsWith('历史项目名称'))!.get('input').setValue('历史项目');
    await wrapper.findAll('label').find(label=>label.text().startsWith('历史活动名称'))!.get('input').setValue('福州场');
    await wrapper.get('.smart-footer .primary-action').trigger('click');await vi.waitFor(()=>expect(uploadFile).toHaveBeenCalledOnce());
    const targetCall=vi.mocked(apiRequest).mock.calls.find(([path])=>path==='/historical-materials/target')!;
    expect(JSON.parse(String(targetCall[1]?.body))).toMatchObject({projectId:null,projectName:'历史项目',activityName:'福州场',date:'2025-02-21'});
    expect(vi.mocked(uploadFile).mock.calls[0]![1].get('activityId')).toBe(activity);
    await vi.waitFor(()=>expect(wrapper.text()).toContain('本批归档完成'));wrapper.unmount();
  });
  it('归档改进：恢复清单同步可见归属，单文件日期不被批次日期覆盖',async()=>{
    const restoredProject='10000000-0000-4000-8000-000000000009',activity='40000000-0000-4000-8000-000000000008';
    const original=vi.mocked(apiRequest).getMockImplementation()!;
    vi.mocked(apiRequest).mockImplementation(async(path,options)=>{
      if(path===`/projects/${restoredProject}`)return {id:restoredProject,name:'恢复的历史项目',enabledModules:['activities'],canManage:true};
      if(path===`/projects/${restoredProject}/activities`)return [{id:activity,name:'恢复的福州场'}];
      return original(path,options);
    });
    vi.mocked(uploadFile).mockResolvedValue({materialId:material,duplicate:false});
    const wrapper=await render();
    const bytes=new TextEncoder().encode('活动时间：2025年2月21日\n方案 0');
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),value=>value.toString(16).padStart(2,'0')).join('');
    const restore=new File([JSON.stringify({version:2,entries:[{path:'活动方案0.txt',sourceHash:hash,projectId:restoredProject,activityId:activity,categoryId:category,date:'2025-03-01'}]})],'恢复.json');
    const input=wrapper.get('input[accept=".json"]');Object.defineProperty(input.element,'files',{configurable:true,value:[restore]});await input.trigger('change');
    await vi.waitFor(()=>expect(wrapper.text()).toContain('恢复的历史项目 / 恢复的福州场'));
    await wrapper.get('.smart-footer .primary-action').trigger('click');await vi.waitFor(()=>expect(uploadFile).toHaveBeenCalledOnce());
    expect(vi.mocked(uploadFile).mock.calls[0]![0]).toContain(`/projects/${restoredProject}/`);
    expect(vi.mocked(uploadFile).mock.calls[0]![1].get('materialDate')).toBe('2025-03-01');
    await vi.waitFor(()=>expect(wrapper.text()).toContain('本批归档完成'));wrapper.unmount();
  });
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
